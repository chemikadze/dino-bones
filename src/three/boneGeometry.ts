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
 * Creates a rounded-conical osteoderm armor scute for ankylosaurs / nodosaurs.
 */
export function createOsteodermScuteGeometry(scale: number): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(scale, scale * 0.68, 7);
  geo.scale(1.25, 1, 0.85);
  return geo;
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
  const up = new THREE.Vector3(0, 1, 0);
  const placeSegment = (
    start: THREE.Vector3,
    end: THREE.Vector3,
    r: number,
    flare = 1.35,
    segMat: THREE.Material = mat,
    segRegister: (mesh: THREE.Mesh) => void = register,
  ) => {
    const segLen = Math.max(0.02, start.distanceTo(end));
    const geo = createLongBoneGeometry(segLen, r, flare);
    const mesh = new THREE.Mesh(geo, segMat);
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    const dir = end.clone().sub(start).normalize();
    mesh.quaternion.setFromUnitVectors(up, dir);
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

  // 4. Five articulated hydrofoil digit rays sweeping symmetrically outward & backward
  const rays = 5;
  const rayLengths = [0.46, 0.56, 0.54, 0.44, 0.32];
  const sweepBack = [0.06, 0.2, 0.34, 0.48, 0.62]; // always negative X (posterior), never flipped!
  for (let i = 0; i < rays; i++) {
    const t = i / (rays - 1);
    const root = new THREE.Vector3().lerpVectors(wristFront, wristBack, t);
    const rayLen = length * rayLengths[i];
    const sweep = sweepBack[i];
    const mid = root.clone().add(
      new THREE.Vector3(
        -rayLen * 0.46 * Math.sin(sweep),
        -length * 0.025,
        side * rayLen * 0.52 * Math.cos(sweep),
      ),
    );
    const tip = mid.clone().add(
      new THREE.Vector3(
        -rayLen * 0.52 * Math.sin(sweep + 0.16),
        -length * 0.03,
        side * rayLen * 0.46 * Math.cos(sweep + 0.16),
      ),
    );
    const baseR = width * (0.115 - Math.abs(t - 0.3) * 0.028);
    placeSegment(root, mid, baseR, 1.25, parts?.paddleMat ?? mat, parts?.registerPaddle ?? register);
    placeSegment(mid, tip, baseR * 0.72, 1.18, parts?.paddleMat ?? mat, parts?.registerPaddle ?? register);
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
