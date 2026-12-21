import * as THREE from 'three';
import type { BodyPlanType } from '../types/dino';

/**
 * Creates a sculpted long bone (femur, tibia, fibula, humerus, radius, ulna)
 * oriented along the Y-axis from -length/2 to +length/2, with flared condyles.
 */
export function createLongBoneGeometry(
  length: number,
  radius: number,
  flaredRatio = 1.65,
  bowOffset = 0,
): THREE.BufferGeometry {
  const half = length / 2;
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -half),
    new THREE.Vector2(radius * flaredRatio * 0.92, -half + length * 0.03),
    new THREE.Vector2(radius * flaredRatio, -half + length * 0.09),
    new THREE.Vector2(radius * 1.18, -half + length * 0.2),
    new THREE.Vector2(radius * 0.92, -half + length * 0.42),
    new THREE.Vector2(radius * 0.88, 0),
    new THREE.Vector2(radius * 0.95, half - length * 0.4),
    new THREE.Vector2(radius * 1.24, half - length * 0.18),
    new THREE.Vector2(radius * flaredRatio * 1.05, half - length * 0.08),
    new THREE.Vector2(radius * flaredRatio * 0.85, half - length * 0.025),
    new THREE.Vector2(0.01, half),
  ];

  const geom = new THREE.LatheGeometry(profile, 14);
  if (bowOffset !== 0) {
    const pos = geom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = (y + half) / length; // 0..1
      const bow = Math.sin(t * Math.PI) * bowOffset;
      pos.setX(i, pos.getX(i) + bow);
    }
    geom.computeVertexNormals();
  }
  return geom;
}

/**
 * Creates a single vertebra group (centrum + neural arch + neural spine + transverse processes)
 * aligned with local +X pointing forward along the spine tangent and +Y pointing dorsally.
 */
export function buildVertebraMeshes(
  centrumLength: number,
  centrumRadius: number,
  spineHeight: number,
  spineWidth: number,
  chevronHeight: number,
  transverseSpan: number,
  material: THREE.Material,
  registerMesh: (mesh: THREE.Mesh) => void,
): THREE.Group {
  const group = new THREE.Group();

  // Hourglass centrum oriented along X axis
  const halfLen = centrumLength * 0.5;
  const cProfile = [
    new THREE.Vector2(0.005, -halfLen),
    new THREE.Vector2(centrumRadius * 1.08, -halfLen * 0.88),
    new THREE.Vector2(centrumRadius * 0.78, 0),
    new THREE.Vector2(centrumRadius * 1.08, halfLen * 0.88),
    new THREE.Vector2(0.005, halfLen),
  ];
  const centrumGeo = new THREE.LatheGeometry(cProfile, 12);
  centrumGeo.rotateZ(-Math.PI / 2);
  const centrumMesh = new THREE.Mesh(centrumGeo, material);
  registerMesh(centrumMesh);
  group.add(centrumMesh);

  // Neural arch bridge
  const archGeo = new THREE.CylinderGeometry(
    centrumRadius * 0.62,
    centrumRadius * 0.82,
    centrumRadius * 0.9,
    8,
  );
  const archMesh = new THREE.Mesh(archGeo, material);
  archMesh.position.set(0, centrumRadius * 0.95, 0);
  registerMesh(archMesh);
  group.add(archMesh);

  // Neural spine (tall, slightly swept back)
  if (spineHeight > 0.01) {
    const spineThickness = Math.max(0.025, centrumRadius * 0.34);
    const spineShape = new THREE.Shape();
    const w = spineWidth;
    spineShape.moveTo(-w * 0.42, 0);
    spineShape.lineTo(w * 0.4, 0);
    spineShape.lineTo(w * 0.28, spineHeight * 0.92);
    spineShape.lineTo(w * 0.1, spineHeight);
    spineShape.lineTo(-w * 0.38, spineHeight * 0.97);
    spineShape.closePath();

    const spineGeo = new THREE.ExtrudeGeometry(spineShape, {
      depth: spineThickness,
      bevelEnabled: true,
      bevelThickness: spineThickness * 0.22,
      bevelSize: spineThickness * 0.18,
      bevelSegments: 2,
    });
    spineGeo.translate(0, 0, -spineThickness * 0.5);
    const spineMesh = new THREE.Mesh(spineGeo, material);
    spineMesh.position.set(-centrumLength * 0.08, centrumRadius * 1.0, 0);
    spineMesh.rotation.z = 0.12;
    registerMesh(spineMesh);
    group.add(spineMesh);
  }

  // Transverse processes (left & right wing struts)
  if (transverseSpan > 0.04) {
    const tpGeo = new THREE.BoxGeometry(
      centrumLength * 0.38,
      Math.max(0.025, centrumRadius * 0.34),
      transverseSpan,
    );
    const tpMesh = new THREE.Mesh(tpGeo, material);
    tpMesh.position.set(0, centrumRadius * 0.85, 0);
    registerMesh(tpMesh);
    group.add(tpMesh);
  }

  // Ventral chevron (haemal arch) on tail vertebrae
  if (chevronHeight > 0.015) {
    const chevGeo = new THREE.CylinderGeometry(
      Math.max(0.012, centrumRadius * 0.22),
      Math.max(0.008, centrumRadius * 0.12),
      chevronHeight,
      6,
    );
    const chevMesh = new THREE.Mesh(chevGeo, material);
    chevMesh.position.set(-centrumLength * 0.25, -centrumRadius * 0.8 - chevronHeight * 0.45, 0);
    chevMesh.rotation.z = -0.35;
    registerMesh(chevMesh);
    group.add(chevMesh);
  }

  return group;
}

/**
 * Creates a curved dorsal rib for one side (+1 = right, -1 = left).
 */
export function createRibGeometry(
  depth: number,
  width: number,
  side: 1 | -1,
  radius: number,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, side * width * 0.12),
    new THREE.Vector3(0.02, -depth * 0.12, side * width * 0.48),
    new THREE.Vector3(0.05, -depth * 0.48, side * width * 0.62),
    new THREE.Vector3(0.12, -depth * 0.84, side * width * 0.38),
    new THREE.Vector3(0.18, -depth * 0.98, side * width * 0.12),
  ]);
  return new THREE.TubeGeometry(curve, 14, radius, 8, false);
}

/**
 * Creates a sculpted pelvic ilium blade oriented along X (length) and Y (height).
 */
export function createIliumGeometry(scaleX: number, scaleY: number, thickness: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.55 * scaleX, 0.05 * scaleY);
  shape.quadraticCurveTo(-0.45 * scaleX, 0.55 * scaleY, 0.05 * scaleX, 0.58 * scaleY);
  shape.quadraticCurveTo(0.48 * scaleX, 0.56 * scaleY, 0.56 * scaleX, 0.12 * scaleY);
  shape.lineTo(0.32 * scaleX, -0.05 * scaleY);
  shape.quadraticCurveTo(0.18 * scaleX, -0.22 * scaleY, 0.02 * scaleX, -0.18 * scaleY);
  shape.quadraticCurveTo(-0.15 * scaleX, -0.24 * scaleY, -0.3 * scaleX, -0.06 * scaleY);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.3,
    bevelSize: thickness * 0.25,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -thickness * 0.5);
  return geo;
}

/**
 * Creates a sculpted scapula blade (slightly curved upward/backward).
 */
export function createScapulaGeometry(length: number, width: number, thickness: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width * 0.55, 0);
  shape.lineTo(width * 0.45, 0);
  shape.quadraticCurveTo(width * 0.38, length * 0.5, width * 0.58, length);
  shape.lineTo(-width * 0.32, length * 0.96);
  shape.quadraticCurveTo(-width * 0.42, length * 0.45, -width * 0.55, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.25,
    bevelSize: thickness * 0.2,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -thickness * 0.5);
  return geo;
}

/**
 * Builds an articulated cranium & mandible group tailored to the species body plan.
 */
export function buildSkullAndJaw(
  bodyPlan: BodyPlanType,
  scale: [number, number, number],
  skullMat: THREE.Material,
  jawMat: THREE.Material,
  registerSkull: (mesh: THREE.Mesh) => void,
  registerJaw: (mesh: THREE.Mesh) => void,
  sauropodStyle: 'titanosaur' | 'diplodocid' | 'brachiosaur' = 'titanosaur',
): { skullGroup: THREE.Group; jawGroup: THREE.Group } {
  const [sx, sy, sz] = scale;
  const skullGroup = new THREE.Group();
  const jawGroup = new THREE.Group();

  if (bodyPlan === 'sauropod') {
    const craniumShape = new THREE.Shape();
    if (sauropodStyle === 'brachiosaur') {
      // Giraffatitan: towering domed nasal arch rising dramatically above the eyes!
      craniumShape.moveTo(-0.42 * sx, -0.05 * sy);
      craniumShape.lineTo(-0.44 * sx, 0.36 * sy);
      craniumShape.quadraticCurveTo(-0.18 * sx, 0.78 * sy, 0.08 * sx, 0.68 * sy);
      craniumShape.quadraticCurveTo(0.24 * sx, 0.28 * sy, 0.52 * sx, 0.14 * sy);
      craniumShape.lineTo(0.5 * sx, -0.08 * sy);
      craniumShape.lineTo(0.08 * sx, -0.08 * sy);
      craniumShape.closePath();

      const orbit = new THREE.Path();
      orbit.absellipse(-0.18 * sx, 0.22 * sy, 0.1 * sx, 0.11 * sy, 0, Math.PI * 2, true, 0);
      craniumShape.holes.push(orbit);

      const naris = new THREE.Path();
      naris.absellipse(0.04 * sx, 0.42 * sy, 0.09 * sx, 0.13 * sy, 0, Math.PI * 2, true, 0);
      craniumShape.holes.push(naris);
    } else if (sauropodStyle === 'diplodocid') {
      // Diplodocus: long, sleek, low horse-like sloping skull with terminal peg teeth
      craniumShape.moveTo(-0.46 * sx, -0.04 * sy);
      craniumShape.lineTo(-0.46 * sx, 0.36 * sy);
      craniumShape.quadraticCurveTo(-0.22 * sx, 0.4 * sy, 0.06 * sx, 0.22 * sy);
      craniumShape.lineTo(0.54 * sx, 0.06 * sy);
      craniumShape.lineTo(0.52 * sx, -0.08 * sy);
      craniumShape.lineTo(-0.42 * sx, -0.08 * sy);
      craniumShape.closePath();

      const orbit = new THREE.Path();
      orbit.absellipse(-0.22 * sx, 0.19 * sy, 0.09 * sx, 0.095 * sy, 0, Math.PI * 2, true, 0);
      craniumShape.holes.push(orbit);

      const naris = new THREE.Path();
      naris.absellipse(-0.04 * sx, 0.26 * sy, 0.06 * sx, 0.05 * sy, 0, Math.PI * 2, true, 0);
      craniumShape.holes.push(naris);
    } else {
      // Titanosaur / Macronarian skull
      craniumShape.moveTo(-0.42 * sx, -0.05 * sy);
      craniumShape.lineTo(-0.45 * sx, 0.35 * sy);
      craniumShape.quadraticCurveTo(-0.18 * sx, 0.58 * sy, 0.1 * sx, 0.48 * sy);
      craniumShape.quadraticCurveTo(0.32 * sx, 0.28 * sy, 0.52 * sx, 0.14 * sy);
      craniumShape.lineTo(0.5 * sx, -0.08 * sy);
      craniumShape.lineTo(0.08 * sx, -0.08 * sy);
      craniumShape.closePath();

      const orbit = new THREE.Path();
      orbit.absellipse(-0.12 * sx, 0.22 * sy, 0.1 * sx, 0.11 * sy, 0, Math.PI * 2, true, 0);
      craniumShape.holes.push(orbit);

      const naris = new THREE.Path();
      naris.absellipse(0.14 * sx, 0.26 * sy, 0.08 * sx, 0.07 * sy, 0, Math.PI * 2, true, 0);
      craniumShape.holes.push(naris);
    }

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.62 * sz,
      bevelEnabled: true,
      bevelThickness: 0.06 * sz,
      bevelSize: 0.04 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.31 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    // Slender peg teeth along front snout
    const toothCount = sauropodStyle === 'diplodocid' ? 4 : 6;
    const toothStart = sauropodStyle === 'diplodocid' ? 0.36 : 0.22;
    for (let i = 0; i < toothCount; i++) {
      const t = i / Math.max(1, toothCount - 1);
      const toothGeo = new THREE.ConeGeometry(0.015 * sx, 0.075 * sy, 5);
      toothGeo.rotateX(Math.PI);
      for (const side of [-1, 1]) {
        const tooth = new THREE.Mesh(toothGeo, skullMat);
        tooth.position.set((toothStart + t * (0.49 - toothStart)) * sx, -0.1 * sy, side * 0.22 * sz);
        registerSkull(tooth);
        skullGroup.add(tooth);
      }
    }

    // Mandible
    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.4 * sx, -0.1 * sy);
    jawShape.lineTo(0.48 * sx, -0.11 * sy);
    jawShape.lineTo(0.45 * sx, -0.22 * sy);
    jawShape.lineTo(-0.36 * sx, -0.24 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.52 * sz,
      bevelEnabled: true,
      bevelThickness: 0.04 * sz,
      bevelSize: 0.03 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.26 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else if (bodyPlan === 'theropod-spinosaur') {
    // Spinosaurus: ultra-elongated gavial-like snout with terminal rosette & small nasal crest
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.48 * sx, -0.04 * sy);
    craniumShape.lineTo(-0.48 * sx, 0.44 * sy);
    craniumShape.lineTo(-0.14 * sx, 0.46 * sy);
    craniumShape.lineTo(0.02 * sx, 0.34 * sy);
    craniumShape.lineTo(0.42 * sx, 0.2 * sy);
    craniumShape.quadraticCurveTo(0.54 * sx, 0.22 * sy, 0.56 * sx, 0.08 * sy);
    craniumShape.lineTo(0.53 * sx, -0.08 * sy);
    craniumShape.quadraticCurveTo(0.42 * sx, -0.01 * sy, 0.32 * sx, -0.04 * sy);
    craniumShape.lineTo(-0.42 * sx, -0.06 * sy);
    craniumShape.closePath();

    const orbit = new THREE.Path();
    orbit.absellipse(-0.24 * sx, 0.25 * sy, 0.06 * sx, 0.1 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const antorbital = new THREE.Path();
    antorbital.absellipse(-0.04 * sx, 0.16 * sy, 0.09 * sx, 0.07 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(antorbital);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.44 * sz,
      bevelEnabled: true,
      bevelThickness: 0.05 * sz,
      bevelSize: 0.03 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.22 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    // Conical fish-catching teeth
    for (let i = 0; i < 11; i++) {
      const t = i / 10;
      const toothLen = (t > 0.78 ? 0.12 : 0.085) * sy;
      const toothGeo = new THREE.ConeGeometry(0.012 * sx, toothLen, 5);
      toothGeo.rotateX(Math.PI);
      for (const side of [-1, 1]) {
        const tooth = new THREE.Mesh(toothGeo, skullMat);
        tooth.position.set((-0.08 + t * 0.6) * sx, -0.08 * sy, side * 0.16 * sz);
        registerSkull(tooth);
        skullGroup.add(tooth);
      }
    }

    // Elongated mandible
    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.46 * sx, -0.1 * sy);
    jawShape.lineTo(0.53 * sx, -0.1 * sy);
    jawShape.lineTo(0.51 * sx, -0.22 * sy);
    jawShape.lineTo(-0.42 * sx, -0.25 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.36 * sz,
      bevelEnabled: true,
      bevelThickness: 0.04 * sz,
      bevelSize: 0.025 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.18 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else if (bodyPlan === 'ceratopsian-triceratops') {
    // Triceratops: hooked parrot beak, nasal horn, twin curved brow horns, massive solid frill
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.32 * sx, -0.08 * sy);
    craniumShape.lineTo(-0.32 * sx, 0.44 * sy);
    craniumShape.quadraticCurveTo(0.06 * sx, 0.46 * sy, 0.36 * sx, 0.24 * sy);
    craniumShape.quadraticCurveTo(0.56 * sx, 0.1 * sy, 0.56 * sx, -0.14 * sy);
    craniumShape.lineTo(0.45 * sx, -0.22 * sy);
    craniumShape.lineTo(0.32 * sx, -0.08 * sy);
    craniumShape.closePath();

    const orbit = new THREE.Path();
    orbit.absellipse(-0.08 * sx, 0.22 * sy, 0.065 * sx, 0.085 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const naris = new THREE.Path();
    naris.absellipse(0.24 * sx, 0.09 * sy, 0.09 * sx, 0.075 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(naris);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.62 * sz,
      bevelEnabled: true,
      bevelThickness: 0.06 * sz,
      bevelSize: 0.04 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.31 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    // Massive solid bony frill (parietosquamosal shield) flaring up & back
    const frillShape = new THREE.Shape();
    frillShape.moveTo(0, -0.26 * sy);
    frillShape.bezierCurveTo(
      -0.36 * sz,
      -0.1 * sy,
      -0.78 * sz,
      0.34 * sy,
      -0.66 * sz,
      0.78 * sy,
    );
    frillShape.quadraticCurveTo(0, 1.02 * sy, 0.66 * sz, 0.78 * sy);
    frillShape.bezierCurveTo(
      0.78 * sz,
      0.34 * sy,
      0.36 * sz,
      -0.1 * sy,
      0,
      -0.26 * sy,
    );

    const frillGeo = new THREE.ExtrudeGeometry(frillShape, {
      depth: 0.09 * sx,
      bevelEnabled: true,
      bevelThickness: 0.03 * sx,
      bevelSize: 0.03 * sy,
      bevelSegments: 2,
    });
    frillGeo.translate(0, 0, -0.045 * sx);
    // Rotate so shield faces forward/slightly up and spans left-right (Z axis)
    frillGeo.rotateY(Math.PI / 2);
    const frillMesh = new THREE.Mesh(frillGeo, skullMat);
    frillMesh.position.set(-0.22 * sx, 0.08 * sy, 0);
    frillMesh.rotation.z = 0.56;
    registerSkull(frillMesh);
    skullGroup.add(frillMesh);

    // Scalloped epoccipitals along the frill rim
    const rimCount = 11;
    for (let i = 0; i < rimCount; i++) {
      const a = -1.05 + (i / (rimCount - 1)) * 2.1;
      const rx = Math.sin(a) * 0.68 * sz;
      const ry = 0.25 * sy + Math.cos(a * 0.85) * 0.64 * sy;
      const bumpGeo = new THREE.ConeGeometry(0.055 * sx, 0.1 * sy, 5);
      const bump = new THREE.Mesh(bumpGeo, skullMat);
      bump.position.set(0, ry, rx);
      bump.rotation.x = a * 0.9;
      frillMesh.add(bump);
      registerSkull(bump);
    }

    // Twin long forward-curving brow horns (postorbital horns)
    for (const side of [1, -1] as const) {
      const hornCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.06 * sx, 0.36 * sy, side * 0.24 * sz),
        new THREE.Vector3(0.18 * sx, 0.54 * sy, side * 0.33 * sz),
        new THREE.Vector3(0.48 * sx, 0.56 * sy, side * 0.35 * sz),
        new THREE.Vector3(0.76 * sx, 0.63 * sy, side * 0.3 * sz),
      ]);
      const hornGeo = createTaperedTubeGeometry(hornCurve, 14, 0.072 * sx, 0.012 * sx, 8);
      const hornMesh = new THREE.Mesh(hornGeo, skullMat);
      registerSkull(hornMesh);
      skullGroup.add(hornMesh);
    }

    // Nasal horn
    const nasalCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.32 * sx, 0.22 * sy, 0),
      new THREE.Vector3(0.4 * sx, 0.34 * sy, 0),
      new THREE.Vector3(0.47 * sx, 0.43 * sy, 0),
    ]);
    const nasalGeo = createTaperedTubeGeometry(nasalCurve, 8, 0.055 * sx, 0.01 * sx, 7);
    const nasalMesh = new THREE.Mesh(nasalGeo, skullMat);
    registerSkull(nasalMesh);
    skullGroup.add(nasalMesh);

    // Lower jaw with upturned predentary beak
    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.3 * sx, -0.1 * sy);
    jawShape.lineTo(0.45 * sx, -0.14 * sy);
    jawShape.lineTo(0.48 * sx, -0.05 * sy);
    jawShape.lineTo(0.42 * sx, -0.26 * sy);
    jawShape.lineTo(-0.26 * sx, -0.28 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.48 * sz,
      bevelEnabled: true,
      bevelThickness: 0.04 * sz,
      bevelSize: 0.03 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.24 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else if (bodyPlan === 'ceratopsian-diabloceratops') {
    // Diabloceratops: basal centrosaurine with deep hooked beak, short nasal horn, small brow horns,
    // fenestrated frill, and iconic pair of long outward-sweeping "devil horn" parietal spikes!
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.32 * sx, -0.08 * sy);
    craniumShape.lineTo(-0.34 * sx, 0.46 * sy);
    craniumShape.quadraticCurveTo(0.06 * sx, 0.48 * sy, 0.36 * sx, 0.26 * sy);
    craniumShape.quadraticCurveTo(0.55 * sx, 0.1 * sy, 0.54 * sx, -0.15 * sy);
    craniumShape.lineTo(0.42 * sx, -0.22 * sy);
    craniumShape.lineTo(0.3 * sx, -0.08 * sy);
    craniumShape.closePath();

    const orbit = new THREE.Path();
    orbit.absellipse(-0.08 * sx, 0.24 * sy, 0.072 * sx, 0.092 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const naris = new THREE.Path();
    naris.absellipse(0.24 * sx, 0.1 * sy, 0.105 * sx, 0.085 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(naris);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.62 * sz,
      bevelEnabled: true,
      bevelThickness: 0.06 * sz,
      bevelSize: 0.038 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.31 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    // Tall curved fenestrated frill
    const frillShape = new THREE.Shape();
    frillShape.moveTo(0, -0.22 * sy);
    frillShape.bezierCurveTo(-0.38 * sz, -0.08 * sy, -0.82 * sz, 0.36 * sy, -0.68 * sz, 0.84 * sy);
    frillShape.quadraticCurveTo(0, 1.06 * sy, 0.68 * sz, 0.84 * sy);
    frillShape.bezierCurveTo(0.82 * sz, 0.36 * sy, 0.38 * sz, -0.08 * sy, 0, -0.22 * sy);

    for (const side of [-1, 1]) {
      const fenestra = new THREE.Path();
      fenestra.absellipse(side * 0.29 * sz, 0.44 * sy, 0.2 * sz, 0.26 * sy, 0, Math.PI * 2, true, 0);
      frillShape.holes.push(fenestra);
    }

    const frillGeo = new THREE.ExtrudeGeometry(frillShape, {
      depth: 0.082 * sx,
      bevelEnabled: true,
      bevelThickness: 0.026 * sx,
      bevelSize: 0.025 * sy,
      bevelSegments: 2,
    });
    frillGeo.translate(0, 0, -0.041 * sx);
    frillGeo.rotateY(Math.PI / 2);
    const frillMesh = new THREE.Mesh(frillGeo, skullMat);
    frillMesh.position.set(-0.22 * sx, 0.08 * sy, 0);
    frillMesh.rotation.z = 0.56;
    registerSkull(frillMesh);
    skullGroup.add(frillMesh);

    // Iconic paired long curved "devil horn" parietal spikes rising from the top corners of the frill
    for (const side of [1, -1] as const) {
      const devilCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.84 * sy, side * 0.42 * sz),
        new THREE.Vector3(-0.08 * sx, 1.18 * sy, side * 0.68 * sz),
        new THREE.Vector3(-0.18 * sx, 1.48 * sy, side * 0.92 * sz),
        new THREE.Vector3(-0.26 * sx, 1.66 * sy, side * 1.06 * sz),
      ]);
      const devilGeo = createTaperedTubeGeometry(devilCurve, 14, 0.068 * sx, 0.01 * sx, 8);
      const devilMesh = new THREE.Mesh(devilGeo, skullMat);
      frillMesh.add(devilMesh);
      registerSkull(devilMesh);
    }

    // Marginal epoccipital bumps along the sides of the frill
    for (const side of [1, -1] as const) {
      for (let i = 0; i < 4; i++) {
        const t = i / 3;
        const bumpGeo = new THREE.ConeGeometry(0.048 * sx, 0.13 * sy, 5);
        const bump = new THREE.Mesh(bumpGeo, skullMat);
        bump.position.set(0, (0.14 + t * 0.56) * sy, side * (0.64 + Math.sin(t * Math.PI) * 0.09) * sz);
        bump.rotation.x = side * (1.2 - t * 0.45);
        frillMesh.add(bump);
        registerSkull(bump);
      }
    }

    // Modest curved brow horns
    for (const side of [1, -1] as const) {
      const browCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.06 * sx, 0.38 * sy, side * 0.24 * sz),
        new THREE.Vector3(0.1 * sx, 0.5 * sy, side * 0.32 * sz),
        new THREE.Vector3(0.26 * sx, 0.56 * sy, side * 0.36 * sz),
      ]);
      const browGeo = createTaperedTubeGeometry(browCurve, 10, 0.052 * sx, 0.01 * sx, 7);
      const browMesh = new THREE.Mesh(browGeo, skullMat);
      registerSkull(browMesh);
      skullGroup.add(browMesh);
    }

    // Short blunt basal nasal horn
    const nasalCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.32 * sx, 0.24 * sy, 0),
      new THREE.Vector3(0.37 * sx, 0.32 * sy, 0),
      new THREE.Vector3(0.41 * sx, 0.37 * sy, 0),
    ]);
    const nasalGeo = createTaperedTubeGeometry(nasalCurve, 7, 0.046 * sx, 0.014 * sx, 7);
    const nasalMesh = new THREE.Mesh(nasalGeo, skullMat);
    registerSkull(nasalMesh);
    skullGroup.add(nasalMesh);

    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.3 * sx, -0.1 * sy);
    jawShape.lineTo(0.44 * sx, -0.14 * sy);
    jawShape.lineTo(0.47 * sx, -0.05 * sy);
    jawShape.lineTo(0.4 * sx, -0.26 * sy);
    jawShape.lineTo(-0.26 * sx, -0.28 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.48 * sz,
      bevelEnabled: true,
      bevelThickness: 0.04 * sz,
      bevelSize: 0.03 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.24 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else if (bodyPlan === 'theropod-ornithomimosaur-deinocheirus') {
    // Deinocheirus: iconic elongated spatulate toothless duck-bill skull with low rounded cranial dome
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.46 * sx, -0.04 * sy);
    craniumShape.lineTo(-0.46 * sx, 0.42 * sy);
    craniumShape.quadraticCurveTo(-0.22 * sx, 0.48 * sy, -0.02 * sx, 0.34 * sy);
    craniumShape.quadraticCurveTo(0.24 * sx, 0.16 * sy, 0.48 * sx, 0.14 * sy);
    // Flared spatulate "duck bill" tip
    craniumShape.quadraticCurveTo(0.58 * sx, 0.12 * sy, 0.56 * sx, -0.06 * sy);
    craniumShape.lineTo(0.44 * sx, -0.09 * sy);
    craniumShape.lineTo(-0.42 * sx, -0.07 * sy);
    craniumShape.closePath();

    const orbit = new THREE.Path();
    orbit.absellipse(-0.2 * sx, 0.24 * sy, 0.068 * sx, 0.095 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const antorbital = new THREE.Path();
    antorbital.absellipse(0.02 * sx, 0.17 * sy, 0.1 * sx, 0.075 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(antorbital);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.48 * sz,
      bevelEnabled: true,
      bevelThickness: 0.045 * sz,
      bevelSize: 0.026 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.24 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    // Broad flattened spatulate bill plate
    const billGeo = new THREE.CylinderGeometry(0.18 * sz, 0.24 * sz, 0.28 * sx, 10);
    billGeo.rotateZ(Math.PI / 2);
    billGeo.scale(1, 0.36, 1.38);
    const billMesh = new THREE.Mesh(billGeo, skullMat);
    billMesh.position.set(0.44 * sx, 0.01 * sy, 0);
    registerSkull(billMesh);
    skullGroup.add(billMesh);

    // Deep, toothless curved duck-bill mandible
    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.44 * sx, -0.08 * sy);
    jawShape.lineTo(0.54 * sx, -0.09 * sy);
    jawShape.quadraticCurveTo(0.56 * sx, -0.22 * sy, 0.42 * sx, -0.26 * sy);
    jawShape.quadraticCurveTo(0.02 * sx, -0.3 * sy, -0.4 * sx, -0.24 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.42 * sz,
      bevelEnabled: true,
      bevelThickness: 0.04 * sz,
      bevelSize: 0.024 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.21 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    jawMesh.rotation.z = -0.1;
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else if (bodyPlan === 'theropod-masiakasaurus') {
    // Masiakasaurus: slender low noasaurid skull with iconic downturned front dentary and forward "buck teeth"!
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.46 * sx, -0.04 * sy);
    craniumShape.lineTo(-0.46 * sx, 0.38 * sy);
    craniumShape.quadraticCurveTo(-0.1 * sx, 0.4 * sy, 0.24 * sx, 0.24 * sy);
    craniumShape.lineTo(0.54 * sx, 0.1 * sy);
    craniumShape.lineTo(0.5 * sx, -0.04 * sy);
    craniumShape.lineTo(-0.42 * sx, -0.06 * sy);
    craniumShape.closePath();

    const orbit = new THREE.Path();
    orbit.absellipse(-0.18 * sx, 0.2 * sy, 0.085 * sx, 0.095 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const antorbital = new THREE.Path();
    antorbital.absellipse(0.08 * sx, 0.14 * sy, 0.1 * sx, 0.072 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(antorbital);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.48 * sz,
      bevelEnabled: true,
      bevelThickness: 0.042 * sz,
      bevelSize: 0.025 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.24 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    // Upper teeth curving slightly outward at tip
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const toothLen = (t > 0.72 ? 0.115 : 0.078) * sy;
      const toothGeo = new THREE.ConeGeometry(0.013 * sx, toothLen, 5);
      toothGeo.rotateX(Math.PI);
      for (const side of [-1, 1]) {
        const tooth = new THREE.Mesh(toothGeo, skullMat);
        tooth.position.set((-0.02 + t * 0.52) * sx, -0.06 * sy, side * 0.17 * sz);
        tooth.rotation.z = t > 0.72 ? 0.42 : 0.05;
        registerSkull(tooth);
        skullGroup.add(tooth);
      }
    }

    // Downturned lower jaw with forward-projecting procumbent buck-teeth!
    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.42 * sx, -0.08 * sy);
    jawShape.lineTo(0.26 * sx, -0.1 * sy);
    jawShape.quadraticCurveTo(0.46 * sx, -0.18 * sy, 0.54 * sx, -0.3 * sy);
    jawShape.lineTo(0.48 * sx, -0.37 * sy);
    jawShape.quadraticCurveTo(0.24 * sx, -0.26 * sy, -0.38 * sx, -0.22 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.4 * sz,
      bevelEnabled: true,
      bevelThickness: 0.036 * sz,
      bevelSize: 0.022 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.2 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    jawMesh.rotation.z = -0.11;
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);

    // Signature procumbent front dentary teeth jutting almost horizontally forward!
    for (let i = 0; i < 4; i++) {
      const fToothGeo = new THREE.ConeGeometry(0.015 * sx, (0.14 - i * 0.015) * sy, 5);
      fToothGeo.rotateZ(-Math.PI / 2 + 0.25);
      for (const side of [-1, 1]) {
        const fTooth = new THREE.Mesh(fToothGeo, jawMat);
        fTooth.position.set((0.46 - i * 0.045) * sx, (-0.28 + i * 0.032) * sy, side * (0.08 + i * 0.028) * sz);
        jawMesh.add(fTooth);
        registerJaw(fTooth);
      }
    }
  } else if (bodyPlan === 'theropod-herrerasaur') {
    // Staurikosaurus: sleek, narrow, lightly built Early Triassic predator skull with long jaws
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.46 * sx, -0.05 * sy);
    craniumShape.lineTo(-0.46 * sx, 0.36 * sy);
    craniumShape.quadraticCurveTo(-0.08 * sx, 0.38 * sy, 0.26 * sx, 0.22 * sy);
    craniumShape.lineTo(0.52 * sx, 0.08 * sy);
    craniumShape.lineTo(0.49 * sx, -0.06 * sy);
    craniumShape.lineTo(-0.42 * sx, -0.07 * sy);
    craniumShape.closePath();

    const orbit = new THREE.Path();
    orbit.absellipse(-0.18 * sx, 0.18 * sy, 0.08 * sx, 0.1 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const antorbital = new THREE.Path();
    antorbital.absellipse(0.1 * sx, 0.12 * sy, 0.11 * sx, 0.075 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(antorbital);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.44 * sz,
      bevelEnabled: true,
      bevelThickness: 0.04 * sz,
      bevelSize: 0.022 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.22 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const toothGeo = new THREE.ConeGeometry(0.012 * sx, 0.075 * sy, 5);
      toothGeo.rotateX(Math.PI);
      for (const side of [-1, 1]) {
        const tooth = new THREE.Mesh(toothGeo, skullMat);
        tooth.position.set((-0.02 + t * 0.48) * sx, -0.08 * sy, side * 0.16 * sz);
        tooth.rotation.z = -0.14;
        registerSkull(tooth);
        skullGroup.add(tooth);
      }
    }

    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.44 * sx, -0.08 * sy);
    jawShape.lineTo(0.47 * sx, -0.1 * sy);
    jawShape.lineTo(0.43 * sx, -0.2 * sy);
    jawShape.lineTo(-0.4 * sx, -0.21 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.38 * sz,
      bevelEnabled: true,
      bevelThickness: 0.032 * sz,
      bevelSize: 0.02 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.19 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    jawMesh.rotation.z = -0.12;
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else if (bodyPlan === 'ceratopsian-protoceratops') {
    // Protoceratops: deep chunky parrot beak, small nasal bump, NO brow horns, large fenestrated frill
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.3 * sx, -0.08 * sy);
    craniumShape.lineTo(-0.32 * sx, 0.44 * sy);
    craniumShape.quadraticCurveTo(0.08 * sx, 0.48 * sy, 0.36 * sx, 0.32 * sy);
    craniumShape.quadraticCurveTo(0.56 * sx, 0.14 * sy, 0.54 * sx, -0.16 * sy);
    craniumShape.lineTo(0.42 * sx, -0.22 * sy);
    craniumShape.lineTo(0.28 * sx, -0.08 * sy);
    craniumShape.closePath();

    const orbit = new THREE.Path();
    orbit.absellipse(-0.08 * sx, 0.22 * sy, 0.1 * sx, 0.11 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const naris = new THREE.Path();
    naris.absellipse(0.28 * sx, 0.1 * sy, 0.065 * sx, 0.06 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(naris);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.68 * sz,
      bevelEnabled: true,
      bevelThickness: 0.06 * sz,
      bevelSize: 0.04 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.34 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    // Wide flaring upturned frill with twin open parietal fenestrae!
    const frillShape = new THREE.Shape();
    frillShape.moveTo(0, -0.2 * sy);
    frillShape.bezierCurveTo(
      -0.38 * sz,
      -0.06 * sy,
      -0.78 * sz,
      0.34 * sy,
      -0.62 * sz,
      0.78 * sy,
    );
    frillShape.quadraticCurveTo(0, 0.98 * sy, 0.62 * sz, 0.78 * sy);
    frillShape.bezierCurveTo(
      0.78 * sz,
      0.34 * sy,
      0.38 * sz,
      -0.06 * sy,
      0,
      -0.2 * sy,
    );

    // Left & right parietal fenestrae (big light-weight windows in the frill)
    for (const side of [-1, 1]) {
      const fenestra = new THREE.Path();
      fenestra.absellipse(side * 0.28 * sz, 0.42 * sy, 0.19 * sz, 0.24 * sy, 0, Math.PI * 2, true, 0);
      frillShape.holes.push(fenestra);
    }

    const frillGeo = new THREE.ExtrudeGeometry(frillShape, {
      depth: 0.075 * sx,
      bevelEnabled: true,
      bevelThickness: 0.025 * sx,
      bevelSize: 0.025 * sy,
      bevelSegments: 2,
    });
    frillGeo.translate(0, 0, -0.0375 * sx);
    frillGeo.rotateY(Math.PI / 2);
    const frillMesh = new THREE.Mesh(frillGeo, skullMat);
    frillMesh.position.set(-0.22 * sx, 0.06 * sy, 0);
    frillMesh.rotation.z = 0.62;
    registerSkull(frillMesh);
    skullGroup.add(frillMesh);

    // Lower jaw with deep curved chin
    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.28 * sx, -0.1 * sy);
    jawShape.lineTo(0.42 * sx, -0.14 * sy);
    jawShape.lineTo(0.45 * sx, -0.06 * sy);
    jawShape.lineTo(0.38 * sx, -0.27 * sy);
    jawShape.lineTo(-0.22 * sx, -0.28 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.54 * sz,
      bevelEnabled: true,
      bevelThickness: 0.04 * sz,
      bevelSize: 0.03 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.27 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else if (bodyPlan === 'stegosaur') {
    // Stegosaurus: famously tiny, narrow, low-slung herbivore skull with slender beak
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.46 * sx, -0.04 * sy);
    craniumShape.lineTo(-0.48 * sx, 0.36 * sy);
    craniumShape.quadraticCurveTo(-0.12 * sx, 0.42 * sy, 0.28 * sx, 0.2 * sy);
    craniumShape.lineTo(0.54 * sx, 0.06 * sy);
    craniumShape.lineTo(0.5 * sx, -0.1 * sy);
    craniumShape.lineTo(-0.42 * sx, -0.08 * sy);
    craniumShape.closePath();

    const orbit = new THREE.Path();
    orbit.absellipse(-0.22 * sx, 0.16 * sy, 0.09 * sx, 0.09 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const antorbital = new THREE.Path();
    antorbital.absellipse(0.06 * sx, 0.12 * sy, 0.09 * sx, 0.055 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(antorbital);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.46 * sz,
      bevelEnabled: true,
      bevelThickness: 0.045 * sz,
      bevelSize: 0.03 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.23 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.42 * sx, -0.1 * sy);
    jawShape.lineTo(0.48 * sx, -0.12 * sy);
    jawShape.lineTo(0.44 * sx, -0.22 * sy);
    jawShape.lineTo(-0.36 * sx, -0.24 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.4 * sz,
      bevelEnabled: true,
      bevelThickness: 0.035 * sz,
      bevelSize: 0.025 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.2 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else if (bodyPlan === 'theropod-cryolophosaurus') {
    // Cryolophosaurus: sleek Early Jurassic theropod skull with iconic transverse "Elvis" fan crest
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.46 * sx, -0.05 * sy);
    craniumShape.lineTo(-0.46 * sx, 0.36 * sy);
    craniumShape.lineTo(-0.08 * sx, 0.36 * sy);
    craniumShape.quadraticCurveTo(0.24 * sx, 0.28 * sy, 0.5 * sx, 0.12 * sy);
    craniumShape.lineTo(0.48 * sx, -0.07 * sy);
    craniumShape.lineTo(-0.42 * sx, -0.08 * sy);
    craniumShape.closePath();

    const orbit = new THREE.Path();
    orbit.absellipse(-0.18 * sx, 0.18 * sy, 0.075 * sx, 0.1 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const antorbital = new THREE.Path();
    antorbital.absellipse(0.08 * sx, 0.13 * sy, 0.11 * sx, 0.08 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(antorbital);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.54 * sz,
      bevelEnabled: true,
      bevelThickness: 0.05 * sz,
      bevelSize: 0.03 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.27 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    // Signature transverse forward-curling fan crest ("Elvisaurus" pompadour!)
    const crestShape = new THREE.Shape();
    crestShape.moveTo(-0.34 * sz, 0);
    crestShape.quadraticCurveTo(-0.44 * sz, 0.24 * sy, -0.24 * sz, 0.34 * sy);
    crestShape.quadraticCurveTo(0, 0.42 * sy, 0.24 * sz, 0.34 * sy);
    crestShape.quadraticCurveTo(0.44 * sz, 0.24 * sy, 0.34 * sz, 0);
    crestShape.closePath();

    const crestGeo = new THREE.ExtrudeGeometry(crestShape, {
      depth: 0.08 * sx,
      bevelEnabled: true,
      bevelThickness: 0.025 * sx,
      bevelSize: 0.02 * sy,
      bevelSegments: 2,
    });
    crestGeo.translate(0, 0, -0.04 * sx);
    crestGeo.rotateY(Math.PI / 2);
    const crestMesh = new THREE.Mesh(crestGeo, skullMat);
    crestMesh.position.set(-0.14 * sx, 0.34 * sy, 0);
    crestMesh.rotation.z = -0.35; // curls forward above the eyes!
    registerSkull(crestMesh);
    skullGroup.add(crestMesh);

    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const toothGeo = new THREE.ConeGeometry(0.015 * sx, 0.095 * sy, 5);
      toothGeo.rotateX(Math.PI);
      for (const side of [-1, 1]) {
        const tooth = new THREE.Mesh(toothGeo, skullMat);
        tooth.position.set((-0.02 + t * 0.46) * sx, -0.09 * sy, side * 0.19 * sz);
        registerSkull(tooth);
        skullGroup.add(tooth);
      }
    }

    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.44 * sx, -0.09 * sy);
    jawShape.lineTo(0.46 * sx, -0.1 * sy);
    jawShape.lineTo(0.42 * sx, -0.22 * sy);
    jawShape.lineTo(-0.4 * sx, -0.23 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.46 * sz,
      bevelEnabled: true,
      bevelThickness: 0.04 * sz,
      bevelSize: 0.025 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.23 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    jawMesh.rotation.z = -0.12;
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else if (bodyPlan === 'theropod-monolophosaurus') {
    // Monolophosaurus: iconic single tall midline crest running from snout to between the eyes!
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.46 * sx, -0.05 * sy);
    craniumShape.lineTo(-0.46 * sx, 0.36 * sy);
    // Tall single midline crest!
    craniumShape.lineTo(-0.14 * sx, 0.56 * sy);
    craniumShape.quadraticCurveTo(0.18 * sx, 0.58 * sy, 0.42 * sx, 0.3 * sy);
    craniumShape.lineTo(0.51 * sx, 0.1 * sy);
    craniumShape.lineTo(0.49 * sx, -0.07 * sy);
    craniumShape.lineTo(-0.42 * sx, -0.08 * sy);
    craniumShape.closePath();

    const orbit = new THREE.Path();
    orbit.absellipse(-0.18 * sx, 0.18 * sy, 0.07 * sx, 0.095 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const antorbital = new THREE.Path();
    antorbital.absellipse(0.08 * sx, 0.14 * sy, 0.12 * sx, 0.09 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(antorbital);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.48 * sz,
      bevelEnabled: true,
      bevelThickness: 0.05 * sz,
      bevelSize: 0.03 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.24 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    // Narrow crest ridge cap on top
    const ridgeGeo = new THREE.BoxGeometry(0.54 * sx, 0.18 * sy, 0.12 * sz);
    const ridge = new THREE.Mesh(ridgeGeo, skullMat);
    ridge.position.set(0.12 * sx, 0.46 * sy, 0);
    ridge.rotation.z = -0.18;
    registerSkull(ridge);
    skullGroup.add(ridge);

    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const toothGeo = new THREE.ConeGeometry(0.015 * sx, 0.09 * sy, 5);
      toothGeo.rotateX(Math.PI);
      for (const side of [-1, 1]) {
        const tooth = new THREE.Mesh(toothGeo, skullMat);
        tooth.position.set((-0.02 + t * 0.46) * sx, -0.09 * sy, side * 0.18 * sz);
        registerSkull(tooth);
        skullGroup.add(tooth);
      }
    }

    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.44 * sx, -0.09 * sy);
    jawShape.lineTo(0.46 * sx, -0.1 * sy);
    jawShape.lineTo(0.42 * sx, -0.22 * sy);
    jawShape.lineTo(-0.4 * sx, -0.24 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.42 * sz,
      bevelEnabled: true,
      bevelThickness: 0.038 * sz,
      bevelSize: 0.025 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.21 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    jawMesh.rotation.z = -0.1;
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else if (bodyPlan === 'pliosaur' || bodyPlan === 'mosasaur') {
    // Giant marine predator jaws: broad crocodile-like (Liopleurodon) or sleek monitor-like (Mosasaurus)
    const isPliosaur = bodyPlan === 'pliosaur';
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.48 * sx, -0.04 * sy);
    craniumShape.lineTo(-0.48 * sx, (isPliosaur ? 0.36 : 0.3) * sy);
    craniumShape.quadraticCurveTo(-0.1 * sx, (isPliosaur ? 0.34 : 0.28) * sy, 0.28 * sx, 0.14 * sy);
    craniumShape.lineTo(0.54 * sx, 0.06 * sy);
    craniumShape.lineTo(0.52 * sx, -0.07 * sy);
    craniumShape.lineTo(-0.44 * sx, -0.07 * sy);
    craniumShape.closePath();

    const orbit = new THREE.Path();
    orbit.absellipse(-0.12 * sx, 0.14 * sy, 0.08 * sx, 0.08 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const temporal = new THREE.Path();
    temporal.absellipse(-0.34 * sx, 0.16 * sy, 0.095 * sx, 0.11 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(temporal);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: (isPliosaur ? 0.72 : 0.56) * sz,
      bevelEnabled: true,
      bevelThickness: 0.055 * sz,
      bevelSize: 0.03 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -(isPliosaur ? 0.36 : 0.28) * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    // Big interlocking conical marine teeth!
    const tCount = isPliosaur ? 10 : 12;
    for (let i = 0; i < tCount; i++) {
      const t = i / (tCount - 1);
      const len = (t > 0.75 ? 0.16 : 0.11) * sy;
      const toothGeo = new THREE.ConeGeometry(0.016 * sx, len, 6);
      toothGeo.rotateX(Math.PI);
      for (const side of [-1, 1]) {
        const tooth = new THREE.Mesh(toothGeo, skullMat);
        tooth.position.set((-0.14 + t * 0.65) * sx, -0.09 * sy, side * (isPliosaur ? 0.28 : 0.21) * sz);
        registerSkull(tooth);
        skullGroup.add(tooth);
      }
    }

    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.46 * sx, -0.08 * sy);
    jawShape.lineTo(0.51 * sx, -0.1 * sy);
    jawShape.lineTo(0.49 * sx, -0.22 * sy);
    jawShape.lineTo(-0.42 * sx, -0.24 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: (isPliosaur ? 0.64 : 0.48) * sz,
      bevelEnabled: true,
      bevelThickness: 0.04 * sz,
      bevelSize: 0.025 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -(isPliosaur ? 0.32 : 0.24) * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    jawMesh.rotation.z = -0.16;
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else if (bodyPlan === 'ankylosaur-sauropelta' || bodyPlan === 'ankylosaur-euoplocephalus') {
    // Low, broad, armored tank skull (Euoplocephalus has prominent squamosal & cheek horns!)
    const isEuop = bodyPlan === 'ankylosaur-euoplocephalus';
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.44 * sx, -0.06 * sy);
    craniumShape.lineTo(-0.46 * sx, 0.36 * sy);
    craniumShape.quadraticCurveTo(0, 0.46 * sy, 0.38 * sx, 0.24 * sy);
    craniumShape.lineTo(0.5 * sx, 0.02 * sy);
    craniumShape.lineTo(0.46 * sx, -0.12 * sy);
    craniumShape.lineTo(-0.4 * sx, -0.08 * sy);
    craniumShape.closePath();

    const orbit = new THREE.Path();
    orbit.absellipse(-0.08 * sx, 0.14 * sy, 0.08 * sx, 0.08 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: (isEuop ? 0.88 : 0.62) * sz,
      bevelEnabled: true,
      bevelThickness: 0.06 * sz,
      bevelSize: 0.04 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -(isEuop ? 0.44 : 0.31) * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    if (isEuop) {
      // Iconic 4 pyramidal rear/cheek horns of Euoplocephalus
      for (const side of [1, -1] as const) {
        const sqGeo = new THREE.ConeGeometry(0.11 * sx, 0.28 * sy, 4);
        const sq = new THREE.Mesh(sqGeo, skullMat);
        sq.position.set(-0.34 * sx, 0.32 * sy, side * 0.44 * sz);
        sq.rotation.x = side * 0.95;
        sq.rotation.z = 0.55;
        registerSkull(sq);
        skullGroup.add(sq);

        const cheekGeo = new THREE.ConeGeometry(0.1 * sx, 0.24 * sy, 4);
        const cheek = new THREE.Mesh(cheekGeo, skullMat);
        cheek.position.set(-0.18 * sx, -0.02 * sy, side * 0.48 * sz);
        cheek.rotation.x = side * 1.45;
        registerSkull(cheek);
        skullGroup.add(cheek);
      }
    }

    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.38 * sx, -0.1 * sy);
    jawShape.lineTo(0.42 * sx, -0.12 * sy);
    jawShape.lineTo(0.38 * sx, -0.24 * sy);
    jawShape.lineTo(-0.32 * sx, -0.24 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: (isEuop ? 0.72 : 0.5) * sz,
      bevelEnabled: true,
      bevelThickness: 0.04 * sz,
      bevelSize: 0.03 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -(isEuop ? 0.36 : 0.25) * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else if (bodyPlan === 'pachycephalosaur') {
    // Pachycephalosaurus: unmistakable hyper-thickened solid dome ringed with bony knobs & spikes!
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.44 * sx, -0.05 * sy);
    craniumShape.lineTo(-0.46 * sx, 0.34 * sy);
    craniumShape.quadraticCurveTo(-0.08 * sx, 0.48 * sy, 0.32 * sx, 0.22 * sy);
    craniumShape.lineTo(0.5 * sx, 0.04 * sy);
    craniumShape.lineTo(0.46 * sx, -0.1 * sy);
    craniumShape.lineTo(-0.4 * sx, -0.08 * sy);
    craniumShape.closePath();

    const orbit = new THREE.Path();
    orbit.absellipse(-0.08 * sx, 0.14 * sy, 0.095 * sx, 0.1 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.64 * sz,
      bevelEnabled: true,
      bevelThickness: 0.06 * sz,
      bevelSize: 0.035 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.32 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    // Massive hyper-thickened bulbous bone dome!
    const domeGeo = new THREE.SphereGeometry(0.36 * sx, 20, 14);
    domeGeo.scale(1.12, 0.92, (0.78 * sz) / sx);
    const domeMesh = new THREE.Mesh(domeGeo, skullMat);
    domeMesh.position.set(-0.06 * sx, 0.44 * sy, 0);
    registerSkull(domeMesh);
    skullGroup.add(domeMesh);

    // Crown of bony squamosal knobs/spikes ringing the rear & sides of the dome
    const spikeCount = 11;
    for (let i = 0; i < spikeCount; i++) {
      const a = -1.6 + (i / (spikeCount - 1)) * 3.2;
      const knobGeo = new THREE.ConeGeometry(0.055 * sx, 0.14 * sy, 6);
      const knob = new THREE.Mesh(knobGeo, skullMat);
      const px = -0.08 * sx - Math.cos(a) * 0.4 * sx;
      const pz = Math.sin(a) * 0.34 * sz;
      knob.position.set(px, 0.3 * sy, pz);
      knob.rotation.z = Math.cos(a) * 1.15;
      knob.rotation.x = Math.sin(a) * 1.15;
      registerSkull(knob);
      skullGroup.add(knob);
    }

    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.38 * sx, -0.1 * sy);
    jawShape.lineTo(0.42 * sx, -0.12 * sy);
    jawShape.lineTo(0.38 * sx, -0.22 * sy);
    jawShape.lineTo(-0.34 * sx, -0.24 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.5 * sz,
      bevelEnabled: true,
      bevelThickness: 0.04 * sz,
      bevelSize: 0.025 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.25 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else if (bodyPlan === 'hadrosaur-parasaurolophus') {
    // Parasaurolophus: elongated flared duck-bill snout + iconic long swept-back hollow crest tube!
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.42 * sx, -0.04 * sy);
    craniumShape.lineTo(-0.42 * sx, 0.38 * sy);
    craniumShape.quadraticCurveTo(-0.18 * sx, 0.42 * sy, 0.14 * sx, 0.22 * sy);
    craniumShape.quadraticCurveTo(0.42 * sx, 0.16 * sy, 0.56 * sx, 0.04 * sy);
    craniumShape.lineTo(0.56 * sx, -0.08 * sy);
    craniumShape.quadraticCurveTo(0.32 * sx, -0.1 * sy, 0.16 * sx, -0.06 * sy);
    craniumShape.lineTo(-0.38 * sx, -0.06 * sy);
    craniumShape.closePath();

    const orbit = new THREE.Path();
    orbit.absellipse(-0.18 * sx, 0.18 * sy, 0.075 * sx, 0.095 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const naris = new THREE.Path();
    naris.absellipse(0.28 * sx, 0.05 * sy, 0.11 * sx, 0.05 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(naris);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.48 * sz,
      bevelEnabled: true,
      bevelThickness: 0.05 * sz,
      bevelSize: 0.03 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.24 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    // Flared duck-bill tip (premaxilla expansion)
    const billGeo = new THREE.SphereGeometry(0.16 * sx, 12, 10);
    billGeo.scale(1.15, 0.42, (1.15 * sz) / sx);
    const billMesh = new THREE.Mesh(billGeo, skullMat);
    billMesh.position.set(0.5 * sx, -0.01 * sy, 0);
    registerSkull(billMesh);
    skullGroup.add(billMesh);

    // Iconic long curved hollow cranial crest sweeping dramatically back and down!
    const crestCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.24 * sx, 0.16 * sy, 0),
      new THREE.Vector3(-0.08 * sx, 0.46 * sy, 0),
      new THREE.Vector3(-0.56 * sx, 0.72 * sy, 0),
      new THREE.Vector3(-1.02 * sx, 0.78 * sy, 0),
      new THREE.Vector3(-1.32 * sx, 0.64 * sy, 0),
    ]);
    const crestGeo = createTaperedTubeGeometry(crestCurve, 22, 0.088 * sy, 0.068 * sy, 10);
    crestGeo.scale(1, 1.35, 0.62);
    const crestMesh = new THREE.Mesh(crestGeo, skullMat);
    registerSkull(crestMesh);
    skullGroup.add(crestMesh);

    // Mandible with subtle predentary scoop
    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.38 * sx, -0.08 * sy);
    jawShape.lineTo(0.48 * sx, -0.09 * sy);
    jawShape.lineTo(0.52 * sx, -0.16 * sy);
    jawShape.lineTo(0.44 * sx, -0.22 * sy);
    jawShape.lineTo(-0.34 * sx, -0.23 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.42 * sz,
      bevelEnabled: true,
      bevelThickness: 0.04 * sz,
      bevelSize: 0.025 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.21 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else if (bodyPlan === 'theropod-dromaeosaur') {
    // Velociraptor: low, long, narrow skull with concave upturned snout & fine serrated teeth
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.46 * sx, -0.04 * sy);
    craniumShape.lineTo(-0.46 * sx, 0.34 * sy);
    craniumShape.lineTo(-0.14 * sx, 0.32 * sy);
    craniumShape.quadraticCurveTo(0.18 * sx, 0.14 * sy, 0.54 * sx, 0.11 * sy);
    craniumShape.lineTo(0.53 * sx, -0.05 * sy);
    craniumShape.lineTo(-0.42 * sx, -0.06 * sy);
    craniumShape.closePath();

    const orbit = new THREE.Path();
    orbit.absellipse(-0.2 * sx, 0.16 * sy, 0.09 * sx, 0.105 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const antorbital = new THREE.Path();
    antorbital.absellipse(0.06 * sx, 0.11 * sy, 0.12 * sx, 0.075 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(antorbital);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.44 * sz,
      bevelEnabled: true,
      bevelThickness: 0.04 * sz,
      bevelSize: 0.025 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.22 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      const toothGeo = new THREE.ConeGeometry(0.011 * sx, 0.08 * sy, 5);
      toothGeo.rotateX(Math.PI);
      for (const side of [-1, 1]) {
        const tooth = new THREE.Mesh(toothGeo, skullMat);
        tooth.position.set((-0.02 + t * 0.5) * sx, -0.07 * sy, side * 0.16 * sz);
        tooth.rotation.z = -0.18;
        registerSkull(tooth);
        skullGroup.add(tooth);
      }
    }

    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.44 * sx, -0.07 * sy);
    jawShape.lineTo(0.51 * sx, -0.06 * sy);
    jawShape.lineTo(0.49 * sx, -0.15 * sy);
    jawShape.lineTo(-0.4 * sx, -0.18 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.36 * sz,
      bevelEnabled: true,
      bevelThickness: 0.03 * sz,
      bevelSize: 0.02 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.18 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    jawMesh.rotation.z = -0.14;
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else if (bodyPlan === 'theropod-therizinosaur') {
    // Therizinosaurus: small, slender herbivore skull with toothless downturned beak & huge orbit
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.44 * sx, -0.04 * sy);
    craniumShape.lineTo(-0.44 * sx, 0.36 * sy);
    craniumShape.quadraticCurveTo(-0.12 * sx, 0.4 * sy, 0.24 * sx, 0.24 * sy);
    craniumShape.lineTo(0.52 * sx, 0.05 * sy);
    craniumShape.lineTo(0.48 * sx, -0.12 * sy);
    craniumShape.lineTo(0.32 * sx, -0.05 * sy);
    craniumShape.lineTo(-0.4 * sx, -0.06 * sy);
    craniumShape.closePath();

    const orbit = new THREE.Path();
    orbit.absellipse(-0.14 * sx, 0.19 * sy, 0.11 * sx, 0.11 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const antorbital = new THREE.Path();
    antorbital.absellipse(0.12 * sx, 0.14 * sy, 0.11 * sx, 0.075 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(antorbital);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.44 * sz,
      bevelEnabled: true,
      bevelThickness: 0.045 * sz,
      bevelSize: 0.025 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.22 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.4 * sx, -0.09 * sy);
    jawShape.lineTo(0.44 * sx, -0.1 * sy);
    jawShape.lineTo(0.48 * sx, -0.18 * sy);
    jawShape.lineTo(0.38 * sx, -0.23 * sy);
    jawShape.lineTo(-0.36 * sx, -0.22 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.36 * sz,
      bevelEnabled: true,
      bevelThickness: 0.035 * sz,
      bevelSize: 0.02 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.18 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else if (bodyPlan === 'theropod-allosaur') {
    // Allosaurus: sleek lighter carnosaur skull with iconic paired lacrimal brow hornlets
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.48 * sx, -0.05 * sy);
    craniumShape.lineTo(-0.48 * sx, 0.44 * sy);
    craniumShape.lineTo(-0.12 * sx, 0.43 * sy);
    craniumShape.quadraticCurveTo(0.24 * sx, 0.34 * sy, 0.51 * sx, 0.14 * sy);
    craniumShape.lineTo(0.49 * sx, -0.07 * sy);
    craniumShape.lineTo(-0.44 * sx, -0.08 * sy);
    craniumShape.closePath();

    const temporal = new THREE.Path();
    temporal.absellipse(-0.34 * sx, 0.22 * sy, 0.075 * sx, 0.12 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(temporal);

    const orbit = new THREE.Path();
    orbit.absellipse(-0.14 * sx, 0.22 * sy, 0.08 * sx, 0.12 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const antorbital = new THREE.Path();
    antorbital.absellipse(0.11 * sx, 0.16 * sy, 0.125 * sx, 0.1 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(antorbital);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.52 * sz,
      bevelEnabled: true,
      bevelThickness: 0.055 * sz,
      bevelSize: 0.032 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.26 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    // Paired lacrimal brow horns / ridges above eyes
    for (const side of [1, -1] as const) {
      const browCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.08 * sx, 0.37 * sy, side * 0.24 * sz),
        new THREE.Vector3(0.02 * sx, 0.5 * sy, side * 0.24 * sz),
        new THREE.Vector3(0.16 * sx, 0.43 * sy, side * 0.21 * sz),
      ]);
      const browGeo = createTaperedTubeGeometry(browCurve, 10, 0.05 * sx, 0.022 * sx, 7);
      const browMesh = new THREE.Mesh(browGeo, skullMat);
      registerSkull(browMesh);
      skullGroup.add(browMesh);
    }

    // Serrated blade-like teeth
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const toothLen = (0.115 - Math.abs(t - 0.5) * 0.04) * sy;
      const toothGeo = new THREE.ConeGeometry(0.016 * sx, toothLen, 5);
      toothGeo.rotateX(Math.PI);
      for (const side of [-1, 1]) {
        const tooth = new THREE.Mesh(toothGeo, skullMat);
        tooth.position.set((-0.02 + t * 0.47) * sx, -0.095 * sy, side * 0.19 * sz);
        tooth.rotation.z = -0.14;
        registerSkull(tooth);
        skullGroup.add(tooth);
      }
    }

    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.44 * sx, -0.09 * sy);
    jawShape.lineTo(0.46 * sx, -0.11 * sy);
    jawShape.lineTo(0.43 * sx, -0.24 * sy);
    jawShape.quadraticCurveTo(0, -0.29 * sy, -0.4 * sx, -0.25 * sy);
    jawShape.closePath();

    const jawFenestra = new THREE.Path();
    jawFenestra.absellipse(-0.18 * sx, -0.18 * sy, 0.09 * sx, 0.04 * sy, 0, Math.PI * 2, true, 0);
    jawShape.holes.push(jawFenestra);

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.44 * sz,
      bevelEnabled: true,
      bevelThickness: 0.04 * sz,
      bevelSize: 0.025 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.22 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    jawMesh.rotation.z = -0.15;
    jawMesh.position.set(-0.03 * sx, -0.03 * sy, 0);
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else if (bodyPlan === 'theropod-abelisaur') {
    // Carnotaurus: extraordinarily deep, short blunt bulldog skull with iconic paired bull horns!
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.46 * sx, -0.06 * sy);
    craniumShape.lineTo(-0.46 * sx, 0.54 * sy);
    craniumShape.quadraticCurveTo(-0.06 * sx, 0.56 * sy, 0.3 * sx, 0.48 * sy);
    craniumShape.quadraticCurveTo(0.5 * sx, 0.38 * sy, 0.48 * sx, 0.06 * sy);
    craniumShape.lineTo(0.44 * sx, -0.08 * sy);
    craniumShape.lineTo(-0.42 * sx, -0.09 * sy);
    craniumShape.closePath();

    const temporal = new THREE.Path();
    temporal.absellipse(-0.31 * sx, 0.28 * sy, 0.075 * sx, 0.14 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(temporal);

    const orbit = new THREE.Path();
    orbit.absellipse(-0.1 * sx, 0.34 * sy, 0.068 * sx, 0.12 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const antorbital = new THREE.Path();
    antorbital.absellipse(0.14 * sx, 0.22 * sy, 0.1 * sx, 0.11 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(antorbital);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.62 * sz,
      bevelEnabled: true,
      bevelThickness: 0.06 * sz,
      bevelSize: 0.038 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.31 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    // Signature paired stout bull-like frontal horns projecting sideways & upward!
    for (const side of [1, -1] as const) {
      const hornCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.08 * sx, 0.48 * sy, side * 0.24 * sz),
        new THREE.Vector3(-0.04 * sx, 0.66 * sy, side * 0.48 * sz),
        new THREE.Vector3(0.02 * sx, 0.8 * sy, side * 0.72 * sz),
      ]);
      const hornGeo = createTaperedTubeGeometry(hornCurve, 12, 0.095 * sx, 0.018 * sx, 8);
      const hornMesh = new THREE.Mesh(hornGeo, skullMat);
      registerSkull(hornMesh);
      skullGroup.add(hornMesh);
    }

    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const toothGeo = new THREE.ConeGeometry(0.016 * sx, 0.1 * sy, 5);
      toothGeo.rotateX(Math.PI);
      for (const side of [-1, 1]) {
        const tooth = new THREE.Mesh(toothGeo, skullMat);
        tooth.position.set((-0.02 + t * 0.42) * sx, -0.1 * sy, side * 0.23 * sz);
        tooth.rotation.z = -0.1;
        registerSkull(tooth);
        skullGroup.add(tooth);
      }
    }

    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.42 * sx, -0.1 * sy);
    jawShape.lineTo(0.42 * sx, -0.12 * sy);
    jawShape.lineTo(0.39 * sx, -0.26 * sy);
    jawShape.lineTo(-0.38 * sx, -0.27 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.54 * sz,
      bevelEnabled: true,
      bevelThickness: 0.045 * sz,
      bevelSize: 0.028 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.27 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    jawMesh.rotation.z = -0.14;
    jawMesh.position.set(-0.02 * sx, -0.02 * sy, 0);
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else if (bodyPlan === 'sauropodomorph-plateosaurus') {
    // Plateosaurus: elongated low basal sauropodomorph skull with slightly downturned dentary & leaf teeth
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.46 * sx, -0.04 * sy);
    craniumShape.lineTo(-0.46 * sx, 0.36 * sy);
    craniumShape.quadraticCurveTo(-0.08 * sx, 0.38 * sy, 0.28 * sx, 0.24 * sy);
    craniumShape.lineTo(0.54 * sx, 0.1 * sy);
    craniumShape.lineTo(0.52 * sx, -0.08 * sy);
    craniumShape.lineTo(-0.42 * sx, -0.07 * sy);
    craniumShape.closePath();

    const orbit = new THREE.Path();
    orbit.absellipse(-0.18 * sx, 0.18 * sy, 0.095 * sx, 0.1 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const antorbital = new THREE.Path();
    antorbital.absellipse(0.08 * sx, 0.14 * sy, 0.1 * sx, 0.07 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(antorbital);

    const naris = new THREE.Path();
    naris.absellipse(0.36 * sx, 0.1 * sy, 0.06 * sx, 0.045 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(naris);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.48 * sz,
      bevelEnabled: true,
      bevelThickness: 0.045 * sz,
      bevelSize: 0.03 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.24 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    // Small leaf-shaped prosauropod teeth
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const toothGeo = new THREE.ConeGeometry(0.014 * sx, 0.06 * sy, 5);
      toothGeo.rotateX(Math.PI);
      for (const side of [-1, 1]) {
        const tooth = new THREE.Mesh(toothGeo, skullMat);
        tooth.position.set((-0.02 + t * 0.48) * sx, -0.08 * sy, side * 0.18 * sz);
        registerSkull(tooth);
        skullGroup.add(tooth);
      }
    }

    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.42 * sx, -0.09 * sy);
    jawShape.lineTo(0.46 * sx, -0.1 * sy);
    jawShape.lineTo(0.5 * sx, -0.19 * sy);
    jawShape.lineTo(0.42 * sx, -0.24 * sy);
    jawShape.lineTo(-0.38 * sx, -0.22 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.42 * sz,
      bevelEnabled: true,
      bevelThickness: 0.038 * sz,
      bevelSize: 0.022 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.21 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else if (bodyPlan === 'theropod-carcharodontosaur') {
    // Carcharodontosaurus: massive, narrow, deeply triangular blade skull with rugged brow ridges & shark-like teeth
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.48 * sx, -0.05 * sy);
    craniumShape.lineTo(-0.48 * sx, 0.46 * sy);
    craniumShape.lineTo(-0.1 * sx, 0.44 * sy);
    craniumShape.quadraticCurveTo(0.26 * sx, 0.32 * sy, 0.54 * sx, 0.14 * sy);
    craniumShape.lineTo(0.51 * sx, -0.07 * sy);
    craniumShape.lineTo(-0.44 * sx, -0.08 * sy);
    craniumShape.closePath();

    const temporal = new THREE.Path();
    temporal.absellipse(-0.34 * sx, 0.24 * sy, 0.07 * sx, 0.13 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(temporal);

    const orbit = new THREE.Path();
    orbit.absellipse(-0.15 * sx, 0.23 * sy, 0.07 * sx, 0.12 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const antorbital = new THREE.Path();
    antorbital.absellipse(0.11 * sx, 0.16 * sy, 0.14 * sx, 0.11 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(antorbital);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.42 * sz,
      bevelEnabled: true,
      bevelThickness: 0.048 * sz,
      bevelSize: 0.03 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.21 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    // Sculpted overhanging lacrimal-nasal rugose crests
    for (const side of [1, -1] as const) {
      const ridgeGeo = new THREE.BoxGeometry(0.46 * sx, 0.085 * sy, 0.065 * sz);
      const ridge = new THREE.Mesh(ridgeGeo, skullMat);
      ridge.position.set(0.06 * sx, 0.39 * sy, side * 0.18 * sz);
      ridge.rotation.z = -0.2;
      registerSkull(ridge);
      skullGroup.add(ridge);
    }

    // Flattened serrated "shark-like" teeth
    for (let i = 0; i < 11; i++) {
      const t = i / 10;
      const toothLen = (0.125 - Math.abs(t - 0.45) * 0.05) * sy;
      const toothGeo = new THREE.ConeGeometry(0.014 * sx, toothLen, 4);
      toothGeo.rotateX(Math.PI);
      toothGeo.scale(1.4, 1, 0.55);
      for (const side of [-1, 1]) {
        const tooth = new THREE.Mesh(toothGeo, skullMat);
        tooth.position.set((-0.02 + t * 0.49) * sx, -0.095 * sy, side * 0.15 * sz);
        tooth.rotation.z = -0.1;
        registerSkull(tooth);
        skullGroup.add(tooth);
      }
    }

    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.45 * sx, -0.09 * sy);
    jawShape.lineTo(0.49 * sx, -0.11 * sy);
    jawShape.lineTo(0.45 * sx, -0.23 * sy);
    jawShape.quadraticCurveTo(0, -0.28 * sy, -0.42 * sx, -0.24 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.36 * sz,
      bevelEnabled: true,
      bevelThickness: 0.038 * sz,
      bevelSize: 0.024 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.18 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    jawMesh.rotation.z = -0.14;
    jawMesh.position.set(-0.02 * sx, -0.03 * sy, 0);
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else if (bodyPlan === 'theropod-megaraptor') {
    // Megaraptor: sleek, elongated lightly-built skull with huge antorbital window
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.46 * sx, -0.05 * sy);
    craniumShape.lineTo(-0.46 * sx, 0.36 * sy);
    craniumShape.lineTo(-0.12 * sx, 0.34 * sy);
    craniumShape.quadraticCurveTo(0.22 * sx, 0.24 * sy, 0.54 * sx, 0.1 * sy);
    craniumShape.lineTo(0.52 * sx, -0.06 * sy);
    craniumShape.lineTo(-0.42 * sx, -0.07 * sy);
    craniumShape.closePath();

    const orbit = new THREE.Path();
    orbit.absellipse(-0.18 * sx, 0.18 * sy, 0.075 * sx, 0.1 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const antorbital = new THREE.Path();
    antorbital.absellipse(0.1 * sx, 0.13 * sy, 0.13 * sx, 0.08 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(antorbital);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.44 * sz,
      bevelEnabled: true,
      bevelThickness: 0.044 * sz,
      bevelSize: 0.028 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.22 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const toothGeo = new THREE.ConeGeometry(0.013 * sx, 0.088 * sy, 5);
      toothGeo.rotateX(Math.PI);
      for (const side of [-1, 1]) {
        const tooth = new THREE.Mesh(toothGeo, skullMat);
        tooth.position.set((-0.02 + t * 0.49) * sx, -0.085 * sy, side * 0.16 * sz);
        tooth.rotation.z = -0.15;
        registerSkull(tooth);
        skullGroup.add(tooth);
      }
    }

    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.43 * sx, -0.08 * sy);
    jawShape.lineTo(0.49 * sx, -0.1 * sy);
    jawShape.lineTo(0.46 * sx, -0.2 * sy);
    jawShape.lineTo(-0.4 * sx, -0.22 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.36 * sz,
      bevelEnabled: true,
      bevelThickness: 0.036 * sz,
      bevelSize: 0.022 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.18 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    jawMesh.rotation.z = -0.12;
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else if (bodyPlan === 'pterosaur-azhdarchid') {
    // Quetzalcoatlus: giant spear-like toothless beak, huge nasoantorbital fenestra, low dorsal crest
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.34 * sx, -0.02 * sy);
    craniumShape.lineTo(-0.36 * sx, 0.24 * sy);
    // Low swept-back cranial crest above rear skull
    craniumShape.quadraticCurveTo(-0.22 * sx, 0.56 * sy, -0.06 * sx, 0.48 * sy);
    craniumShape.quadraticCurveTo(0.08 * sx, 0.28 * sy, 0.58 * sx, 0.02 * sy);
    craniumShape.lineTo(0.58 * sx, -0.05 * sy);
    craniumShape.lineTo(-0.32 * sx, -0.05 * sy);
    craniumShape.closePath();

    const orbit = new THREE.Path();
    orbit.absellipse(-0.22 * sx, 0.1 * sy, 0.04 * sx, 0.075 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const fenestra = new THREE.Path();
    fenestra.absellipse(-0.04 * sx, 0.12 * sy, 0.11 * sx, 0.095 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(fenestra);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.24 * sz,
      bevelEnabled: true,
      bevelThickness: 0.03 * sz,
      bevelSize: 0.018 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.12 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    // Long slender toothless lower beak
    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.32 * sx, -0.06 * sy);
    jawShape.lineTo(0.56 * sx, -0.07 * sy);
    jawShape.lineTo(0.54 * sx, -0.12 * sy);
    jawShape.lineTo(-0.28 * sx, -0.18 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.2 * sz,
      bevelEnabled: true,
      bevelThickness: 0.025 * sz,
      bevelSize: 0.015 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.1 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else if (bodyPlan === 'plesiosaur-elasmosaur') {
    // Elasmosaurus: compact, sleek triangular marine reptile skull with long needle-like interlocking fish teeth
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.44 * sx, -0.04 * sy);
    craniumShape.lineTo(-0.44 * sx, 0.36 * sy);
    craniumShape.quadraticCurveTo(-0.1 * sx, 0.34 * sy, 0.28 * sx, 0.16 * sy);
    craniumShape.lineTo(0.52 * sx, 0.05 * sy);
    craniumShape.lineTo(0.5 * sx, -0.07 * sy);
    craniumShape.lineTo(-0.42 * sx, -0.07 * sy);
    craniumShape.closePath();

    const orbit = new THREE.Path();
    orbit.absellipse(-0.08 * sx, 0.16 * sy, 0.085 * sx, 0.09 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const temporal = new THREE.Path();
    temporal.absellipse(-0.3 * sx, 0.18 * sy, 0.09 * sx, 0.11 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(temporal);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.56 * sz,
      bevelEnabled: true,
      bevelThickness: 0.04 * sz,
      bevelSize: 0.025 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.28 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    // Long slender needle-like fish-trap teeth
    for (let i = 0; i < 11; i++) {
      const t = i / 10;
      const toothLen = (0.14 + Math.sin(t * Math.PI) * 0.08) * sy;
      const toothGeo = new THREE.ConeGeometry(0.011 * sx, toothLen, 5);
      toothGeo.rotateX(Math.PI);
      for (const side of [-1, 1]) {
        const tooth = new THREE.Mesh(toothGeo, skullMat);
        tooth.position.set((-0.08 + t * 0.56) * sx, -0.1 * sy, side * 0.22 * sz);
        tooth.rotation.x = side * 0.18; // slightly splayed fish trap
        registerSkull(tooth);
        skullGroup.add(tooth);
      }
    }

    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.42 * sx, -0.08 * sy);
    jawShape.lineTo(0.49 * sx, -0.09 * sy);
    jawShape.lineTo(0.47 * sx, -0.2 * sy);
    jawShape.lineTo(-0.38 * sx, -0.22 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.48 * sz,
      bevelEnabled: true,
      bevelThickness: 0.035 * sz,
      bevelSize: 0.02 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.24 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    jawMesh.rotation.z = -0.14;
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else if (bodyPlan === 'theropod-oviraptorosaur') {
    // Gigantoraptor: short, deep, toothless parrot-like beak with rounded dorsal crest
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.44 * sx, -0.04 * sy);
    craniumShape.lineTo(-0.44 * sx, 0.44 * sy);
    craniumShape.quadraticCurveTo(-0.18 * sx, 0.72 * sy, 0.14 * sx, 0.58 * sy);
    craniumShape.quadraticCurveTo(0.42 * sx, 0.36 * sy, 0.46 * sx, -0.04 * sy);
    craniumShape.lineTo(0.36 * sx, -0.16 * sy);
    craniumShape.lineTo(0.2 * sx, -0.05 * sy);
    craniumShape.lineTo(-0.4 * sx, -0.06 * sy);
    craniumShape.closePath();

    const orbit = new THREE.Path();
    orbit.absellipse(-0.14 * sx, 0.24 * sy, 0.11 * sx, 0.12 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const antorbital = new THREE.Path();
    antorbital.absellipse(0.14 * sx, 0.18 * sy, 0.08 * sx, 0.09 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(antorbital);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.52 * sz,
      bevelEnabled: true,
      bevelThickness: 0.05 * sz,
      bevelSize: 0.03 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.26 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    // Broad deep toothless lower jaw (the signature fossil actually preserved in LH V0011!)
    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.42 * sx, -0.08 * sy);
    jawShape.lineTo(0.36 * sx, -0.1 * sy);
    jawShape.lineTo(0.38 * sx, -0.02 * sy);
    jawShape.lineTo(0.3 * sx, -0.28 * sy);
    jawShape.quadraticCurveTo(-0.08 * sx, -0.32 * sy, -0.38 * sx, -0.24 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.46 * sz,
      bevelEnabled: true,
      bevelThickness: 0.045 * sz,
      bevelSize: 0.028 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.23 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    jawMesh.rotation.z = -0.12;
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else if (bodyPlan === 'theropod-rajasaur') {
    // Rajasaurus: short deep abelisaurid skull topped by a single stout median "unicorn" horn crest!
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.46 * sx, -0.06 * sy);
    craniumShape.lineTo(-0.46 * sx, 0.52 * sy);
    craniumShape.quadraticCurveTo(-0.04 * sx, 0.54 * sy, 0.32 * sx, 0.44 * sy);
    craniumShape.quadraticCurveTo(0.5 * sx, 0.34 * sy, 0.48 * sx, 0.06 * sy);
    craniumShape.lineTo(0.44 * sx, -0.08 * sy);
    craniumShape.lineTo(-0.42 * sx, -0.09 * sy);
    craniumShape.closePath();

    const temporal = new THREE.Path();
    temporal.absellipse(-0.3 * sx, 0.27 * sy, 0.072 * sx, 0.13 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(temporal);

    const orbit = new THREE.Path();
    orbit.absellipse(-0.08 * sx, 0.31 * sy, 0.068 * sx, 0.115 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const antorbital = new THREE.Path();
    antorbital.absellipse(0.16 * sx, 0.2 * sy, 0.095 * sx, 0.1 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(antorbital);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.6 * sz,
      bevelEnabled: true,
      bevelThickness: 0.055 * sz,
      bevelSize: 0.036 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.3 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    // Single stout median nasal-frontal "unicorn" horn crest
    const hornCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.06 * sx, 0.48 * sy, 0),
      new THREE.Vector3(0.12 * sx, 0.68 * sy, 0),
      new THREE.Vector3(0.16 * sx, 0.8 * sy, 0),
    ]);
    const hornGeo = createTaperedTubeGeometry(hornCurve, 10, 0.11 * sx, 0.025 * sx, 8);
    const hornMesh = new THREE.Mesh(hornGeo, skullMat);
    registerSkull(hornMesh);
    skullGroup.add(hornMesh);

    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const toothGeo = new THREE.ConeGeometry(0.016 * sx, 0.1 * sy, 5);
      toothGeo.rotateX(Math.PI);
      for (const side of [-1, 1]) {
        const tooth = new THREE.Mesh(toothGeo, skullMat);
        tooth.position.set((-0.02 + t * 0.42) * sx, -0.1 * sy, side * 0.22 * sz);
        tooth.rotation.z = -0.1;
        registerSkull(tooth);
        skullGroup.add(tooth);
      }
    }

    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.42 * sx, -0.1 * sy);
    jawShape.lineTo(0.42 * sx, -0.12 * sy);
    jawShape.lineTo(0.39 * sx, -0.26 * sy);
    jawShape.lineTo(-0.38 * sx, -0.27 * sy);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.52 * sz,
      bevelEnabled: true,
      bevelThickness: 0.042 * sz,
      bevelSize: 0.026 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.26 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    jawMesh.rotation.z = -0.13;
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  } else {
    // Tyrannosaur: deep, massive, wide-back bone-crushing skull with big fenestrae
    const craniumShape = new THREE.Shape();
    craniumShape.moveTo(-0.48 * sx, -0.06 * sy);
    craniumShape.lineTo(-0.48 * sx, 0.48 * sy);
    craniumShape.lineTo(-0.08 * sx, 0.46 * sy);
    craniumShape.quadraticCurveTo(0.28 * sx, 0.36 * sy, 0.5 * sx, 0.16 * sy);
    craniumShape.lineTo(0.49 * sx, -0.07 * sy);
    craniumShape.lineTo(-0.44 * sx, -0.08 * sy);
    craniumShape.closePath();

    const temporal = new THREE.Path();
    temporal.absellipse(-0.34 * sx, 0.25 * sy, 0.08 * sx, 0.14 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(temporal);

    const orbit = new THREE.Path();
    orbit.absellipse(-0.14 * sx, 0.24 * sy, 0.075 * sx, 0.13 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(orbit);

    const antorbital = new THREE.Path();
    antorbital.absellipse(0.1 * sx, 0.18 * sy, 0.11 * sx, 0.1 * sy, 0, Math.PI * 2, true, 0);
    craniumShape.holes.push(antorbital);

    const skullGeo = new THREE.ExtrudeGeometry(craniumShape, {
      depth: 0.68 * sz,
      bevelEnabled: true,
      bevelThickness: 0.07 * sz,
      bevelSize: 0.045 * sy,
      bevelSegments: 2,
    });
    skullGeo.translate(0, 0, -0.34 * sz);
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    registerSkull(skullMesh);
    skullGroup.add(skullMesh);

    // Banana-shaped heavy tyrannosaur teeth
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const toothLen = (0.14 - Math.abs(t - 0.5) * 0.06) * sy;
      const toothGeo = new THREE.ConeGeometry(0.02 * sx, toothLen, 6);
      toothGeo.rotateX(Math.PI);
      for (const side of [-1, 1]) {
        const tooth = new THREE.Mesh(toothGeo, skullMat);
        tooth.position.set((-0.02 + t * 0.46) * sx, -0.1 * sy, side * 0.24 * sz);
        tooth.rotation.z = -0.12;
        registerSkull(tooth);
        skullGroup.add(tooth);
      }
    }

    // Deep lower jaw slightly open in museum mount pose
    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.44 * sx, -0.1 * sy);
    jawShape.lineTo(0.46 * sx, -0.12 * sy);
    jawShape.lineTo(0.42 * sx, -0.28 * sy);
    jawShape.quadraticCurveTo(0.0, -0.35 * sy, -0.4 * sx, -0.28 * sy);
    jawShape.closePath();

    const jawFenestra = new THREE.Path();
    jawFenestra.absellipse(-0.18 * sx, -0.21 * sy, 0.09 * sx, 0.045 * sy, 0, Math.PI * 2, true, 0);
    jawShape.holes.push(jawFenestra);

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.56 * sz,
      bevelEnabled: true,
      bevelThickness: 0.05 * sz,
      bevelSize: 0.03 * sy,
      bevelSegments: 2,
    });
    jawGeo.translate(0, 0, -0.28 * sz);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    jawMesh.rotation.z = -0.14;
    jawMesh.position.set(-0.04 * sx, -0.04 * sy, 0);
    registerJaw(jawMesh);
    jawGroup.add(jawMesh);
  }

  return { skullGroup, jawGroup };
}

/**
 * Builds a tapered curved tube (used for ceratopsian brow/nasal horns and stegosaur thagomizer spikes).
 */
export function createTaperedTubeGeometry(
  curve: THREE.Curve<THREE.Vector3>,
  tubularSegments: number,
  radiusStart: number,
  radiusEnd: number,
  radialSegments = 8,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const p = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const r = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t, 0.85));

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);
      const vx = p.x + r * (cos * N.x + sin * B.x);
      const vy = p.y + r * (cos * N.y + sin * B.y);
      const vz = p.z + r * (cos * N.z + sin * B.z);
      positions.push(vx, vy, vz);
      uvs.push(t, j / radialSegments);
    }
  }

  for (let i = 1; i <= tubularSegments; i++) {
    for (let j = 1; j <= radialSegments; j++) {
      const a = (radialSegments + 1) * (i - 1) + (j - 1);
      const b = (radialSegments + 1) * i + (j - 1);
      const c = (radialSegments + 1) * i + j;
      const d = (radialSegments + 1) * (i - 1) + j;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a beveled pentagonal/diamond Stegosaurus dorsal dermal plate.
 */
export function createStegosaurPlateGeometry(
  height: number,
  width: number,
  thickness = 0.04,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width * 0.24, 0);
  shape.lineTo(width * 0.24, 0);
  shape.quadraticCurveTo(width * 0.56, height * 0.32, width * 0.44, height * 0.62);
  shape.quadraticCurveTo(width * 0.16, height * 0.9, 0, height);
  shape.quadraticCurveTo(-width * 0.22, height * 0.84, -width * 0.48, height * 0.56);
  shape.quadraticCurveTo(-width * 0.52, height * 0.28, -width * 0.24, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.45,
    bevelSize: Math.min(0.02, width * 0.04),
    bevelSegments: 2,
  });
  geo.translate(0, 0, -thickness * 0.5);
  return geo;
}

/**
 * Creates a keeled, beveled osteoderm armor scute for ankylosaurs / nodosaurs.
 */
export function createOsteodermScuteGeometry(scale: number): THREE.BufferGeometry {
  const s = scale;
  return createLoftedGeometry(
    [
      { pos: new THREE.Vector3(0, -s * 0.14, 0), rx: s * 1.18, ry: s * 0.85 },
      { pos: new THREE.Vector3(0, s * 0.18, 0), rx: s * 0.92, ry: s * 0.62 },
      { pos: new THREE.Vector3(-s * 0.08, s * 0.56, 0), rx: s * 0.48, ry: s * 0.16 },
    ],
    6,
    true,
    new THREE.Vector3(1, 0, 0),
  );
}

/**
 * Creates a sculpted double-lobed bony ankylosaur tail club (zero SphereGeometry!):
 * distinct paired lateral osteoderm lobes separated by a central furrow over the tail handle.
 */
export function createTailClubGeometry(size: [number, number, number]): THREE.BufferGeometry {
  const [sx, sy, sz] = size;
  const parts: THREE.BufferGeometry[] = [];
  // Two distinct rounded-keeled lateral bony lobes flanking the midline handle
  for (const side of [1, -1] as const) {
    const zOff = side * sz * 0.25;
    const lobe = createLoftedGeometry(
      [
        { pos: new THREE.Vector3(sx * 0.46, 0, zOff * 0.52), rx: sy * 0.24, ry: sz * 0.15 },
        { pos: new THREE.Vector3(sx * 0.16, 0, zOff * 1.05), rx: sy * 0.46, ry: sz * 0.31 },
        { pos: new THREE.Vector3(-sx * 0.14, 0, zOff * 1.12), rx: sy * 0.5, ry: sz * 0.33 },
        { pos: new THREE.Vector3(-sx * 0.42, 0, zOff * 0.62), rx: sy * 0.3, ry: sz * 0.19 },
        { pos: new THREE.Vector3(-sx * 0.52, 0, zOff * 0.25), rx: sy * 0.14, ry: sz * 0.08 },
      ],
      6,
      true,
      new THREE.Vector3(0, 1, 0),
    );
    parts.push(lobe);
  }
  // Narrow central ossified handle bridge tying both lobes to the caudal vertebrae
  const bridge = createLoftedGeometry(
    [
      { pos: new THREE.Vector3(sx * 0.52, 0, 0), rx: sy * 0.2, ry: sz * 0.16 },
      { pos: new THREE.Vector3(-sx * 0.34, 0, 0), rx: sy * 0.24, ry: sz * 0.14 },
    ],
    5,
    true,
    new THREE.Vector3(0, 1, 0),
  );
  parts.push(bridge);

  const positions: number[] = [];
  const normals: number[] = [];
  for (const p of parts) {
    const g = p.index ? p.toNonIndexed() : p;
    g.computeVertexNormals();
    positions.push(...(g.attributes.position.array as Float32Array));
    normals.push(...(g.attributes.normal.array as Float32Array));
    p.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return merged;
}

export interface FlipperPartBindings {
  propodialMat: THREE.Material;
  registerPropodial: (mesh: THREE.Mesh) => void;
  epipodialAMat: THREE.Material;
  registerEpipodialA: (mesh: THREE.Mesh) => void;
  epipodialBMat: THREE.Material;
  registerEpipodialB: (mesh: THREE.Mesh) => void;
  paddleMat: THREE.Material;
  registerPaddle: (mesh: THREE.Mesh) => void;
}

/**
 * Builds an articulated aquatic hydrofoil flipper (propodial bone + paired epipodials + splayed phalangeal rays).
 */
export function buildFlipperMeshes(
  length: number,
  width: number,
  side: 1 | -1,
  mat: THREE.Material,
  register: (mesh: THREE.Mesh) => void,
  parts?: FlipperPartBindings,
): THREE.Group {
  const g = new THREE.Group();
  const placeSegment = (
    start: THREE.Vector3,
    end: THREE.Vector3,
    r: number,
    flare = 1.35,
    segMat: THREE.Material = mat,
    segRegister: (mesh: THREE.Mesh) => void = register,
    flattenY = 0.58,
  ) => {
    const mid = start.clone().lerp(end, 0.5);
    // Flattened elliptical hydrofoil bone loaf (lean 5-6 segs)
    const geo = createLoftedGeometry(
      [
        { pos: start.clone(), rx: r * flare * 0.88, ry: r * flattenY * 1.1 },
        { pos: mid, rx: r * 0.86, ry: r * flattenY * 0.85 },
        { pos: end.clone(), rx: r * flare * 0.92, ry: r * flattenY * 1.05 },
      ],
      6,
      true,
      new THREE.Vector3(1, 0, 0),
    );
    const mesh = new THREE.Mesh(geo, segMat);
    segRegister(mesh);
    g.add(mesh);
  };

  // 1. Proximal propodial (humerus / femur) starting directly at the socket (0, 0, 0)
  const propStart = new THREE.Vector3(0, 0, 0);
  const propEnd = new THREE.Vector3(-length * 0.1, -length * 0.05, side * length * 0.34);
  placeSegment(
    propStart,
    propEnd,
    width * 0.28,
    1.55,
    parts?.propodialMat ?? mat,
    parts?.registerPropodial ?? register,
  );

  // 2. Paired short, broad epipodials (radius/ulna or tibia/fibula) anchoring the paddle blade
  const wristFront = new THREE.Vector3(
    propEnd.x + width * 0.36,
    propEnd.y - length * 0.02,
    propEnd.z + side * length * 0.14,
  );
  const wristBack = new THREE.Vector3(
    propEnd.x - width * 0.42,
    propEnd.y - length * 0.03,
    propEnd.z + side * length * 0.13,
  );
  placeSegment(
    propEnd.clone().add(new THREE.Vector3(width * 0.08, 0, 0)),
    wristFront,
    width * 0.2,
    1.35,
    parts?.epipodialAMat ?? mat,
    parts?.registerEpipodialA ?? register,
  );
  placeSegment(
    propEnd.clone().add(new THREE.Vector3(-width * 0.08, 0, 0)),
    wristBack,
    width * 0.2,
    1.35,
    parts?.epipodialBMat ?? mat,
    parts?.registerEpipodialB ?? register,
  );

  // 3. Carpal/tarsal transverse joint bridge so all digits attach seamlessly with zero gap
  const bridgeStart = wristFront.clone();
  const bridgeEnd = wristBack.clone();
  placeSegment(
    bridgeStart,
    bridgeEnd,
    width * 0.14,
    1.15,
    parts?.paddleMat ?? mat,
    parts?.registerPaddle ?? register,
  );

  // 4. Five tightly packed hydrofoil digit rays sweeping smoothly outward & backward
  const rays = 5;
  const rayLengths = [0.46, 0.56, 0.54, 0.44, 0.33];
  const sweepBack = [0.1, 0.17, 0.24, 0.31, 0.38]; // tightly packed paddle chord (no splayed sticks!)
  for (let i = 0; i < rays; i++) {
    const t = i / (rays - 1);
    const root = new THREE.Vector3().lerpVectors(wristFront, wristBack, t);
    const rayLen = length * rayLengths[i];
    const sweep = sweepBack[i];
    const mid = root.clone().add(
      new THREE.Vector3(
        -rayLen * 0.46 * Math.sin(sweep),
        -length * 0.02,
        side * rayLen * 0.52 * Math.cos(sweep),
      ),
    );
    const tip = mid.clone().add(
      new THREE.Vector3(
        -rayLen * 0.52 * Math.sin(sweep + 0.12),
        -length * 0.025,
        side * rayLen * 0.46 * Math.cos(sweep + 0.12),
      ),
    );
    const baseR = width * (0.165 - Math.abs(t - 0.3) * 0.036);
    placeSegment(root, mid, baseR, 1.2, parts?.paddleMat ?? mat, parts?.registerPaddle ?? register, 0.45);
    placeSegment(mid, tip, baseR * 0.72, 1.12, parts?.paddleMat ?? mat, parts?.registerPaddle ?? register, 0.4);
  }
  return g;
}

/**
 * Creates a realistic human scale silhouette (~1.8 m tall) for museum size comparison.
 */
export function createHumanScaleFigure(material: THREE.Material): THREE.Group {
  const human = new THREE.Group();
  human.name = 'human-scale';

  const parts: Array<{ geo: THREE.BufferGeometry; pos: [number, number, number]; rotZ?: number }> = [
    // Head
    { geo: new THREE.SphereGeometry(0.11, 14, 12), pos: [0, 1.69, 0] },
    // Neck
    { geo: new THREE.CylinderGeometry(0.05, 0.06, 0.1, 10), pos: [0, 1.55, 0] },
    // Torso
    { geo: new THREE.CylinderGeometry(0.18, 0.14, 0.56, 12), pos: [0, 1.24, 0] },
    // Pelvis
    { geo: new THREE.CylinderGeometry(0.14, 0.15, 0.16, 12), pos: [0, 0.9, 0] },
    // Left & Right Legs
    { geo: new THREE.CylinderGeometry(0.07, 0.045, 0.85, 10), pos: [0, 0.43, -0.09] },
    { geo: new THREE.CylinderGeometry(0.07, 0.045, 0.85, 10), pos: [0, 0.43, 0.09] },
    // Left & Right Arms
    { geo: new THREE.CylinderGeometry(0.045, 0.035, 0.66, 8), pos: [0, 1.16, -0.23], rotZ: 0.04 },
    { geo: new THREE.CylinderGeometry(0.045, 0.035, 0.66, 8), pos: [0, 1.16, 0.23], rotZ: -0.04 },
  ];

  for (const p of parts) {
    const m = new THREE.Mesh(p.geo, material);
    m.position.set(...p.pos);
    if (p.rotZ) m.rotation.x = p.rotZ;
    m.castShadow = true;
    human.add(m);
  }
  return human;
}

/* ============================================================================
 * PASS 1 TRIAL — Low-Poly Mobile-Friendly Anatomical Bone Builders (v2)
 * Used first on Allosaurus ("Big Al", MOR 693) for side-by-side comparison.
 * Target: lean cross-sections (4-8 segs), zero boxes/spheres/pucks.
 * ============================================================================ */

export interface LoftSection {
  pos: THREE.Vector3;
  /** Half-width along frame normal N */
  rx: number;
  /** Half-width along frame binormal B */
  ry: number;
  /** Optional axial twist in radians around tangent T */
  twist?: number;
  /** Optional medial/lateral double-condyle groove pinch (0..0.4) */
  condyleIndent?: number;
  /** Optional offset along N/B for asymmetric crests & heads */
  offsetN?: number;
  offsetB?: number;
}

/**
 * Parallel-transport (Bishop frame) lofted tube supporting elliptical radii,
 * axial twist, asymmetric offsets, and double-condyle groove pinching.
 */
export function createLoftedGeometry(
  sections: LoftSection[],
  radialSegments = 6,
  capEnds = true,
  normalHint?: THREE.Vector3,
): THREE.BufferGeometry {
  const ringCount = sections.length;
  const cols = radialSegments;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const tangents: THREE.Vector3[] = [];
  for (let i = 0; i < ringCount; i++) {
    const prev = sections[Math.max(0, i - 1)].pos;
    const next = sections[Math.min(ringCount - 1, i + 1)].pos;
    const t = next.clone().sub(prev);
    if (t.lengthSq() < 1e-8) t.set(0, 1, 0);
    tangents.push(t.normalize());
  }

  // Initial orthonormal frame (T, N, B) with T x N = B
  const t0 = tangents[0];
  let n = normalHint ? normalHint.clone().normalize() : new THREE.Vector3(0, 1, 0);
  if (Math.abs(n.dot(t0)) > 0.92) {
    n = Math.abs(t0.x) < 0.85 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
  }
  n.addScaledVector(t0, -n.dot(t0)).normalize();
  let b = new THREE.Vector3().crossVectors(t0, n).normalize();

  for (let i = 0; i < ringCount; i++) {
    const sec = sections[i];
    const t = tangents[i];
    if (i > 0) {
      const q = new THREE.Quaternion().setFromUnitVectors(tangents[i - 1], t);
      n.applyQuaternion(q);
      // Re-orthonormalize to prevent drift
      n.addScaledVector(t, -n.dot(t)).normalize();
      b.crossVectors(t, n).normalize();
    }

    const twist = sec.twist ?? 0;
    const ct = Math.cos(twist);
    const st = Math.sin(twist);
    const nTwisted = n.clone().multiplyScalar(ct).addScaledVector(b, st);
    const bTwisted = b.clone().multiplyScalar(ct).addScaledVector(n, -st);

    const cx = sec.pos.x + (sec.offsetN ?? 0) * nTwisted.x + (sec.offsetB ?? 0) * bTwisted.x;
    const cy = sec.pos.y + (sec.offsetN ?? 0) * nTwisted.y + (sec.offsetB ?? 0) * bTwisted.y;
    const cz = sec.pos.z + (sec.offsetN ?? 0) * nTwisted.z + (sec.offsetB ?? 0) * bTwisted.z;
    const indent = sec.condyleIndent ?? 0;
    const vCoord = i / Math.max(1, ringCount - 1);

    for (let j = 0; j < cols; j++) {
      const a = (j / cols) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // Pinch along N axis (cos(2a) > 0) so lobes bulge along +-B
      const groove = indent > 0 ? 1 - indent * Math.max(0, Math.cos(2 * a)) : 1;
      const u = ca * sec.rx * groove;
      const v = sa * sec.ry;
      positions.push(
        cx + nTwisted.x * u + bTwisted.x * v,
        cy + nTwisted.y * u + bTwisted.y * v,
        cz + nTwisted.z * u + bTwisted.z * v,
      );
      uvs.push(j / cols, vCoord);
    }
  }

  for (let i = 1; i < ringCount; i++) {
    const r0 = (i - 1) * cols;
    const r1 = i * cols;
    for (let j = 0; j < cols; j++) {
      const jn = (j + 1) % cols;
      const a = r0 + j;
      const bIdx = r1 + j;
      const c = r1 + jn;
      const d = r0 + jn;
      // Outward winding for T x N = B
      indices.push(a, d, bIdx);
      indices.push(d, c, bIdx);
    }
  }

  if (capEnds && ringCount >= 2) {
    const startSec = sections[0];
    const startCenterIdx = positions.length / 3;
    positions.push(startSec.pos.x, startSec.pos.y, startSec.pos.z);
    uvs.push(0.5, 0);
    for (let j = 0; j < cols; j++) {
      const jn = (j + 1) % cols;
      indices.push(startCenterIdx, jn, j);
    }

    const endSec = sections[ringCount - 1];
    const endCenterIdx = positions.length / 3;
    const endBase = (ringCount - 1) * cols;
    positions.push(endSec.pos.x, endSec.pos.y, endSec.pos.z);
    uvs.push(0.5, 1);
    for (let j = 0; j < cols; j++) {
      const jn = (j + 1) % cols;
      indices.push(endCenterIdx, endBase + j, endBase + jn);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Low-poly anatomical vertebra (v2) aligned with +X anterior, +Y dorsal, +Z right:
 * - Amphicoelous oval hourglass centrum with subtle ventral keel
 * - Paired angled neural arch pedicles framing an open neural canal
 * - Swept, laterally flattened neural spine blade with subtle dorsal cap
 * - Paired swept tapered transverse processes (no BoxGeometry!)
 * - Interlocking pre-/postzygopophyses (skipped on tiny distal caudals)
 * - Y-shaped bifurcated haemal arch chevron on tail vertebrae
 */
export function buildRealisticVertebraMeshes(
  centrumLength: number,
  centrumRadius: number,
  spineHeight: number,
  spineWidth: number,
  chevronHeight: number,
  transverseSpan: number,
  material: THREE.Material,
  registerMesh: (mesh: THREE.Mesh) => void,
  region: 'cervical' | 'dorsal' | 'sacral' | 'caudal',
): THREE.Group {
  const group = new THREE.Group();
  const halfLen = centrumLength * 0.5;
  const isTiny = centrumRadius < 0.042;
  const radial = isTiny ? 5 : 7;

  // 1. Amphicoelous oval hourglass centrum along X axis
  const ovalY = region === 'cervical' ? 0.92 : 1.06;
  const ovalZ = region === 'cervical' ? 0.98 : 0.92;
  const centrumGeo = createLoftedGeometry(
    [
      { pos: new THREE.Vector3(-halfLen, 0, 0), rx: centrumRadius * 1.06 * ovalY, ry: centrumRadius * 1.04 * ovalZ },
      { pos: new THREE.Vector3(-halfLen * 0.55, 0, 0), rx: centrumRadius * 0.84 * ovalY, ry: centrumRadius * 0.78 * ovalZ },
      { pos: new THREE.Vector3(0, -centrumRadius * 0.04, 0), rx: centrumRadius * 0.74 * ovalY, ry: centrumRadius * 0.7 * ovalZ },
      { pos: new THREE.Vector3(halfLen * 0.55, 0, 0), rx: centrumRadius * 0.84 * ovalY, ry: centrumRadius * 0.78 * ovalZ },
      { pos: new THREE.Vector3(halfLen, 0, 0), rx: centrumRadius * 1.06 * ovalY, ry: centrumRadius * 1.04 * ovalZ },
    ],
    radial,
    true,
    new THREE.Vector3(0, 1, 0),
  );
  const centrumMesh = new THREE.Mesh(centrumGeo, material);
  registerMesh(centrumMesh);
  group.add(centrumMesh);

  // Subtle ventral keel ridge on neck/dorsals for authentic theropod look
  if (!isTiny && (region === 'cervical' || region === 'dorsal')) {
    const keelGeo = createLoftedGeometry(
      [
        { pos: new THREE.Vector3(-halfLen * 0.82, -centrumRadius * 0.72, 0), rx: centrumRadius * 0.12, ry: centrumRadius * 0.16 },
        { pos: new THREE.Vector3(0, -centrumRadius * 0.82, 0), rx: centrumRadius * 0.1, ry: centrumRadius * 0.22 },
        { pos: new THREE.Vector3(halfLen * 0.82, -centrumRadius * 0.72, 0), rx: centrumRadius * 0.12, ry: centrumRadius * 0.16 },
      ],
      4,
      true,
      new THREE.Vector3(0, 0, 1),
    );
    const keelMesh = new THREE.Mesh(keelGeo, material);
    registerMesh(keelMesh);
    group.add(keelMesh);
  }

  // 2. Paired neural arch pedicles framing a real open neural canal
  const canalHalfW = centrumRadius * 0.44;
  const archTopY = centrumRadius * (ovalY + 0.34);
  for (const side of [1, -1] as const) {
    const pedGeo = createLoftedGeometry(
      [
        { pos: new THREE.Vector3(0, centrumRadius * 0.68 * ovalY, side * canalHalfW * 1.18), rx: centrumLength * 0.3, ry: centrumRadius * 0.2 },
        { pos: new THREE.Vector3(-centrumLength * 0.02, archTopY * 0.84, side * canalHalfW * 0.96), rx: centrumLength * 0.28, ry: centrumRadius * 0.18 },
        { pos: new THREE.Vector3(-centrumLength * 0.04, archTopY, side * canalHalfW * 0.22), rx: centrumLength * 0.26, ry: centrumRadius * 0.2 },
      ],
      isTiny ? 4 : 5,
      true,
      new THREE.Vector3(1, 0, 0),
    );
    const pedMesh = new THREE.Mesh(pedGeo, material);
    registerMesh(pedMesh);
    group.add(pedMesh);
  }

  // 3. Swept, laterally flattened neural spine blade with slight dorsal flare
  if (spineHeight > 0.01) {
    const baseThick = Math.max(0.012, centrumRadius * 0.16);
    const halfW = spineWidth * 0.44;
    const sweep = region === 'cervical' ? -0.14 : region === 'caudal' ? -0.32 : -0.16;
    const spineGeo = createLoftedGeometry(
      [
        { pos: new THREE.Vector3(-centrumLength * 0.04, archTopY - centrumRadius * 0.08, 0), rx: halfW * 1.02, ry: baseThick * 1.1 },
        { pos: new THREE.Vector3(-centrumLength * 0.04 + spineHeight * sweep * 0.5, archTopY + spineHeight * 0.48, 0), rx: halfW * 0.86, ry: baseThick * 0.82 },
        { pos: new THREE.Vector3(-centrumLength * 0.04 + spineHeight * sweep * 0.92, archTopY + spineHeight * 0.9, 0), rx: halfW * (region === 'dorsal' || region === 'sacral' ? 1.02 : 0.72), ry: baseThick * (region === 'dorsal' ? 1.12 : 0.78) },
        { pos: new THREE.Vector3(-centrumLength * 0.04 + spineHeight * sweep, archTopY + spineHeight, 0), rx: halfW * 0.72, ry: baseThick * 0.65 },
      ],
      5,
      true,
      new THREE.Vector3(1, 0, 0),
    );
    const spineMesh = new THREE.Mesh(spineGeo, material);
    registerMesh(spineMesh);
    group.add(spineMesh);
  }

  // 4. Paired swept, tapered transverse processes (diapophyses — zero BoxGeometry!)
  if (transverseSpan > 0.05 && !isTiny) {
    const halfSpan = transverseSpan * 0.5;
    const liftY = region === 'dorsal' ? centrumRadius * 0.34 : region === 'caudal' ? -centrumRadius * 0.05 : 0;
    const sweepBack = region === 'caudal' ? -centrumLength * 0.34 : -centrumLength * 0.14;
    for (const side of [1, -1] as const) {
      const tpGeo = createLoftedGeometry(
        [
          { pos: new THREE.Vector3(-centrumLength * 0.02, archTopY * 0.8, side * canalHalfW * 0.8), rx: centrumLength * 0.24, ry: centrumRadius * 0.16 },
          { pos: new THREE.Vector3(sweepBack * 0.5, archTopY * 0.82 + liftY * 0.55, side * halfSpan * 0.58), rx: centrumLength * 0.18, ry: centrumRadius * 0.11 },
          { pos: new THREE.Vector3(sweepBack, archTopY * 0.8 + liftY, side * halfSpan), rx: centrumLength * 0.12, ry: centrumRadius * 0.075 },
        ],
        4,
        true,
        new THREE.Vector3(1, 0, 0),
      );
      const tpMesh = new THREE.Mesh(tpGeo, material);
      registerMesh(tpMesh);
      group.add(tpMesh);
    }
  }

  // 5. Interlocking pre- and postzygopophyses
  if (!isTiny) {
    const zygY = archTopY * 0.9;
    const zygReach = region === 'caudal' ? centrumLength * 0.72 : centrumLength * 0.62;
    const zygR = Math.max(0.011, centrumRadius * 0.14);
    for (const side of [1, -1] as const) {
      // Anterior prezygopophysis projecting forward & slightly out/up
      const preGeo = createLoftedGeometry(
        [
          { pos: new THREE.Vector3(halfLen * 0.42, zygY * 0.96, side * canalHalfW * 0.72), rx: zygR * 1.1, ry: zygR * 0.85 },
          { pos: new THREE.Vector3(zygReach, zygY + zygR * 0.7, side * canalHalfW * 0.86), rx: zygR * 0.72, ry: zygR * 0.52 },
        ],
        4,
        true,
        new THREE.Vector3(0, 1, 0),
      );
      const preMesh = new THREE.Mesh(preGeo, material);
      registerMesh(preMesh);
      group.add(preMesh);

      // Posterior postzygopophysis projecting backward & slightly inward
      const postGeo = createLoftedGeometry(
        [
          { pos: new THREE.Vector3(-halfLen * 0.44, zygY, side * canalHalfW * 0.62), rx: zygR * 1.05, ry: zygR * 0.82 },
          { pos: new THREE.Vector3(-zygReach * 0.95, zygY + zygR * 0.45, side * canalHalfW * 0.52), rx: zygR * 0.68, ry: zygR * 0.48 },
        ],
        4,
        true,
        new THREE.Vector3(0, 1, 0),
      );
      const postMesh = new THREE.Mesh(postGeo, material);
      registerMesh(postMesh);
      group.add(postMesh);
    }
  }

  // 6. Y-shaped bifurcated haemal arch (chevron) on tail vertebrae
  if (chevronHeight > 0.015) {
    const cR = Math.max(0.01, centrumRadius * 0.16);
    const joinY = -centrumRadius * 0.88 - chevronHeight * 0.24;
    const tipX = -centrumLength * 0.42 - chevronHeight * 0.28;
    const tipY = -centrumRadius * 0.88 - chevronHeight;
    // Paired proximal arms embracing the ventral centrum
    for (const side of [1, -1] as const) {
      const armGeo = createLoftedGeometry(
        [
          { pos: new THREE.Vector3(-halfLen * 0.58, -centrumRadius * 0.68, side * centrumRadius * 0.44), rx: cR * 0.85, ry: cR * 0.65 },
          { pos: new THREE.Vector3(-halfLen * 0.72, joinY, side * cR * 0.22), rx: cR * 0.95, ry: cR * 0.62 },
        ],
        4,
        true,
        new THREE.Vector3(1, 0, 0),
      );
      const armMesh = new THREE.Mesh(armGeo, material);
      registerMesh(armMesh);
      group.add(armMesh);
    }
    // Swept laterally flattened distal haemal blade
    const bladeGeo = createLoftedGeometry(
      [
        { pos: new THREE.Vector3(-halfLen * 0.72, joinY + cR * 0.3, 0), rx: cR * 1.1, ry: cR * 0.72 },
        { pos: new THREE.Vector3((tipX - halfLen * 0.72) * 0.5, (joinY + tipY) * 0.5, 0), rx: cR * 1.15, ry: cR * 0.52 },
        { pos: new THREE.Vector3(tipX, tipY, 0), rx: cR * 0.78, ry: cR * 0.34 },
      ],
      4,
      true,
      new THREE.Vector3(1, 0, 0),
    );
    const bladeMesh = new THREE.Mesh(bladeGeo, material);
    registerMesh(bladeMesh);
    group.add(bladeMesh);
  }

  return group;
}

/**
 * Creates a tapered, flattened-oval dorsal rib with a bifurcated proximal head
 * (capitulum to centrum + tuberculum to transverse process).
 */
export function buildRealisticRibGroup(
  depth: number,
  width: number,
  side: 1 | -1,
  baseRadius: number,
  material: THREE.Material,
  registerMesh: (mesh: THREE.Mesh) => void,
): THREE.Group {
  const group = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, side * width * 0.14),
    new THREE.Vector3(0.01, -depth * 0.1, side * width * 0.44),
    new THREE.Vector3(-0.04, -depth * 0.38, side * width * 0.62),
    new THREE.Vector3(-0.01, -depth * 0.74, side * width * 0.5),
    new THREE.Vector3(0.1, -depth * 0.98, side * width * 0.22),
  ]);
  const segs = 7;
  const sections: LoftSection[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPointAt(t);
    const taper = THREE.MathUtils.lerp(1.05, 0.42, Math.pow(t, 0.75));
    // Flattened blade: wider along X (fore-aft) than Z (in-out)
    sections.push({
      pos: p,
      rx: baseRadius * taper * 1.38,
      ry: baseRadius * taper * 0.62,
    });
  }
  const bladeGeo = createLoftedGeometry(sections, 5, true, new THREE.Vector3(1, 0, 0));
  const bladeMesh = new THREE.Mesh(bladeGeo, material);
  registerMesh(bladeMesh);
  group.add(bladeMesh);

  // Proximal double-headed rib fork: capitulum (lower/medial) & tuberculum (upper/lateral)
  const capGeo = createLoftedGeometry(
    [
      { pos: new THREE.Vector3(0, -depth * 0.04, side * width * 0.04), rx: baseRadius * 0.78, ry: baseRadius * 0.68 },
      { pos: new THREE.Vector3(0, -depth * 0.07, side * width * 0.25), rx: baseRadius * 0.92, ry: baseRadius * 0.62 },
    ],
    4,
    true,
    new THREE.Vector3(1, 0, 0),
  );
  const capMesh = new THREE.Mesh(capGeo, material);
  registerMesh(capMesh);
  group.add(capMesh);

  const tubGeo = createLoftedGeometry(
    [
      { pos: new THREE.Vector3(0, baseRadius * 1.15, side * width * 0.22), rx: baseRadius * 0.75, ry: baseRadius * 0.65 },
      { pos: new THREE.Vector3(0, -depth * 0.04, side * width * 0.34), rx: baseRadius * 0.85, ry: baseRadius * 0.62 },
    ],
    4,
    true,
    new THREE.Vector3(1, 0, 0),
  );
  const tubMesh = new THREE.Mesh(tubGeo, material);
  registerMesh(tubMesh);
  group.add(tubMesh);

  return group;
}

/**
 * Anatomically sculpted ilium with elongated pre-/post-acetabular blades,
 * pubic/ischial peduncles, supra-acetabular crest, and an open perforated acetabulum ring.
 * Local origin (0, 0, 0) is the center of the acetabulum (hip socket).
 */
export function buildRealisticIliumGroup(
  scale: number,
  side: 1 | -1,
  material: THREE.Material,
  registerMesh: (mesh: THREE.Mesh) => void,
  variant: 'theropod' | 'sauropod' | 'ornithischian' | 'aquatic' = 'theropod',
): THREE.Group {
  const group = new THREE.Group();
  const s = scale;
  const thick = s * 0.09;
  const shape = new THREE.Shape();
  if (variant === 'sauropod') {
    shape.moveTo(0.2 * s, -0.02 * s);
    shape.lineTo(0.26 * s, -0.1 * s);
    shape.quadraticCurveTo(0.45 * s, 0.02 * s, 0.62 * s, 0.24 * s);
    shape.quadraticCurveTo(0.58 * s, 0.64 * s, 0.1 * s, 0.68 * s);
    shape.quadraticCurveTo(-0.34 * s, 0.66 * s, -0.58 * s, 0.34 * s);
    shape.quadraticCurveTo(-0.56 * s, 0.08 * s, -0.26 * s, 0.02 * s);
    shape.lineTo(-0.24 * s, -0.1 * s);
    shape.lineTo(-0.15 * s, -0.03 * s);
    shape.absarc(0, 0.02 * s, 0.175 * s, -0.22, Math.PI + 0.22, false);
    shape.closePath();
  } else if (variant === 'ornithischian') {
    shape.moveTo(0.2 * s, -0.02 * s);
    shape.lineTo(0.25 * s, -0.09 * s);
    shape.quadraticCurveTo(0.55 * s, 0.06 * s, 0.88 * s, 0.22 * s); // long anterior process
    shape.quadraticCurveTo(0.86 * s, 0.4 * s, 0.34 * s, 0.46 * s);
    shape.quadraticCurveTo(-0.18 * s, 0.48 * s, -0.78 * s, 0.34 * s);
    shape.quadraticCurveTo(-0.88 * s, 0.18 * s, -0.64 * s, 0.06 * s);
    shape.lineTo(-0.24 * s, -0.1 * s);
    shape.lineTo(-0.15 * s, -0.03 * s);
    shape.absarc(0, 0.02 * s, 0.17 * s, -0.22, Math.PI + 0.22, false);
    shape.closePath();
  } else if (variant === 'aquatic') {
    shape.moveTo(0.16 * s, -0.02 * s);
    shape.lineTo(0.22 * s, 0.24 * s);
    shape.quadraticCurveTo(0.06 * s, 0.46 * s, -0.24 * s, 0.34 * s);
    shape.lineTo(-0.28 * s, 0.04 * s);
    shape.lineTo(-0.14 * s, -0.03 * s);
    shape.absarc(0, 0.02 * s, 0.14 * s, -0.22, Math.PI + 0.22, false);
    shape.closePath();
  } else {
    // Classic theropod ilium
    shape.moveTo(0.2 * s, -0.02 * s);
    shape.lineTo(0.26 * s, -0.1 * s);
    shape.quadraticCurveTo(0.24 * s, 0.06 * s, 0.38 * s, 0.14 * s);
    shape.quadraticCurveTo(0.56 * s, 0.08 * s, 0.64 * s, 0.22 * s);
    shape.quadraticCurveTo(0.62 * s, 0.52 * s, 0.28 * s, 0.56 * s);
    shape.quadraticCurveTo(-0.18 * s, 0.58 * s, -0.58 * s, 0.44 * s);
    shape.quadraticCurveTo(-0.82 * s, 0.34 * s, -0.84 * s, 0.12 * s);
    shape.quadraticCurveTo(-0.62 * s, 0.06 * s, -0.26 * s, 0.04 * s);
    shape.lineTo(-0.24 * s, -0.12 * s);
    shape.lineTo(-0.15 * s, -0.03 * s);
    shape.absarc(0, 0.02 * s, 0.175 * s, -0.22, Math.PI + 0.22, false);
    shape.closePath();
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thick,
    bevelEnabled: true,
    bevelThickness: thick * 0.25,
    bevelSize: thick * 0.2,
    bevelSegments: 1,
    curveSegments: 6,
  });
  geo.translate(0, 0, -thick * 0.5);
  const blade = new THREE.Mesh(geo, material);
  registerMesh(blade);
  group.add(blade);

  // Raised supra-acetabular rim overhanging the hip socket laterally
  const rimCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.2 * s, -0.02 * s, side * thick * 0.55),
    new THREE.Vector3(0.14 * s, 0.19 * s, side * thick * 1.15),
    new THREE.Vector3(-0.02 * s, 0.23 * s, side * thick * 1.25),
    new THREE.Vector3(-0.19 * s, 0.13 * s, side * thick * 1.0),
    new THREE.Vector3(-0.21 * s, -0.06 * s, side * thick * 0.55),
  ]);
  const rimSections: LoftSection[] = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const w = s * (0.038 + Math.sin(t * Math.PI) * 0.022);
    rimSections.push({ pos: rimCurve.getPointAt(t), rx: w, ry: w * 0.85 });
  }
  const rimGeo = createLoftedGeometry(rimSections, 5, true, new THREE.Vector3(0, 0, 1));
  const rimMesh = new THREE.Mesh(rimGeo, material);
  registerMesh(rimMesh);
  group.add(rimMesh);

  return group;
}

/**
 * Sculpted pubis (curved shaft + optional crescent extruded pubic boot for theropods — NO BoxGeometry!).
 */
export function buildRealisticPubisGroup(
  start: THREE.Vector3,
  end: THREE.Vector3,
  scale: number,
  material: THREE.Material,
  registerMesh: (mesh: THREE.Mesh) => void,
  withBoot = true,
): THREE.Group {
  const group = new THREE.Group();
  const mid = start.clone().lerp(end, 0.5).add(new THREE.Vector3(-scale * 0.06, 0, 0));
  const shaftGeo = createLoftedGeometry(
    [
      { pos: start.clone(), rx: scale * 0.135, ry: scale * 0.088 },
      { pos: start.clone().lerp(mid, 0.5), rx: scale * 0.095, ry: scale * 0.065 },
      { pos: mid, rx: scale * 0.072, ry: scale * 0.056 },
      { pos: mid.clone().lerp(end, 0.6), rx: scale * 0.078, ry: scale * 0.058 },
      { pos: end.clone(), rx: scale * (withBoot ? 0.115 : 0.145), ry: scale * (withBoot ? 0.068 : 0.095) },
    ],
    6,
    true,
    new THREE.Vector3(1, 0, 0),
  );
  const shaftMesh = new THREE.Mesh(shaftGeo, material);
  registerMesh(shaftMesh);
  group.add(shaftMesh);

  if (withBoot) {
    const bootShape = new THREE.Shape();
    bootShape.moveTo(-0.34 * scale, 0.04 * scale);
    bootShape.quadraticCurveTo(-0.14 * scale, 0.13 * scale, 0.08 * scale, 0.1 * scale);
    bootShape.quadraticCurveTo(0.24 * scale, 0.07 * scale, 0.28 * scale, -0.02 * scale);
    bootShape.quadraticCurveTo(0.18 * scale, -0.14 * scale, -0.04 * scale, -0.13 * scale);
    bootShape.quadraticCurveTo(-0.26 * scale, -0.1 * scale, -0.34 * scale, 0.04 * scale);
    bootShape.closePath();

    const bootThick = scale * 0.12;
    const bootGeo = new THREE.ExtrudeGeometry(bootShape, {
      depth: bootThick,
      bevelEnabled: true,
      bevelThickness: bootThick * 0.22,
      bevelSize: bootThick * 0.16,
      bevelSegments: 1,
      curveSegments: 6,
    });
    bootGeo.translate(0, 0, -bootThick * 0.5);
    const bootMesh = new THREE.Mesh(bootGeo, material);
    bootMesh.position.copy(end).add(new THREE.Vector3(0.02 * scale, -0.04 * scale, 0));
    bootMesh.rotation.z = 0.22;
    registerMesh(bootMesh);
    group.add(bootMesh);
  }

  return group;
}

/**
 * Ornithischian bird-hipped pubis: forward prepubic blade + backward slender postpubis
 * running parallel beneath the ischium.
 */
export function buildOrnithischianPubisGroup(
  hipPos: THREE.Vector3,
  ischEnd: THREE.Vector3,
  scale: number,
  material: THREE.Material,
  registerMesh: (mesh: THREE.Mesh) => void,
): THREE.Group {
  const group = new THREE.Group();
  const s = scale;
  // Forward prepubic blade
  const preMesh = new THREE.Mesh(
    createLoftedGeometry(
      [
        { pos: hipPos.clone(), rx: s * 0.1, ry: s * 0.055 },
        { pos: hipPos.clone().add(new THREE.Vector3(s * 0.34, -s * 0.14, 0)), rx: s * 0.095, ry: s * 0.04 },
        { pos: hipPos.clone().add(new THREE.Vector3(s * 0.62, -s * 0.24, 0)), rx: s * 0.13, ry: s * 0.032 },
      ],
      5,
      true,
      new THREE.Vector3(0, 1, 0),
    ),
    material,
  );
  registerMesh(preMesh);
  group.add(preMesh);

  // Backward slender postpubic rod sweeping parallel beneath the ischium
  const postEnd = ischEnd.clone().add(new THREE.Vector3(0.06 * s, -0.1 * s, 0));
  const postMid = hipPos.clone().lerp(postEnd, 0.5).add(new THREE.Vector3(0, -0.08 * s, 0));
  const postMesh = new THREE.Mesh(
    createLoftedGeometry(
      [
        { pos: hipPos.clone().add(new THREE.Vector3(0, -0.06 * s, 0)), rx: s * 0.06, ry: s * 0.04 },
        { pos: postMid, rx: s * 0.036, ry: s * 0.028 },
        { pos: postEnd, rx: s * 0.028, ry: s * 0.024 },
      ],
      4,
      true,
      new THREE.Vector3(0, 1, 0),
    ),
    material,
  );
  registerMesh(postMesh);
  group.add(postMesh);
  return group;
}

/**
 * Sculpted theropod ischium (curved flattened blade with anterior obturator process & distal foot).
 */
export function buildRealisticIschiumGroup(
  start: THREE.Vector3,
  end: THREE.Vector3,
  scale: number,
  material: THREE.Material,
  registerMesh: (mesh: THREE.Mesh) => void,
): THREE.Group {
  const group = new THREE.Group();
  const mid = start.clone().lerp(end, 0.5).add(new THREE.Vector3(0, -scale * 0.04, 0));
  const shaftGeo = createLoftedGeometry(
    [
      { pos: start.clone(), rx: scale * 0.125, ry: scale * 0.072 },
      { pos: start.clone().lerp(mid, 0.45), rx: scale * 0.088, ry: scale * 0.052 },
      { pos: mid, rx: scale * 0.058, ry: scale * 0.042 },
      { pos: mid.clone().lerp(end, 0.65), rx: scale * 0.062, ry: scale * 0.042 },
      { pos: end.clone(), rx: scale * 0.095, ry: scale * 0.052 },
    ],
    6,
    true,
    new THREE.Vector3(0, 1, 0),
  );
  const shaftMesh = new THREE.Mesh(shaftGeo, material);
  registerMesh(shaftMesh);
  group.add(shaftMesh);

  // Subtle anterior obturator flange near proximal third
  const obtPos = start.clone().lerp(end, 0.26).add(new THREE.Vector3(scale * 0.075, -scale * 0.03, 0));
  const obtGeo = createLoftedGeometry(
    [
      { pos: obtPos.clone().add(new THREE.Vector3(-scale * 0.04, scale * 0.04, 0)), rx: scale * 0.048, ry: scale * 0.03 },
      { pos: obtPos.clone().add(new THREE.Vector3(scale * 0.07, -scale * 0.05, 0)), rx: scale * 0.062, ry: scale * 0.028 },
    ],
    4,
    true,
    new THREE.Vector3(0, 1, 0),
  );
  const obtMesh = new THREE.Mesh(obtGeo, material);
  registerMesh(obtMesh);
  group.add(obtMesh);

  return group;
}

/**
 * Curved, ribcage-hugging scapulocoracoid (eliminates flat plank scapula + SphereGeometry coracoid).
 * Local origin (0, 0, 0) sits near the scapulocoracoid glenoid socket.
 * `bladePitch` (radians above horizontal) keeps the distal blade hugging the ribcage
 * strictly at or below the dorsal spines across tall-shouldered sauropods and theropods alike.
 */
export function buildRealisticScapulocoracoid(
  length: number,
  side: 1 | -1,
  material: THREE.Material,
  registerMesh: (mesh: THREE.Mesh) => void,
  bladePitch = 0.78,
  bladeWidthScale = 1.0,
): THREE.Group {
  const group = new THREE.Group();
  const L = length;
  const wS = bladeWidthScale;
  const bladeGroup = new THREE.Group();
  // Rotate blade backward toward -X so the tip stays below the dorsal spine ridge
  // while the glenoid/coracoid stays anchored cleanly at (0, 0, 0)!
  const defaultPitch = 0.82; // natural ~47 deg rise of raw blade points
  bladeGroup.rotation.z = defaultPitch - bladePitch;

  // Curved scapular blade sweeping up-and-back AND arching laterally over the ribcage
  const scapSections: LoftSection[] = [
    { pos: new THREE.Vector3(0.01 * L, 0.0, 0.0), rx: 0.135 * L * wS, ry: 0.038 * L }, // broad glenoid/acromial base
    { pos: new THREE.Vector3(-0.14 * L, 0.16 * L, side * 0.038 * L), rx: 0.08 * L * wS, ry: 0.03 * L }, // narrow neck
    { pos: new THREE.Vector3(-0.34 * L, 0.38 * L, side * 0.062 * L), rx: 0.086 * L * wS, ry: 0.026 * L }, // bowing over rib belly
    { pos: new THREE.Vector3(-0.56 * L, 0.62 * L, side * 0.056 * L), rx: 0.112 * L * wS, ry: 0.023 * L }, // widening strap
    { pos: new THREE.Vector3(-0.74 * L, 0.8 * L, side * 0.026 * L), rx: 0.125 * L * wS, ry: 0.02 * L }, // curving back inward
    { pos: new THREE.Vector3(-0.8 * L, 0.86 * L, side * 0.01 * L), rx: 0.082 * L * wS, ry: 0.015 * L }, // rounded tip
  ];
  const scapGeo = createLoftedGeometry(scapSections, 6, true, new THREE.Vector3(1, 0.4, 0));
  const scapMesh = new THREE.Mesh(scapGeo, material);
  registerMesh(scapMesh);
  bladeGroup.add(scapMesh);

  // Subtle acromial process flaring forward near base
  const acromGeo = createLoftedGeometry(
    [
      { pos: new THREE.Vector3(0.0, 0.05 * L, side * 0.01 * L), rx: 0.06 * L * wS, ry: 0.03 * L },
      { pos: new THREE.Vector3(0.1 * L, 0.095 * L, side * 0.016 * L), rx: 0.044 * L * wS, ry: 0.02 * L },
    ],
    4,
    true,
    new THREE.Vector3(0, 1, 0),
  );
  const acromMesh = new THREE.Mesh(acromGeo, material);
  registerMesh(acromMesh);
  bladeGroup.add(acromMesh);
  group.add(bladeGroup);

  // Curved crescent coracoid plate (zero SphereGeometry disc!), overlapping smoothly into scapula neck
  const corShape = new THREE.Shape();
  corShape.moveTo(-0.08 * L, 0.06 * L);
  corShape.lineTo(0.095 * L, 0.1 * L);
  corShape.quadraticCurveTo(0.195 * L, 0.015 * L, 0.165 * L, -0.115 * L);
  corShape.quadraticCurveTo(0.1 * L, -0.195 * L, 0.015 * L, -0.18 * L);
  corShape.quadraticCurveTo(-0.025 * L, -0.095 * L, -0.075 * L, -0.04 * L);
  corShape.closePath();

  const corThick = 0.052 * L;
  const corGeo = new THREE.ExtrudeGeometry(corShape, {
    depth: corThick,
    bevelEnabled: true,
    bevelThickness: corThick * 0.24,
    bevelSize: corThick * 0.18,
    bevelSegments: 1,
    curveSegments: 8,
  });
  corGeo.translate(0, 0, -corThick * 0.5);
  // Subtle medial wrap matching the front of the ribcage
  const posAttr = corGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    if (x > 0.04 * L) {
      const t = (x - 0.04 * L) / (0.16 * L);
      posAttr.setZ(i, posAttr.getZ(i) - side * t * t * 0.036 * L);
    }
  }
  corGeo.computeVertexNormals();

  const corMesh = new THREE.Mesh(corGeo, material);
  corMesh.position.set(0.02 * L, -0.015 * L, -side * 0.004 * L);
  registerMesh(corMesh);
  group.add(corMesh);

  return group;
}

/**
 * Anatomical theropod femur built directly in world space between `hipSocket` (acetabulum)
 * and `knee`: includes in-turned medial head & neck, greater/lesser trochanter,
 * posterior 4th trochanter, slight sigmoid bow, and paired distal condyles.
 */
export function createRealisticFemurGeometry(
  hipSocket: THREE.Vector3,
  knee: THREE.Vector3,
  radius: number,
  side: 1 | -1,
  isColumnar = false,
): THREE.BufferGeometry {
  const shaftTop = new THREE.Vector3(
    hipSocket.x,
    hipSocket.y - radius * 0.35,
    side * (Math.abs(hipSocket.z) + radius * (isColumnar ? 0.85 : 1.15)),
  );
  const dir = knee.clone().sub(shaftTop);
  const len = dir.length();
  const unit = dir.clone().normalize();
  const p = (t: number) => shaftTop.clone().addScaledVector(unit, len * t);
  const fwd = new THREE.Vector3(1, 0, 0);
  const bow = isColumnar ? 0.14 : 0.32;

  const sections: LoftSection[] = [
    // In-turned femoral head plugging straight into the open acetabulum
    { pos: hipSocket.clone(), rx: radius * 0.85, ry: radius * 0.92 },
    // Constricted femoral neck swinging laterally out to the greater trochanter
    { pos: hipSocket.clone().lerp(shaftTop, 0.55).add(new THREE.Vector3(0, radius * 0.12, 0)), rx: radius * 0.72, ry: radius * 0.68 },
    // Greater & lesser trochanter shelf
    { pos: p(0.04), rx: radius * 1.38, ry: radius * 1.08, offsetN: radius * (isColumnar ? 0.08 : 0.2) },
    // Upper shaft tapering
    { pos: p(0.18), rx: radius * 1.08, ry: radius * 0.98 },
    // Fourth trochanter posterior muscle flange
    { pos: p(0.36), rx: radius * (isColumnar ? 1.12 : 1.24), ry: radius * 0.96, offsetN: -radius * (isColumnar ? 0.14 : 0.28) },
    // Mid-shaft with subtle anterior sigmoid bow
    { pos: p(0.55).add(new THREE.Vector3(radius * bow, 0, 0)), rx: radius * (isColumnar ? 1.0 : 0.92), ry: radius * (isColumnar ? 0.95 : 0.88) },
    // Distal flare
    { pos: p(0.8), rx: radius * 1.18, ry: radius * 1.18, offsetN: -radius * 0.1 },
    // Paired distal condyles (tibial/fibular condyles separated by intercondylar groove)
    { pos: p(0.95).add(new THREE.Vector3(-radius * 0.12, 0, 0)), rx: radius * 1.32, ry: radius * 1.52, condyleIndent: 0.26 },
    { pos: knee.clone(), rx: radius * 0.95, ry: radius * 1.18, condyleIndent: 0.24 },
  ];
  return createLoftedGeometry(sections, 7, true, fwd);
}

/**
 * Anatomical tibia with flared proximal plateau, anterior cnemial crest, and asymmetric distal malleoli.
 */
export function createRealisticTibiaGeometry(
  knee: THREE.Vector3,
  ankle: THREE.Vector3,
  radius: number,
  isColumnar = false,
): THREE.BufferGeometry {
  const dir = ankle.clone().sub(knee);
  const len = dir.length();
  const unit = dir.clone().normalize();
  const p = (t: number) => knee.clone().addScaledVector(unit, len * t);
  const crest = isColumnar ? 0.22 : 0.56;
  const sections: LoftSection[] = [
    { pos: knee.clone(), rx: radius * 1.48, ry: radius * 1.28, offsetN: radius * 0.22 },
    // Prominent anterior cnemial crest
    { pos: p(0.1), rx: radius * (isColumnar ? 1.38 : 1.72), ry: radius * 1.15, offsetN: radius * crest },
    { pos: p(0.24), rx: radius * 1.08, ry: radius * 0.98, offsetN: radius * 0.12 },
    { pos: p(0.52), rx: radius * (isColumnar ? 0.96 : 0.86), ry: radius * 0.92 },
    { pos: p(0.8), rx: radius * 1.08, ry: radius * 1.24 },
    // Distal astragalar flare (wide side-to-side, narrower fore-aft)
    { pos: p(0.94), rx: radius * 1.02, ry: radius * 1.48, condyleIndent: 0.18 },
    { pos: ankle.clone(), rx: radius * 0.85, ry: radius * 1.28, condyleIndent: 0.18 },
  ];
  return createLoftedGeometry(sections, 6, true, new THREE.Vector3(1, 0, 0));
}

/**
 * Slender bowed fibula splint flattening toward the distal ankle.
 */
export function createRealisticFibulaGeometry(
  start: THREE.Vector3,
  end: THREE.Vector3,
  radius: number,
): THREE.BufferGeometry {
  const mid = start.clone().lerp(end, 0.45);
  return createLoftedGeometry(
    [
      { pos: start.clone(), rx: radius * 1.45, ry: radius * 0.85 },
      { pos: start.clone().lerp(mid, 0.5), rx: radius * 1.05, ry: radius * 0.72 },
      { pos: mid, rx: radius * 0.82, ry: radius * 0.65 },
      { pos: end.clone(), rx: radius * 0.88, ry: radius * 0.7 },
    ],
    5,
    true,
    new THREE.Vector3(1, 0, 0),
  );
}

/**
 * Anatomical theropod humerus with bulbous head, prominent anterior deltopectoral crest,
 * axial twist, and paired distal elbow condyles.
 */
export function createRealisticHumerusGeometry(
  glenoid: THREE.Vector3,
  elbow: THREE.Vector3,
  radius: number,
  side: 1 | -1,
): THREE.BufferGeometry {
  const dir = elbow.clone().sub(glenoid);
  const len = dir.length();
  const unit = dir.clone().normalize();
  const p = (t: number) => glenoid.clone().addScaledVector(unit, len * t);
  const sections: LoftSection[] = [
    { pos: glenoid.clone(), rx: radius * 1.32, ry: radius * 1.52, offsetN: -radius * 0.12 },
    // Iconic projecting deltopectoral crest
    { pos: p(0.24), rx: radius * 1.72, ry: radius * 0.92, offsetN: radius * 0.62, twist: side * 0.12 },
    { pos: p(0.45), rx: radius * 0.96, ry: radius * 0.88, twist: side * 0.25 },
    { pos: p(0.72), rx: radius * 0.92, ry: radius * 1.05, twist: side * 0.35 },
    // Paired distal condyles
    { pos: p(0.92), rx: radius * 0.98, ry: radius * 1.48, twist: side * 0.38, condyleIndent: 0.24 },
    { pos: elbow.clone(), rx: radius * 0.84, ry: radius * 1.24, twist: side * 0.38, condyleIndent: 0.22 },
  ];
  return createLoftedGeometry(sections, 7, true, new THREE.Vector3(1, 0, 0));
}

/**
 * Ulna with distinct posterior olecranon elbow process.
 */
export function createRealisticUlnaGeometry(
  elbow: THREE.Vector3,
  wrist: THREE.Vector3,
  radius: number,
): THREE.BufferGeometry {
  const dir = wrist.clone().sub(elbow).normalize();
  const olecranonTip = elbow.clone().addScaledVector(dir, -radius * 2.2).add(new THREE.Vector3(-radius * 0.8, 0, 0));
  const mid = elbow.clone().lerp(wrist, 0.5).add(new THREE.Vector3(-radius * 0.4, 0, 0));
  return createLoftedGeometry(
    [
      { pos: olecranonTip, rx: radius * 0.95, ry: radius * 0.72 },
      { pos: elbow.clone(), rx: radius * 1.38, ry: radius * 0.95 },
      { pos: mid, rx: radius * 0.72, ry: radius * 0.68 },
      { pos: wrist.clone(), rx: radius * 0.96, ry: radius * 0.88 },
    ],
    5,
    true,
    new THREE.Vector3(1, 0, 0),
  );
}

/**
 * Laterally compressed, curved blade claw ungual oriented from `base` along `forwardDir`,
 * curving downward toward `downDir` (eliminates straight ConeGeometry claws).
 */
export function createClawUngualGeometry(
  base: THREE.Vector3,
  forwardDir: THREE.Vector3,
  downDir: THREE.Vector3,
  length: number,
  height: number,
  thickness: number,
  curveDrop = 0.58,
): THREE.BufferGeometry {
  const f = forwardDir.clone().normalize();
  const d = downDir.clone().normalize();
  const sections: LoftSection[] = [
    { pos: base.clone(), rx: height * 0.54, ry: thickness * 0.5 },
    { pos: base.clone().addScaledVector(f, length * 0.36).addScaledVector(d, length * curveDrop * 0.14), rx: height * 0.44, ry: thickness * 0.38 },
    { pos: base.clone().addScaledVector(f, length * 0.7).addScaledVector(d, length * curveDrop * 0.48), rx: height * 0.25, ry: thickness * 0.22 },
    { pos: base.clone().addScaledVector(f, length * 0.96).addScaledVector(d, length * curveDrop), rx: height * 0.055, ry: thickness * 0.045 },
  ];
  return createLoftedGeometry(sections, 5, true, d);
}

/**
 * Arched columnar quadruped foot/hand (replaces CylinderGeometry hockey-puck!):
 * low carpal/tarsal bridge + semi-circular colonnade of 4 stout metatarsals/metacarpals
 * + short stubby phalanges/hoof unguals planted cleanly on y = 0.
 */
export function buildQuadrupedFootGroup(
  jointPos: THREE.Vector3,
  jointRadius: number,
  footLength: number,
  toeSpread: number,
  toeCount: number,
  withExtendedToes: boolean,
  material: THREE.Material,
  registerMesh: (mesh: THREE.Mesh) => void,
): THREE.Group {
  const group = new THREE.Group();
  const padH = Math.max(0.08, jointPos.y);
  const colR = Math.max(0.024, jointRadius * 0.34);

  // Low sculpted carpal/tarsal bridge under distal tibia/radius
  const capGeo = createLoftedGeometry(
    [
      { pos: new THREE.Vector3(jointPos.x - colR * 0.2, padH * 0.94, jointPos.z - toeSpread * 0.38), rx: jointRadius * 0.65, ry: padH * 0.18 },
      { pos: new THREE.Vector3(jointPos.x + colR * 0.25, padH * 1.0, jointPos.z), rx: jointRadius * 0.85, ry: padH * 0.22 },
      { pos: new THREE.Vector3(jointPos.x - colR * 0.2, padH * 0.94, jointPos.z + toeSpread * 0.38), rx: jointRadius * 0.65, ry: padH * 0.18 },
    ],
    5,
    true,
    new THREE.Vector3(1, 0, 0),
  );
  const capMesh = new THREE.Mesh(capGeo, material);
  registerMesh(capMesh);
  group.add(capMesh);

  // Semi-circular horseshoe arch of stout columnar metacarpals / metatarsals planted on y = 0
  for (let i = 0; i < toeCount; i++) {
    const t = toeCount === 1 ? 0 : (i / (toeCount - 1)) * 2 - 1; // -1..+1
    const angle = t * (withExtendedToes ? 0.95 : 1.15);
    const topPos = new THREE.Vector3(
      jointPos.x + Math.cos(angle) * jointRadius * 0.72,
      padH * 0.9,
      jointPos.z + Math.sin(angle) * toeSpread * 0.38,
    );
    const botPos = new THREE.Vector3(
      jointPos.x + Math.cos(angle) * (footLength * 0.34 + jointRadius * 0.45),
      colR * 0.95,
      jointPos.z + Math.sin(angle) * toeSpread * 0.52,
    );
    const midPos = topPos.clone().lerp(botPos, 0.5);
    const boneGeo = createLoftedGeometry(
      [
        { pos: topPos, rx: colR * 1.08, ry: colR * 0.98 },
        { pos: midPos, rx: colR * 0.82, ry: colR * 0.78 },
        { pos: botPos, rx: colR * 1.18, ry: colR * 1.04 },
      ],
      5,
      true,
      new THREE.Vector3(1, 0, 0),
    );
    const boneMesh = new THREE.Mesh(boneGeo, material);
    registerMesh(boneMesh);
    group.add(boneMesh);

    // Short splayed stubby phalanx + rounded hoof ungual hugging y = 0
    const fwd = new THREE.Vector3(Math.cos(angle * 0.7), 0, Math.sin(angle * 0.7)).normalize();
    const toeLen = footLength * (withExtendedToes ? 0.32 : 0.16);
    const toeTip = new THREE.Vector3(
      botPos.x + fwd.x * toeLen,
      Math.max(colR * 0.65, 0.015),
      botPos.z + fwd.z * toeLen,
    );
    const toeGeo = createLoftedGeometry(
      [
        { pos: botPos, rx: colR * 0.92, ry: colR * 0.75 },
        { pos: botPos.clone().lerp(toeTip, 0.55), rx: colR * 0.74, ry: colR * 0.58 },
        { pos: toeTip, rx: colR * 0.88, ry: colR * 0.46 },
      ],
      5,
      true,
      new THREE.Vector3(0, 1, 0),
    );
    const toeMesh = new THREE.Mesh(toeGeo, material);
    registerMesh(toeMesh);
    group.add(toeMesh);
  }
  return group;
}
