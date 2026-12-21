import * as THREE from 'three';
import { createLoftedGeometry, type LoftSection } from './boneGeometry';

/**
 * Low-poly curved, laterally compressed ziphodont blade tooth oriented with
 * crown base at (0,0,0) pointing along +Y (`pointUp = true` for lower jaw, `false` for upper jaw)
 * and curving backward toward -X.
 */
function createBladeToothGeometry(
  length: number,
  width: number,
  thickness: number,
  pointUp: boolean,
): THREE.BufferGeometry {
  const s = pointUp ? 1 : -1;
  const sections: LoftSection[] = [
    { pos: new THREE.Vector3(0, 0, 0), rx: width * 0.55, ry: thickness * 0.52 },
    { pos: new THREE.Vector3(-length * 0.08, s * length * 0.42, 0), rx: width * 0.44, ry: thickness * 0.38 },
    { pos: new THREE.Vector3(-length * 0.24, s * length * 0.78, 0), rx: width * 0.24, ry: thickness * 0.2 },
    { pos: new THREE.Vector3(-length * 0.4, s * length * 1.0, 0), rx: width * 0.055, ry: thickness * 0.048 },
  ];
  return createLoftedGeometry(sections, 5, true, new THREE.Vector3(1, 0, 0));
}

/**
 * Lateral half-width curve for Allosaurus cranium in normalized coordinates:
 * u = x / sx in [-0.48 (occiput) .. +0.52 (premaxilla tip)].
 * Wide across quadrates & braincase, gently pinched pre-orbitally, rounded snout tip.
 */
function allosaurusHalfWidth(u: number, sz: number): number {
  const t = THREE.MathUtils.clamp((u + 0.48) / 1.0, 0, 1); // 0 rear -> 1 snout tip
  const base =
    t < 0.22
      ? THREE.MathUtils.lerp(0.42, 0.5, Math.sin((t / 0.22) * Math.PI * 0.5))
      : THREE.MathUtils.lerp(0.5, 0.135, Math.pow((t - 0.22) / 0.78, 0.85));
  return base * sz;
}

/**
 * Curves the dorsal edge of the cheek/snout slightly inward toward the midline
 * so the skull reads as an arched 3D dome instead of vertical slab walls.
 */
function dorsalArchFactor(u: number, v: number): number {
  const h = THREE.MathUtils.clamp((v + 0.06) / 0.5, 0, 1);
  const snoutWeight = THREE.MathUtils.clamp((u + 0.25) / 0.75, 0.25, 1);
  return 1 - Math.pow(h, 1.55) * (0.28 + 0.16 * snoutWeight);
}

/**
 * Deforms a planar extruded wall along the lateral width curve & dorsal arch tuck
 * without flipping winding order (pure translation/shear along Z).
 */
function warpSkullWall(
  geo: THREE.BufferGeometry,
  side: 1 | -1,
  sx: number,
  sy: number,
  sz: number,
  offsetZ = 0,
): void {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const u = x / sx;
    const v = y / sy;
    const w = allosaurusHalfWidth(u, sz) * dorsalArchFactor(u, v) + offsetZ;
    pos.setZ(i, z + side * w);
  }
  geo.computeVertexNormals();
}

/**
 * Builds a low-poly, mobile-friendly 3D hollow-frame Allosaurus ("Big Al", MOR 693)
 * cranium & bifurcated mandible:
 * - Separate laterally tapered left/right cranial walls with organic fenestrae
 *   (naris, maxillary fenestra, antorbital fenestra, keyhole orbit, lateral temporal fenestra)
 * - Hollow interior bridged by dorsal nasal/frontal roof, occipital braincase wall & condyle,
 *   and anterior premaxillary snout arch
 * - Sculpted lacrimal brow hornlets, nasal ridges, postorbital brow, and angled quadrate hinge
 * - Separate left/right curved mandibular rami meeting at the symphysis chin
 * - Curved ziphodont blade teeth in both upper and lower jaws
 */
export function buildAllosaurusSkullAndJaw(
  scale: [number, number, number],
  skullMat: THREE.Material,
  jawMat: THREE.Material,
  registerSkull: (mesh: THREE.Mesh) => void,
  registerJaw: (mesh: THREE.Mesh) => void,
): { skullGroup: THREE.Group; jawGroup: THREE.Group } {
  const [sx, sy, sz] = scale;
  const skullGroup = new THREE.Group();
  const jawGroup = new THREE.Group();

  // ---- 1. LATERAL CRANIUM WALL PROFILE (with organic diapsid fenestrae) ----
  const makeWallShape = () => {
    const s = new THREE.Shape();
    s.moveTo(-0.46 * sx, -0.07 * sy);
    s.lineTo(-0.45 * sx, 0.34 * sy);
    s.quadraticCurveTo(-0.36 * sx, 0.45 * sy, -0.22 * sx, 0.44 * sy);
    s.quadraticCurveTo(-0.08 * sx, 0.41 * sy, 0.08 * sx, 0.37 * sy);
    s.quadraticCurveTo(0.28 * sx, 0.31 * sy, 0.44 * sx, 0.2 * sy);
    s.quadraticCurveTo(0.53 * sx, 0.13 * sy, 0.525 * sx, 0.01 * sy);
    s.quadraticCurveTo(0.51 * sx, -0.065 * sy, 0.44 * sx, -0.07 * sy);
    s.quadraticCurveTo(0.18 * sx, -0.095 * sy, -0.1 * sx, -0.045 * sy);
    s.quadraticCurveTo(-0.32 * sx, -0.025 * sy, -0.46 * sx, -0.07 * sy);
    s.closePath();

    // Lateral temporal fenestra (tall slightly pinched kidney/hourglass opening)
    const ltf = new THREE.Path();
    ltf.moveTo(-0.38 * sx, 0.05 * sy);
    ltf.quadraticCurveTo(-0.4 * sx, 0.22 * sy, -0.34 * sx, 0.35 * sy);
    ltf.quadraticCurveTo(-0.27 * sx, 0.36 * sy, -0.25 * sx, 0.27 * sy);
    ltf.quadraticCurveTo(-0.28 * sx, 0.18 * sy, -0.24 * sx, 0.08 * sy);
    ltf.quadraticCurveTo(-0.31 * sx, 0.02 * sy, -0.38 * sx, 0.05 * sy);
    s.holes.push(ltf);

    // Keyhole-shaped orbit (classic Allosaurus tall eye socket)
    const orbit = new THREE.Path();
    orbit.moveTo(-0.18 * sx, 0.12 * sy);
    orbit.quadraticCurveTo(-0.21 * sx, 0.24 * sy, -0.15 * sx, 0.34 * sy);
    orbit.quadraticCurveTo(-0.07 * sx, 0.36 * sy, -0.04 * sx, 0.27 * sy);
    orbit.quadraticCurveTo(-0.06 * sx, 0.19 * sy, -0.08 * sx, 0.09 * sy);
    orbit.quadraticCurveTo(-0.14 * sx, 0.05 * sy, -0.18 * sx, 0.12 * sy);
    s.holes.push(orbit);

    // Large triangular-teardrop antorbital fenestra
    const aof = new THREE.Path();
    aof.moveTo(0.01 * sx, 0.06 * sy);
    aof.quadraticCurveTo(-0.01 * sx, 0.2 * sy, 0.03 * sx, 0.31 * sy);
    aof.quadraticCurveTo(0.14 * sx, 0.27 * sy, 0.23 * sx, 0.13 * sy);
    aof.quadraticCurveTo(0.22 * sx, 0.04 * sy, 0.12 * sx, 0.04 * sy);
    aof.quadraticCurveTo(0.05 * sx, 0.035 * sy, 0.01 * sx, 0.06 * sy);
    s.holes.push(aof);

    // Small anterior maxillary fenestra
    const mf = new THREE.Path();
    mf.moveTo(0.27 * sx, 0.09 * sy);
    mf.quadraticCurveTo(0.26 * sx, 0.17 * sy, 0.31 * sx, 0.18 * sy);
    mf.quadraticCurveTo(0.35 * sx, 0.14 * sy, 0.33 * sx, 0.07 * sy);
    mf.quadraticCurveTo(0.3 * sx, 0.065 * sy, 0.27 * sx, 0.09 * sy);
    s.holes.push(mf);

    // External naris (elongated nostril opening near snout tip)
    const naris = new THREE.Path();
    naris.moveTo(0.38 * sx, 0.07 * sy);
    naris.quadraticCurveTo(0.38 * sx, 0.16 * sy, 0.43 * sx, 0.15 * sy);
    naris.quadraticCurveTo(0.49 * sx, 0.11 * sy, 0.47 * sx, 0.04 * sy);
    naris.quadraticCurveTo(0.42 * sx, 0.035 * sy, 0.38 * sx, 0.07 * sy);
    s.holes.push(naris);

    return s;
  };

  const wallThick = 0.088 * sz;
  const wallShape = makeWallShape();
  for (const side of [1, -1] as const) {
    const wallGeo = new THREE.ExtrudeGeometry(wallShape, {
      depth: wallThick,
      bevelEnabled: true,
      bevelThickness: wallThick * 0.2,
      bevelSize: 0.014 * sy,
      bevelSegments: 1,
      curveSegments: 5,
    });
    wallGeo.translate(0, 0, -wallThick * 0.5);
    warpSkullWall(wallGeo, side, sx, sy, sz);
    const wallMesh = new THREE.Mesh(wallGeo, skullMat);
    registerSkull(wallMesh);
    skullGroup.add(wallMesh);
  }

  // ---- 2. CONNECTING ROOF, SNOUT ARCH & OCCIPITAL BRAINCASE ----
  const roofPts: Array<{ u: number; v: number; thick: number }> = [
    { u: -0.42, v: 0.38, thick: 0.055 },
    { u: -0.22, v: 0.435, thick: 0.052 },
    { u: -0.02, v: 0.39, thick: 0.048 },
    { u: 0.18, v: 0.33, thick: 0.045 },
    { u: 0.36, v: 0.24, thick: 0.04 },
    { u: 0.49, v: 0.145, thick: 0.036 },
  ];
  const roofSections: LoftSection[] = roofPts.map((pt) => {
    const halfW = allosaurusHalfWidth(pt.u, sz) * dorsalArchFactor(pt.u, pt.v) + wallThick * 0.35;
    return {
      pos: new THREE.Vector3(pt.u * sx, pt.v * sy, 0),
      rx: pt.thick * sy,
      ry: halfW,
    };
  });
  const roofGeo = createLoftedGeometry(roofSections, 6, true, new THREE.Vector3(0, 1, 0));
  const roofMesh = new THREE.Mesh(roofGeo, skullMat);
  registerSkull(roofMesh);
  skullGroup.add(roofMesh);

  // Steeper, crisper anterior premaxillary snout arch connecting left & right nose tips
  const snoutTipW = allosaurusHalfWidth(0.49, sz);
  const snoutGeo = createLoftedGeometry(
    [
      { pos: new THREE.Vector3(0.485 * sx, -0.042 * sy, -snoutTipW * 0.9), rx: 0.042 * sx, ry: 0.032 * sz },
      { pos: new THREE.Vector3(0.518 * sx, -0.034 * sy, -snoutTipW * 0.5), rx: 0.046 * sx, ry: 0.036 * sz },
      { pos: new THREE.Vector3(0.528 * sx, -0.026 * sy, 0), rx: 0.05 * sx, ry: 0.038 * sz },
      { pos: new THREE.Vector3(0.518 * sx, -0.034 * sy, snoutTipW * 0.5), rx: 0.046 * sx, ry: 0.036 * sz },
      { pos: new THREE.Vector3(0.485 * sx, -0.042 * sy, snoutTipW * 0.9), rx: 0.042 * sx, ry: 0.032 * sz },
    ],
    5,
    true,
    new THREE.Vector3(0, 1, 0),
  );
  const snoutMesh = new THREE.Mesh(snoutGeo, skullMat);
  registerSkull(snoutMesh);
  skullGroup.add(snoutMesh);

  // Rear occipital braincase plate (recessed so temporal windows stay open)
  const occipW = allosaurusHalfWidth(-0.42, sz) * 0.92;
  const occipGeo = createLoftedGeometry(
    [
      { pos: new THREE.Vector3(-0.38 * sx, 0.06 * sy, 0), rx: 0.07 * sx, ry: occipW * 0.46 },
      { pos: new THREE.Vector3(-0.4 * sx, 0.22 * sy, 0), rx: 0.095 * sx, ry: occipW * 0.68 },
      { pos: new THREE.Vector3(-0.41 * sx, 0.37 * sy, 0), rx: 0.06 * sx, ry: occipW * 0.85 },
    ],
    6,
    true,
    new THREE.Vector3(1, 0, 0),
  );
  const occipMesh = new THREE.Mesh(occipGeo, skullMat);
  registerSkull(occipMesh);
  skullGroup.add(occipMesh);

  // Small occipital condyle knob where skull meets atlas vertebra
  const condyleGeo = createLoftedGeometry(
    [
      { pos: new THREE.Vector3(-0.4 * sx, 0.14 * sy, 0), rx: 0.055 * sy, ry: 0.058 * sz },
      { pos: new THREE.Vector3(-0.49 * sx, 0.13 * sy, 0), rx: 0.048 * sy, ry: 0.05 * sz },
    ],
    6,
    true,
    new THREE.Vector3(0, 1, 0),
  );
  const condyleMesh = new THREE.Mesh(condyleGeo, skullMat);
  registerSkull(condyleMesh);
  skullGroup.add(condyleMesh);

  // Light anterior palate bar (keeps ventral cavity mostly hollow)
  const palW = allosaurusHalfWidth(0.28, sz) * 0.88;
  const palGeo = createLoftedGeometry(
    [
      { pos: new THREE.Vector3(0.28 * sx, -0.02 * sy, -palW), rx: 0.032 * sy, ry: 0.035 * sx },
      { pos: new THREE.Vector3(0.32 * sx, -0.005 * sy, 0), rx: 0.028 * sy, ry: 0.045 * sx },
      { pos: new THREE.Vector3(0.28 * sx, -0.02 * sy, palW), rx: 0.032 * sy, ry: 0.035 * sx },
    ],
    4,
    true,
    new THREE.Vector3(0, 1, 0),
  );
  const palMesh = new THREE.Mesh(palGeo, skullMat);
  registerSkull(palMesh);
  skullGroup.add(palMesh);

  // ---- 3. SIGNATURE ALLOSAURUS RELIEF: LACRIMAL BROW HORNS, NASAL RIDGES, QUADRATE ----
  const ptOnWall = (u: number, v: number, side: 1 | -1, out = 0) =>
    new THREE.Vector3(
      u * sx,
      v * sy,
      side * (allosaurusHalfWidth(u, sz) * dorsalArchFactor(u, v) + wallThick * 0.4 + out * sz),
    );

  for (const side of [1, -1] as const) {
    // Iconic swept triangular lacrimal brow hornlet angled higher & tucked slightly back over the orbit
    const hornGeo = createLoftedGeometry(
      [
        { pos: ptOnWall(-0.1, 0.35, side, -0.005), rx: 0.068 * sx, ry: 0.034 * sz },
        { pos: ptOnWall(-0.04, 0.455, side, 0.008), rx: 0.054 * sx, ry: 0.025 * sz },
        { pos: ptOnWall(-0.01, 0.545, side, 0.014), rx: 0.028 * sx, ry: 0.015 * sz },
        { pos: ptOnWall(0.055, 0.46, side, 0.006), rx: 0.032 * sx, ry: 0.014 * sz },
      ],
      5,
      true,
      new THREE.Vector3(1, 0, 0),
    );
    const hornMesh = new THREE.Mesh(hornGeo, skullMat);
    registerSkull(hornMesh);
    skullGroup.add(hornMesh);

    // Subtle paired nasal ridge tapering forward from lacrimal horn toward the naris
    const nasalGeo = createLoftedGeometry(
      [
        { pos: ptOnWall(0.08, 0.365, side, 0.008), rx: 0.032 * sy, ry: 0.022 * sz },
        { pos: ptOnWall(0.22, 0.32, side, 0.012), rx: 0.034 * sy, ry: 0.022 * sz },
        { pos: ptOnWall(0.36, 0.24, side, 0.005), rx: 0.02 * sy, ry: 0.015 * sz },
      ],
      4,
      true,
      new THREE.Vector3(0, 1, 0),
    );
    const nasalMesh = new THREE.Mesh(nasalGeo, skullMat);
    registerSkull(nasalMesh);
    skullGroup.add(nasalMesh);

    // Sculpted jugal / lower cheek flare relief catching directional light
    const jugalGeo = createLoftedGeometry(
      [
        { pos: ptOnWall(0.02, 0.01, side, 0.014), rx: 0.032 * sy, ry: 0.024 * sz },
        { pos: ptOnWall(-0.18, 0.03, side, 0.022), rx: 0.038 * sy, ry: 0.028 * sz },
        { pos: ptOnWall(-0.38, -0.02, side, 0.012), rx: 0.034 * sy, ry: 0.022 * sz },
      ],
      4,
      true,
      new THREE.Vector3(0, 1, 0),
    );
    const jugalMesh = new THREE.Mesh(jugalGeo, skullMat);
    registerSkull(jugalMesh);
    skullGroup.add(jugalMesh);

    // Angled quadrate hinge strut dropping to articulate with the mandible
    const quadGeo = createLoftedGeometry(
      [
        { pos: ptOnWall(-0.4, 0.33, side, -0.02), rx: 0.036 * sx, ry: 0.034 * sz },
        { pos: ptOnWall(-0.44, 0.14, side, -0.01), rx: 0.034 * sx, ry: 0.042 * sz },
        { pos: ptOnWall(-0.45, -0.085, side, -0.005), rx: 0.042 * sx, ry: 0.056 * sz },
      ],
      5,
      true,
      new THREE.Vector3(1, 0, 0),
    );
    const quadMesh = new THREE.Mesh(quadGeo, skullMat);
    registerSkull(quadMesh);
    skullGroup.add(quadMesh);
  }

  // ---- 4. UPPER CURVED ZIPHODONT BLADE TEETH ----
  const upperToothCount = 11;
  for (let i = 0; i < upperToothCount; i++) {
    const t = i / (upperToothCount - 1);
    const u = -0.02 + t * 0.51;
    const sizeCurve = 0.72 + Math.sin(t * Math.PI * 0.92) * 0.42;
    const tLen = 0.095 * sy * sizeCurve;
    const tW = 0.029 * sx * sizeCurve;
    const tT = 0.016 * sz;
    const yBase = -0.068 * sy - Math.sin(t * Math.PI) * 0.016 * sy;
    const zBase = allosaurusHalfWidth(u, sz) * 0.94;
    const tGeo = createBladeToothGeometry(tLen, tW, tT, false);
    for (const side of [1, -1] as const) {
      const tooth = new THREE.Mesh(tGeo, skullMat);
      tooth.position.set(u * sx, yBase, side * zBase);
      registerSkull(tooth);
      skullGroup.add(tooth);
    }
  }

  // ---- 5. BIFURCATED MANDIBLE (LEFT & RIGHT CURVED RAMI + OPEN FLOOR) ----
  jawGroup.position.set(-0.43 * sx, -0.095 * sy, 0);
  jawGroup.rotation.z = -0.19;

  const makeRamusShape = () => {
    const j = new THREE.Shape();
    j.moveTo(-0.04 * sx, 0.02 * sy);
    j.quadraticCurveTo(0.06 * sx, 0.075 * sy, 0.24 * sx, 0.065 * sy);
    j.lineTo(0.9 * sx, 0.018 * sy);
    j.quadraticCurveTo(0.955 * sx, 0.0 * sy, 0.935 * sx, -0.065 * sy);
    j.quadraticCurveTo(0.62 * sx, -0.125 * sy, 0.24 * sx, -0.115 * sy);
    j.quadraticCurveTo(0.06 * sx, -0.1 * sy, -0.04 * sx, -0.035 * sy);
    j.closePath();

    // Elongated external mandibular fenestra
    const emf = new THREE.Path();
    emf.moveTo(0.16 * sx, -0.01 * sy);
    emf.quadraticCurveTo(0.24 * sx, 0.028 * sy, 0.36 * sx, 0.005 * sy);
    emf.quadraticCurveTo(0.32 * sx, -0.055 * sy, 0.2 * sx, -0.052 * sy);
    emf.quadraticCurveTo(0.15 * sx, -0.04 * sy, 0.16 * sx, -0.01 * sy);
    j.holes.push(emf);
    return j;
  };

  const ramusThick = 0.068 * sz;
  const ramusShape = makeRamusShape();
  for (const side of [1, -1] as const) {
    const ramusGeo = new THREE.ExtrudeGeometry(ramusShape, {
      depth: ramusThick,
      bevelEnabled: true,
      bevelThickness: ramusThick * 0.22,
      bevelSize: 0.012 * sy,
      bevelSegments: 1,
      curveSegments: 5,
    });
    ramusGeo.translate(0, 0, -ramusThick * 0.5);
    const pos = ramusGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const u = lx / sx - 0.43;
      const w = allosaurusHalfWidth(u, sz) * 0.87;
      pos.setZ(i, pos.getZ(i) + side * w);
    }
    ramusGeo.computeVertexNormals();
    const ramusMesh = new THREE.Mesh(ramusGeo, jawMat);
    registerJaw(ramusMesh);
    jawGroup.add(ramusMesh);
  }

  // Sculpted chin symphysis joining left & right dentary tips (leaving posterior floor open)
  const chinW = allosaurusHalfWidth(0.49, sz) * 0.85;
  const symphGeo = createLoftedGeometry(
    [
      { pos: new THREE.Vector3(0.89 * sx, -0.025 * sy, -chinW), rx: 0.046 * sy, ry: 0.036 * sx },
      { pos: new THREE.Vector3(0.955 * sx, -0.03 * sy, 0), rx: 0.052 * sy, ry: 0.042 * sx },
      { pos: new THREE.Vector3(0.89 * sx, -0.025 * sy, chinW), rx: 0.046 * sy, ry: 0.036 * sx },
    ],
    5,
    true,
    new THREE.Vector3(0, 1, 0),
  );
  const symphMesh = new THREE.Mesh(symphGeo, jawMat);
  registerJaw(symphMesh);
  jawGroup.add(symphMesh);

  // Lower dentary curved blade teeth (slightly smaller than maxillary blades)
  const lowerToothCount = 9;
  for (let i = 0; i < lowerToothCount; i++) {
    const t = i / (lowerToothCount - 1);
    const lx = (0.44 + t * 0.44) * sx;
    const u = lx / sx - 0.43;
    const sizeCurve = 0.68 + Math.sin(t * Math.PI * 0.9) * 0.35;
    const tLen = 0.068 * sy * sizeCurve;
    const tW = 0.022 * sx * sizeCurve;
    const tT = 0.013 * sz;
    const zBase = allosaurusHalfWidth(u, sz) * 0.84;
    const tGeo = createBladeToothGeometry(tLen, tW, tT, true);
    for (const side of [1, -1] as const) {
      const tooth = new THREE.Mesh(tGeo, jawMat);
      tooth.position.set(lx, 0.018 * sy, side * zBase);
      registerJaw(tooth);
      jawGroup.add(tooth);
    }
  }

  return { skullGroup, jawGroup };
}
