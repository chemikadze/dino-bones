import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BoneRecord, PreservationStatus, SpeciesSpec, ViewMode } from '../types/dino';
import {
  buildFlipperMeshes,
  buildRealisticIliumGroup,
  buildRealisticIschiumGroup,
  buildRealisticPubisGroup,
  buildRealisticRibGroup,
  buildRealisticScapulocoracoid,
  buildRealisticVertebraMeshes,
  buildSkullAndJaw,
  buildVertebraMeshes,
  createClawUngualGeometry,
  createIliumGeometry,
  createLoftedGeometry,
  createLongBoneGeometry,
  createOsteodermScuteGeometry,
  createRealisticFemurGeometry,
  createRealisticFibulaGeometry,
  createRealisticHumerusGeometry,
  createRealisticTibiaGeometry,
  createRealisticUlnaGeometry,
  createRibGeometry,
  createScapulaGeometry,
  createStegosaurPlateGeometry,
  createTaperedTubeGeometry,
} from './boneGeometry';
import { buildAllosaurusSkullAndJaw } from './skullBuilder';

export interface BuiltSkeleton {
  root: THREE.Group;
  boneMeshes: Map<string, THREE.Mesh[]>;
  boneMaterials: Map<string, THREE.MeshStandardMaterial>;
  boneCenters: Map<string, THREE.Vector3>;
  bounds: THREE.Box3;
  setViewMode: (mode: ViewMode) => void;
  setHighlight: (hoveredBoneId: string | null, selectedBoneId: string | null) => void;
  dispose: () => void;
}

const STATUS_STYLE: Record<
  PreservationStatus,
  { color: number; roughness: number; metalness: number; opacity: number; transparent: boolean }
> = {
  found: {
    color: 0xdca556,
    roughness: 0.56,
    metalness: 0.08,
    opacity: 1,
    transparent: false,
  },
  partial: {
    color: 0xd87b44,
    roughness: 0.58,
    metalness: 0.07,
    opacity: 1,
    transparent: false,
  },
  speculated: {
    color: 0x6ea0d6,
    roughness: 0.42,
    metalness: 0.06,
    opacity: 0.42,
    transparent: true,
  },
};

function createBoneMaterial(status: PreservationStatus): THREE.MeshStandardMaterial {
  const cfg = STATUS_STYLE[status];
  return new THREE.MeshStandardMaterial({
    color: cfg.color,
    roughness: cfg.roughness,
    metalness: cfg.metalness,
    transparent: cfg.transparent,
    opacity: cfg.opacity,
    depthWrite: !cfg.transparent,
  });
}

function orientAlongVector(obj: THREE.Object3D, start: THREE.Vector3, end: THREE.Vector3): void {
  const mid = start.clone().add(end).multiplyScalar(0.5);
  obj.position.copy(mid);
  const dir = end.clone().sub(start).normalize();
  obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
}

export function buildSkeleton(species: SpeciesSpec): BuiltSkeleton {
  const root = new THREE.Group();
  root.name = `skeleton-${species.id}`;

  const boneMeshes = new Map<string, THREE.Mesh[]>();
  const boneMaterials = new Map<string, THREE.MeshStandardMaterial>();
  const geometries: THREE.BufferGeometry[] = [];

  const getMaterial = (boneId: string): THREE.MeshStandardMaterial => {
    const existing = boneMaterials.get(boneId);
    if (existing) return existing;
    const record: BoneRecord | undefined = species.bones[boneId];
    const status: PreservationStatus = record ? record.status : 'speculated';
    const mat = createBoneMaterial(status);
    boneMaterials.set(boneId, mat);
    return mat;
  };

  const registerMesh = (boneId: string, mesh: THREE.Mesh) => {
    mesh.userData.boneId = boneId;
    const status = species.bones[boneId]?.status ?? 'speculated';
    mesh.castShadow = status !== 'speculated';
    mesh.receiveShadow = true;
    const list = boneMeshes.get(boneId) ?? [];
    list.push(mesh);
    boneMeshes.set(boneId, list);
    geometries.push(mesh.geometry);
  };

  const { spine, limbs, bodyPlan } = species;
  const isAquatic = Boolean(species.isAquatic);
  const isPterosaur = bodyPlan === 'pterosaur-azhdarchid';
  const isAnkylosaur =
    bodyPlan === 'ankylosaur-sauropelta' || bodyPlan === 'ankylosaur-euoplocephalus';
  const isQuadruped =
    bodyPlan === 'sauropod' ||
    bodyPlan === 'ceratopsian-triceratops' ||
    bodyPlan === 'ceratopsian-diabloceratops' ||
    bodyPlan === 'ceratopsian-protoceratops' ||
    bodyPlan === 'stegosaur' ||
    isAnkylosaur;
  const isCeratopsian =
    bodyPlan === 'ceratopsian-triceratops' ||
    bodyPlan === 'ceratopsian-diabloceratops' ||
    bodyPlan === 'ceratopsian-protoceratops';
  const isTheropod = bodyPlan.startsWith('theropod-');
  const isAllosaurusTrial = species.id === 'allosaurus';

  // 1. SPINAL COLUMN (Cervical, Dorsal, Sacral, Caudal)
  const buildSpineSegment = (
    points: [number, number, number][],
    count: number,
    radiusFn: (t: number, idx: number) => number,
    spineHeightFn: (t: number, idx: number) => number,
    chevronFn: (t: number, idx: number) => number,
    boneIdFn: (idx: number) => string,
    transverseFactor: number,
    onPlaced?: (idx: number, pos: THREE.Vector3, tangent: THREE.Vector3, radius: number) => void,
    lengthFactor = 0.88,
    region: 'cervical' | 'dorsal' | 'sacral' | 'caudal' = 'dorsal',
  ) => {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    const totalLen = curve.getLength();
    const segLen = totalLen / count;

    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const pos = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t).normalize();
      const radius = radiusFn(t, i);
      const spineH = spineHeightFn(t, i);
      const chevH = chevronFn(t, i);
      const boneId = boneIdFn(i);
      const mat = getMaterial(boneId);

      const vert = isAllosaurusTrial
        ? buildRealisticVertebraMeshes(
            segLen * lengthFactor,
            radius,
            spineH,
            segLen * 0.58,
            chevH,
            radius * transverseFactor,
            mat,
            (mesh) => registerMesh(boneId, mesh),
            region,
          )
        : buildVertebraMeshes(
            segLen * lengthFactor,
            radius,
            spineH,
            segLen * 0.58,
            chevH,
            radius * transverseFactor,
            mat,
            (mesh) => registerMesh(boneId, mesh),
          );
      vert.position.copy(pos);

      // Align local +X along tangent, keeping local +Y as close to world +Y as possible
      const worldUp = new THREE.Vector3(0, 1, 0);
      const zAxis = new THREE.Vector3().crossVectors(tangent, worldUp).normalize();
      const yAxis = new THREE.Vector3().crossVectors(zAxis, tangent).normalize();
      const basis = new THREE.Matrix4().makeBasis(tangent, yAxis, zAxis);
      vert.quaternion.setFromRotationMatrix(basis);

      root.add(vert);
      if (onPlaced) onPlaced(i, pos, tangent, radius);
    }
    return curve;
  };

  // Neck (posterior -> anterior)
  const hasMidCervicals = 'cervicals-mid' in species.bones;
  const midStart = Math.max(0, Math.floor(spine.neckCount / 2) - 2);
  const midEnd = midStart + 4;
  const neckCurve = buildSpineSegment(
    spine.neckPoints,
    spine.neckCount,
    (t) => THREE.MathUtils.lerp(spine.neckRadiusStart, spine.neckRadiusEnd, t),
    (t) => THREE.MathUtils.lerp(spine.neckRadiusStart, spine.neckRadiusEnd, t) * 2.2 * spine.neckSpineScale,
    () => 0,
    (i) => (hasMidCervicals && i >= midStart && i < midEnd ? 'cervicals-mid' : 'cervicals'),
    2.4,
    species.hasTwinSpines
      ? (idx, pos, _tangent, radius) => {
          // Amargasaurus: iconic paired parallel tall curving neural spine prongs along the neck!
          const tNorm = idx / Math.max(1, spine.neckCount - 1);
          // Shortest near the head, tallest over the mid-posterior neck (~0.65 m)!
          const prongLen = 0.24 + Math.pow(1 - tNorm * 0.72, 1.1) * 0.48;
          const cervMat = getMaterial('cervicals');
          for (const side of [1, -1] as const) {
            const base = pos.clone().add(new THREE.Vector3(0, radius * 0.7, side * radius * 0.35));
            const mid = base.clone().add(new THREE.Vector3(-prongLen * 0.16, prongLen * 0.56, side * prongLen * 0.14));
            const tip = base.clone().add(new THREE.Vector3(-prongLen * 0.36, prongLen * 1.0, side * prongLen * 0.22));
            const prongCurve = new THREE.CatmullRomCurve3([base, mid, tip]);
            const prongGeo = createTaperedTubeGeometry(prongCurve, 10, radius * 0.26, 0.014, 6);
            const prongMesh = new THREE.Mesh(prongGeo, cervMat);
            registerMesh('cervicals', prongMesh);
            root.add(prongMesh);
          }
        }
      : undefined,
    isPterosaur
      ? 1.04
      : bodyPlan === 'plesiosaur-elasmosaur'
        ? 0.96
        : species.sauropodStyle === 'brachiosaur'
          ? 0.98
          : 0.88,
    'cervical',
  );

  // Dorsals (posterior -> anterior)
  const anteriorCutoff = bodyPlan === 'sauropod' ? 7 : Math.floor(spine.dorsalCount / 2);
  const dorsalCurve = buildSpineSegment(
    spine.dorsalPoints,
    spine.dorsalCount,
    () => spine.dorsalRadius,
    (_, i) => spine.dorsalSpineHeights[i] ?? 0.8,
    () => 0,
    (i) => (i < anteriorCutoff ? 'dorsals-posterior' : 'dorsals-anterior'),
    3.2,
    (idx, pos, tangent, radius) => {
      // Attach paired Dorsal Ribs to torso vertebrae
      const tNorm = idx / Math.max(1, spine.dorsalCount - 1);
      const bellyCurve = Math.sin(0.2 + tNorm * Math.PI * 0.75);
      const depth = species.ribDepth * (0.45 + 0.55 * bellyCurve);
      const width = species.ribWidth * (0.42 + 0.58 * bellyCurve);
      const ribMat = getMaterial('ribs');

      for (const side of [1, -1] as const) {
        if (isAllosaurusTrial) {
          const ribGroup = buildRealisticRibGroup(depth, width, side, radius * 0.16, ribMat, (m) =>
            registerMesh('ribs', m),
          );
          ribGroup.position.copy(pos).add(new THREE.Vector3(0, radius * 0.35, 0));
          ribGroup.rotation.z = -0.18 + tangent.y * 0.3;
          root.add(ribGroup);
        } else {
          const ribGeo = createRibGeometry(depth, width, side, radius * 0.16);
          const ribMesh = new THREE.Mesh(ribGeo, ribMat);
          ribMesh.position.copy(pos).add(new THREE.Vector3(0, radius * 0.35, 0));
          // Slight backward sweep matching rib angle
          ribMesh.rotation.z = -0.18 + tangent.y * 0.3;
          registerMesh('ribs', ribMesh);
          root.add(ribMesh);
        }
      }

      // Gastralia (belly ribs) for theropods
      if (species.hasGastralia && idx >= 1 && idx <= spine.dorsalCount - 3) {
        const gastMat = getMaterial('gastralia');
        if (isAllosaurusTrial) {
          // Slender paired V-chevron belly ribs curving smoothly across the ventral midline
          for (const side of [1, -1] as const) {
            const gGeo = createLoftedGeometry(
              [
                { pos: new THREE.Vector3(0.245, -depth * 1.005, -side * 0.028), rx: radius * 0.072, ry: radius * 0.042 },
                { pos: new THREE.Vector3(0.228, -depth * 1.0, side * width * 0.055), rx: radius * 0.078, ry: radius * 0.044 },
                { pos: new THREE.Vector3(0.19, -depth * 0.985, side * width * 0.145), rx: radius * 0.065, ry: radius * 0.036 },
                { pos: new THREE.Vector3(0.135, -depth * 0.925, side * width * 0.25), rx: radius * 0.038, ry: radius * 0.026 },
              ],
              4,
              true,
              new THREE.Vector3(1, 0, 0),
            );
            const gMesh = new THREE.Mesh(gGeo, gastMat);
            gMesh.position.copy(pos);
            registerMesh('gastralia', gMesh);
            root.add(gMesh);
          }
        } else {
          const gastCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.18, -depth * 0.96, -width * 0.18),
            new THREE.Vector3(0.26, -depth * 1.03, 0),
            new THREE.Vector3(0.18, -depth * 0.96, width * 0.18),
          ]);
          const gastGeo = new THREE.TubeGeometry(gastCurve, 10, radius * 0.08, 6, false);
          const gastMesh = new THREE.Mesh(gastGeo, gastMat);
          gastMesh.position.copy(pos);
          registerMesh('gastralia', gastMesh);
          root.add(gastMesh);
        }
      }

      // Twin dorsal neural spine prongs (Amargasaurus!)
      if (species.hasTwinSpines && idx >= 4) {
        const boneId = idx < anteriorCutoff ? 'dorsals-posterior' : 'dorsals-anterior';
        const spineMat = getMaterial(boneId);
        const tAnt = (idx - 4) / Math.max(1, spine.dorsalCount - 5);
        const prongLen = 0.28 + tAnt * 0.42;
        for (const side of [1, -1] as const) {
          const base = pos.clone().add(new THREE.Vector3(0, radius * 0.72, side * radius * 0.35));
          const mid = base.clone().add(new THREE.Vector3(-prongLen * 0.14, prongLen * 0.56, side * prongLen * 0.12));
          const tip = base.clone().add(new THREE.Vector3(-prongLen * 0.32, prongLen * 0.98, side * prongLen * 0.2));
          const prongCurve = new THREE.CatmullRomCurve3([base, mid, tip]);
          const prongGeo = createTaperedTubeGeometry(prongCurve, 10, radius * 0.24, 0.014, 6);
          const prongMesh = new THREE.Mesh(prongGeo, spineMat);
          registerMesh(boneId, prongMesh);
          root.add(prongMesh);
        }
      }
    },
    0.88,
    'dorsal',
  );

  // Sacrum (posterior -> anterior)
  const sacralCurve = buildSpineSegment(
    spine.sacralPoints,
    spine.sacralCount,
    () => spine.sacralRadius,
    () => spine.sacralSpineHeight,
    () => 0,
    () => 'sacrum',
    3.4,
    undefined,
    0.88,
    'sacral',
  );

  // Tail (anterior -> posterior tip; note points go from hip backward)
  const proximalTailCount = species.proximalTailCount ?? Math.round(spine.tailCount * 0.65);
  const tailCurve = buildSpineSegment(
    spine.tailPoints,
    spine.tailCount,
    (t) => THREE.MathUtils.lerp(spine.tailRadiusStart, spine.tailRadiusEnd, Math.pow(t, 0.78)),
    (_, i) => spine.tailSpineHeights[i] ?? 0.08,
    (_, i) => spine.tailChevronHeights[i] ?? 0,
    (i) => (i < proximalTailCount ? 'caudals-proximal' : 'caudals-distal'),
    2.2,
    undefined,
    0.88,
    'caudal',
  );

  // 2. SKULL & MANDIBLE
  const headPos = neckCurve.getPointAt(1);
  const headTangent = neckCurve.getTangentAt(1).normalize();
  const { skullGroup, jawGroup } = isAllosaurusTrial
    ? buildAllosaurusSkullAndJaw(
        species.skullScale,
        getMaterial('skull'),
        getMaterial('mandible'),
        (m) => registerMesh('skull', m),
        (m) => registerMesh('mandible', m),
      )
    : buildSkullAndJaw(
        bodyPlan,
        species.skullScale,
        getMaterial('skull'),
        getMaterial('mandible'),
        (m) => registerMesh('skull', m),
        (m) => registerMesh('mandible', m),
        species.sauropodStyle,
      );
  const headPivot = new THREE.Group();
  headPivot.position.copy(headPos).add(
    new THREE.Vector3(
      species.skullScale[0] * (isPterosaur ? 0.24 : 0.35),
      bodyPlan === 'sauropod' || isPterosaur ? -0.1 : isAquatic ? 0.0 : 0.05,
      0,
    ),
  );
  // Slight downward head tilt for sauropods/ceratopsians/stegosaurs/hadrosaurs/pterosaurs, horizontal poise for aquatic/theropods
  headPivot.rotation.z =
    bodyPlan === 'sauropod' || bodyPlan === 'stegosaur'
      ? -0.22
      : isPterosaur
        ? -0.14
        : isCeratopsian || bodyPlan === 'hadrosaur-parasaurolophus' || bodyPlan === 'sauropodomorph-plateosaurus'
          ? -0.1
          : isAquatic
            ? 0.0
            : Math.min(0.08, headTangent.y * 0.15);
  headPivot.add(skullGroup);
  headPivot.add(jawGroup);
  root.add(headPivot);

  // 3. PELVIC GIRDLE (Ilium, Pubis, Ischium)
  const hipX = limbs.hipX;
  const hipY = limbs.hipHeight;
  const hipW = limbs.hipWidth;

  const iliumScale = Math.max(0.22, hipY * (bodyPlan === 'sauropod' ? 0.48 : 0.44));
  const iliumGeo = isAllosaurusTrial
    ? null
    : createIliumGeometry(iliumScale, iliumScale * 0.82, iliumScale * 0.11);
  for (const side of [1, -1] as const) {
    if (isAllosaurusTrial) {
      const acetabulumZ = side * hipW * 0.74;
      const iliumGroup = buildRealisticIliumGroup(iliumScale, side, getMaterial('ilium'), (m) =>
        registerMesh('ilium', m),
      );
      // Origin of iliumGroup is centered directly on the open acetabulum ring!
      iliumGroup.position.set(hipX, hipY, acetabulumZ);
      root.add(iliumGroup);

      // Pubis (curved shaft + crescent extruded pubic boot — no BoxGeometry!)
      const pubisLen = iliumScale * 0.94;
      const pubisStart = new THREE.Vector3(hipX + iliumScale * 0.22, hipY - iliumScale * 0.08, side * hipW * 0.72);
      const pubisEnd = new THREE.Vector3(
        hipX + iliumScale * 0.44,
        hipY - pubisLen * 0.94,
        side * hipW * 0.48,
      );
      const pubisGroup = buildRealisticPubisGroup(pubisStart, pubisEnd, iliumScale, getMaterial('pubis'), (m) =>
        registerMesh('pubis', m),
      );
      root.add(pubisGroup);

      // Ischium (flattened curved blade with obturator process)
      const ischLen = iliumScale * 0.88;
      const ischStart = new THREE.Vector3(hipX - iliumScale * 0.2, hipY - iliumScale * 0.08, side * hipW * 0.7);
      const ischEnd = new THREE.Vector3(
        hipX - iliumScale * 0.72,
        hipY - ischLen * 0.66,
        side * hipW * 0.44,
      );
      const ischGroup = buildRealisticIschiumGroup(ischStart, ischEnd, iliumScale, getMaterial('ischium'), (m) =>
        registerMesh('ischium', m),
      );
      root.add(ischGroup);
      continue;
    }

    const iliumMesh = new THREE.Mesh(iliumGeo!, getMaterial('ilium'));
    iliumMesh.position.set(hipX, hipY + iliumScale * 0.2, side * hipW * 0.72);
    registerMesh('ilium', iliumMesh);
    root.add(iliumMesh);

    // Pubis (pointing down and forward)
    const pubisLen = iliumScale * 0.92;
    const pubisGeo = createLongBoneGeometry(pubisLen, iliumScale * 0.085, 1.5);
    const pubisMesh = new THREE.Mesh(pubisGeo, getMaterial('pubis'));
    const pubisStart = new THREE.Vector3(hipX + iliumScale * 0.12, hipY, side * hipW * 0.68);
    const pubisEnd = new THREE.Vector3(
      hipX + iliumScale * (bodyPlan === 'sauropod' ? 0.32 : 0.45),
      hipY - pubisLen * 0.92,
      side * hipW * 0.48,
    );
    orientAlongVector(pubisMesh, pubisStart, pubisEnd);
    registerMesh('pubis', pubisMesh);
    root.add(pubisMesh);

    // Pubic boot (for theropods only)
    if (isTheropod) {
      const bootGeo = new THREE.BoxGeometry(iliumScale * 0.38, iliumScale * 0.14, iliumScale * 0.16);
      const bootMesh = new THREE.Mesh(bootGeo, getMaterial('pubis'));
      bootMesh.position.copy(pubisEnd);
      registerMesh('pubis', bootMesh);
      root.add(bootMesh);
    }

    // Ischium (pointing down and backward)
    const ischLen = iliumScale * 0.85;
    const ischGeo = createLongBoneGeometry(ischLen, iliumScale * 0.068, 1.35);
    const ischMesh = new THREE.Mesh(ischGeo, getMaterial('ischium'));
    const ischStart = new THREE.Vector3(hipX - iliumScale * 0.1, hipY, side * hipW * 0.66);
    const ischEnd = new THREE.Vector3(
      hipX - iliumScale * 0.68,
      hipY - ischLen * 0.62,
      side * hipW * 0.42,
    );
    orientAlongVector(ischMesh, ischStart, ischEnd);
    registerMesh('ischium', ischMesh);
    root.add(ischMesh);
  }

  // 4. HINDLIMBS (Walking Legs or Aquatic Rear Flippers)
  const buildHindlimb = (side: 1 | -1) => {
    const suffix = side === 1 ? 'right' : 'left';
    const z = side * hipW;
    const hipSocket = new THREE.Vector3(hipX, hipY, z);

    if (isAquatic) {
      const flipperLen = limbs.femurLength + limbs.tibiaLength;
      const femurId = `femur-${suffix}`;
      const tibiaId = `tibia-${suffix}`;
      const fibulaId = `fibula-${suffix}`;
      const pesId = `pes-${suffix}`;
      const rearFlipper = buildFlipperMeshes(
        flipperLen,
        limbs.femurRadius * 1.4,
        side,
        getMaterial(femurId),
        (m) => registerMesh(femurId, m),
        {
          propodialMat: getMaterial(femurId),
          registerPropodial: (m) => registerMesh(femurId, m),
          epipodialAMat: getMaterial(tibiaId),
          registerEpipodialA: (m) => registerMesh(tibiaId, m),
          epipodialBMat: getMaterial(fibulaId),
          registerEpipodialB: (m) => registerMesh(fibulaId, m),
          paddleMat: getMaterial(pesId),
          registerPaddle: (m) => registerMesh(pesId, m),
        },
      );
      rearFlipper.position.copy(hipSocket).add(new THREE.Vector3(0, -0.1, 0));
      root.add(rearFlipper);
      return;
    }

    let knee: THREE.Vector3;
    let ankle: THREE.Vector3;
    let footPos: THREE.Vector3;

    if (isPterosaur) {
      // Azhdarchid walking hindleg: tall slender stilt-like leg planted on y = 0
      const stride = side === 1 ? 0.14 : -0.14;
      knee = new THREE.Vector3(hipX + 0.12 + stride * 0.4, hipY - limbs.femurLength * 0.92, z);
      ankle = new THREE.Vector3(hipX + stride, Math.max(0.08, limbs.footLength * 0.16), z);
      footPos = new THREE.Vector3(ankle.x + limbs.footLength * 0.55, 0.03, z);
    } else if (isQuadruped) {
      // Pillar-like or sturdy quadrupedal hind leg
      const strideScale = Math.max(0.08, hipY * 0.08);
      const stride = side === 1 ? strideScale : -strideScale;
      knee = new THREE.Vector3(
        hipX + (bodyPlan === 'sauropod' ? 0.18 : hipY * 0.14) + stride * 0.45,
        hipY - limbs.femurLength * 0.94,
        z,
      );
      ankle = new THREE.Vector3(
        hipX + stride * 0.85,
        Math.max(0.08, limbs.footLength * 0.34),
        z,
      );
      footPos = new THREE.Vector3(ankle.x + limbs.footLength * 0.18, Math.max(0.03, limbs.footLength * 0.12), z);
    } else {
      // Digitigrade bipedal leg (femur angled forward, tibia angled back, metatarsus forward to toes)
      const femurAngle = 0.42 + (side === 1 ? 0.12 : -0.13);
      knee = new THREE.Vector3(
        hipX + Math.sin(femurAngle) * limbs.femurLength,
        hipY - Math.cos(femurAngle) * limbs.femurLength,
        z,
      );
      const ankleY = Math.min(0.52, Math.max(0.14, hipY * 0.22));
      const tibiaDrop = Math.max(0.01, knee.y - ankleY);
      const tibiaDx = -Math.sqrt(Math.max(0.002, limbs.tibiaLength * limbs.tibiaLength - tibiaDrop * tibiaDrop));
      ankle = new THREE.Vector3(knee.x + tibiaDx * 0.88, ankleY, z);
      const footXOffset = Math.min(0.36, limbs.footLength * 0.72);
      const footY = Math.min(0.1, Math.max(0.02, hipY * 0.045));
      footPos = new THREE.Vector3(ankle.x + footXOffset, footY, z);
    }

    // Femur
    if (isAllosaurusTrial) {
      // Seat in-turned femoral head straight into the open acetabulum ring (hipW * 0.74)
      const acetabulum = new THREE.Vector3(hipX, hipY, side * hipW * 0.74);
      const femurGeo = createRealisticFemurGeometry(acetabulum, knee, limbs.femurRadius, side);
      const femurMesh = new THREE.Mesh(femurGeo, getMaterial(`femur-${suffix}`));
      registerMesh(`femur-${suffix}`, femurMesh);
      root.add(femurMesh);
    } else {
      const femurGeo = createLongBoneGeometry(
        hipSocket.distanceTo(knee),
        limbs.femurRadius,
        1.68,
        bodyPlan === 'sauropod' ? 0.06 : 0.05,
      );
      const femurMesh = new THREE.Mesh(femurGeo, getMaterial(`femur-${suffix}`));
      orientAlongVector(femurMesh, hipSocket, knee);
      registerMesh(`femur-${suffix}`, femurMesh);
      root.add(femurMesh);
    }

    // Tibia
    const tibiaLen = knee.distanceTo(ankle);
    if (isAllosaurusTrial) {
      const tibiaGeo = createRealisticTibiaGeometry(knee, ankle, limbs.tibiaRadius);
      const tibiaMesh = new THREE.Mesh(tibiaGeo, getMaterial(`tibia-${suffix}`));
      registerMesh(`tibia-${suffix}`, tibiaMesh);
      root.add(tibiaMesh);
    } else {
      const tibiaGeo = createLongBoneGeometry(tibiaLen, limbs.tibiaRadius, 1.55);
      const tibiaMesh = new THREE.Mesh(tibiaGeo, getMaterial(`tibia-${suffix}`));
      orientAlongVector(tibiaMesh, knee, ankle);
      registerMesh(`tibia-${suffix}`, tibiaMesh);
      root.add(tibiaMesh);
    }

    // Fibula (parallel, slightly lateral & posterior to tibia)
    const fibOffset = new THREE.Vector3(-limbs.tibiaRadius * 0.45, 0, side * limbs.tibiaRadius * 1.15);
    const fibStart = knee.clone().add(fibOffset);
    const fibEnd = ankle.clone().add(fibOffset);
    if (isAllosaurusTrial) {
      const fibGeo = createRealisticFibulaGeometry(fibStart, fibEnd, limbs.fibulaRadius);
      const fibMesh = new THREE.Mesh(fibGeo, getMaterial(`fibula-${suffix}`));
      registerMesh(`fibula-${suffix}`, fibMesh);
      root.add(fibMesh);
    } else {
      const fibGeo = createLongBoneGeometry(fibStart.distanceTo(fibEnd) * 0.96, limbs.fibulaRadius, 1.45);
      const fibMesh = new THREE.Mesh(fibGeo, getMaterial(`fibula-${suffix}`));
      orientAlongVector(fibMesh, fibStart, fibEnd);
      registerMesh(`fibula-${suffix}`, fibMesh);
      root.add(fibMesh);
    }

    // Pes (Metatarsals + Toes planted on y = 0)
    const pesId = `pes-${suffix}`;
    const pesMat = getMaterial(pesId);
    if (isQuadruped) {
      // Broad cushioned quadrupedal foot column
      const padH = Math.max(0.08, limbs.footLength * 0.34);
      const padGeo = new THREE.CylinderGeometry(limbs.tibiaRadius * 1.2, limbs.footToeSpread * 0.68, padH, 12);
      const padMesh = new THREE.Mesh(padGeo, pesMat);
      padMesh.position.set(footPos.x, padH * 0.5, z);
      registerMesh(pesId, padMesh);
      root.add(padMesh);

      const toeLen = limbs.footLength * 0.46;
      const toeR = limbs.fibulaRadius * 0.62;
      const toeClearY = (toeLen * 0.5) * Math.sin(0.16) + toeR * 1.3 * Math.cos(0.16);
      for (let t = -1; t <= 1; t++) {
        const toeGeo = createLongBoneGeometry(toeLen, toeR, 1.3);
        const toe = new THREE.Mesh(toeGeo, pesMat);
        toe.position.set(footPos.x + limbs.footLength * 0.24, Math.max(0.025, padH * 0.25, toeClearY), z + t * limbs.footToeSpread * 0.3);
        toe.rotation.z = Math.PI / 2 - 0.16;
        registerMesh(pesId, toe);
        root.add(toe);
      }
    } else if (isAllosaurusTrial) {
      // Bridging astragalus/calcaneum ankle cap tying tibia/fibula seamlessly to metatarsals
      const ankleCapGeo = createLoftedGeometry(
        [
          { pos: ankle.clone().add(new THREE.Vector3(-0.01, 0.028, -limbs.tibiaRadius * 1.05)), rx: limbs.tibiaRadius * 0.72, ry: limbs.tibiaRadius * 0.68 },
          { pos: ankle.clone().add(new THREE.Vector3(0.015, -0.018, 0)), rx: limbs.tibiaRadius * 0.88, ry: limbs.tibiaRadius * 0.92 },
          { pos: ankle.clone().add(new THREE.Vector3(-0.01, 0.028, limbs.tibiaRadius * 1.05)), rx: limbs.tibiaRadius * 0.72, ry: limbs.tibiaRadius * 0.68 },
        ],
        6,
        true,
        new THREE.Vector3(1, 0, 0),
      );
      const ankleCap = new THREE.Mesh(ankleCapGeo, pesMat);
      registerMesh(pesId, ankleCap);
      root.add(ankleCap);

      // 3 appressed metatarsals (II, III, IV) + multi-phalangeal toes (2-3-4) + curved blade claws + hallux I
      const digits: Array<{
        zAnkle: number;
        zMtp: number;
        xMtp: number;
        yMtp: number;
        spread: number;
        phalanxCount: number;
        toeLen: number;
        r: number;
      }> = [
        // Digit II (inner, shorter)
        { zAnkle: -side * 0.03, zMtp: -side * 0.072, xMtp: -0.02, yMtp: 0.068, spread: -side * 0.32, phalanxCount: 2, toeLen: limbs.footLength * 0.42, r: limbs.fibulaRadius * 0.64 },
        // Digit III (middle, longest weight-bearing toe)
        { zAnkle: 0, zMtp: 0, xMtp: 0.035, yMtp: 0.072, spread: 0, phalanxCount: 3, toeLen: limbs.footLength * 0.56, r: limbs.fibulaRadius * 0.72 },
        // Digit IV (outer)
        { zAnkle: side * 0.03, zMtp: side * 0.076, xMtp: -0.025, yMtp: 0.064, spread: side * 0.34, phalanxCount: 4, toeLen: limbs.footLength * 0.46, r: limbs.fibulaRadius * 0.58 },
      ];

      for (const dig of digits) {
        const mtStart = ankle.clone().add(new THREE.Vector3(0, -0.01, dig.zAnkle));
        const mtEnd = new THREE.Vector3(footPos.x + dig.xMtp, dig.yMtp, z + dig.zMtp);
        const mtMid = mtStart.clone().lerp(mtEnd, 0.5);
        const mtGeo = createLoftedGeometry(
          [
            { pos: mtStart, rx: dig.r * 1.25, ry: dig.r * 0.95 },
            { pos: mtMid, rx: dig.r * 0.95, ry: dig.r * 0.78 },
            { pos: mtEnd, rx: dig.r * 1.32, ry: dig.r * 1.15 },
          ],
          5,
          true,
          new THREE.Vector3(1, 0, 0),
        );
        const mtMesh = new THREE.Mesh(mtGeo, pesMat);
        registerMesh(pesId, mtMesh);
        root.add(mtMesh);

        // Articulated phalanges descending gently to plant squarely on y = 0
        const fwd = new THREE.Vector3(Math.cos(dig.spread), 0, Math.sin(dig.spread));
        let cur = mtEnd.clone();
        const segTotal = dig.toeLen;
        for (let pIdx = 0; pIdx < dig.phalanxCount; pIdx++) {
          const t0 = pIdx / dig.phalanxCount;
          const segL = (segTotal / dig.phalanxCount) * (1.12 - t0 * 0.22);
          const nextY = THREE.MathUtils.lerp(dig.yMtp, 0.046, Math.min(1, (pIdx + 1) / dig.phalanxCount));
          const next = new THREE.Vector3(
            cur.x + fwd.x * segL,
            nextY,
            cur.z + fwd.z * segL,
          );
          const mid = cur.clone().lerp(next, 0.5);
          const pr = dig.r * (0.96 - t0 * 0.22);
          const phGeo = createLoftedGeometry(
            [
              { pos: cur, rx: pr * 1.18, ry: pr * 1.05 },
              { pos: mid, rx: pr * 0.78, ry: pr * 0.74 },
              { pos: next, rx: pr * 1.12, ry: pr * 0.96 },
            ],
            5,
            true,
            new THREE.Vector3(0, 1, 0),
          );
          const phMesh = new THREE.Mesh(phGeo, pesMat);
          registerMesh(pesId, phMesh);
          root.add(phMesh);
          cur = next;
        }

        // Curved, laterally compressed blade ungual kissing y = 0 cleanly
        const clawGeo = createClawUngualGeometry(
          cur,
          fwd,
          new THREE.Vector3(0, -1, 0),
          limbs.footLength * 0.2,
          dig.r * 1.65,
          dig.r * 0.9,
          0.26,
        );
        const clawMesh = new THREE.Mesh(clawGeo, pesMat);
        registerMesh(pesId, clawMesh);
        root.add(clawMesh);
      }

      // Vestigial hallux (digit I) perched on rear-medial metatarsus
      const halluxBase = ankle.clone().lerp(footPos, 0.68).add(new THREE.Vector3(-0.04, 0, -side * 0.068));
      const halluxMid = halluxBase.clone().add(new THREE.Vector3(-0.075, -0.055, -side * 0.025));
      const halluxGeo = createLoftedGeometry(
        [
          { pos: halluxBase, rx: limbs.fibulaRadius * 0.42, ry: limbs.fibulaRadius * 0.35 },
          { pos: halluxMid, rx: limbs.fibulaRadius * 0.34, ry: limbs.fibulaRadius * 0.3 },
        ],
        4,
        true,
        new THREE.Vector3(0, 1, 0),
      );
      const halluxMesh = new THREE.Mesh(halluxGeo, pesMat);
      registerMesh(pesId, halluxMesh);
      root.add(halluxMesh);
      const halluxClawGeo = createClawUngualGeometry(
        halluxMid,
        new THREE.Vector3(-0.92, -0.25, -side * 0.25),
        new THREE.Vector3(0, -1, 0),
        0.085,
        0.036,
        0.02,
        0.45,
      );
      const halluxClaw = new THREE.Mesh(halluxClawGeo, pesMat);
      registerMesh(pesId, halluxClaw);
      root.add(halluxClaw);
    } else {
      // Theropod elongated metatarsus + 3 splayed clawed toes
      const metaGeo = createLongBoneGeometry(ankle.distanceTo(footPos), limbs.tibiaRadius * 0.72, 1.35);
      const metaMesh = new THREE.Mesh(metaGeo, pesMat);
      orientAlongVector(metaMesh, ankle, footPos);
      registerMesh(pesId, metaMesh);
      root.add(metaMesh);

      const toeEndY = Math.min(0.04, Math.max(0.012, hipY * 0.025));
      for (const toeAngle of [-0.36, 0, 0.36]) {
        const isSickleToe =
          bodyPlan === 'theropod-dromaeosaur' && Math.sign(toeAngle) === -side;
        const toeLen = limbs.footLength * (toeAngle === 0 ? 0.68 : 0.56);
        const toeGeo = createLongBoneGeometry(toeLen, limbs.fibulaRadius * 0.55, 1.25);
        const toe = new THREE.Mesh(toeGeo, pesMat);
        const toeEnd = new THREE.Vector3(
          footPos.x + Math.cos(toeAngle) * toeLen * (isSickleToe ? 0.65 : 1),
          isSickleToe ? toeEndY + limbs.footLength * 0.32 : toeEndY,
          z + Math.sin(toeAngle) * toeLen,
        );
        orientAlongVector(toe, footPos, toeEnd);
        registerMesh(pesId, toe);
        root.add(toe);

        if (isSickleToe) {
          // Iconic raised curved dromaeosaur killing sickle claw (digit II)
          const sickleCurve = new THREE.CatmullRomCurve3([
            toeEnd.clone(),
            toeEnd.clone().add(new THREE.Vector3(limbs.footLength * 0.16, limbs.footLength * 0.2, 0)),
            toeEnd.clone().add(new THREE.Vector3(limbs.footLength * 0.34, limbs.footLength * 0.06, 0)),
            toeEnd.clone().add(new THREE.Vector3(limbs.footLength * 0.32, -limbs.footLength * 0.18, 0)),
          ]);
          const sickleGeo = createTaperedTubeGeometry(sickleCurve, 12, limbs.fibulaRadius * 0.55, 0.004, 7);
          const sickleMesh = new THREE.Mesh(sickleGeo, pesMat);
          registerMesh(pesId, sickleMesh);
          root.add(sickleMesh);
        } else {
          // Claw or blunt ungual
          const clawGeo =
            bodyPlan === 'hadrosaur-parasaurolophus'
              ? new THREE.CylinderGeometry(limbs.fibulaRadius * 0.55, limbs.fibulaRadius * 0.72, toeLen * 0.24, 6)
              : new THREE.ConeGeometry(limbs.fibulaRadius * 0.48, toeLen * 0.36, 6);
          clawGeo.rotateZ(-Math.PI / 2);
          const claw = new THREE.Mesh(clawGeo, pesMat);
          claw.position.copy(toeEnd).add(new THREE.Vector3(Math.cos(toeAngle) * toeLen * 0.14, 0, Math.sin(toeAngle) * toeLen * 0.14));
          claw.rotation.y = -toeAngle;
          registerMesh(pesId, claw);
          root.add(claw);
        }
      }
    }
  };

  buildHindlimb(1);
  buildHindlimb(-1);

  // 5. SHOULDER GIRDLE (Scapula & Coracoid) + FORELIMBS
  const shX = limbs.shoulderX;
  const shY = limbs.shoulderY;
  const shW = limbs.shoulderWidth;

  const scapGeo = isAllosaurusTrial
    ? null
    : createScapulaGeometry(
        limbs.scapulaLength,
        limbs.scapulaLength * 0.24,
        limbs.scapulaLength * 0.055,
      );
  for (const side of [1, -1] as const) {
    if (isAllosaurusTrial) {
      const scapCor = buildRealisticScapulocoracoid(limbs.scapulaLength, side, getMaterial('scapula'), (m) =>
        registerMesh('scapula', m),
      );
      // Slight lateral clear outside the thoracic rib belly
      scapCor.position.set(shX, shY, side * (shW + 0.025));
      root.add(scapCor);
      continue;
    }

    const scapMesh = new THREE.Mesh(scapGeo!, getMaterial('scapula'));
    scapMesh.position.set(shX, shY, side * shW);
    scapMesh.rotation.z = 0.72;
    registerMesh('scapula', scapMesh);
    root.add(scapMesh);

    const coracoidGeo = new THREE.SphereGeometry(limbs.scapulaLength * 0.18, 12, 10);
    coracoidGeo.scale(1.1, 0.9, 0.45);
    const coracoidMesh = new THREE.Mesh(coracoidGeo, getMaterial('scapula'));
    coracoidMesh.position.set(shX + limbs.scapulaLength * 0.08, shY - limbs.scapulaLength * 0.05, side * shW * 0.94);
    registerMesh('scapula', coracoidMesh);
    root.add(coracoidMesh);
  }

  const buildForelimb = (side: 1 | -1) => {
    const suffix = side === 1 ? 'right' : 'left';
    const z = side * shW;
    const glenoid = new THREE.Vector3(
      shX + Math.min(0.06, shY * 0.04),
      shY - Math.min(0.12, shY * 0.08),
      z,
    );

    if (isAquatic) {
      const flipperLen = limbs.humerusLength + limbs.forearmLength;
      const humerusId = `humerus-${suffix}`;
      const forearmId = `forearm-${suffix}`;
      const manusId = `manus-${suffix}`;
      const frontFlipper = buildFlipperMeshes(
        flipperLen,
        limbs.humerusRadius * 1.45,
        side,
        getMaterial(humerusId),
        (m) => registerMesh(humerusId, m),
        {
          propodialMat: getMaterial(humerusId),
          registerPropodial: (m) => registerMesh(humerusId, m),
          epipodialAMat: getMaterial(forearmId),
          registerEpipodialA: (m) => registerMesh(forearmId, m),
          epipodialBMat: getMaterial(forearmId),
          registerEpipodialB: (m) => registerMesh(forearmId, m),
          paddleMat: getMaterial(manusId),
          registerPaddle: (m) => registerMesh(manusId, m),
        },
      );
      frontFlipper.position.copy(glenoid);
      root.add(frontFlipper);
      return;
    }

    let elbow: THREE.Vector3;
    let wrist: THREE.Vector3;

    if (isPterosaur) {
      // Folded giant azhdarchid wing walking on the knuckle (vertical metacarpal IV) with swept-up wing finger!
      const pElbow = new THREE.Vector3(
        glenoid.x - limbs.humerusLength * 0.82,
        glenoid.y - limbs.humerusLength * 0.58,
        z * 1.28,
      );
      const pWrist = new THREE.Vector3(
        pElbow.x + limbs.forearmLength * 0.72,
        pElbow.y - limbs.forearmLength * 0.68,
        z * 1.18,
      );
      const knuckle = new THREE.Vector3(pWrist.x + 0.06, 0.05, pWrist.z);

      // Humerus
      const humGeo = createLongBoneGeometry(glenoid.distanceTo(pElbow), limbs.humerusRadius, 1.75);
      const humMesh = new THREE.Mesh(humGeo, getMaterial(`humerus-${suffix}`));
      orientAlongVector(humMesh, glenoid, pElbow);
      registerMesh(`humerus-${suffix}`, humMesh);
      root.add(humMesh);

      // Radius & Ulna
      const forearmId = `forearm-${suffix}`;
      const forearmMat = getMaterial(forearmId);
      const forearmLen = pElbow.distanceTo(pWrist);
      for (const offset of [-0.45, 0.45]) {
        const fGeo = createLongBoneGeometry(forearmLen, limbs.forearmRadius * 0.68, 1.4);
        const fMesh = new THREE.Mesh(fGeo, forearmMat);
        const s = pElbow.clone().add(new THREE.Vector3(0, offset * limbs.forearmRadius * 0.6, side * offset * limbs.forearmRadius * 0.35));
        const e = pWrist.clone().add(new THREE.Vector3(0, offset * limbs.forearmRadius * 0.6, side * offset * limbs.forearmRadius * 0.35));
        orientAlongVector(fMesh, s, e);
        registerMesh(forearmId, fMesh);
        root.add(fMesh);
      }

      // Wing metacarpal IV descending to ground knuckle + tiny walking digits + huge swept-up folded wing spar!
      const manusId = `manus-${suffix}`;
      const manusMat = getMaterial(manusId);
      const metaGeo = createLongBoneGeometry(pWrist.distanceTo(knuckle), limbs.forearmRadius * 0.85, 1.4);
      const metaMesh = new THREE.Mesh(metaGeo, manusMat);
      orientAlongVector(metaMesh, pWrist, knuckle);
      registerMesh(manusId, metaMesh);
      root.add(metaMesh);

      // Three small clawed terrestrial digits splaying forward from the ground knuckle
      for (const a of [-0.4, 0, 0.4]) {
        const digLen = 0.22;
        const digGeo = createLongBoneGeometry(digLen, limbs.forearmRadius * 0.32, 1.25);
        const dig = new THREE.Mesh(digGeo, manusMat);
        const tip = new THREE.Vector3(knuckle.x + Math.cos(a) * digLen, 0.025, knuckle.z + Math.sin(a) * digLen);
        orientAlongVector(dig, knuckle, tip);
        registerMesh(manusId, dig);
        root.add(dig);
      }

      // Giant folded wing finger (wing phalanges 1–4) rising high behind the shoulder!
      const wp1 = new THREE.Vector3(knuckle.x - 0.82, knuckle.y + 1.95, knuckle.z + side * 0.22);
      const wp2 = new THREE.Vector3(wp1.x - 0.68, wp1.y + 1.42, wp1.z + side * 0.16);
      const wp3 = new THREE.Vector3(wp2.x - 0.56, wp2.y + 0.92, wp2.z + side * 0.08);
      const wp4 = new THREE.Vector3(wp3.x - 0.48, wp3.y + 0.42, wp3.z - side * 0.05);
      const sparPoints = [knuckle, wp1, wp2, wp3, wp4];
      for (let i = 0; i < sparPoints.length - 1; i++) {
        const r = limbs.forearmRadius * (0.72 - i * 0.13);
        const segGeo = createLongBoneGeometry(sparPoints[i].distanceTo(sparPoints[i + 1]), r, 1.3);
        const seg = new THREE.Mesh(segGeo, manusMat);
        orientAlongVector(seg, sparPoints[i], sparPoints[i + 1]);
        registerMesh(manusId, seg);
        root.add(seg);
      }
      return;
    }

    if (isQuadruped) {
      const strideScale = Math.max(0.06, limbs.shoulderY * 0.06);
      const stride = side === 1 ? -strideScale : strideScale;
      const elbowOut = isCeratopsian ? limbs.shoulderWidth * 0.16 : 0;
      elbow = new THREE.Vector3(
        glenoid.x - limbs.humerusLength * (isCeratopsian ? 0.3 : 0.18) + stride * 0.4,
        glenoid.y - limbs.humerusLength * (isCeratopsian ? 0.85 : 0.96),
        z + side * elbowOut,
      );
      wrist = new THREE.Vector3(
        glenoid.x + stride + (isCeratopsian ? limbs.forearmLength * 0.18 : 0.06),
        Math.max(0.08, limbs.handLength * 0.36),
        z + side * elbowOut * 0.45,
      );
    } else {
      // Theropod poised grasping arms
      elbow = new THREE.Vector3(
        glenoid.x - limbs.humerusLength * 0.28,
        glenoid.y - limbs.humerusLength * 0.92,
        z * 0.92,
      );
      wrist = new THREE.Vector3(
        elbow.x + limbs.forearmLength * 0.84,
        elbow.y - limbs.forearmLength * 0.48,
        z * 0.82,
      );
    }

    // Humerus
    if (isAllosaurusTrial) {
      const humGeo = createRealisticHumerusGeometry(glenoid, elbow, limbs.humerusRadius, side);
      const humMesh = new THREE.Mesh(humGeo, getMaterial(`humerus-${suffix}`));
      registerMesh(`humerus-${suffix}`, humMesh);
      root.add(humMesh);
    } else {
      const humGeo = createLongBoneGeometry(glenoid.distanceTo(elbow), limbs.humerusRadius, 1.65);
      const humMesh = new THREE.Mesh(humGeo, getMaterial(`humerus-${suffix}`));
      orientAlongVector(humMesh, glenoid, elbow);
      registerMesh(`humerus-${suffix}`, humMesh);
      root.add(humMesh);
    }

    // Radius & Ulna (paired forearm)
    const forearmId = `forearm-${suffix}`;
    const forearmMat = getMaterial(forearmId);
    const forearmLen = elbow.distanceTo(wrist);
    if (isAllosaurusTrial) {
      const uOffset = new THREE.Vector3(-limbs.forearmRadius * 0.55, 0, side * limbs.forearmRadius * 0.45);
      const rOffset = new THREE.Vector3(limbs.forearmRadius * 0.55, 0, -side * limbs.forearmRadius * 0.35);
      const ulnaGeo = createRealisticUlnaGeometry(
        elbow.clone().add(uOffset),
        wrist.clone().add(uOffset),
        limbs.forearmRadius * 0.78,
      );
      const ulnaMesh = new THREE.Mesh(ulnaGeo, forearmMat);
      registerMesh(forearmId, ulnaMesh);
      root.add(ulnaMesh);

      const radStart = elbow.clone().add(rOffset);
      const radEnd = wrist.clone().add(rOffset);
      const radGeo = createLoftedGeometry(
        [
          { pos: radStart, rx: limbs.forearmRadius * 0.78, ry: limbs.forearmRadius * 0.68 },
          { pos: radStart.clone().lerp(radEnd, 0.5), rx: limbs.forearmRadius * 0.52, ry: limbs.forearmRadius * 0.48 },
          { pos: radEnd, rx: limbs.forearmRadius * 0.72, ry: limbs.forearmRadius * 0.62 },
        ],
        5,
        true,
        new THREE.Vector3(1, 0, 0),
      );
      const radMesh = new THREE.Mesh(radGeo, forearmMat);
      registerMesh(forearmId, radMesh);
      root.add(radMesh);
    } else {
      for (const offset of [-0.45, 0.45]) {
        const fGeo = createLongBoneGeometry(forearmLen, limbs.forearmRadius * 0.72, 1.4);
        const fMesh = new THREE.Mesh(fGeo, forearmMat);
        const s = elbow.clone().add(new THREE.Vector3(offset * limbs.forearmRadius, 0, side * offset * limbs.forearmRadius * 0.4));
        const e = wrist.clone().add(new THREE.Vector3(offset * limbs.forearmRadius, 0, side * offset * limbs.forearmRadius * 0.4));
        orientAlongVector(fMesh, s, e);
        registerMesh(forearmId, fMesh);
        root.add(fMesh);
      }
    }

    // Manus (Hand / Columnar forefoot)
    const manusId = `manus-${suffix}`;
    const manusMat = getMaterial(manusId);
    if (isQuadruped) {
      const padH = Math.max(0.08, limbs.handLength * 0.36);
      const colGeo = new THREE.CylinderGeometry(limbs.forearmRadius * 1.25, limbs.forearmRadius * 1.5, padH, 12);
      const colMesh = new THREE.Mesh(colGeo, manusMat);
      colMesh.position.set(wrist.x, padH * 0.5, wrist.z);
      registerMesh(manusId, colMesh);
      root.add(colMesh);

      if (bodyPlan !== 'sauropod') {
        const toeLen = limbs.handLength * 0.42;
        const toeR = limbs.forearmRadius * 0.52;
        const toeClearY = (toeLen * 0.5) * Math.sin(0.16) + toeR * 1.25 * Math.cos(0.16);
        for (let t = -1; t <= 1; t++) {
          const toeGeo = createLongBoneGeometry(toeLen, toeR, 1.25);
          const toe = new THREE.Mesh(toeGeo, manusMat);
          toe.position.set(wrist.x + limbs.handLength * 0.2, Math.max(0.02, padH * 0.22, toeClearY), wrist.z + t * limbs.forearmRadius * 0.9);
          toe.rotation.z = Math.PI / 2 - 0.16;
          registerMesh(manusId, toe);
          root.add(toe);
        }
      }
    } else if (isAllosaurusTrial) {
      // Iconic 3-fingered Allosaurus grasping hand: 3 metacarpals + 2 phalanges + curved blade claws
      const handSpecs: Array<{
        zOff: number;
        dir: THREE.Vector3;
        mcLen: number;
        p1Len: number;
        p2Len: number;
        clawLen: number;
        r: number;
      }> = [
        // Digit I (inner thumb — stoutest, largest hooked grasping claw!)
        { zOff: -side * 0.022, dir: new THREE.Vector3(0.72, -0.56, -side * 0.34).normalize(), mcLen: limbs.handLength * 0.22, p1Len: limbs.handLength * 0.24, p2Len: 0, clawLen: limbs.handLength * 0.42, r: limbs.forearmRadius * 0.56 },
        // Digit II (middle — longest)
        { zOff: 0, dir: new THREE.Vector3(0.8, -0.54, -side * 0.06).normalize(), mcLen: limbs.handLength * 0.34, p1Len: limbs.handLength * 0.24, p2Len: limbs.handLength * 0.22, clawLen: limbs.handLength * 0.34, r: limbs.forearmRadius * 0.46 },
        // Digit III (outer — slenderest)
        { zOff: side * 0.022, dir: new THREE.Vector3(0.74, -0.62, side * 0.22).normalize(), mcLen: limbs.handLength * 0.28, p1Len: limbs.handLength * 0.18, p2Len: limbs.handLength * 0.16, clawLen: limbs.handLength * 0.26, r: limbs.forearmRadius * 0.36 },
      ];
      for (const h of handSpecs) {
        let cur = wrist.clone().add(new THREE.Vector3(0, 0, h.zOff));
        const segments = h.p2Len > 0 ? [h.mcLen, h.p1Len, h.p2Len] : [h.mcLen, h.p1Len];
        for (let si = 0; si < segments.length; si++) {
          const segL = segments[si];
          // Curl fingers slightly inward/downward for natural predatory poise
          const curl = new THREE.Vector3(h.dir.x - si * 0.14, h.dir.y - si * 0.22, h.dir.z - side * si * 0.1).normalize();
          const next = cur.clone().addScaledVector(curl, segL);
          const mid = cur.clone().lerp(next, 0.5);
          const sr = h.r * (1 - si * 0.14);
          const sGeo = createLoftedGeometry(
            [
              { pos: cur, rx: sr * 1.18, ry: sr * 1.0 },
              { pos: mid, rx: sr * 0.78, ry: sr * 0.72 },
              { pos: next, rx: sr * 1.1, ry: sr * 0.94 },
            ],
            5,
            true,
            new THREE.Vector3(0, 1, 0),
          );
          const sMesh = new THREE.Mesh(sGeo, manusMat);
          registerMesh(manusId, sMesh);
          root.add(sMesh);
          cur = next;
        }
        const clawGeo = createClawUngualGeometry(
          cur,
          new THREE.Vector3(0.55, -0.78, -side * 0.25),
          new THREE.Vector3(-0.7, -0.65, -side * 0.15),
          h.clawLen,
          h.r * 1.85,
          h.r * 0.88,
          0.72,
        );
        const clawMesh = new THREE.Mesh(clawGeo, manusMat);
        registerMesh(manusId, clawMesh);
        root.add(clawMesh);
      }
    } else {
      const digitCount = bodyPlan === 'theropod-tyrannosaur' ? 2 : 3;
      for (let d = 0; d < digitCount; d++) {
        const spread = (d - (digitCount - 1) / 2) * 0.28;
        const fingerLen = limbs.handLength * (d === 0 ? 0.95 : 0.78);
        const fGeo = createLongBoneGeometry(fingerLen, limbs.forearmRadius * 0.4, 1.25);
        const finger = new THREE.Mesh(fGeo, manusMat);
        const tip = new THREE.Vector3(
          wrist.x + Math.cos(spread) * fingerLen * 0.85,
          wrist.y - fingerLen * 0.55,
          wrist.z + Math.sin(spread) * fingerLen * 0.45,
        );
        orientAlongVector(finger, wrist, tip);
        registerMesh(manusId, finger);
        root.add(finger);

        if (bodyPlan === 'theropod-therizinosaur') {
          // Iconic gigantic curved scythe claws (up to ~0.7 m bony cores, ~1 m with keratin!)
          const scytheLen = fingerLen * (d === 0 ? 1.85 : d === 1 ? 1.55 : 1.25) * limbs.handClawScale;
          const zCurve = (d - 1) * 0.11 * side;
          const scytheCurve = new THREE.CatmullRomCurve3([
            tip.clone(),
            tip.clone().add(new THREE.Vector3(scytheLen * 0.36, -scytheLen * 0.18, zCurve)),
            tip.clone().add(new THREE.Vector3(scytheLen * 0.62, -scytheLen * 0.52, zCurve * 1.4)),
            tip.clone().add(new THREE.Vector3(scytheLen * 0.54, -scytheLen * 0.92, zCurve * 1.2)),
          ]);
          const scytheGeo = createTaperedTubeGeometry(scytheCurve, 16, limbs.forearmRadius * 0.46, 0.008, 8);
          const scytheMesh = new THREE.Mesh(scytheGeo, manusMat);
          registerMesh(manusId, scytheMesh);
          root.add(scytheMesh);
        } else if (bodyPlan === 'theropod-ornithomimosaur-deinocheirus') {
          // Deinocheirus: iconic ~25 cm stout curved claws on all three digits of its 2.4 m arms!
          const clawLen = fingerLen * (d === 0 ? 1.15 : 1.02) * limbs.handClawScale;
          const zCurve = (d - 1) * 0.06 * side;
          const dCurve = new THREE.CatmullRomCurve3([
            tip.clone(),
            tip.clone().add(new THREE.Vector3(clawLen * 0.42, -clawLen * 0.22, zCurve)),
            tip.clone().add(new THREE.Vector3(clawLen * 0.62, -clawLen * 0.68, zCurve * 1.15)),
          ]);
          const dGeo = createTaperedTubeGeometry(dCurve, 12, limbs.forearmRadius * 0.44, 0.008, 7);
          const dMesh = new THREE.Mesh(dGeo, manusMat);
          registerMesh(manusId, dMesh);
          root.add(dMesh);
        } else if (
          (bodyPlan === 'sauropodomorph-plateosaurus' || bodyPlan === 'theropod-megaraptor') &&
          d === 0
        ) {
          // Enlarged curved grasping thumb claw (pollex) — iconic on Plateosaurus & Megaraptor!
          const isMega = bodyPlan === 'theropod-megaraptor';
          const thumbLen = fingerLen * (isMega ? 1.55 : 0.95) * limbs.handClawScale;
          const thumbCurve = new THREE.CatmullRomCurve3([
            tip.clone(),
            tip.clone().add(new THREE.Vector3(thumbLen * 0.45, -thumbLen * 0.25, -side * thumbLen * (isMega ? 0.12 : 0.22))),
            tip.clone().add(new THREE.Vector3(thumbLen * 0.64, -thumbLen * (isMega ? 0.72 : 0.62), -side * thumbLen * (isMega ? 0.22 : 0.4))),
          ]);
          const thumbGeo = createTaperedTubeGeometry(thumbCurve, 12, limbs.forearmRadius * (isMega ? 0.62 : 0.48), 0.008, 7);
          const thumbMesh = new THREE.Mesh(thumbGeo, manusMat);
          registerMesh(manusId, thumbMesh);
          root.add(thumbMesh);
        } else if (bodyPlan === 'hadrosaur-parasaurolophus') {
          // Blunt hoof-like hadrosaur unguals
          const hoofGeo = new THREE.CylinderGeometry(limbs.forearmRadius * 0.36, limbs.forearmRadius * 0.5, fingerLen * 0.22, 6);
          const hoof = new THREE.Mesh(hoofGeo, manusMat);
          hoof.position.copy(tip).add(new THREE.Vector3(0.02, -fingerLen * 0.1, 0));
          hoof.rotation.z = -1.9;
          registerMesh(manusId, hoof);
          root.add(hoof);
        } else {
          const clawLen = fingerLen * 0.52 * limbs.handClawScale;
          const clawGeo = new THREE.ConeGeometry(limbs.forearmRadius * 0.38 * limbs.handClawScale, clawLen, 6);
          const claw = new THREE.Mesh(clawGeo, manusMat);
          claw.position.copy(tip).add(new THREE.Vector3(Math.min(0.04, clawLen * 0.25), -clawLen * 0.35, 0));
          claw.rotation.z = -2.2;
          registerMesh(manusId, claw);
          root.add(claw);
        }
      }
    }
  };

  buildForelimb(1);
  buildForelimb(-1);

  // 5b. STEGOSAUR DERMAL PLATES & THAGOMIZER TAIL SPIKES
  if (species.stegosaurArmor) {
    // Sample spine curves so every dermal plate seats flush against the actual vertebral ridge
    const spineSamples: Array<{ x: number; y: number; topOffset: number }> = [];
    const sampleCurve = (curve: THREE.CatmullRomCurve3, rStart: number, rEnd: number, spScale: number) => {
      const steps = 40;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const p = curve.getPointAt(t);
        const r = THREE.MathUtils.lerp(rStart, rEnd, t);
        spineSamples.push({ x: p.x, y: p.y, topOffset: r * spScale });
      }
    };
    sampleCurve(neckCurve, spine.neckRadiusStart, spine.neckRadiusEnd, 1.45);
    sampleCurve(dorsalCurve, spine.dorsalRadius, spine.dorsalRadius, 1.85);
    sampleCurve(sacralCurve, spine.sacralRadius, spine.sacralRadius, 1.7);
    sampleCurve(tailCurve, spine.tailRadiusStart, spine.tailRadiusEnd, 1.55);

    const findSpineTopY = (targetX: number, fallbackY: number): number => {
      let bestDist = Infinity;
      let bestY = fallbackY;
      for (const s of spineSamples) {
        const d = Math.abs(s.x - targetX);
        if (d < bestDist) {
          bestDist = d;
          bestY = s.y + s.topOffset;
        }
      }
      return bestY;
    };

    for (const plate of species.stegosaurArmor.plates) {
      const plateGeo = createStegosaurPlateGeometry(plate.height, plate.width, 0.045);
      const plateMesh = new THREE.Mesh(plateGeo, getMaterial(plate.boneId));
      const seatY = findSpineTopY(plate.pos[0], plate.pos[1]);
      plateMesh.position.set(plate.pos[0], seatY, plate.pos[2]);
      plateMesh.rotation.x = plate.side * 0.14;
      if (plate.tiltZ) plateMesh.rotation.z = plate.tiltZ;
      registerMesh(plate.boneId, plateMesh);
      root.add(plateMesh);
    }

    for (const spike of species.stegosaurArmor.spikes) {
      const start = new THREE.Vector3(...spike.base);
      const end = new THREE.Vector3(...spike.tip);
      const mid = start.clone().lerp(end, 0.52).add(new THREE.Vector3(0, 0.06, 0));
      const spikeCurve = new THREE.CatmullRomCurve3([start, mid, end]);
      const spikeGeo = createTaperedTubeGeometry(spikeCurve, 10, spike.radius, 0.008, 7);
      const spikeMesh = new THREE.Mesh(spikeGeo, getMaterial(spike.boneId));
      registerMesh(spike.boneId, spikeMesh);
      root.add(spikeMesh);
    }
  }

  // 5c. ANKYLOSAUR / NODOSAUR ARMOR (Osteoderms, Shoulder Spikes, Tail Club)
  if (species.ankylosaurArmor) {
    const armor = species.ankylosaurArmor;
    if (armor.hasOsteoderms) {
      const scuteMat = getMaterial(armor.scuteBoneId);
      const scuteGeo = createOsteodermScuteGeometry(armor.scuteScale);
      const rowSteps = 11;
      for (let i = 0; i < rowSteps; i++) {
        const t = (i + 0.5) / rowSteps;
        const p = dorsalCurve.getPointAt(t);
        const belly = Math.sin(0.2 + t * Math.PI * 0.78);
        const spanW = species.ribWidth * (0.34 + 0.52 * belly);
        const cols = armor.scuteRows;
        for (let c = 0; c < cols; c++) {
          const zNorm = cols === 1 ? 0 : (c / (cols - 1)) * 2 - 1;
          const scute = new THREE.Mesh(scuteGeo, scuteMat);
          const archDrop = zNorm * zNorm * 0.24 * species.ribDepth;
          scute.position.set(p.x, p.y + spine.dorsalRadius * 1.5 - archDrop, zNorm * spanW * 0.62);
          scute.rotation.x = zNorm * 0.55;
          registerMesh(armor.scuteBoneId, scute);
          root.add(scute);
        }
      }
    }

    if (armor.shoulderSpikes) {
      for (const sp of armor.shoulderSpikes) {
        const start = new THREE.Vector3(...sp.base);
        const end = new THREE.Vector3(...sp.tip);
        const mid = start.clone().lerp(end, 0.5).add(new THREE.Vector3(0.05, 0.04, 0));
        const spikeCurve = new THREE.CatmullRomCurve3([start, mid, end]);
        const spikeGeo = createTaperedTubeGeometry(spikeCurve, 10, sp.radius, 0.01, 7);
        const spikeMesh = new THREE.Mesh(spikeGeo, getMaterial(sp.boneId));
        registerMesh(sp.boneId, spikeMesh);
        root.add(spikeMesh);
      }
    }

    if (armor.tailClub) {
      const club = armor.tailClub;
      const clubGeo = new THREE.SphereGeometry(0.5, 14, 12);
      clubGeo.scale(club.size[0], club.size[1], club.size[2]);
      const clubMesh = new THREE.Mesh(clubGeo, getMaterial(club.boneId));
      clubMesh.position.set(...club.pos);
      registerMesh(club.boneId, clubMesh);
      root.add(clubMesh);
    }
  }

  // 5d. MOSASAUR HYPOCERCAL TAIL FLUKE (downturned distal tail fin)
  if (species.hasTailFluke) {
    const tip = tailCurve.getPointAt(0.96);
    const flukeShape = new THREE.Shape();
    flukeShape.moveTo(0.85, 0.08);
    flukeShape.quadraticCurveTo(0.15, 0.92, -0.55, 1.05);
    flukeShape.quadraticCurveTo(-0.22, 0.35, -0.1, 0);
    flukeShape.quadraticCurveTo(-0.25, -0.45, -0.65, -0.95);
    flukeShape.quadraticCurveTo(0.1, -0.78, 0.85, -0.1);
    flukeShape.closePath();

    const flukeGeo = new THREE.ExtrudeGeometry(flukeShape, {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    flukeGeo.translate(0, 0, -0.025);
    const flukeMesh = new THREE.Mesh(flukeGeo, getMaterial('caudals-distal'));
    flukeMesh.position.set(tip.x + 0.15, tip.y - 0.12, 0);
    registerMesh('caudals-distal', flukeMesh);
    root.add(flukeMesh);
  }

  // 6. SUBTLE MUSEUM MOUNT ARMATURE (non-selectable support stanchions)
  const mountMat = new THREE.MeshStandardMaterial({
    color: 0x3b4252,
    metalness: 0.75,
    roughness: 0.35,
  });
  const poleScale = Math.max(0.22, Math.min(1, hipY / 2.6));
  const stanchionDefs: Array<{ x: number; topY: number; supportBoneIds: string[] }> = [
    {
      x: hipX,
      topY: hipY - Math.min(0.05, hipY * 0.04),
      supportBoneIds: ['sacrum', 'ilium', 'pubis', 'ischium', 'dorsals-posterior', 'caudals-proximal'],
    },
    {
      x: shX - (isQuadruped ? 0.12 : Math.min(0.4, hipY * 0.18)),
      topY: shY + (isQuadruped ? 0.2 : Math.min(0.45, hipY * 0.18)),
      supportBoneIds: ['scapula', 'dorsals-anterior', 'ribs', 'cervicals'],
    },
  ];
  if (bodyPlan === 'sauropod') {
    stanchionDefs.push({
      x: spine.neckPoints[2][0],
      topY: spine.neckPoints[2][1] - 0.1,
      supportBoneIds: ['cervicals', 'cervicals-mid', 'skull'],
    });
    stanchionDefs.push({
      x: spine.tailPoints[2][0],
      topY: spine.tailPoints[2][1] - 0.1,
      supportBoneIds: ['caudals-proximal', 'caudals-distal'],
    });
  } else if (bodyPlan === 'plesiosaur-elasmosaur') {
    stanchionDefs.push({
      x: spine.neckPoints[2][0],
      topY: spine.neckPoints[2][1] - 0.08,
      supportBoneIds: ['cervicals', 'skull'],
    });
  }
  const stanchionMeshes: Array<{ pole: THREE.Mesh; base: THREE.Mesh; supportBoneIds: string[] }> = [];
  for (const def of stanchionDefs) {
    const safeTop = Math.max(0.18, def.topY);
    const poleGeo = new THREE.CylinderGeometry(0.028 * poleScale, 0.04 * poleScale, safeTop, 8);
    const pole = new THREE.Mesh(poleGeo, mountMat);
    pole.position.set(def.x, safeTop * 0.5, 0);
    pole.castShadow = true;
    root.add(pole);

    const baseGeo = new THREE.CylinderGeometry(0.22 * poleScale, 0.26 * poleScale, 0.04 * poleScale, 16);
    const base = new THREE.Mesh(baseGeo, mountMat);
    base.position.set(def.x, 0.02 * poleScale, 0);
    base.receiveShadow = true;
    root.add(base);
    stanchionMeshes.push({ pole, base, supportBoneIds: def.supportBoneIds });
  }

  // Optional mobile optimization (enabled on Allosaurus trial):
  // Merge all sub-meshes per boneId into a single draw call while keeping
  // picking, highlighting, view modes, and disposal identical.
  if (isAllosaurusTrial) {
    root.updateMatrixWorld(true);
    const disposedSourceGeos = new Set<THREE.BufferGeometry>();
    const mergedGeos: THREE.BufferGeometry[] = [];
    const groupsToPrune = new Set<THREE.Object3D>();

    for (const [boneId, meshes] of boneMeshes.entries()) {
      if (meshes.length <= 1) {
        if (meshes.length === 1) mergedGeos.push(meshes[0].geometry);
        continue;
      }
      const normalized: THREE.BufferGeometry[] = [];
      for (const m of meshes) {
        const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        g.applyMatrix4(m.matrixWorld);
        if (!g.attributes.normal) g.computeVertexNormals();
        // Strip unused UVs (solid bone materials) to keep buffers lean for mobile
        for (const attr of Object.keys(g.attributes)) {
          if (attr !== 'position' && attr !== 'normal') {
            g.deleteAttribute(attr);
          }
        }
        normalized.push(g);
        disposedSourceGeos.add(m.geometry);
        if (m.parent && m.parent !== root) groupsToPrune.add(m.parent);
        m.parent?.remove(m);
      }
      const merged = mergeGeometries(normalized, false);
      for (const ng of normalized) ng.dispose();
      if (!merged) continue;

      const status = species.bones[boneId]?.status ?? 'speculated';
      const mergedMesh = new THREE.Mesh(merged, getMaterial(boneId));
      mergedMesh.name = `bone-${boneId}`;
      mergedMesh.userData.boneId = boneId;
      mergedMesh.castShadow = status !== 'speculated';
      mergedMesh.receiveShadow = true;
      root.add(mergedMesh);

      boneMeshes.set(boneId, [mergedMesh]);
      mergedGeos.push(merged);
    }

    for (const g of disposedSourceGeos) g.dispose();
    // Clean up empty intermediate groups left behind after merging
    for (const grp of groupsToPrune) {
      if (grp.children.length === 0) grp.parent?.remove(grp);
    }
    // Remove nested empty groups (e.g. skullGroup/jawGroup inside headPivot)
    for (let pass = 0; pass < 2; pass++) {
      for (let i = root.children.length - 1; i >= 0; i--) {
        const child = root.children[i];
        if (child instanceof THREE.Group && child.children.length === 0) {
          root.remove(child);
        }
      }
    }

    geometries.length = 0;
    geometries.push(...mergedGeos);
  }

  // Compute bounding box & per-bone centroid for camera focusing
  const bounds = new THREE.Box3().setFromObject(root);
  const boneCenters = new Map<string, THREE.Vector3>();
  for (const [boneId, meshes] of boneMeshes.entries()) {
    const box = new THREE.Box3();
    for (const m of meshes) {
      box.expandByObject(m);
    }
    const center = new THREE.Vector3();
    box.getCenter(center);
    boneCenters.set(boneId, center);
  }

  const setViewMode = (mode: ViewMode) => {
    for (const [boneId, meshes] of boneMeshes.entries()) {
      const status = species.bones[boneId]?.status ?? 'speculated';
      const mat = boneMaterials.get(boneId);
      if (!mat) continue;

      if (status === 'speculated') {
        if (mode === 'found-only') {
          for (const m of meshes) m.visible = false;
        } else if (mode === 'ghost-speculated') {
          for (const m of meshes) m.visible = true;
          mat.opacity = 0.11;
          mat.needsUpdate = true;
        } else {
          for (const m of meshes) m.visible = true;
          mat.opacity = STATUS_STYLE.speculated.opacity;
          mat.needsUpdate = true;
        }
      } else {
        for (const m of meshes) m.visible = true;
        mat.opacity = 1;
        mat.needsUpdate = true;
      }
    }

    for (const st of stanchionMeshes) {
      const show =
        mode !== 'found-only' ||
        st.supportBoneIds.some((id) => {
          const rec = species.bones[id];
          return rec && rec.status !== 'speculated';
        });
      st.pole.visible = show;
      st.base.visible = show;
    }
  };

  const setHighlight = (hoveredBoneId: string | null, selectedBoneId: string | null) => {
    for (const [boneId, mat] of boneMaterials.entries()) {
      const status = species.bones[boneId]?.status ?? 'speculated';
      const baseCfg = STATUS_STYLE[status];
      const isSelected = boneId === selectedBoneId;
      const isHovered = boneId === hoveredBoneId;

      if (isSelected) {
        mat.emissive.setHex(status === 'speculated' ? 0x3b82f6 : 0xf59e0b);
        mat.emissiveIntensity = 0.55;
      } else if (isHovered) {
        mat.emissive.setHex(status === 'speculated' ? 0x60a5fa : 0xfbbf24);
        mat.emissiveIntensity = 0.35;
      } else {
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
      mat.color.setHex(baseCfg.color);
    }
  };

  const dispose = () => {
    for (const g of geometries) g.dispose();
    for (const m of boneMaterials.values()) m.dispose();
    mountMat.dispose();
    poleBaseDispose(root);
  };

  return {
    root,
    boneMeshes,
    boneMaterials,
    boneCenters,
    bounds,
    setViewMode,
    setHighlight,
    dispose,
  };
}

function poleBaseDispose(root: THREE.Group): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !obj.userData.boneId) {
      obj.geometry.dispose();
    }
  });
}
