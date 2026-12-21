import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BoneRecord, PreservationStatus, SpeciesSpec, ViewMode } from '../types/dino';
import {
  buildFlipperMeshes,
  buildOrnithischianPubisGroup,
  buildQuadrupedFootGroup,
  buildRealisticIliumGroup,
  buildRealisticIschiumGroup,
  buildRealisticPubisGroup,
  buildRealisticRibGroup,
  buildRealisticScapulocoracoid,
  buildRealisticVertebraMeshes,
  createClawUngualGeometry,
  createLoftedGeometry,
  createOsteodermScuteGeometry,
  createRealisticFemurGeometry,
  createRealisticFibulaGeometry,
  createRealisticHumerusGeometry,
  createRealisticTibiaGeometry,
  createRealisticUlnaGeometry,
  createStegosaurPlateGeometry,
  createTailClubGeometry,
  createTaperedTubeGeometry,
} from './boneGeometry';
import { buildRealisticSkullAndJaw } from './skullBuilder';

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
  const isCeratopsian =
    bodyPlan === 'ceratopsian-triceratops' ||
    bodyPlan === 'ceratopsian-diabloceratops' ||
    bodyPlan === 'ceratopsian-protoceratops';
  const isOrnithischian =
    isCeratopsian ||
    bodyPlan === 'stegosaur' ||
    isAnkylosaur ||
    bodyPlan === 'hadrosaur-parasaurolophus' ||
    bodyPlan === 'pachycephalosaur';
  const isQuadruped =
    bodyPlan === 'sauropod' ||
    isCeratopsian ||
    bodyPlan === 'stegosaur' ||
    isAnkylosaur;
  const isTheropod = bodyPlan.startsWith('theropod-');

  // 1. SPINAL COLUMN (Cervical, Dorsal, Sacral, Caudal)
  const buildSpineSegment = (
    points: [number, number, number][],
    count: number,
    radiusFn: (t: number, idx: number) => number,
    spineHeightFn: (t: number, idx: number) => number,
    chevronFn: (t: number, idx: number) => number,
    boneIdFn: (idx: number) => string,
    transverseFactor: number,
    region: 'cervical' | 'dorsal' | 'sacral' | 'caudal',
    onPlaced?: (idx: number, pos: THREE.Vector3, tangent: THREE.Vector3, radius: number) => void,
    lengthFactor = 0.88,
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

      const vert = buildRealisticVertebraMeshes(
        segLen * lengthFactor,
        radius,
        spineH,
        segLen * 0.58,
        chevH,
        radius * transverseFactor,
        mat,
        (mesh) => registerMesh(boneId, mesh),
        region,
      );
      vert.position.copy(pos);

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
    'cervical',
    species.hasTwinSpines
      ? (idx, pos, _tangent, radius) => {
          // Amargasaurus: iconic paired parallel tall curving neural spine prongs along the neck
          const tNorm = idx / Math.max(1, spine.neckCount - 1);
          const prongLen = 0.24 + Math.pow(1 - tNorm * 0.72, 1.1) * 0.48;
          const cervMat = getMaterial('cervicals');
          for (const side of [1, -1] as const) {
            const base = pos.clone().add(new THREE.Vector3(0, radius * 0.7, side * radius * 0.35));
            const mid = base.clone().add(new THREE.Vector3(-prongLen * 0.16, prongLen * 0.56, side * prongLen * 0.14));
            const tip = base.clone().add(new THREE.Vector3(-prongLen * 0.36, prongLen * 1.0, side * prongLen * 0.22));
            const prongCurve = new THREE.CatmullRomCurve3([base, mid, tip]);
            const prongGeo = createTaperedTubeGeometry(prongCurve, 8, radius * 0.26, 0.014, 5);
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
    'dorsal',
    (idx, pos, tangent, radius) => {
      // Paired double-headed flattened dorsal ribs
      const tNorm = idx / Math.max(1, spine.dorsalCount - 1);
      const bellyCurve = Math.sin(0.2 + tNorm * Math.PI * 0.75);
      const depth = species.ribDepth * (0.45 + 0.55 * bellyCurve);
      const width = species.ribWidth * (0.42 + 0.58 * bellyCurve);
      const ribMat = getMaterial('ribs');

      for (const side of [1, -1] as const) {
        const ribGroup = buildRealisticRibGroup(depth, width, side, radius * 0.16, ribMat, (m) =>
          registerMesh('ribs', m),
        );
        ribGroup.position.copy(pos).add(new THREE.Vector3(0, radius * 0.35, 0));
        ribGroup.rotation.z = -0.18 + tangent.y * 0.3;
        root.add(ribGroup);
      }

      // Smooth paired V-chevron gastralia (belly ribs)
      if (species.hasGastralia && idx >= 1 && idx <= spine.dorsalCount - 3) {
        const gastMat = getMaterial('gastralia');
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
      }

      // Twin dorsal neural spine prongs (Amargasaurus)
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
          const prongGeo = createTaperedTubeGeometry(prongCurve, 8, radius * 0.24, 0.014, 5);
          const prongMesh = new THREE.Mesh(prongGeo, spineMat);
          registerMesh(boneId, prongMesh);
          root.add(prongMesh);
        }
      }
    },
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
    'sacral',
  );

  // Tail (anterior -> posterior tip)
  const proximalTailCount = species.proximalTailCount ?? Math.round(spine.tailCount * 0.65);
  const tailCurve = buildSpineSegment(
    spine.tailPoints,
    spine.tailCount,
    (t) => THREE.MathUtils.lerp(spine.tailRadiusStart, spine.tailRadiusEnd, Math.pow(t, 0.78)),
    (_, i) => spine.tailSpineHeights[i] ?? 0.08,
    (_, i) => spine.tailChevronHeights[i] ?? 0,
    (i) => (i < proximalTailCount ? 'caudals-proximal' : 'caudals-distal'),
    2.2,
    'caudal',
  );

  // 2. HOLLOW-FRAME SKULL & BIFURCATED MANDIBLE
  const headPos = neckCurve.getPointAt(1);
  const headTangent = neckCurve.getTangentAt(1).normalize();
  const { skullGroup, jawGroup } = buildRealisticSkullAndJaw(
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

  // 3. PELVIC GIRDLE (Open-acetabulum Ilium, Pubis, Ischium)
  const hipX = limbs.hipX;
  const hipY = limbs.hipHeight;
  const hipW = limbs.hipWidth;

  const iliumScale = Math.max(0.22, hipY * (bodyPlan === 'sauropod' ? 0.48 : 0.44));
  const iliumVariant: 'theropod' | 'sauropod' | 'ornithischian' | 'aquatic' = isAquatic
    ? 'aquatic'
    : bodyPlan === 'sauropod'
      ? 'sauropod'
      : isOrnithischian
        ? 'ornithischian'
        : 'theropod';

  for (const side of [1, -1] as const) {
    const acetabulumZ = side * hipW * 0.74;
    const iliumGroup = buildRealisticIliumGroup(
      iliumScale,
      side,
      getMaterial('ilium'),
      (m) => registerMesh('ilium', m),
      iliumVariant,
    );
    iliumGroup.position.set(hipX, hipY, acetabulumZ);
    root.add(iliumGroup);

    const ischLen = iliumScale * 0.88;
    const ischStart = new THREE.Vector3(hipX - iliumScale * 0.2, hipY - iliumScale * 0.08, side * hipW * 0.7);
    const ischEnd = new THREE.Vector3(
      hipX - iliumScale * 0.72,
      hipY - ischLen * 0.66,
      side * hipW * 0.44,
    );
    root.add(
      buildRealisticIschiumGroup(ischStart, ischEnd, iliumScale, getMaterial('ischium'), (m) =>
        registerMesh('ischium', m),
      ),
    );

    if (isOrnithischian) {
      const pubStart = new THREE.Vector3(hipX + iliumScale * 0.14, hipY - iliumScale * 0.08, side * hipW * 0.72);
      root.add(
        buildOrnithischianPubisGroup(pubStart, ischEnd, iliumScale, getMaterial('pubis'), (m) =>
          registerMesh('pubis', m),
        ),
      );
    } else {
      const pubisLen = iliumScale * 0.94;
      const pubisStart = new THREE.Vector3(hipX + iliumScale * 0.22, hipY - iliumScale * 0.08, side * hipW * 0.72);
      const pubisEnd = new THREE.Vector3(
        hipX + iliumScale * (bodyPlan === 'sauropod' ? 0.34 : 0.44),
        hipY - pubisLen * 0.94,
        side * hipW * 0.48,
      );
      root.add(
        buildRealisticPubisGroup(
          pubisStart,
          pubisEnd,
          iliumScale,
          getMaterial('pubis'),
          (m) => registerMesh('pubis', m),
          isTheropod,
        ),
      );
    }
  }

  // 4. HINDLIMBS (Anatomical Walking Legs or Hydrofoil Flippers)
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
      const stride = side === 1 ? 0.14 : -0.14;
      knee = new THREE.Vector3(hipX + 0.12 + stride * 0.4, hipY - limbs.femurLength * 0.92, z);
      ankle = new THREE.Vector3(hipX + stride, Math.max(0.08, limbs.footLength * 0.16), z);
      footPos = new THREE.Vector3(ankle.x + limbs.footLength * 0.55, 0.03, z);
    } else if (isQuadruped) {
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

    // Femur with in-turned medial head seated directly into the open acetabulum
    const acetabulum = new THREE.Vector3(hipX, hipY, side * hipW * 0.74);
    const femurMesh = new THREE.Mesh(
      createRealisticFemurGeometry(acetabulum, knee, limbs.femurRadius, side, isQuadruped),
      getMaterial(`femur-${suffix}`),
    );
    registerMesh(`femur-${suffix}`, femurMesh);
    root.add(femurMesh);

    // Tibia
    const tibiaMesh = new THREE.Mesh(
      createRealisticTibiaGeometry(knee, ankle, limbs.tibiaRadius, isQuadruped),
      getMaterial(`tibia-${suffix}`),
    );
    registerMesh(`tibia-${suffix}`, tibiaMesh);
    root.add(tibiaMesh);

    // Fibula
    const fibOffset = new THREE.Vector3(-limbs.tibiaRadius * 0.45, 0, side * limbs.tibiaRadius * 1.15);
    const fibMesh = new THREE.Mesh(
      createRealisticFibulaGeometry(knee.clone().add(fibOffset), ankle.clone().add(fibOffset), limbs.fibulaRadius),
      getMaterial(`fibula-${suffix}`),
    );
    registerMesh(`fibula-${suffix}`, fibMesh);
    root.add(fibMesh);

    // Pes
    const pesId = `pes-${suffix}`;
    const pesMat = getMaterial(pesId);
    if (isQuadruped) {
      root.add(
        buildQuadrupedFootGroup(
          new THREE.Vector3(footPos.x, Math.max(0.08, limbs.footLength * 0.34), z),
          limbs.tibiaRadius * 1.15,
          limbs.footLength,
          limbs.footToeSpread,
          bodyPlan === 'sauropod' ? 4 : 4,
          bodyPlan !== 'sauropod',
          pesMat,
          (m) => registerMesh(pesId, m),
        ),
      );
    } else {
      // Bridging astragalus/calcaneum ankle cap
      const ankleCapGeo = createLoftedGeometry(
        [
          { pos: ankle.clone().add(new THREE.Vector3(-0.01, 0.028, -limbs.tibiaRadius * 1.05)), rx: limbs.tibiaRadius * 0.72, ry: limbs.tibiaRadius * 0.68 },
          { pos: ankle.clone().add(new THREE.Vector3(0.015, -0.018, 0)), rx: limbs.tibiaRadius * 0.88, ry: limbs.tibiaRadius * 0.92 },
          { pos: ankle.clone().add(new THREE.Vector3(-0.01, 0.028, limbs.tibiaRadius * 1.05)), rx: limbs.tibiaRadius * 0.72, ry: limbs.tibiaRadius * 0.68 },
        ],
        5,
        true,
        new THREE.Vector3(1, 0, 0),
      );
      const ankleCap = new THREE.Mesh(ankleCapGeo, pesMat);
      registerMesh(pesId, ankleCap);
      root.add(ankleCap);

      // 3 appressed metatarsals + multi-phalangeal toes (2-3-4) + clade-specific claws
      const toeSpreadScale = Math.max(0.04, limbs.footToeSpread * 0.19);
      const mtBaseY = Math.max(0.036, Math.min(0.075, limbs.footLength * 0.11));
      const digits = [
        { zAnkle: -side * limbs.tibiaRadius * 0.36, zMtp: -side * toeSpreadScale, xMtp: -0.02, yMtp: mtBaseY * 0.94, spread: -side * 0.32, phalanxCount: 2, toeLen: limbs.footLength * 0.42, r: limbs.fibulaRadius * 0.64, isInner: true },
        { zAnkle: 0, zMtp: 0, xMtp: 0.032, yMtp: mtBaseY, spread: 0, phalanxCount: 3, toeLen: limbs.footLength * 0.56, r: limbs.fibulaRadius * 0.72, isInner: false },
        { zAnkle: side * limbs.tibiaRadius * 0.36, zMtp: side * toeSpreadScale * 1.05, xMtp: -0.022, yMtp: mtBaseY * 0.9, spread: side * 0.34, phalanxCount: 4, toeLen: limbs.footLength * 0.46, r: limbs.fibulaRadius * 0.58, isInner: false },
      ];

      for (const dig of digits) {
        const isSickleToe = bodyPlan === 'theropod-dromaeosaur' && dig.isInner;
        const mtStart = ankle.clone().add(new THREE.Vector3(0, -0.01, dig.zAnkle));
        const mtEnd = new THREE.Vector3(footPos.x + dig.xMtp, dig.yMtp, z + dig.zMtp);
        const mtMesh = new THREE.Mesh(
          createLoftedGeometry(
            [
              { pos: mtStart, rx: dig.r * 1.22, ry: dig.r * 0.92 },
              { pos: mtStart.clone().lerp(mtEnd, 0.5), rx: dig.r * 0.92, ry: dig.r * 0.76 },
              { pos: mtEnd, rx: dig.r * 1.28, ry: dig.r * 1.12 },
            ],
            5,
            true,
            new THREE.Vector3(1, 0, 0),
          ),
          pesMat,
        );
        registerMesh(pesId, mtMesh);
        root.add(mtMesh);

        const fwd = new THREE.Vector3(Math.cos(dig.spread), 0, Math.sin(dig.spread));
        let cur = mtEnd.clone();
        const clawH = dig.r * 1.55;
        const clawLen = limbs.footLength * 0.2;
        const clawDrop = 0.24;
        // Exact ground clearance so curved blade ungual kisses y = 0 without sinking below floor
        const targetEndY = Math.max(dig.r * 0.85, clawLen * clawDrop + clawH * 0.08);
        for (let pIdx = 0; pIdx < dig.phalanxCount; pIdx++) {
          const t0 = pIdx / dig.phalanxCount;
          const segL = (dig.toeLen / dig.phalanxCount) * (1.12 - t0 * 0.22) * (isSickleToe ? 0.72 : 1);
          const nextY = isSickleToe
            ? dig.yMtp + (pIdx + 1) * limbs.footLength * 0.11
            : THREE.MathUtils.lerp(dig.yMtp, targetEndY, Math.min(1, (pIdx + 1) / dig.phalanxCount));
          const next = new THREE.Vector3(cur.x + fwd.x * segL, nextY, cur.z + fwd.z * segL);
          const pr = dig.r * (0.96 - t0 * 0.22);
          const phMesh = new THREE.Mesh(
            createLoftedGeometry(
              [
                { pos: cur, rx: pr * 1.16, ry: pr * 1.02 },
                { pos: cur.clone().lerp(next, 0.5), rx: pr * 0.76, ry: pr * 0.72 },
                { pos: next, rx: pr * 1.1, ry: pr * 0.94 },
              ],
              4,
              true,
              new THREE.Vector3(0, 1, 0),
            ),
            pesMat,
          );
          registerMesh(pesId, phMesh);
          root.add(phMesh);
          cur = next;
        }

        if (isSickleToe) {
          // Iconic raised curved dromaeosaur killing sickle claw (digit II)
          const sickleCurve = new THREE.CatmullRomCurve3([
            cur.clone(),
            cur.clone().add(new THREE.Vector3(limbs.footLength * 0.16, limbs.footLength * 0.2, 0)),
            cur.clone().add(new THREE.Vector3(limbs.footLength * 0.34, limbs.footLength * 0.06, 0)),
            cur.clone().add(new THREE.Vector3(limbs.footLength * 0.32, -limbs.footLength * 0.18, 0)),
          ]);
          const sickleMesh = new THREE.Mesh(
            createTaperedTubeGeometry(sickleCurve, 10, limbs.fibulaRadius * 0.54, 0.005, 5),
            pesMat,
          );
          registerMesh(pesId, sickleMesh);
          root.add(sickleMesh);
        } else if (bodyPlan === 'hadrosaur-parasaurolophus') {
          // Blunt hoof-like sculpted hadrosaur ungual
          const hoofMesh = new THREE.Mesh(
            createLoftedGeometry(
              [
                { pos: cur.clone(), rx: dig.r * 0.95, ry: dig.r * 0.95 },
                { pos: cur.clone().addScaledVector(fwd, limbs.footLength * 0.12).add(new THREE.Vector3(0, -cur.y * 0.45, 0)), rx: dig.r * 0.65, ry: dig.r * 1.15 },
              ],
              5,
              true,
              new THREE.Vector3(0, 1, 0),
            ),
            pesMat,
          );
          registerMesh(pesId, hoofMesh);
          root.add(hoofMesh);
        } else {
          const clawMesh = new THREE.Mesh(
            createClawUngualGeometry(cur, fwd, new THREE.Vector3(0, -1, 0), clawLen, clawH, dig.r * 0.88, clawDrop),
            pesMat,
          );
          registerMesh(pesId, clawMesh);
          root.add(clawMesh);
        }
      }

      // Vestigial hallux (digit I) on theropods
      if (isTheropod) {
        const halluxBase = ankle.clone().lerp(footPos, 0.68).add(new THREE.Vector3(-0.04, 0, -side * toeSpreadScale * 0.95));
        const halluxMid = halluxBase.clone().add(new THREE.Vector3(-limbs.footLength * 0.11, -limbs.footLength * 0.08, -side * 0.02));
        const hMesh = new THREE.Mesh(
          createLoftedGeometry(
            [
              { pos: halluxBase, rx: limbs.fibulaRadius * 0.42, ry: limbs.fibulaRadius * 0.35 },
              { pos: halluxMid, rx: limbs.fibulaRadius * 0.34, ry: limbs.fibulaRadius * 0.3 },
            ],
            4,
            true,
            new THREE.Vector3(0, 1, 0),
          ),
          pesMat,
        );
        registerMesh(pesId, hMesh);
        root.add(hMesh);
        const hClaw = new THREE.Mesh(
          createClawUngualGeometry(
            halluxMid,
            new THREE.Vector3(-0.92, -0.25, -side * 0.25),
            new THREE.Vector3(0, -1, 0),
            limbs.footLength * 0.13,
            limbs.fibulaRadius * 0.82,
            limbs.fibulaRadius * 0.45,
            0.42,
          ),
          pesMat,
        );
        registerMesh(pesId, hClaw);
        root.add(hClaw);
      }
    }
  };

  buildHindlimb(1);
  buildHindlimb(-1);

  // 5. SHOULDER GIRDLE (Curved Ribcage-Hugging Scapulocoracoid) + FORELIMBS
  const shX = limbs.shoulderX;
  const shY = limbs.shoulderY;
  const shW = limbs.shoulderWidth;
  const scapOffsetZ = isQuadruped ? Math.max(shW + 0.025, species.ribWidth * 0.54) : shW + 0.025;
  // Sample actual dorsal spine height so scapula blades hug the ribcage BELOW the dorsal spines
  const dorsalAnchorY = Math.min(dorsalCurve.getPointAt(0.75).y, dorsalCurve.getPointAt(0.92).y);
  const maxScapRise = dorsalAnchorY + spine.dorsalRadius * 0.1 - shY;
  const bladeLen = Math.hypot(0.8 * limbs.scapulaLength, 0.86 * limbs.scapulaLength);
  const scapPitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(maxScapRise / bladeLen, -0.25, 0.88)), -0.08, 0.72);
  const isLongScap =
    bodyPlan === 'sauropod' ||
    bodyPlan === 'theropod-therizinosaur' ||
    bodyPlan === 'theropod-ornithomimosaur-deinocheirus' ||
    bodyPlan === 'theropod-oviraptorosaur';
  const bladeWidthScale = bodyPlan === 'sauropod' ? 0.64 : isLongScap ? 0.58 : 0.78;

  for (const side of [1, -1] as const) {
    const scapCor = buildRealisticScapulocoracoid(
      limbs.scapulaLength,
      side,
      getMaterial('scapula'),
      (m) => registerMesh('scapula', m),
      scapPitch,
      bladeWidthScale,
    );
    scapCor.position.set(shX, shY, side * scapOffsetZ);
    root.add(scapCor);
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

    if (isPterosaur) {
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

      const humMesh = new THREE.Mesh(
        createRealisticHumerusGeometry(glenoid, pElbow, limbs.humerusRadius, side),
        getMaterial(`humerus-${suffix}`),
      );
      registerMesh(`humerus-${suffix}`, humMesh);
      root.add(humMesh);

      const forearmId = `forearm-${suffix}`;
      const forearmMat = getMaterial(forearmId);
      const uOff = new THREE.Vector3(0, -limbs.forearmRadius * 0.4, -side * limbs.forearmRadius * 0.28);
      const rOff = new THREE.Vector3(0, limbs.forearmRadius * 0.4, side * limbs.forearmRadius * 0.28);
      registerMesh(forearmId, new THREE.Mesh(createRealisticUlnaGeometry(pElbow.clone().add(uOff), pWrist.clone().add(uOff), limbs.forearmRadius * 0.72), forearmMat));
      const uM = boneMeshes.get(forearmId)!.at(-1)!;
      root.add(uM);
      const rM = new THREE.Mesh(
        createLoftedGeometry(
          [
            { pos: pElbow.clone().add(rOff), rx: limbs.forearmRadius * 0.68, ry: limbs.forearmRadius * 0.6 },
            { pos: pElbow.clone().lerp(pWrist, 0.5).add(rOff), rx: limbs.forearmRadius * 0.48, ry: limbs.forearmRadius * 0.44 },
            { pos: pWrist.clone().add(rOff), rx: limbs.forearmRadius * 0.64, ry: limbs.forearmRadius * 0.55 },
          ],
          5,
          true,
          new THREE.Vector3(1, 0, 0),
        ),
        forearmMat,
      );
      registerMesh(forearmId, rM);
      root.add(rM);

      const manusId = `manus-${suffix}`;
      const manusMat = getMaterial(manusId);
      const metaMesh = new THREE.Mesh(
        createLoftedGeometry(
          [
            { pos: pWrist, rx: limbs.forearmRadius * 0.92, ry: limbs.forearmRadius * 0.8 },
            { pos: pWrist.clone().lerp(knuckle, 0.5), rx: limbs.forearmRadius * 0.68, ry: limbs.forearmRadius * 0.62 },
            { pos: knuckle, rx: limbs.forearmRadius * 0.88, ry: limbs.forearmRadius * 0.75 },
          ],
          5,
          true,
          new THREE.Vector3(1, 0, 0),
        ),
        manusMat,
      );
      registerMesh(manusId, metaMesh);
      root.add(metaMesh);

      for (const a of [-0.4, 0, 0.4]) {
        const digLen = 0.22;
        const tip = new THREE.Vector3(knuckle.x + Math.cos(a) * digLen, 0.045, knuckle.z + Math.sin(a) * digLen);
        const dig = new THREE.Mesh(
          createLoftedGeometry(
            [
              { pos: knuckle, rx: limbs.forearmRadius * 0.36, ry: limbs.forearmRadius * 0.3 },
              { pos: tip, rx: limbs.forearmRadius * 0.28, ry: limbs.forearmRadius * 0.24 },
            ],
            4,
            true,
            new THREE.Vector3(0, 1, 0),
          ),
          manusMat,
        );
        registerMesh(manusId, dig);
        root.add(dig);
        const claw = new THREE.Mesh(
          createClawUngualGeometry(tip, new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), new THREE.Vector3(0, -1, 0), 0.08, 0.036, 0.018, 0.35),
          manusMat,
        );
        registerMesh(manusId, claw);
        root.add(claw);
      }

      const wp1 = new THREE.Vector3(knuckle.x - 0.82, knuckle.y + 1.95, knuckle.z + side * 0.22);
      const wp2 = new THREE.Vector3(wp1.x - 0.68, wp1.y + 1.42, wp1.z + side * 0.16);
      const wp3 = new THREE.Vector3(wp2.x - 0.56, wp2.y + 0.92, wp2.z + side * 0.08);
      const wp4 = new THREE.Vector3(wp3.x - 0.48, wp3.y + 0.42, wp3.z - side * 0.05);
      const sparPts = [knuckle, wp1, wp2, wp3, wp4];
      for (let i = 0; i < sparPts.length - 1; i++) {
        const r = limbs.forearmRadius * (0.72 - i * 0.13);
        const seg = new THREE.Mesh(
          createLoftedGeometry(
            [
              { pos: sparPts[i], rx: r * 1.15, ry: r * 0.72 },
              { pos: sparPts[i].clone().lerp(sparPts[i + 1], 0.5), rx: r * 0.85, ry: r * 0.56 },
              { pos: sparPts[i + 1], rx: r * 0.96, ry: r * 0.62 },
            ],
            5,
            true,
            new THREE.Vector3(1, 0, 0),
          ),
          manusMat,
        );
        registerMesh(manusId, seg);
        root.add(seg);
      }
      return;
    }

    let elbow: THREE.Vector3;
    let wrist: THREE.Vector3;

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

    const humMesh = new THREE.Mesh(
      createRealisticHumerusGeometry(glenoid, elbow, limbs.humerusRadius, side),
      getMaterial(`humerus-${suffix}`),
    );
    registerMesh(`humerus-${suffix}`, humMesh);
    root.add(humMesh);

    const forearmId = `forearm-${suffix}`;
    const forearmMat = getMaterial(forearmId);
    const uOffset = new THREE.Vector3(-limbs.forearmRadius * 0.55, 0, side * limbs.forearmRadius * 0.45);
    const rOffset = new THREE.Vector3(limbs.forearmRadius * 0.55, 0, -side * limbs.forearmRadius * 0.35);
    const ulnaMesh = new THREE.Mesh(
      createRealisticUlnaGeometry(elbow.clone().add(uOffset), wrist.clone().add(uOffset), limbs.forearmRadius * 0.78),
      forearmMat,
    );
    registerMesh(forearmId, ulnaMesh);
    root.add(ulnaMesh);

    const radStart = elbow.clone().add(rOffset);
    const radEnd = wrist.clone().add(rOffset);
    const radMesh = new THREE.Mesh(
      createLoftedGeometry(
        [
          { pos: radStart, rx: limbs.forearmRadius * 0.78, ry: limbs.forearmRadius * 0.68 },
          { pos: radStart.clone().lerp(radEnd, 0.5), rx: limbs.forearmRadius * 0.52, ry: limbs.forearmRadius * 0.48 },
          { pos: radEnd, rx: limbs.forearmRadius * 0.72, ry: limbs.forearmRadius * 0.62 },
        ],
        5,
        true,
        new THREE.Vector3(1, 0, 0),
      ),
      forearmMat,
    );
    registerMesh(forearmId, radMesh);
    root.add(radMesh);

    // Manus
    const manusId = `manus-${suffix}`;
    const manusMat = getMaterial(manusId);
    if (isQuadruped) {
      root.add(
        buildQuadrupedFootGroup(
          wrist,
          limbs.forearmRadius * 1.18,
          limbs.handLength,
          limbs.forearmRadius * 2.5,
          4,
          bodyPlan !== 'sauropod',
          manusMat,
          (m) => registerMesh(manusId, m),
        ),
      );
    } else {
      const digitCount = bodyPlan === 'theropod-tyrannosaur' ? 2 : 3;
      const handSpecs = [
        { zOff: -side * 0.022, dir: new THREE.Vector3(0.72, -0.56, -side * 0.34).normalize(), mcLen: limbs.handLength * 0.24, p1Len: limbs.handLength * 0.26, p2Len: 0, clawLen: limbs.handLength * 0.42, r: limbs.forearmRadius * 0.56 },
        { zOff: 0, dir: new THREE.Vector3(0.8, -0.54, -side * 0.06).normalize(), mcLen: limbs.handLength * 0.34, p1Len: limbs.handLength * 0.24, p2Len: limbs.handLength * 0.22, clawLen: limbs.handLength * 0.34, r: limbs.forearmRadius * 0.46 },
        { zOff: side * 0.022, dir: new THREE.Vector3(0.74, -0.62, side * 0.22).normalize(), mcLen: limbs.handLength * 0.28, p1Len: limbs.handLength * 0.18, p2Len: limbs.handLength * 0.16, clawLen: limbs.handLength * 0.26, r: limbs.forearmRadius * 0.36 },
      ].slice(0, digitCount);

      for (let d = 0; d < handSpecs.length; d++) {
        const h = handSpecs[d];
        let cur = wrist.clone().add(new THREE.Vector3(0, 0, h.zOff));
        const segments = h.p2Len > 0 ? [h.mcLen, h.p1Len, h.p2Len] : [h.mcLen, h.p1Len];
        for (let si = 0; si < segments.length; si++) {
          const curl = new THREE.Vector3(h.dir.x - si * 0.14, h.dir.y - si * 0.22, h.dir.z - side * si * 0.1).normalize();
          const next = cur.clone().addScaledVector(curl, segments[si]);
          const sr = h.r * (1 - si * 0.14);
          const sMesh = new THREE.Mesh(
            createLoftedGeometry(
              [
                { pos: cur, rx: sr * 1.16, ry: sr * 0.98 },
                { pos: cur.clone().lerp(next, 0.5), rx: sr * 0.76, ry: sr * 0.7 },
                { pos: next, rx: sr * 1.08, ry: sr * 0.92 },
              ],
              4,
              true,
              new THREE.Vector3(0, 1, 0),
            ),
            manusMat,
          );
          registerMesh(manusId, sMesh);
          root.add(sMesh);
          cur = next;
        }

        if (bodyPlan === 'theropod-therizinosaur') {
          const scytheLen = limbs.handLength * (d === 0 ? 1.65 : d === 1 ? 1.4 : 1.15) * limbs.handClawScale;
          const zCurve = (d - 1) * 0.11 * side;
          const scytheCurve = new THREE.CatmullRomCurve3([
            cur.clone(),
            cur.clone().add(new THREE.Vector3(scytheLen * 0.36, -scytheLen * 0.18, zCurve)),
            cur.clone().add(new THREE.Vector3(scytheLen * 0.62, -scytheLen * 0.52, zCurve * 1.4)),
            cur.clone().add(new THREE.Vector3(scytheLen * 0.54, -scytheLen * 0.92, zCurve * 1.2)),
          ]);
          const sMesh = new THREE.Mesh(createTaperedTubeGeometry(scytheCurve, 12, limbs.forearmRadius * 0.45, 0.008, 6), manusMat);
          registerMesh(manusId, sMesh);
          root.add(sMesh);
        } else if (bodyPlan === 'theropod-ornithomimosaur-deinocheirus') {
          const clawLen = limbs.handLength * (d === 0 ? 0.92 : 0.82) * limbs.handClawScale;
          const zCurve = (d - 1) * 0.06 * side;
          const dCurve = new THREE.CatmullRomCurve3([
            cur.clone(),
            cur.clone().add(new THREE.Vector3(clawLen * 0.42, -clawLen * 0.22, zCurve)),
            cur.clone().add(new THREE.Vector3(clawLen * 0.62, -clawLen * 0.68, zCurve * 1.15)),
          ]);
          const dMesh = new THREE.Mesh(createTaperedTubeGeometry(dCurve, 10, limbs.forearmRadius * 0.42, 0.008, 5), manusMat);
          registerMesh(manusId, dMesh);
          root.add(dMesh);
        } else if ((bodyPlan === 'sauropodomorph-plateosaurus' || bodyPlan === 'theropod-megaraptor') && d === 0) {
          const isMega = bodyPlan === 'theropod-megaraptor';
          const thumbLen = limbs.handLength * (isMega ? 1.2 : 0.78) * limbs.handClawScale;
          const thumbCurve = new THREE.CatmullRomCurve3([
            cur.clone(),
            cur.clone().add(new THREE.Vector3(thumbLen * 0.45, -thumbLen * 0.25, -side * thumbLen * (isMega ? 0.12 : 0.22))),
            cur.clone().add(new THREE.Vector3(thumbLen * 0.64, -thumbLen * (isMega ? 0.72 : 0.62), -side * thumbLen * (isMega ? 0.22 : 0.4))),
          ]);
          const tMesh = new THREE.Mesh(createTaperedTubeGeometry(thumbCurve, 10, limbs.forearmRadius * (isMega ? 0.6 : 0.46), 0.008, 6), manusMat);
          registerMesh(manusId, tMesh);
          root.add(tMesh);
        } else if (bodyPlan === 'hadrosaur-parasaurolophus') {
          const hoofMesh = new THREE.Mesh(
            createLoftedGeometry(
              [
                { pos: cur.clone(), rx: h.r * 0.9, ry: h.r * 0.9 },
                { pos: cur.clone().add(new THREE.Vector3(0.03, -limbs.handLength * 0.12, 0)), rx: h.r * 0.6, ry: h.r * 1.1 },
              ],
              5,
              true,
              new THREE.Vector3(0, 1, 0),
            ),
            manusMat,
          );
          registerMesh(manusId, hoofMesh);
          root.add(hoofMesh);
        } else {
          const clawMesh = new THREE.Mesh(
            createClawUngualGeometry(
              cur,
              new THREE.Vector3(0.55, -0.78, -side * 0.25),
              new THREE.Vector3(-0.7, -0.65, -side * 0.15),
              h.clawLen * limbs.handClawScale,
              h.r * 1.8,
              h.r * 0.85,
              0.7,
            ),
            manusMat,
          );
          registerMesh(manusId, clawMesh);
          root.add(clawMesh);
        }
      }
    }
  };

  buildForelimb(1);
  buildForelimb(-1);

  // 5b. STEGOSAUR DERMAL PLATES & THAGOMIZER TAIL SPIKES
  if (species.stegosaurArmor) {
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
      plateMesh.position.set(plate.pos[0], findSpineTopY(plate.pos[0], plate.pos[1]), plate.pos[2]);
      plateMesh.rotation.x = plate.side * 0.14;
      if (plate.tiltZ) plateMesh.rotation.z = plate.tiltZ;
      registerMesh(plate.boneId, plateMesh);
      root.add(plateMesh);
    }

    for (const spike of species.stegosaurArmor.spikes) {
      const start = new THREE.Vector3(...spike.base);
      const end = new THREE.Vector3(...spike.tip);
      const mid = start.clone().lerp(end, 0.52).add(new THREE.Vector3(0, 0.06, 0));
      const spikeGeo = createTaperedTubeGeometry(new THREE.CatmullRomCurve3([start, mid, end]), 8, spike.radius, 0.008, 6);
      const spikeMesh = new THREE.Mesh(spikeGeo, getMaterial(spike.boneId));
      registerMesh(spike.boneId, spikeMesh);
      root.add(spikeMesh);
    }
  }

  // 5c. ANKYLOSAUR / NODOSAUR ARMOR (Keeled Osteoderms, Shoulder Spikes, Double-Lobed Tail Club)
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
        const spikeGeo = createTaperedTubeGeometry(new THREE.CatmullRomCurve3([start, mid, end]), 8, sp.radius, 0.01, 6);
        const spikeMesh = new THREE.Mesh(spikeGeo, getMaterial(sp.boneId));
        registerMesh(sp.boneId, spikeMesh);
        root.add(spikeMesh);
      }
    }

    if (armor.tailClub) {
      const club = armor.tailClub;
      const clubMesh = new THREE.Mesh(createTailClubGeometry(club.size), getMaterial(club.boneId));
      clubMesh.position.set(...club.pos);
      registerMesh(club.boneId, clubMesh);
      root.add(clubMesh);
    }
  }

  // 5d. MOSASAUR HYPOCERCAL TAIL FLUKE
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
      bevelSegments: 1,
      curveSegments: 6,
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

  // 7. PER-boneId GEOMETRY MERGE (mobile draw-call optimization for ALL 44 species!)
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
  for (const grp of groupsToPrune) {
    if (grp.children.length === 0) grp.parent?.remove(grp);
  }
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
