import * as THREE from 'three';
import type { BodyPlanType } from '../types/dino';
import { createLoftedGeometry, type LoftSection } from './boneGeometry';

export type SauropodStyle = 'titanosaur' | 'diplodocid' | 'brachiosaur';

type ToothStyle = 'blade' | 'banana' | 'shark' | 'cone' | 'needle' | 'peg' | 'leaf' | 'none';

interface HollowSkullSpec {
  /** Normalized x range [uMin, uMax] of the skull wall (multiplied by sx) */
  uMin: number;
  uMax: number;
  /** Lateral half-width curve in normalized sz units given t in [0..1] (0 = rear, 1 = snout tip) */
  halfWidth: (t: number, sz: number) => number;
  /** Wall thickness fraction of sz */
  wallThickFactor?: number;
  /** Dorsal arch inward tuck strength (0 = straight wall, 0.35 = domed arch) */
  archStrength?: number;
  /** Builds the 2D side silhouette with organic fenestrae */
  wallShape: (sx: number, sy: number) => THREE.Shape;
  /** Dorsal roof control points in normalized (u, v) coords */
  roof: Array<{ u: number; v: number; thick: number }>;
  /** Anterior snout arch connecting left/right premaxilla tips */
  snoutTip: { u: number; v: number; pushX: number; rx: number; ry: number; widthScale?: number };
  /** Rear occipital braincase wall height/position */
  occiput: { u: number; vBottom: number; vMid: number; vTop: number; widthScale?: number };
  /** Whether to place anterior palate crossbar */
  palate?: { u: number; v: number };
  /** Quadrate hinge strut start/end */
  quadrate: { uTop: number; vTop: number; uBot: number; vBot: number };
  /** Optional jugal cheek relief bar */
  jugal?: { u0: number; v0: number; u1: number; v1: number; u2: number; v2: number };
  /** Jaw pivot in normalized (u, v) coords + gape angle (negative opens downward) */
  jaw: {
    pivotU: number;
    pivotV: number;
    gape: number;
    ramusShape: (sx: number, sy: number) => THREE.Shape;
    widthScale?: number;
    thickFactor?: number;
    /** Local X of chin symphysis relative to pivot (multiplied by sx) */
    chinLx: number;
    chinV: number;
  };
  /** Tooth configuration */
  teeth?: {
    style: ToothStyle;
    upperCount: number;
    uStart: number;
    uEnd: number;
    yFn?: (t: number, sy: number) => number;
    lenFactor?: number;
    widthFactor?: number;
    thickFactor?: number;
    splayX?: number;
    tiltZ?: number;
    lowerCount?: number;
    lowerLxStart?: number;
    lowerLxEnd?: number;
    lowerY?: number;
  };
  /** Species-specific horns, crests, frills, domes, ridges, bills, procumbent teeth */
  decorate?: (ctx: SkullDecorContext) => void;
}

interface SkullDecorContext {
  sx: number;
  sy: number;
  sz: number;
  skullGroup: THREE.Group;
  jawGroup: THREE.Group;
  skullMat: THREE.Material;
  jawMat: THREE.Material;
  registerSkull: (mesh: THREE.Mesh) => void;
  registerJaw: (mesh: THREE.Mesh) => void;
  wallThick: number;
  ptOnWall: (u: number, v: number, side: 1 | -1, out?: number) => THREE.Vector3;
  halfWidthAtU: (u: number) => number;
}

/**
 * Low-poly curved tooth geometry (blade, banana, shark, cone, needle, peg, leaf)
 * with base at (0,0,0) pointing along +Y (`pointUp = true`) or -Y (`false`).
 */
function createToothGeometry(
  style: ToothStyle,
  length: number,
  width: number,
  thickness: number,
  pointUp: boolean,
): THREE.BufferGeometry {
  const s = pointUp ? 1 : -1;
  const curveBack =
    style === 'peg' || style === 'leaf'
      ? 0.04
      : style === 'cone' || style === 'needle'
        ? 0.16
        : style === 'shark'
          ? 0.24
          : style === 'banana'
            ? 0.3
            : 0.4;
  const wMid = style === 'banana' ? 0.5 : style === 'leaf' ? 0.72 : style === 'cone' || style === 'needle' ? 0.38 : 0.44;
  const segs = style === 'banana' || style === 'cone' ? 5 : 4;
  const sections: LoftSection[] = [
    { pos: new THREE.Vector3(0, 0, 0), rx: width * 0.55, ry: thickness * 0.52 },
    { pos: new THREE.Vector3(-length * curveBack * 0.2, s * length * 0.42, 0), rx: width * wMid, ry: thickness * (style === 'shark' ? 0.3 : 0.4) },
    { pos: new THREE.Vector3(-length * curveBack * 0.62, s * length * 0.78, 0), rx: width * (style === 'leaf' ? 0.42 : 0.24), ry: thickness * (style === 'shark' ? 0.16 : 0.22) },
    { pos: new THREE.Vector3(-length * curveBack, s * length, 0), rx: width * 0.06, ry: thickness * 0.05 },
  ];
  return createLoftedGeometry(sections, segs, true, new THREE.Vector3(1, 0, 0));
}

function makeOrganicHole(pts: Array<[number, number]>, sx: number, sy: number): THREE.Path {
  const p = new THREE.Path();
  const n = pts.length;
  const mid = (i: number): [number, number] => {
    const a = pts[i % n];
    const b = pts[(i + 1) % n];
    return [(a[0] + b[0]) * 0.5 * sx, (a[1] + b[1]) * 0.5 * sy];
  };
  const m0 = mid(n - 1);
  p.moveTo(m0[0], m0[1]);
  for (let i = 0; i < n; i++) {
    const c = pts[i];
    const m = mid(i);
    p.quadraticCurveTo(c[0] * sx, c[1] * sy, m[0], m[1]);
  }
  return p;
}

function makeEllipseHole(cx: number, cy: number, rx: number, ry: number, sx: number, sy: number): THREE.Path {
  return makeOrganicHole(
    [
      [cx - rx, cy],
      [cx - rx * 0.6, cy + ry],
      [cx + rx * 0.6, cy + ry * 0.96],
      [cx + rx, cy],
      [cx + rx * 0.6, cy - ry * 0.96],
      [cx - rx * 0.6, cy - ry],
    ],
    sx,
    sy,
  );
}

function standardJawRamus(
  len: number,
  rearH: number,
  frontH: number,
  sx: number,
  sy: number,
  withFenestra = true,
  chinDrop = 0,
): THREE.Shape {
  const j = new THREE.Shape();
  j.moveTo(-0.04 * sx, 0.02 * sy);
  j.quadraticCurveTo(0.06 * sx, rearH * 0.85 * sy, len * 0.28 * sx, rearH * 0.65 * sy);
  j.lineTo(len * 0.94 * sx, (0.015 - chinDrop) * sy);
  j.quadraticCurveTo(len * 1.0 * sx, -chinDrop * sy, len * 0.96 * sx, (-frontH - chinDrop) * sy);
  j.quadraticCurveTo(len * 0.62 * sx, (-frontH * 1.25 - chinDrop * 0.35) * sy, len * 0.24 * sx, -rearH * 1.1 * sy);
  j.quadraticCurveTo(0.05 * sx, -rearH * 0.85 * sy, -0.04 * sx, -0.03 * sy);
  j.closePath();

  if (withFenestra) {
    j.holes.push(
      makeOrganicHole(
        [
          [len * 0.16, -0.005],
          [len * 0.26, rearH * 0.35],
          [len * 0.38, 0.0],
          [len * 0.3, -rearH * 0.55],
          [len * 0.18, -rearH * 0.48],
        ],
        sx,
        sy,
      ),
    );
  }
  return j;
}

/**
 * Adds a curved ceratopsian parietosquamosal frill shield (optionally fenestrated).
 */
function buildCurvedFrillMesh(
  widthScale: number,
  heightScale: number,
  thickness: number,
  fenestrated: boolean,
  sx: number,
  sy: number,
  sz: number,
  mat: THREE.Material,
  register: (mesh: THREE.Mesh) => void,
): THREE.Mesh {
  const f = new THREE.Shape();
  f.moveTo(0, -0.22 * sy);
  f.bezierCurveTo(-0.38 * sz * widthScale, -0.08 * sy, -0.78 * sz * widthScale, 0.34 * sy * heightScale, -0.66 * sz * widthScale, 0.8 * sy * heightScale);
  f.quadraticCurveTo(0, 1.04 * sy * heightScale, 0.66 * sz * widthScale, 0.8 * sy * heightScale);
  f.bezierCurveTo(0.78 * sz * widthScale, 0.34 * sy * heightScale, 0.38 * sz * widthScale, -0.08 * sy, 0, -0.22 * sy);

  if (fenestrated) {
    for (const side of [-1, 1] as const) {
      f.holes.push(makeEllipseHole(side * 0.28 * sz * widthScale, 0.42 * sy * heightScale, 0.19 * widthScale, 0.24 * heightScale, sz, sy));
    }
  }

  const geo = new THREE.ExtrudeGeometry(f, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.26,
    bevelSize: 0.022 * sy,
    bevelSegments: 1,
    curveSegments: 6,
  });
  geo.translate(0, 0, -thickness * 0.5);
  // Subtle concave forward dish curve so the frill feels sculpted rather than flat
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i) / Math.max(0.01, sz);
    const py = Math.max(0, pos.getY(i)) / Math.max(0.01, sy);
    pos.setZ(i, pos.getZ(i) + (px * px * 0.12 - py * py * 0.06) * sx);
  }
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(-0.22 * sx, 0.07 * sy, 0);
  mesh.rotation.z = 0.56;
  register(mesh);
  return mesh;
}

/**
 * Core parametric hollow-frame skull & bifurcated mandible assembler.
 */
function buildHollowSkullAndJaw(
  spec: HollowSkullSpec,
  scale: [number, number, number],
  skullMat: THREE.Material,
  jawMat: THREE.Material,
  registerSkull: (mesh: THREE.Mesh) => void,
  registerJaw: (mesh: THREE.Mesh) => void,
): { skullGroup: THREE.Group; jawGroup: THREE.Group } {
  const [sx, sy, sz] = scale;
  const skullGroup = new THREE.Group();
  const jawGroup = new THREE.Group();

  const archStrength = spec.archStrength ?? 0.3;
  const wallThick = (spec.wallThickFactor ?? 0.088) * sz;

  const halfWidthAtU = (u: number): number => {
    const t = THREE.MathUtils.clamp((u - spec.uMin) / Math.max(0.01, spec.uMax - spec.uMin), 0, 1);
    return spec.halfWidth(t, sz);
  };

  const dorsalArch = (u: number, v: number): number => {
    const h = THREE.MathUtils.clamp((v + 0.06) / 0.52, 0, 1);
    const t = THREE.MathUtils.clamp((u - spec.uMin) / Math.max(0.01, spec.uMax - spec.uMin), 0, 1);
    const snoutWeight = 0.45 + 0.55 * t;
    return 1 - Math.pow(h, 1.55) * archStrength * snoutWeight;
  };

  const ptOnWall = (u: number, v: number, side: 1 | -1, out = 0) =>
    new THREE.Vector3(u * sx, v * sy, side * (halfWidthAtU(u) * dorsalArch(u, v) + wallThick * 0.4 + out * sz));

  // 1. Separate left & right laterally tapered hollow cranial walls
  const wallShape = spec.wallShape(sx, sy);
  for (const side of [1, -1] as const) {
    const wallGeo = new THREE.ExtrudeGeometry(wallShape, {
      depth: wallThick,
      bevelEnabled: true,
      bevelThickness: wallThick * 0.18,
      bevelSize: 0.012 * sy,
      bevelSegments: 1,
      curveSegments: 5,
    });
    wallGeo.translate(0, 0, -wallThick * 0.5);
    const pos = wallGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) / sx;
      const v = pos.getY(i) / sy;
      pos.setZ(i, pos.getZ(i) + side * halfWidthAtU(u) * dorsalArch(u, v));
    }
    wallGeo.computeVertexNormals();
    const wallMesh = new THREE.Mesh(wallGeo, skullMat);
    registerSkull(wallMesh);
    skullGroup.add(wallMesh);
  }

  // 2. Connecting dorsal skull roof
  const roofSections: LoftSection[] = spec.roof.map((pt) => {
    const halfW = halfWidthAtU(pt.u) * dorsalArch(pt.u, pt.v) + wallThick * 0.35;
    return { pos: new THREE.Vector3(pt.u * sx, pt.v * sy, 0), rx: pt.thick * sy, ry: Math.max(0.01, halfW) };
  });
  const roofMesh = new THREE.Mesh(createLoftedGeometry(roofSections, 5, true, new THREE.Vector3(0, 1, 0)), skullMat);
  registerSkull(roofMesh);
  skullGroup.add(roofMesh);

  // 3. Anterior premaxillary snout arch
  const sn = spec.snoutTip;
  const snW = halfWidthAtU(sn.u) * (sn.widthScale ?? 0.92);
  const snoutMesh = new THREE.Mesh(
    createLoftedGeometry(
      [
        { pos: new THREE.Vector3(sn.u * sx, sn.v * sy, -snW), rx: sn.rx * sx * 0.85, ry: sn.ry * sz * 0.85 },
        { pos: new THREE.Vector3((sn.u + sn.pushX * 0.72) * sx, (sn.v + 0.008) * sy, -snW * 0.52), rx: sn.rx * sx * 0.95, ry: sn.ry * sz * 0.95 },
        { pos: new THREE.Vector3((sn.u + sn.pushX) * sx, (sn.v + 0.014) * sy, 0), rx: sn.rx * sx, ry: sn.ry * sz },
        { pos: new THREE.Vector3((sn.u + sn.pushX * 0.72) * sx, (sn.v + 0.008) * sy, snW * 0.52), rx: sn.rx * sx * 0.95, ry: sn.ry * sz * 0.95 },
        { pos: new THREE.Vector3(sn.u * sx, sn.v * sy, snW), rx: sn.rx * sx * 0.85, ry: sn.ry * sz * 0.85 },
      ],
      5,
      true,
      new THREE.Vector3(0, 1, 0),
    ),
    skullMat,
  );
  registerSkull(snoutMesh);
  skullGroup.add(snoutMesh);

  // 4. Recessed occipital braincase plate + occipital condyle knob
  const oc = spec.occiput;
  const ocW = halfWidthAtU(oc.u) * (oc.widthScale ?? 0.9);
  const occipMesh = new THREE.Mesh(
    createLoftedGeometry(
      [
        { pos: new THREE.Vector3((oc.u + 0.02) * sx, oc.vBottom * sy, 0), rx: 0.065 * sx, ry: ocW * 0.48 },
        { pos: new THREE.Vector3(oc.u * sx, oc.vMid * sy, 0), rx: 0.09 * sx, ry: ocW * 0.7 },
        { pos: new THREE.Vector3((oc.u - 0.01) * sx, oc.vTop * sy, 0), rx: 0.058 * sx, ry: ocW * 0.85 },
      ],
      5,
      true,
      new THREE.Vector3(1, 0, 0),
    ),
    skullMat,
  );
  registerSkull(occipMesh);
  skullGroup.add(occipMesh);

  const condyleMesh = new THREE.Mesh(
    createLoftedGeometry(
      [
        { pos: new THREE.Vector3(oc.u * sx, (oc.vBottom + 0.08) * sy, 0), rx: 0.05 * sy, ry: 0.052 * sz },
        { pos: new THREE.Vector3((oc.u - 0.085) * sx, (oc.vBottom + 0.07) * sy, 0), rx: 0.044 * sy, ry: 0.046 * sz },
      ],
      5,
      true,
      new THREE.Vector3(0, 1, 0),
    ),
    skullMat,
  );
  registerSkull(condyleMesh);
  skullGroup.add(condyleMesh);

  // 5. Light anterior palate crossbar
  if (spec.palate) {
    const palW = halfWidthAtU(spec.palate.u) * 0.88;
    const palMesh = new THREE.Mesh(
      createLoftedGeometry(
        [
          { pos: new THREE.Vector3(spec.palate.u * sx, spec.palate.v * sy, -palW), rx: 0.028 * sy, ry: 0.032 * sx },
          { pos: new THREE.Vector3((spec.palate.u + 0.03) * sx, (spec.palate.v + 0.012) * sy, 0), rx: 0.026 * sy, ry: 0.04 * sx },
          { pos: new THREE.Vector3(spec.palate.u * sx, spec.palate.v * sy, palW), rx: 0.028 * sy, ry: 0.032 * sx },
        ],
        4,
        true,
        new THREE.Vector3(0, 1, 0),
      ),
      skullMat,
    );
    registerSkull(palMesh);
    skullGroup.add(palMesh);
  }

  // 6. Quadrate hinges & optional jugal relief bars
  const q = spec.quadrate;
  for (const side of [1, -1] as const) {
    const quadMesh = new THREE.Mesh(
      createLoftedGeometry(
        [
          { pos: ptOnWall(q.uTop, q.vTop, side, -0.018), rx: 0.034 * sx, ry: 0.032 * sz },
          { pos: ptOnWall((q.uTop + q.uBot) * 0.5 - 0.01, (q.vTop + q.vBot) * 0.5, side, -0.01), rx: 0.034 * sx, ry: 0.04 * sz },
          { pos: ptOnWall(q.uBot, q.vBot, side, -0.004), rx: 0.04 * sx, ry: 0.052 * sz },
        ],
        5,
        true,
        new THREE.Vector3(1, 0, 0),
      ),
      skullMat,
    );
    registerSkull(quadMesh);
    skullGroup.add(quadMesh);

    if (spec.jugal) {
      const j = spec.jugal;
      const jugalMesh = new THREE.Mesh(
        createLoftedGeometry(
          [
            { pos: ptOnWall(j.u0, j.v0, side, 0.012), rx: 0.028 * sy, ry: 0.022 * sz },
            { pos: ptOnWall(j.u1, j.v1, side, 0.02), rx: 0.034 * sy, ry: 0.026 * sz },
            { pos: ptOnWall(j.u2, j.v2, side, 0.01), rx: 0.03 * sy, ry: 0.02 * sz },
          ],
          4,
          true,
          new THREE.Vector3(0, 1, 0),
        ),
        skullMat,
      );
      registerSkull(jugalMesh);
      skullGroup.add(jugalMesh);
    }
  }

  // 7. Bifurcated mandible (left & right curved rami + chin symphysis)
  const jSpec = spec.jaw;
  jawGroup.position.set(jSpec.pivotU * sx, jSpec.pivotV * sy, 0);
  jawGroup.rotation.z = jSpec.gape;

  const rThick = (jSpec.thickFactor ?? 0.068) * sz;
  const rWidthScale = jSpec.widthScale ?? 0.87;
  const ramusShape = jSpec.ramusShape(sx, sy);
  for (const side of [1, -1] as const) {
    const ramusGeo = new THREE.ExtrudeGeometry(ramusShape, {
      depth: rThick,
      bevelEnabled: true,
      bevelThickness: rThick * 0.2,
      bevelSize: 0.01 * sy,
      bevelSegments: 1,
      curveSegments: 5,
    });
    ramusGeo.translate(0, 0, -rThick * 0.5);
    const pos = ramusGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) / sx + jSpec.pivotU;
      pos.setZ(i, pos.getZ(i) + side * halfWidthAtU(u) * rWidthScale);
    }
    ramusGeo.computeVertexNormals();
    const ramusMesh = new THREE.Mesh(ramusGeo, jawMat);
    registerJaw(ramusMesh);
    jawGroup.add(ramusMesh);
  }

  const chinU = jSpec.pivotU + jSpec.chinLx;
  const chinW = halfWidthAtU(chinU) * (rWidthScale * 0.96);
  const symphMesh = new THREE.Mesh(
    createLoftedGeometry(
      [
        { pos: new THREE.Vector3((jSpec.chinLx - 0.05) * sx, jSpec.chinV * sy, -chinW), rx: 0.044 * sy, ry: 0.034 * sx },
        { pos: new THREE.Vector3((jSpec.chinLx + 0.015) * sx, jSpec.chinV * sy, 0), rx: 0.048 * sy, ry: 0.04 * sx },
        { pos: new THREE.Vector3((jSpec.chinLx - 0.05) * sx, jSpec.chinV * sy, chinW), rx: 0.044 * sy, ry: 0.034 * sx },
      ],
      4,
      true,
      new THREE.Vector3(0, 1, 0),
    ),
    jawMat,
  );
  registerJaw(symphMesh);
  jawGroup.add(symphMesh);

  // 8. Upper & lower teeth along actual curved lateral toothrows
  if (spec.teeth && spec.teeth.style !== 'none') {
    const tc = spec.teeth;
    for (let i = 0; i < tc.upperCount; i++) {
      const t = tc.upperCount === 1 ? 0.5 : i / (tc.upperCount - 1);
      const u = tc.uStart + t * (tc.uEnd - tc.uStart);
      const sizeCurve = 0.72 + Math.sin(t * Math.PI * 0.92) * 0.38;
      const tLen = (tc.lenFactor ?? 0.092) * sy * sizeCurve;
      const tW = (tc.widthFactor ?? 0.026) * sx * sizeCurve;
      const tT = (tc.thickFactor ?? 0.015) * sz;
      const yBase = tc.yFn ? tc.yFn(t, sy) : -0.068 * sy - Math.sin(t * Math.PI) * 0.014 * sy;
      const zBase = halfWidthAtU(u) * 0.93;
      const tGeo = createToothGeometry(tc.style, tLen, tW, tT, false);
      for (const side of [1, -1] as const) {
        const tooth = new THREE.Mesh(tGeo, skullMat);
        tooth.position.set(u * sx, yBase, side * zBase);
        if (tc.splayX) tooth.rotation.x = side * tc.splayX;
        if (tc.tiltZ) tooth.rotation.z = tc.tiltZ;
        registerSkull(tooth);
        skullGroup.add(tooth);
      }
    }

    const lowerCount = tc.lowerCount ?? 0;
    for (let i = 0; i < lowerCount; i++) {
      const t = lowerCount === 1 ? 0.5 : i / (lowerCount - 1);
      const lx = (tc.lowerLxStart ?? 0.42) + t * ((tc.lowerLxEnd ?? 0.88) - (tc.lowerLxStart ?? 0.42));
      const u = lx + jSpec.pivotU;
      const sizeCurve = 0.68 + Math.sin(t * Math.PI * 0.9) * 0.34;
      const tLen = (tc.lenFactor ?? 0.092) * 0.7 * sy * sizeCurve;
      const tW = (tc.widthFactor ?? 0.026) * 0.76 * sx * sizeCurve;
      const tT = (tc.thickFactor ?? 0.015) * 0.85 * sz;
      const zBase = halfWidthAtU(u) * (rWidthScale * 0.96);
      const tGeo = createToothGeometry(tc.style, tLen, tW, tT, true);
      for (const side of [1, -1] as const) {
        const tooth = new THREE.Mesh(tGeo, jawMat);
        tooth.position.set(lx * sx, (tc.lowerY ?? 0.018) * sy, side * zBase);
        if (tc.splayX) tooth.rotation.x = side * tc.splayX * 0.8;
        registerJaw(tooth);
        jawGroup.add(tooth);
      }
    }
  }

  // 9. Clade-specific ornamentation (horns, crests, frills, domes, bills, procumbent teeth)
  if (spec.decorate) {
    spec.decorate({
      sx,
      sy,
      sz,
      skullGroup,
      jawGroup,
      skullMat,
      jawMat,
      registerSkull,
      registerJaw,
      wallThick,
      ptOnWall,
      halfWidthAtU,
    });
  }

  return { skullGroup, jawGroup };
}

/* ============================================================================
 * CLADE WIDTH CURVES
 * ============================================================================ */

const narrowTheropodW = (rear: number, tip: number) => (t: number, sz: number) =>
  (t < 0.22
    ? THREE.MathUtils.lerp(rear * 0.84, rear, Math.sin((t / 0.22) * Math.PI * 0.5))
    : THREE.MathUtils.lerp(rear, tip, Math.pow((t - 0.22) / 0.78, 0.86))) * sz;

const broadBoxW = (rear: number, mid: number, tip: number) => (t: number, sz: number) =>
  (t < 0.45
    ? THREE.MathUtils.lerp(rear, mid, Math.sin((t / 0.45) * Math.PI * 0.5))
    : THREE.MathUtils.lerp(mid, tip, Math.pow((t - 0.45) / 0.55, 0.9))) * sz;

const spinosaurW = (t: number, sz: number) => {
  // Narrow gavial snout pinching at the premaxillary notch and flaring into a pronounced spoon rosette!
  if (t < 0.25) return THREE.MathUtils.lerp(0.38, 0.44, t / 0.25) * sz;
  if (t < 0.78) return THREE.MathUtils.lerp(0.44, 0.115, Math.pow((t - 0.25) / 0.53, 0.75)) * sz;
  return (0.115 + Math.sin(((t - 0.78) / 0.22) * Math.PI) * 0.2) * sz;
};

/* ============================================================================
 * PUBLIC API — Hollow-Frame Skull & Jaw Builder for All 29 Body Plans
 * ============================================================================ */

export function buildRealisticSkullAndJaw(
  bodyPlan: BodyPlanType,
  scale: [number, number, number],
  skullMat: THREE.Material,
  jawMat: THREE.Material,
  registerSkull: (mesh: THREE.Mesh) => void,
  registerJaw: (mesh: THREE.Mesh) => void,
  sauropodStyle: SauropodStyle = 'titanosaur',
): { skullGroup: THREE.Group; jawGroup: THREE.Group } {
  // 1. ALLOSAUR (Allosaurus, Megalosaurus, Torvosaurus)
  if (bodyPlan === 'theropod-allosaur') {
    return buildHollowSkullAndJaw(
      {
        uMin: -0.46,
        uMax: 0.53,
        halfWidth: narrowTheropodW(0.38, 0.105),
        archStrength: 0.34,
        wallShape: (sx, sy) => {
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
          s.holes.push(makeOrganicHole([[-0.38, 0.05], [-0.4, 0.22], [-0.34, 0.35], [-0.25, 0.3], [-0.26, 0.17], [-0.25, 0.07]], sx, sy));
          s.holes.push(makeOrganicHole([[-0.18, 0.12], [-0.2, 0.24], [-0.15, 0.34], [-0.05, 0.31], [-0.06, 0.18], [-0.1, 0.07]], sx, sy));
          s.holes.push(makeOrganicHole([[0.01, 0.06], [0.0, 0.2], [0.04, 0.31], [0.16, 0.24], [0.23, 0.12], [0.14, 0.04]], sx, sy));
          s.holes.push(makeOrganicHole([[0.27, 0.09], [0.27, 0.17], [0.32, 0.17], [0.34, 0.11], [0.31, 0.07]], sx, sy));
          s.holes.push(makeOrganicHole([[0.38, 0.07], [0.39, 0.15], [0.45, 0.13], [0.47, 0.06], [0.42, 0.04]], sx, sy));
          return s;
        },
        roof: [
          { u: -0.42, v: 0.38, thick: 0.055 },
          { u: -0.22, v: 0.435, thick: 0.052 },
          { u: -0.02, v: 0.39, thick: 0.048 },
          { u: 0.18, v: 0.33, thick: 0.045 },
          { u: 0.36, v: 0.24, thick: 0.04 },
          { u: 0.49, v: 0.145, thick: 0.036 },
        ],
        snoutTip: { u: 0.485, v: -0.042, pushX: 0.043, rx: 0.05, ry: 0.038, widthScale: 0.9 },
        occiput: { u: -0.4, vBottom: 0.06, vMid: 0.22, vTop: 0.37 },
        palate: { u: 0.28, v: -0.02 },
        quadrate: { uTop: -0.4, vTop: 0.33, uBot: -0.45, vBot: -0.085 },
        jugal: { u0: 0.02, v0: 0.01, u1: -0.18, v1: 0.03, u2: -0.38, v2: -0.02 },
        jaw: {
          pivotU: -0.43,
          pivotV: -0.095,
          gape: -0.19,
          ramusShape: (sx, sy) => standardJawRamus(0.95, 0.095, 0.072, sx, sy, true),
          chinLx: 0.94,
          chinV: -0.025,
        },
        teeth: { style: 'blade', upperCount: 11, uStart: -0.02, uEnd: 0.49, lenFactor: 0.095, widthFactor: 0.029, lowerCount: 9, lowerLxStart: 0.44, lowerLxEnd: 0.88 },
        decorate: ({ sx, sy, sz, skullGroup, skullMat, registerSkull, ptOnWall }) => {
          for (const side of [1, -1] as const) {
            const hornMesh = new THREE.Mesh(
              createLoftedGeometry(
                [
                  { pos: ptOnWall(-0.1, 0.35, side, -0.005), rx: 0.068 * sx, ry: 0.034 * sz },
                  { pos: ptOnWall(-0.04, 0.455, side, 0.008), rx: 0.054 * sx, ry: 0.025 * sz },
                  { pos: ptOnWall(-0.01, 0.545, side, 0.014), rx: 0.028 * sx, ry: 0.015 * sz },
                  { pos: ptOnWall(0.055, 0.46, side, 0.006), rx: 0.032 * sx, ry: 0.014 * sz },
                ],
                5,
                true,
                new THREE.Vector3(1, 0, 0),
              ),
              skullMat,
            );
            registerSkull(hornMesh);
            skullGroup.add(hornMesh);

            const nasalMesh = new THREE.Mesh(
              createLoftedGeometry(
                [
                  { pos: ptOnWall(0.08, 0.365, side, 0.008), rx: 0.032 * sy, ry: 0.022 * sz },
                  { pos: ptOnWall(0.22, 0.32, side, 0.012), rx: 0.034 * sy, ry: 0.022 * sz },
                  { pos: ptOnWall(0.36, 0.24, side, 0.005), rx: 0.02 * sy, ry: 0.015 * sz },
                ],
                4,
                true,
                new THREE.Vector3(0, 1, 0),
              ),
              skullMat,
            );
            registerSkull(nasalMesh);
            skullGroup.add(nasalMesh);
          }
        },
      },
      scale,
      skullMat,
      jawMat,
      registerSkull,
      registerJaw,
    );
  }

  // 2. TYRANNOSAUR (Tyrannosaurus rex, Dryptosaurus)
  if (bodyPlan === 'theropod-tyrannosaur') {
    return buildHollowSkullAndJaw(
      {
        uMin: -0.48,
        uMax: 0.51,
        halfWidth: narrowTheropodW(0.46, 0.135),
        wallThickFactor: 0.095,
        archStrength: 0.32,
        wallShape: (sx, sy) => {
          const s = new THREE.Shape();
          s.moveTo(-0.48 * sx, -0.08 * sy);
          s.lineTo(-0.47 * sx, 0.44 * sy);
          s.quadraticCurveTo(-0.34 * sx, 0.52 * sy, -0.14 * sx, 0.48 * sy);
          s.quadraticCurveTo(0.2 * sx, 0.42 * sy, 0.43 * sx, 0.26 * sy);
          s.quadraticCurveTo(0.52 * sx, 0.17 * sy, 0.51 * sx, 0.01 * sy);
          s.lineTo(0.47 * sx, -0.07 * sy);
          s.quadraticCurveTo(0.18 * sx, -0.1 * sy, -0.12 * sx, -0.055 * sy);
          s.lineTo(-0.48 * sx, -0.08 * sy);
          s.closePath();
          s.holes.push(makeOrganicHole([[-0.39, 0.06], [-0.4, 0.28], [-0.34, 0.4], [-0.25, 0.34], [-0.27, 0.14]], sx, sy));
          s.holes.push(makeOrganicHole([[-0.19, 0.14], [-0.2, 0.28], [-0.15, 0.38], [-0.07, 0.33], [-0.09, 0.13]], sx, sy));
          s.holes.push(makeOrganicHole([[0.01, 0.08], [0.01, 0.24], [0.06, 0.33], [0.18, 0.25], [0.22, 0.1], [0.12, 0.05]], sx, sy));
          s.holes.push(makeEllipseHole(0.36, 0.13, 0.065, 0.05, sx, sy));
          return s;
        },
        roof: [
          { u: -0.44, v: 0.43, thick: 0.068 },
          { u: -0.18, v: 0.475, thick: 0.064 },
          { u: 0.08, v: 0.42, thick: 0.06 },
          { u: 0.32, v: 0.31, thick: 0.052 },
          { u: 0.47, v: 0.18, thick: 0.044 },
        ],
        snoutTip: { u: 0.47, v: -0.045, pushX: 0.048, rx: 0.058, ry: 0.048 },
        occiput: { u: -0.42, vBottom: 0.06, vMid: 0.26, vTop: 0.43 },
        palate: { u: 0.28, v: -0.02 },
        quadrate: { uTop: -0.42, vTop: 0.38, uBot: -0.47, vBot: -0.09 },
        jugal: { u0: 0.04, v0: 0.0, u1: -0.18, v1: 0.02, u2: -0.4, v2: -0.02 },
        jaw: {
          pivotU: -0.44,
          pivotV: -0.1,
          gape: -0.18,
          ramusShape: (sx, sy) => standardJawRamus(0.93, 0.12, 0.1, sx, sy, true),
          thickFactor: 0.09,
          chinLx: 0.92,
          chinV: -0.04,
        },
        teeth: { style: 'banana', upperCount: 10, uStart: -0.02, uEnd: 0.47, lenFactor: 0.135, widthFactor: 0.036, thickFactor: 0.028, lowerCount: 8, lowerLxStart: 0.42, lowerLxEnd: 0.86 },
        decorate: ({ sx, sz, skullGroup, skullMat, registerSkull, ptOnWall }) => {
          for (const side of [1, -1] as const) {
            const brow = new THREE.Mesh(
              createLoftedGeometry(
                [
                  { pos: ptOnWall(-0.18, 0.41, side, 0.015), rx: 0.058 * sx, ry: 0.036 * sz },
                  { pos: ptOnWall(-0.04, 0.45, side, 0.028), rx: 0.062 * sx, ry: 0.038 * sz },
                  { pos: ptOnWall(0.14, 0.4, side, 0.012), rx: 0.042 * sx, ry: 0.024 * sz },
                ],
                4,
                true,
                new THREE.Vector3(0, 1, 0),
              ),
              skullMat,
            );
            registerSkull(brow);
            skullGroup.add(brow);
          }
        },
      },
      scale,
      skullMat,
      jawMat,
      registerSkull,
      registerJaw,
    );
  }

  // 3. CARCHARODONTOSAUR (Carcharodontosaurus)
  if (bodyPlan === 'theropod-carcharodontosaur') {
    return buildHollowSkullAndJaw(
      {
        uMin: -0.48,
        uMax: 0.54,
        halfWidth: narrowTheropodW(0.35, 0.09),
        archStrength: 0.36,
        wallShape: (sx, sy) => {
          const s = new THREE.Shape();
          s.moveTo(-0.48 * sx, -0.07 * sy);
          s.lineTo(-0.47 * sx, 0.4 * sy);
          s.quadraticCurveTo(-0.34 * sx, 0.47 * sy, -0.1 * sx, 0.43 * sy);
          s.quadraticCurveTo(0.24 * sx, 0.34 * sy, 0.51 * sx, 0.16 * sy);
          s.quadraticCurveTo(0.55 * sx, 0.08 * sy, 0.53 * sx, -0.04 * sy);
          s.lineTo(0.48 * sx, -0.07 * sy);
          s.quadraticCurveTo(0.16 * sx, -0.095 * sy, -0.14 * sx, -0.045 * sy);
          s.lineTo(-0.48 * sx, -0.07 * sy);
          s.closePath();
          s.holes.push(makeOrganicHole([[-0.4, 0.05], [-0.41, 0.25], [-0.34, 0.38], [-0.26, 0.32], [-0.27, 0.1]], sx, sy));
          s.holes.push(makeOrganicHole([[-0.19, 0.13], [-0.21, 0.28], [-0.15, 0.36], [-0.08, 0.29], [-0.1, 0.11]], sx, sy));
          s.holes.push(makeOrganicHole([[0.0, 0.05], [-0.01, 0.22], [0.04, 0.32], [0.21, 0.21], [0.26, 0.09], [0.14, 0.03]], sx, sy));
          s.holes.push(makeEllipseHole(0.4, 0.1, 0.065, 0.042, sx, sy));
          return s;
        },
        roof: [
          { u: -0.44, v: 0.4, thick: 0.055 },
          { u: -0.16, v: 0.435, thick: 0.05 },
          { u: 0.14, v: 0.34, thick: 0.044 },
          { u: 0.4, v: 0.21, thick: 0.038 },
          { u: 0.5, v: 0.13, thick: 0.034 },
        ],
        snoutTip: { u: 0.49, v: -0.04, pushX: 0.04, rx: 0.046, ry: 0.032 },
        occiput: { u: -0.42, vBottom: 0.06, vMid: 0.24, vTop: 0.4 },
        palate: { u: 0.32, v: -0.02 },
        quadrate: { uTop: -0.42, vTop: 0.36, uBot: -0.47, vBot: -0.085 },
        jugal: { u0: 0.02, v0: 0.0, u1: -0.2, v1: 0.025, u2: -0.4, v2: -0.02 },
        jaw: {
          pivotU: -0.44,
          pivotV: -0.095,
          gape: -0.17,
          ramusShape: (sx, sy) => standardJawRamus(0.95, 0.095, 0.072, sx, sy, true),
          chinLx: 0.94,
          chinV: -0.03,
        },
        teeth: { style: 'shark', upperCount: 12, uStart: -0.02, uEnd: 0.5, lenFactor: 0.115, widthFactor: 0.03, thickFactor: 0.011, lowerCount: 10, lowerLxStart: 0.44, lowerLxEnd: 0.89 },
        decorate: ({ sy, sz, skullGroup, skullMat, registerSkull, ptOnWall }) => {
          for (const side of [1, -1] as const) {
            const ridge = new THREE.Mesh(
              createLoftedGeometry(
                [
                  { pos: ptOnWall(-0.14, 0.41, side, 0.01), rx: 0.048 * sy, ry: 0.03 * sz },
                  { pos: ptOnWall(0.08, 0.37, side, 0.022), rx: 0.045 * sy, ry: 0.028 * sz },
                  { pos: ptOnWall(0.32, 0.26, side, 0.01), rx: 0.03 * sy, ry: 0.018 * sz },
                ],
                4,
                true,
                new THREE.Vector3(0, 1, 0),
              ),
              skullMat,
            );
            registerSkull(ridge);
            skullGroup.add(ridge);
          }
        },
      },
      scale,
      skullMat,
      jawMat,
      registerSkull,
      registerJaw,
    );
  }

  // 4. SPINOSAUR (Spinosaurus, Irritator)
  if (bodyPlan === 'theropod-spinosaur') {
    return buildHollowSkullAndJaw(
      {
        uMin: -0.48,
        uMax: 0.56,
        halfWidth: spinosaurW,
        wallThickFactor: 0.08,
        archStrength: 0.38,
        wallShape: (sx, sy) => {
          const s = new THREE.Shape();
          s.moveTo(-0.48 * sx, -0.06 * sy);
          s.lineTo(-0.47 * sx, 0.38 * sy);
          s.quadraticCurveTo(-0.32 * sx, 0.46 * sy, -0.14 * sx, 0.42 * sy);
          s.lineTo(0.04 * sx, 0.3 * sy);
          s.lineTo(0.42 * sx, 0.19 * sy);
          s.quadraticCurveTo(0.55 * sx, 0.22 * sy, 0.56 * sx, 0.06 * sy);
          s.lineTo(0.53 * sx, -0.08 * sy);
          s.quadraticCurveTo(0.42 * sx, 0.01 * sy, 0.3 * sx, -0.05 * sy);
          s.lineTo(-0.48 * sx, -0.06 * sy);
          s.closePath();
          s.holes.push(makeEllipseHole(-0.35, 0.22, 0.06, 0.11, sx, sy));
          s.holes.push(makeOrganicHole([[-0.24, 0.16], [-0.25, 0.29], [-0.18, 0.33], [-0.13, 0.24], [-0.16, 0.14]], sx, sy));
          s.holes.push(makeOrganicHole([[-0.08, 0.1], [-0.07, 0.21], [0.02, 0.22], [0.08, 0.13], [0.01, 0.08]], sx, sy));
          s.holes.push(makeEllipseHole(0.24, 0.12, 0.06, 0.032, sx, sy));
          return s;
        },
        roof: [
          { u: -0.44, v: 0.38, thick: 0.05 },
          { u: -0.18, v: 0.42, thick: 0.046 },
          { u: 0.08, v: 0.29, thick: 0.038 },
          { u: 0.38, v: 0.18, thick: 0.032 },
          { u: 0.52, v: 0.16, thick: 0.036 },
        ],
        snoutTip: { u: 0.51, v: -0.03, pushX: 0.05, rx: 0.052, ry: 0.045, widthScale: 0.96 },
        occiput: { u: -0.42, vBottom: 0.06, vMid: 0.22, vTop: 0.38 },
        palate: { u: 0.36, v: -0.015 },
        quadrate: { uTop: -0.42, vTop: 0.34, uBot: -0.47, vBot: -0.08 },
        jugal: { u0: 0.02, v0: -0.01, u1: -0.2, v1: 0.01, u2: -0.4, v2: -0.02 },
        jaw: {
          pivotU: -0.45,
          pivotV: -0.085,
          gape: -0.16,
          ramusShape: (sx, sy) => standardJawRamus(1.0, 0.08, 0.058, sx, sy, true),
          chinLx: 0.98,
          chinV: -0.02,
        },
        teeth: { style: 'cone', upperCount: 12, uStart: -0.04, uEnd: 0.53, lenFactor: 0.1, widthFactor: 0.018, thickFactor: 0.015, lowerCount: 10, lowerLxStart: 0.44, lowerLxEnd: 0.94 },
        decorate: ({ sx, sy, sz, skullGroup, skullMat, registerSkull }) => {
          // Small midline sagittal crest above eyes
          const crest = new THREE.Mesh(
            createLoftedGeometry(
              [
                { pos: new THREE.Vector3(-0.22 * sx, 0.4 * sy, 0), rx: 0.055 * sy, ry: 0.028 * sz },
                { pos: new THREE.Vector3(-0.08 * sx, 0.5 * sy, 0), rx: 0.065 * sy, ry: 0.024 * sz },
                { pos: new THREE.Vector3(0.06 * sx, 0.32 * sy, 0), rx: 0.032 * sy, ry: 0.018 * sz },
              ],
              4,
              true,
              new THREE.Vector3(0, 1, 0),
            ),
            skullMat,
          );
          registerSkull(crest);
          skullGroup.add(crest);
        },
      },
      scale,
      skullMat,
      jawMat,
      registerSkull,
      registerJaw,
    );
  }

  // 5. ABELISAUR (Carnotaurus) & RAJASAUR (Rajasaurus)
  if (bodyPlan === 'theropod-abelisaur' || bodyPlan === 'theropod-rajasaur') {
    const isCarno = bodyPlan === 'theropod-abelisaur';
    return buildHollowSkullAndJaw(
      {
        uMin: -0.46,
        uMax: 0.49,
        halfWidth: broadBoxW(0.4, 0.34, 0.15),
        wallThickFactor: 0.09,
        archStrength: 0.28,
        wallShape: (sx, sy) => {
          const s = new THREE.Shape();
          s.moveTo(-0.46 * sx, -0.07 * sy);
          s.lineTo(-0.45 * sx, 0.48 * sy);
          s.quadraticCurveTo(-0.08 * sx, 0.55 * sy, 0.32 * sx, 0.46 * sy);
          s.quadraticCurveTo(0.5 * sx, 0.36 * sy, 0.48 * sx, 0.04 * sy);
          s.lineTo(0.44 * sx, -0.07 * sy);
          s.lineTo(-0.46 * sx, -0.07 * sy);
          s.closePath();
          s.holes.push(makeEllipseHole(-0.31, 0.27, 0.07, 0.13, sx, sy));
          s.holes.push(makeOrganicHole([[-0.16, 0.22], [-0.15, 0.39], [-0.06, 0.42], [-0.02, 0.28], [-0.06, 0.18]], sx, sy));
          s.holes.push(makeOrganicHole([[0.05, 0.12], [0.06, 0.28], [0.16, 0.31], [0.24, 0.2], [0.18, 0.09]], sx, sy));
          s.holes.push(makeEllipseHole(0.35, 0.24, 0.055, 0.055, sx, sy));
          return s;
        },
        roof: [
          { u: -0.42, v: 0.47, thick: 0.065 },
          { u: -0.08, v: 0.52, thick: 0.062 },
          { u: 0.24, v: 0.45, thick: 0.056 },
          { u: 0.43, v: 0.31, thick: 0.048 },
        ],
        snoutTip: { u: 0.44, v: -0.04, pushX: 0.042, rx: 0.052, ry: 0.042 },
        occiput: { u: -0.4, vBottom: 0.06, vMid: 0.27, vTop: 0.47 },
        palate: { u: 0.26, v: -0.015 },
        quadrate: { uTop: -0.4, vTop: 0.42, uBot: -0.45, vBot: -0.085 },
        jugal: { u0: 0.04, v0: 0.01, u1: -0.18, v1: 0.03, u2: -0.38, v2: -0.02 },
        jaw: {
          pivotU: -0.42,
          pivotV: -0.095,
          gape: -0.16,
          ramusShape: (sx, sy) => standardJawRamus(0.86, 0.105, 0.082, sx, sy, true),
          chinLx: 0.85,
          chinV: -0.03,
        },
        teeth: { style: 'blade', upperCount: 9, uStart: -0.02, uEnd: 0.42, lenFactor: 0.095, widthFactor: 0.028, lowerCount: 7, lowerLxStart: 0.42, lowerLxEnd: 0.8 },
        decorate: ({ sx, sy, sz, skullGroup, skullMat, registerSkull, ptOnWall }) => {
          if (isCarno) {
            // Iconic paired bull horns sweeping outward & upward
            for (const side of [1, -1] as const) {
              const b = ptOnWall(-0.08, 0.46, side, -0.01);
              const hornMesh = new THREE.Mesh(
                createLoftedGeometry(
                  [
                    { pos: b, rx: 0.09 * sx, ry: 0.065 * sz },
                    { pos: b.clone().add(new THREE.Vector3(0.03 * sx, 0.18 * sy, side * 0.22 * sz)), rx: 0.062 * sx, ry: 0.045 * sz },
                    { pos: b.clone().add(new THREE.Vector3(0.07 * sx, 0.34 * sy, side * 0.44 * sz)), rx: 0.018 * sx, ry: 0.016 * sz },
                  ],
                  5,
                  true,
                  new THREE.Vector3(1, 0, 0),
                ),
                skullMat,
              );
              registerSkull(hornMesh);
              skullGroup.add(hornMesh);
            }
          } else {
            // Rajasaurus single median nasal-frontal unicorn horn crest
            const hornMesh = new THREE.Mesh(
              createLoftedGeometry(
                [
                  { pos: new THREE.Vector3(0.06 * sx, 0.46 * sy, 0), rx: 0.1 * sx, ry: 0.07 * sz },
                  { pos: new THREE.Vector3(0.12 * sx, 0.66 * sy, 0), rx: 0.065 * sx, ry: 0.045 * sz },
                  { pos: new THREE.Vector3(0.16 * sx, 0.78 * sy, 0), rx: 0.02 * sx, ry: 0.018 * sz },
                ],
                5,
                true,
                new THREE.Vector3(1, 0, 0),
              ),
              skullMat,
            );
            registerSkull(hornMesh);
            skullGroup.add(hornMesh);
          }
        },
      },
      scale,
      skullMat,
      jawMat,
      registerSkull,
      registerJaw,
    );
  }

  // 6. CRESTED / GENERAL THEROPODS (Cryolophosaurus, Monolophosaurus, Megaraptor, Herrerasaur, Dromaeosaur)
  if (
    bodyPlan === 'theropod-cryolophosaurus' ||
    bodyPlan === 'theropod-monolophosaurus' ||
    bodyPlan === 'theropod-megaraptor' ||
    bodyPlan === 'theropod-herrerasaur' ||
    bodyPlan === 'theropod-dromaeosaur'
  ) {
    const isDrom = bodyPlan === 'theropod-dromaeosaur';
    const isCryo = bodyPlan === 'theropod-cryolophosaurus';
    const isMono = bodyPlan === 'theropod-monolophosaurus';
    const rearW = isCryo ? 0.38 : isMono ? 0.35 : 0.32;
    const tipW = isDrom ? 0.08 : 0.095;
    return buildHollowSkullAndJaw(
      {
        uMin: -0.46,
        uMax: 0.54,
        halfWidth: narrowTheropodW(rearW, tipW),
        archStrength: 0.34,
        wallShape: (sx, sy) => {
          const s = new THREE.Shape();
          s.moveTo(-0.46 * sx, -0.06 * sy);
          s.lineTo(-0.45 * sx, (isDrom ? 0.3 : 0.36) * sy);
          if (isMono) {
            s.lineTo(-0.14 * sx, 0.55 * sy);
            s.quadraticCurveTo(0.18 * sx, 0.56 * sy, 0.42 * sx, 0.28 * sy);
          } else {
            s.quadraticCurveTo(-0.22 * sx, (isDrom ? 0.35 : 0.4) * sy, 0.02 * sx, (isDrom ? 0.24 : 0.34) * sy);
            s.quadraticCurveTo(0.28 * sx, (isDrom ? 0.14 : 0.22) * sy, 0.52 * sx, (isDrom ? 0.11 : 0.11) * sy);
          }
          s.lineTo(0.51 * sx, -0.06 * sy);
          s.quadraticCurveTo(0.18 * sx, -0.085 * sy, -0.46 * sx, -0.06 * sy);
          s.closePath();
          s.holes.push(makeEllipseHole(-0.34, isDrom ? 0.16 : 0.19, 0.062, isDrom ? 0.08 : 0.095, sx, sy));
          s.holes.push(makeEllipseHole(-0.17, isDrom ? 0.15 : 0.18, 0.072, isDrom ? 0.09 : 0.095, sx, sy));
          s.holes.push(makeOrganicHole([[0.0, 0.05], [0.02, isDrom ? 0.16 : 0.22], [0.16, isDrom ? 0.14 : 0.19], [0.22, 0.08], [0.12, 0.04]], sx, sy));
          s.holes.push(makeEllipseHole(0.38, 0.07, 0.05, 0.032, sx, sy));
          return s;
        },
        roof: [
          { u: -0.42, v: isDrom ? 0.3 : 0.36, thick: 0.044 },
          { u: -0.14, v: isMono ? 0.54 : isDrom ? 0.32 : 0.38, thick: 0.042 },
          { u: 0.16, v: isMono ? 0.5 : isDrom ? 0.18 : 0.27, thick: 0.038 },
          { u: 0.44, v: 0.12, thick: 0.032 },
        ],
        snoutTip: { u: 0.49, v: -0.03, pushX: 0.04, rx: 0.042, ry: 0.03 },
        occiput: { u: -0.4, vBottom: 0.05, vMid: 0.2, vTop: isDrom ? 0.3 : 0.35 },
        palate: { u: 0.3, v: -0.015 },
        quadrate: { uTop: -0.4, vTop: isDrom ? 0.26 : 0.32, uBot: -0.45, vBot: -0.075 },
        jugal: { u0: 0.02, v0: 0.0, u1: -0.18, v1: 0.02, u2: -0.38, v2: -0.02 },
        jaw: {
          pivotU: -0.43,
          pivotV: -0.08,
          gape: -0.15,
          ramusShape: (sx, sy) => standardJawRamus(0.94, 0.072, 0.055, sx, sy, true),
          chinLx: 0.93,
          chinV: -0.02,
        },
        teeth: { style: 'blade', upperCount: 10, uStart: -0.02, uEnd: 0.49, lenFactor: isDrom ? 0.075 : 0.09, widthFactor: 0.022, lowerCount: 8, lowerLxStart: 0.44, lowerLxEnd: 0.88 },
        decorate: isCryo
          ? ({ sx, sy, sz, skullGroup, skullMat, registerSkull }) => {
              // Forward-curling transverse Elvisaurus fan crest
              const cs = new THREE.Shape();
              cs.moveTo(-0.3 * sz, 0);
              cs.quadraticCurveTo(-0.4 * sz, 0.24 * sy, -0.22 * sz, 0.34 * sy);
              cs.quadraticCurveTo(0, 0.42 * sy, 0.22 * sz, 0.34 * sy);
              cs.quadraticCurveTo(0.4 * sz, 0.24 * sy, 0.3 * sz, 0);
              cs.closePath();
              const cg = new THREE.ExtrudeGeometry(cs, { depth: 0.06 * sx, bevelEnabled: true, bevelThickness: 0.015 * sx, bevelSize: 0.014 * sy, bevelSegments: 1, curveSegments: 5 });
              cg.translate(0, 0, -0.03 * sx);
              cg.rotateY(Math.PI / 2);
              const cm = new THREE.Mesh(cg, skullMat);
              cm.position.set(-0.14 * sx, 0.36 * sy, 0);
              cm.rotation.z = -0.35;
              registerSkull(cm);
              skullGroup.add(cm);
            }
          : undefined,
      },
      scale,
      skullMat,
      jawMat,
      registerSkull,
      registerJaw,
    );
  }

  // 7. MASIAKASAURUS (downturned dentary & forward-jutting procumbent buck teeth!)
  if (bodyPlan === 'theropod-masiakasaurus') {
    return buildHollowSkullAndJaw(
      {
        uMin: -0.46,
        uMax: 0.54,
        halfWidth: narrowTheropodW(0.36, 0.095),
        archStrength: 0.32,
        wallShape: (sx, sy) => {
          const s = new THREE.Shape();
          s.moveTo(-0.46 * sx, -0.05 * sy);
          s.lineTo(-0.45 * sx, 0.36 * sy);
          s.quadraticCurveTo(-0.1 * sx, 0.4 * sy, 0.24 * sx, 0.24 * sy);
          s.lineTo(0.54 * sx, 0.1 * sy);
          s.lineTo(0.5 * sx, -0.04 * sy);
          s.lineTo(-0.46 * sx, -0.05 * sy);
          s.closePath();
          s.holes.push(makeEllipseHole(-0.18, 0.2, 0.08, 0.09, sx, sy));
          s.holes.push(makeEllipseHole(0.08, 0.14, 0.1, 0.07, sx, sy));
          s.holes.push(makeEllipseHole(0.34, 0.08, 0.055, 0.032, sx, sy));
          return s;
        },
        roof: [
          { u: -0.42, v: 0.35, thick: 0.044 },
          { u: -0.1, v: 0.38, thick: 0.042 },
          { u: 0.24, v: 0.24, thick: 0.038 },
          { u: 0.48, v: 0.11, thick: 0.03 },
        ],
        snoutTip: { u: 0.49, v: -0.02, pushX: 0.04, rx: 0.04, ry: 0.028 },
        occiput: { u: -0.4, vBottom: 0.05, vMid: 0.2, vTop: 0.35 },
        quadrate: { uTop: -0.4, vTop: 0.32, uBot: -0.45, vBot: -0.065 },
        jaw: {
          pivotU: -0.42,
          pivotV: -0.075,
          gape: -0.13,
          ramusShape: (sx, sy) => standardJawRamus(0.95, 0.075, 0.058, sx, sy, true, 0.18),
          chinLx: 0.94,
          chinV: -0.21,
        },
        teeth: { style: 'cone', upperCount: 8, uStart: -0.02, uEnd: 0.5, lenFactor: 0.09, widthFactor: 0.022, tiltZ: 0.32 },
        decorate: ({ sx, sy, sz, jawGroup, jawMat, registerJaw }) => {
          // Iconic procumbent lower front dentary buck teeth jutting almost horizontally forward!
          for (let i = 0; i < 4; i++) {
            const ft = createToothGeometry('cone', (0.14 - i * 0.015) * sy, 0.026 * sx, 0.016 * sz, true);
            ft.rotateZ(-Math.PI / 2 + 0.24);
            for (const side of [1, -1] as const) {
              const m = new THREE.Mesh(ft, jawMat);
              m.position.set((0.88 - i * 0.05) * sx, (-0.18 + i * 0.032) * sy, side * (0.06 + i * 0.022) * sz);
              registerJaw(m);
              jawGroup.add(m);
            }
          }
        },
      },
      scale,
      skullMat,
      jawMat,
      registerSkull,
      registerJaw,
    );
  }

  // 8. TOOTHLESSS THEROPODS (Deinocheirus, Gigantoraptor, Therizinosaurus)
  if (
    bodyPlan === 'theropod-ornithomimosaur-deinocheirus' ||
    bodyPlan === 'theropod-oviraptorosaur' ||
    bodyPlan === 'theropod-therizinosaur'
  ) {
    const isDeino = bodyPlan === 'theropod-ornithomimosaur-deinocheirus';
    const isOvi = bodyPlan === 'theropod-oviraptorosaur';
    return buildHollowSkullAndJaw(
      {
        uMin: -0.45,
        uMax: isOvi ? 0.46 : 0.54,
        halfWidth: isDeino
          ? (t, sz) => (t < 0.72 ? THREE.MathUtils.lerp(0.36, 0.16, t / 0.72) : THREE.MathUtils.lerp(0.16, 0.26, (t - 0.72) / 0.28)) * sz
          : narrowTheropodW(isOvi ? 0.38 : 0.34, isOvi ? 0.12 : 0.1),
        archStrength: 0.3,
        wallShape: (sx, sy) => {
          const s = new THREE.Shape();
          s.moveTo(-0.45 * sx, -0.05 * sy);
          s.lineTo(-0.44 * sx, 0.4 * sy);
          if (isOvi) {
            s.quadraticCurveTo(-0.16 * sx, 0.7 * sy, 0.16 * sx, 0.56 * sy);
            s.quadraticCurveTo(0.42 * sx, 0.36 * sy, 0.46 * sx, -0.04 * sy);
            s.lineTo(0.36 * sx, -0.16 * sy);
            s.lineTo(0.2 * sx, -0.05 * sy);
          } else if (isDeino) {
            s.quadraticCurveTo(-0.2 * sx, 0.48 * sy, 0.02 * sx, 0.32 * sy);
            s.quadraticCurveTo(0.26 * sx, 0.16 * sy, 0.52 * sx, 0.14 * sy);
            s.quadraticCurveTo(0.57 * sx, 0.06 * sy, 0.54 * sx, -0.07 * sy);
          } else {
            s.quadraticCurveTo(-0.12 * sx, 0.4 * sy, 0.24 * sx, 0.24 * sy);
            s.lineTo(0.52 * sx, 0.05 * sy);
            s.lineTo(0.48 * sx, -0.12 * sy);
            s.lineTo(0.3 * sx, -0.05 * sy);
          }
          s.lineTo(-0.45 * sx, -0.05 * sy);
          s.closePath();
          s.holes.push(makeEllipseHole(-0.18, isOvi ? 0.24 : 0.21, 0.08, isOvi ? 0.11 : 0.095, sx, sy));
          s.holes.push(makeEllipseHole(isOvi ? 0.14 : 0.08, 0.16, 0.095, 0.075, sx, sy));
          return s;
        },
        roof: isOvi
          ? [
              { u: -0.4, v: 0.42, thick: 0.052 },
              { u: -0.1, v: 0.65, thick: 0.048 },
              { u: 0.22, v: 0.52, thick: 0.044 },
              { u: 0.42, v: 0.16, thick: 0.038 },
            ]
          : [
              { u: -0.4, v: 0.39, thick: 0.048 },
              { u: -0.14, v: 0.43, thick: 0.044 },
              { u: 0.18, v: 0.23, thick: 0.038 },
              { u: 0.48, v: 0.11, thick: 0.032 },
            ],
        snoutTip: { u: isOvi ? 0.41 : 0.5, v: isOvi ? -0.1 : -0.03, pushX: 0.045, rx: 0.048, ry: isDeino ? 0.058 : 0.036 },
        occiput: { u: -0.4, vBottom: 0.05, vMid: 0.22, vTop: 0.39 },
        quadrate: { uTop: -0.4, vTop: 0.34, uBot: -0.44, vBot: -0.065 },
        jaw: {
          pivotU: -0.41,
          pivotV: -0.08,
          gape: -0.12,
          ramusShape: (sx, sy) => standardJawRamus(isOvi ? 0.78 : 0.92, isOvi ? 0.12 : 0.085, isOvi ? 0.14 : 0.075, sx, sy, true),
          chinLx: isOvi ? 0.76 : 0.9,
          chinV: -0.04,
        },
        teeth: { style: 'none', upperCount: 0, uStart: 0, uEnd: 0 },
      },
      scale,
      skullMat,
      jawMat,
      registerSkull,
      registerJaw,
    );
  }

  // 9. SAUROPODS & SAUROPODOMORPH
  if (bodyPlan === 'sauropod' || bodyPlan === 'sauropodomorph-plateosaurus') {
    const isPro = bodyPlan === 'sauropodomorph-plateosaurus';
    const isBrach = !isPro && sauropodStyle === 'brachiosaur';
    const isDipl = !isPro && sauropodStyle === 'diplodocid';
    return buildHollowSkullAndJaw(
      {
        uMin: -0.45,
        uMax: 0.53,
        halfWidth: isPro ? narrowTheropodW(0.38, 0.12) : broadBoxW(0.42, 0.34, 0.17),
        archStrength: 0.3,
        wallShape: (sx, sy) => {
          const s = new THREE.Shape();
          s.moveTo(-0.45 * sx, -0.06 * sy);
          s.lineTo(-0.44 * sx, 0.36 * sy);
          if (isBrach) {
            s.quadraticCurveTo(-0.18 * sx, 0.78 * sy, 0.08 * sx, 0.68 * sy);
            s.quadraticCurveTo(0.24 * sx, 0.28 * sy, 0.52 * sx, 0.14 * sy);
          } else if (isDipl) {
            s.quadraticCurveTo(-0.2 * sx, 0.4 * sy, 0.06 * sx, 0.22 * sy);
            s.lineTo(0.53 * sx, 0.06 * sy);
          } else if (isPro) {
            s.quadraticCurveTo(-0.08 * sx, 0.38 * sy, 0.28 * sx, 0.24 * sy);
            s.lineTo(0.53 * sx, 0.1 * sy);
          } else {
            s.quadraticCurveTo(-0.18 * sx, 0.58 * sy, 0.1 * sx, 0.48 * sy);
            s.quadraticCurveTo(0.32 * sx, 0.28 * sy, 0.52 * sx, 0.14 * sy);
          }
          s.lineTo(0.51 * sx, -0.07 * sy);
          s.lineTo(-0.45 * sx, -0.06 * sy);
          s.closePath();
          s.holes.push(makeEllipseHole(-0.18, 0.2, 0.095, 0.1, sx, sy));
          if (isBrach) {
            s.holes.push(makeEllipseHole(0.04, 0.42, 0.085, 0.12, sx, sy));
          } else if (isDipl) {
            s.holes.push(makeEllipseHole(-0.03, 0.26, 0.055, 0.045, sx, sy));
          } else {
            s.holes.push(makeEllipseHole(0.12, 0.22, 0.085, 0.068, sx, sy));
            if (isPro) s.holes.push(makeEllipseHole(0.36, 0.1, 0.055, 0.04, sx, sy));
          }
          return s;
        },
        roof: isBrach
          ? [
              { u: -0.4, v: 0.38, thick: 0.05 },
              { u: -0.1, v: 0.72, thick: 0.048 },
              { u: 0.12, v: 0.52, thick: 0.044 },
              { u: 0.48, v: 0.12, thick: 0.038 },
            ]
          : isDipl || isPro
            ? [
                { u: -0.4, v: 0.35, thick: 0.046 },
                { u: -0.14, v: 0.36, thick: 0.042 },
                { u: 0.2, v: 0.2, thick: 0.038 },
                { u: 0.49, v: 0.08, thick: 0.032 },
              ]
            : [
                { u: -0.4, v: 0.38, thick: 0.05 },
                { u: -0.12, v: 0.54, thick: 0.048 },
                { u: 0.22, v: 0.36, thick: 0.042 },
                { u: 0.48, v: 0.12, thick: 0.036 },
              ],
        snoutTip: { u: 0.49, v: -0.03, pushX: 0.038, rx: 0.05, ry: 0.048 },
        occiput: { u: -0.4, vBottom: 0.05, vMid: 0.22, vTop: 0.36 },
        quadrate: { uTop: -0.4, vTop: 0.32, uBot: -0.44, vBot: -0.07 },
        jaw: {
          pivotU: -0.41,
          pivotV: -0.085,
          gape: -0.08,
          ramusShape: (sx, sy) => standardJawRamus(0.92, 0.08, 0.078, sx, sy, false),
          chinLx: 0.9,
          chinV: -0.03,
        },
        teeth: {
          style: isPro ? 'leaf' : 'peg',
          upperCount: isDipl ? 5 : isPro ? 8 : 6,
          uStart: isDipl ? 0.34 : isPro ? 0.02 : 0.22,
          uEnd: 0.49,
          lenFactor: isPro ? 0.062 : 0.075,
          widthFactor: isPro ? 0.022 : 0.02,
          lowerCount: isDipl ? 4 : 0,
          lowerLxStart: 0.72,
          lowerLxEnd: 0.88,
        },
      },
      scale,
      skullMat,
      jawMat,
      registerSkull,
      registerJaw,
    );
  }

  // 10. CERATOPSIANS (Triceratops, Diabloceratops, Protoceratops)
  if (
    bodyPlan === 'ceratopsian-triceratops' ||
    bodyPlan === 'ceratopsian-diabloceratops' ||
    bodyPlan === 'ceratopsian-protoceratops'
  ) {
    const isTrike = bodyPlan === 'ceratopsian-triceratops';
    const isDiablo = bodyPlan === 'ceratopsian-diabloceratops';
    return buildHollowSkullAndJaw(
      {
        uMin: -0.32,
        uMax: 0.56,
        halfWidth: narrowTheropodW(0.36, 0.085),
        wallThickFactor: 0.078,
        archStrength: 0.32,
        wallShape: (sx, sy) => {
          const s = new THREE.Shape();
          s.moveTo(-0.32 * sx, -0.07 * sy);
          s.lineTo(-0.32 * sx, 0.45 * sy);
          s.quadraticCurveTo(0.06 * sx, 0.47 * sy, 0.36 * sx, 0.26 * sy);
          s.quadraticCurveTo(0.55 * sx, 0.1 * sy, 0.55 * sx, -0.15 * sy);
          s.lineTo(0.43 * sx, -0.22 * sy);
          s.lineTo(0.3 * sx, -0.07 * sy);
          s.closePath();
          s.holes.push(makeEllipseHole(-0.08, 0.23, isTrike ? 0.065 : 0.08, isTrike ? 0.085 : 0.095, sx, sy));
          s.holes.push(makeEllipseHole(0.25, 0.1, isDiablo ? 0.1 : 0.08, 0.07, sx, sy));
          return s;
        },
        roof: [
          { u: -0.28, v: 0.43, thick: 0.06 },
          { u: 0.06, v: 0.43, thick: 0.056 },
          { u: 0.36, v: 0.24, thick: 0.05 },
          { u: 0.51, v: 0.05, thick: 0.044 },
        ],
        snoutTip: { u: 0.49, v: -0.14, pushX: 0.045, rx: 0.048, ry: 0.032, widthScale: 0.85 },
        occiput: { u: -0.28, vBottom: 0.05, vMid: 0.24, vTop: 0.42 },
        quadrate: { uTop: -0.28, vTop: 0.38, uBot: -0.32, vBot: -0.07 },
        jaw: {
          pivotU: -0.3,
          pivotV: -0.09,
          gape: -0.06,
          ramusShape: (sx, sy) => {
            const j = new THREE.Shape();
            j.moveTo(-0.02 * sx, 0.02 * sy);
            j.lineTo(0.75 * sx, -0.02 * sy);
            j.lineTo(0.79 * sx, 0.07 * sy); // upturned predentary beak
            j.lineTo(0.72 * sx, -0.16 * sy);
            j.lineTo(0.02 * sx, -0.18 * sy);
            j.closePath();
            return j;
          },
          chinLx: 0.76,
          chinV: -0.06,
        },
        teeth: { style: 'none', upperCount: 0, uStart: 0, uEnd: 0 },
        decorate: ({ sx, sy, sz, skullGroup, skullMat, registerSkull }) => {
          const frill = buildCurvedFrillMesh(
            isTrike ? 1.0 : 1.04,
            isTrike ? 1.0 : isDiablo ? 1.05 : 0.96,
            0.075 * sx,
            !isTrike,
            sx,
            sy,
            sz,
            skullMat,
            registerSkull,
          );
          skullGroup.add(frill);

          if (isTrike) {
            // Epoccipitals + long twin forward brow horns + nasal horn
            for (let i = 0; i < 9; i++) {
              const a = -1.0 + (i / 8) * 2.0;
              const rx = Math.sin(a) * 0.68 * sz;
              const ry = 0.25 * sy + Math.cos(a * 0.85) * 0.64 * sy;
              const bump = new THREE.Mesh(
                createLoftedGeometry(
                  [
                    { pos: new THREE.Vector3(0, ry - 0.02 * sy, rx * 0.92), rx: 0.05 * sx, ry: 0.04 * sx },
                    { pos: new THREE.Vector3(0, ry + 0.07 * sy, rx * 1.04), rx: 0.015 * sx, ry: 0.015 * sx },
                  ],
                  4,
                  true,
                  new THREE.Vector3(1, 0, 0),
                ),
                skullMat,
              );
              frill.add(bump);
              registerSkull(bump);
            }
            for (const side of [1, -1] as const) {
              const horn = new THREE.Mesh(
                createLoftedGeometry(
                  [
                    { pos: new THREE.Vector3(-0.06 * sx, 0.36 * sy, side * 0.24 * sz), rx: 0.07 * sx, ry: 0.062 * sx },
                    { pos: new THREE.Vector3(0.2 * sx, 0.54 * sy, side * 0.33 * sz), rx: 0.052 * sx, ry: 0.048 * sx },
                    { pos: new THREE.Vector3(0.5 * sx, 0.56 * sy, side * 0.35 * sz), rx: 0.032 * sx, ry: 0.03 * sx },
                    { pos: new THREE.Vector3(0.76 * sx, 0.63 * sy, side * 0.3 * sz), rx: 0.011 * sx, ry: 0.01 * sx },
                  ],
                  6,
                  true,
                  new THREE.Vector3(0, 1, 0),
                ),
                skullMat,
              );
              registerSkull(horn);
              skullGroup.add(horn);
            }
            const nasal = new THREE.Mesh(
              createLoftedGeometry(
                [
                  { pos: new THREE.Vector3(0.32 * sx, 0.22 * sy, 0), rx: 0.054 * sx, ry: 0.046 * sx },
                  { pos: new THREE.Vector3(0.41 * sx, 0.34 * sy, 0), rx: 0.036 * sx, ry: 0.03 * sx },
                  { pos: new THREE.Vector3(0.47 * sx, 0.44 * sy, 0), rx: 0.012 * sx, ry: 0.01 * sx },
                ],
                5,
                true,
                new THREE.Vector3(1, 0, 0),
              ),
              skullMat,
            );
            registerSkull(nasal);
            skullGroup.add(nasal);
          } else if (isDiablo) {
            // Iconic paired long outward-sweeping "devil horn" parietal spikes
            for (const side of [1, -1] as const) {
              const devil = new THREE.Mesh(
                createLoftedGeometry(
                  [
                    { pos: new THREE.Vector3(0, 0.84 * sy, side * 0.42 * sz), rx: 0.068 * sx, ry: 0.058 * sx },
                    { pos: new THREE.Vector3(-0.08 * sx, 1.18 * sy, side * 0.68 * sz), rx: 0.046 * sx, ry: 0.04 * sx },
                    { pos: new THREE.Vector3(-0.18 * sx, 1.48 * sy, side * 0.92 * sz), rx: 0.026 * sx, ry: 0.024 * sx },
                    { pos: new THREE.Vector3(-0.26 * sx, 1.66 * sy, side * 1.06 * sz), rx: 0.01 * sx, ry: 0.01 * sx },
                  ],
                  5,
                  true,
                  new THREE.Vector3(1, 0, 0),
                ),
                skullMat,
              );
              frill.add(devil);
              registerSkull(devil);

              const brow = new THREE.Mesh(
                createLoftedGeometry(
                  [
                    { pos: new THREE.Vector3(-0.06 * sx, 0.38 * sy, side * 0.24 * sz), rx: 0.05 * sx, ry: 0.044 * sx },
                    { pos: new THREE.Vector3(0.1 * sx, 0.5 * sy, side * 0.32 * sz), rx: 0.032 * sx, ry: 0.028 * sx },
                    { pos: new THREE.Vector3(0.26 * sx, 0.56 * sy, side * 0.36 * sz), rx: 0.012 * sx, ry: 0.01 * sx },
                  ],
                  5,
                  true,
                  new THREE.Vector3(0, 1, 0),
                ),
                skullMat,
              );
              registerSkull(brow);
              skullGroup.add(brow);
            }
            const nasal = new THREE.Mesh(
              createLoftedGeometry(
                [
                  { pos: new THREE.Vector3(0.32 * sx, 0.24 * sy, 0), rx: 0.045 * sx, ry: 0.038 * sx },
                  { pos: new THREE.Vector3(0.41 * sx, 0.37 * sy, 0), rx: 0.016 * sx, ry: 0.014 * sx },
                ],
                5,
                true,
                new THREE.Vector3(1, 0, 0),
              ),
              skullMat,
            );
            registerSkull(nasal);
            skullGroup.add(nasal);
          }
        },
      },
      scale,
      skullMat,
      jawMat,
      registerSkull,
      registerJaw,
    );
  }

  // 11. HADROSAUR (Parasaurolophus)
  if (bodyPlan === 'hadrosaur-parasaurolophus') {
    return buildHollowSkullAndJaw(
      {
        uMin: -0.42,
        uMax: 0.56,
        halfWidth: (t, sz) =>
          (t < 0.72 ? THREE.MathUtils.lerp(0.38, 0.16, t / 0.72) : THREE.MathUtils.lerp(0.16, 0.28, (t - 0.72) / 0.28)) * sz,
        archStrength: 0.3,
        wallShape: (sx, sy) => {
          const s = new THREE.Shape();
          s.moveTo(-0.42 * sx, -0.05 * sy);
          s.lineTo(-0.41 * sx, 0.36 * sy);
          s.quadraticCurveTo(-0.16 * sx, 0.4 * sy, 0.14 * sx, 0.22 * sy);
          s.quadraticCurveTo(0.42 * sx, 0.16 * sy, 0.56 * sx, 0.03 * sy);
          s.lineTo(0.55 * sx, -0.08 * sy);
          s.lineTo(-0.42 * sx, -0.05 * sy);
          s.closePath();
          s.holes.push(makeEllipseHole(-0.18, 0.18, 0.075, 0.095, sx, sy));
          s.holes.push(makeEllipseHole(0.28, 0.05, 0.1, 0.048, sx, sy));
          return s;
        },
        roof: [
          { u: -0.38, v: 0.35, thick: 0.048 },
          { u: -0.1, v: 0.37, thick: 0.045 },
          { u: 0.2, v: 0.2, thick: 0.04 },
          { u: 0.5, v: 0.08, thick: 0.034 },
        ],
        snoutTip: { u: 0.51, v: -0.02, pushX: 0.05, rx: 0.052, ry: 0.064, widthScale: 1.0 },
        occiput: { u: -0.37, vBottom: 0.05, vMid: 0.2, vTop: 0.34 },
        quadrate: { uTop: -0.37, vTop: 0.31, uBot: -0.41, vBot: -0.06 },
        jaw: {
          pivotU: -0.38,
          pivotV: -0.075,
          gape: -0.07,
          ramusShape: (sx, sy) => standardJawRamus(0.9, 0.08, 0.07, sx, sy, false),
          chinLx: 0.89,
          chinV: -0.03,
        },
        teeth: { style: 'none', upperCount: 0, uStart: 0, uEnd: 0 },
        decorate: ({ sx, sy, sz, skullGroup, skullMat, registerSkull }) => {
          // Iconic long swept-back curved hollow tube crest!
          const crestMesh = new THREE.Mesh(
            createLoftedGeometry(
              [
                { pos: new THREE.Vector3(0.24 * sx, 0.16 * sy, 0), rx: 0.095 * sy, ry: 0.058 * sz },
                { pos: new THREE.Vector3(-0.08 * sx, 0.46 * sy, 0), rx: 0.115 * sy, ry: 0.054 * sz },
                { pos: new THREE.Vector3(-0.56 * sx, 0.72 * sy, 0), rx: 0.105 * sy, ry: 0.05 * sz },
                { pos: new THREE.Vector3(-1.02 * sx, 0.78 * sy, 0), rx: 0.095 * sy, ry: 0.044 * sz },
                { pos: new THREE.Vector3(-1.32 * sx, 0.64 * sy, 0), rx: 0.08 * sy, ry: 0.04 * sz },
              ],
              6,
              true,
              new THREE.Vector3(0, 1, 0),
            ),
            skullMat,
          );
          registerSkull(crestMesh);
          skullGroup.add(crestMesh);
        },
      },
      scale,
      skullMat,
      jawMat,
      registerSkull,
      registerJaw,
    );
  }

  // 12. STEGOSAUR, ANKYLOSAURS & PACHYCEPHALOSAUR
  if (
    bodyPlan === 'stegosaur' ||
    bodyPlan === 'ankylosaur-sauropelta' ||
    bodyPlan === 'ankylosaur-euoplocephalus' ||
    bodyPlan === 'pachycephalosaur'
  ) {
    const isSteg = bodyPlan === 'stegosaur';
    const isEuop = bodyPlan === 'ankylosaur-euoplocephalus';
    const isAnk = isEuop || bodyPlan === 'ankylosaur-sauropelta';
    const isPachy = bodyPlan === 'pachycephalosaur';
    return buildHollowSkullAndJaw(
      {
        uMin: -0.45,
        uMax: 0.52,
        halfWidth: isSteg
          ? narrowTheropodW(0.38, 0.12)
          : isEuop
            ? broadBoxW(0.49, 0.44, 0.22)
            : bodyPlan === 'ankylosaur-sauropelta'
              ? broadBoxW(0.48, 0.42, 0.2)
              : broadBoxW(0.38, 0.32, 0.13),
        archStrength: isAnk ? 0.26 : 0.3,
        wallShape: (sx, sy) => {
          const s = new THREE.Shape();
          s.moveTo(-0.45 * sx, -0.06 * sy);
          s.lineTo(-0.44 * sx, 0.34 * sy);
          s.quadraticCurveTo(-0.08 * sx, (isPachy ? 0.46 : 0.44) * sy, 0.32 * sx, 0.24 * sy);
          s.lineTo(0.52 * sx, 0.02 * sy);
          s.lineTo(0.49 * sx, -0.1 * sy);
          s.lineTo(-0.45 * sx, -0.06 * sy);
          s.closePath();
          s.holes.push(makeEllipseHole(isSteg ? -0.2 : -0.08, 0.15, 0.085, 0.085, sx, sy));
          if (isSteg) s.holes.push(makeEllipseHole(0.06, 0.12, 0.085, 0.05, sx, sy));
          return s;
        },
        roof: [
          { u: -0.4, v: 0.33, thick: isAnk ? 0.072 : 0.048 },
          { u: -0.04, v: isAnk ? 0.43 : 0.38, thick: isAnk ? 0.074 : 0.048 },
          { u: 0.32, v: 0.22, thick: isAnk ? 0.062 : 0.048 },
          { u: 0.49, v: 0.03, thick: isAnk ? 0.052 : 0.038 },
        ],
        snoutTip: { u: 0.47, v: -0.05, pushX: 0.042, rx: isAnk ? 0.065 : 0.048, ry: isAnk ? 0.052 : 0.044 },
        occiput: { u: -0.39, vBottom: 0.04, vMid: 0.19, vTop: 0.32 },
        quadrate: { uTop: -0.39, vTop: 0.29, uBot: -0.44, vBot: -0.07 },
        jaw: {
          pivotU: -0.4,
          pivotV: -0.085,
          gape: isAnk ? -0.025 : -0.06,
          ramusShape: (sx, sy) => standardJawRamus(0.86, 0.08, 0.07, sx, sy, false),
          chinLx: 0.85,
          chinV: -0.03,
        },
        teeth: { style: 'none', upperCount: 0, uStart: 0, uEnd: 0 },
        decorate: isEuop
          ? ({ sx, sy, sz, skullGroup, skullMat, registerSkull }) => {
              // 4 sculpted pyramidal squamosal & cheek horns aligned with narrower armored skull corners
              for (const side of [1, -1] as const) {
                const sq = new THREE.Mesh(
                  createLoftedGeometry(
                    [
                      { pos: new THREE.Vector3(-0.33 * sx, 0.28 * sy, side * 0.31 * sz), rx: 0.085 * sx, ry: 0.07 * sx },
                      { pos: new THREE.Vector3(-0.45 * sx, 0.38 * sy, side * 0.5 * sz), rx: 0.02 * sx, ry: 0.02 * sx },
                    ],
                    4,
                    true,
                    new THREE.Vector3(1, 0, 0),
                  ),
                  skullMat,
                );
                registerSkull(sq);
                skullGroup.add(sq);
                const ck = new THREE.Mesh(
                  createLoftedGeometry(
                    [
                      { pos: new THREE.Vector3(-0.18 * sx, 0.02 * sy, side * 0.36 * sz), rx: 0.078 * sx, ry: 0.066 * sx },
                      { pos: new THREE.Vector3(-0.22 * sx, -0.04 * sy, side * 0.56 * sz), rx: 0.018 * sx, ry: 0.018 * sx },
                    ],
                    4,
                    true,
                    new THREE.Vector3(1, 0, 0),
                  ),
                  skullMat,
                );
                registerSkull(ck);
                skullGroup.add(ck);
              }
            }
          : isPachy
            ? ({ sx, sy, sz, skullGroup, skullMat, registerSkull }) => {
                // Iconic hyper-thickened bone dome + bold sculpted crown of squamosal knobs
                const dome = new THREE.Mesh(
                  createLoftedGeometry(
                    [
                      { pos: new THREE.Vector3(-0.08 * sx, 0.26 * sy, 0), rx: 0.46 * sx, ry: 0.36 * sz },
                      { pos: new THREE.Vector3(-0.08 * sx, 0.48 * sy, 0), rx: 0.42 * sx, ry: 0.33 * sz },
                      { pos: new THREE.Vector3(-0.06 * sx, 0.68 * sy, 0), rx: 0.26 * sx, ry: 0.2 * sz },
                      { pos: new THREE.Vector3(-0.06 * sx, 0.76 * sy, 0), rx: 0.09 * sx, ry: 0.08 * sz },
                    ],
                    10,
                    true,
                    new THREE.Vector3(1, 0, 0),
                  ),
                  skullMat,
                );
                registerSkull(dome);
                skullGroup.add(dome);
                for (let i = 0; i < 9; i++) {
                  const a = -1.55 + (i / 8) * 3.1;
                  const bx = -0.1 * sx - Math.cos(a) * 0.38 * sx;
                  const bz = Math.sin(a) * 0.32 * sz;
                  const tx = -0.1 * sx - Math.cos(a) * 0.6 * sx;
                  const tz = Math.sin(a) * 0.52 * sz;
                  const knob = new THREE.Mesh(
                    createLoftedGeometry(
                      [
                        { pos: new THREE.Vector3(bx, 0.29 * sy, bz), rx: 0.068 * sx, ry: 0.062 * sx },
                        { pos: new THREE.Vector3(tx, 0.33 * sy, tz), rx: 0.022 * sx, ry: 0.022 * sx },
                      ],
                      5,
                      true,
                      new THREE.Vector3(0, 1, 0),
                    ),
                    skullMat,
                  );
                  registerSkull(knob);
                  skullGroup.add(knob);
                }
              }
            : undefined,
      },
      scale,
      skullMat,
      jawMat,
      registerSkull,
      registerJaw,
    );
  }

  // 13. PTEROSAUR (Quetzalcoatlus)
  if (bodyPlan === 'pterosaur-azhdarchid') {
    return buildHollowSkullAndJaw(
      {
        uMin: -0.34,
        uMax: 0.58,
        halfWidth: narrowTheropodW(0.28, 0.045),
        wallThickFactor: 0.06,
        archStrength: 0.36,
        wallShape: (sx, sy) => {
          const s = new THREE.Shape();
          s.moveTo(-0.34 * sx, -0.02 * sy);
          s.lineTo(-0.35 * sx, 0.24 * sy);
          s.quadraticCurveTo(-0.22 * sx, 0.56 * sy, -0.06 * sx, 0.48 * sy);
          s.quadraticCurveTo(0.08 * sx, 0.28 * sy, 0.58 * sx, 0.015 * sy);
          s.lineTo(0.57 * sx, -0.045 * sy);
          s.lineTo(-0.34 * sx, -0.02 * sy);
          s.closePath();
          s.holes.push(makeEllipseHole(-0.22, 0.1, 0.04, 0.072, sx, sy));
          s.holes.push(makeEllipseHole(-0.04, 0.12, 0.105, 0.09, sx, sy));
          return s;
        },
        roof: [
          { u: -0.3, v: 0.26, thick: 0.03 },
          { u: -0.14, v: 0.48, thick: 0.026 },
          { u: 0.1, v: 0.24, thick: 0.022 },
          { u: 0.57, v: -0.012, thick: 0.008 },
        ],
        snoutTip: { u: 0.568, v: -0.022, pushX: 0.012, rx: 0.009, ry: 0.007, widthScale: 0.65 },
        occiput: { u: -0.3, vBottom: 0.04, vMid: 0.15, vTop: 0.25 },
        quadrate: { uTop: -0.3, vTop: 0.2, uBot: -0.33, vBot: -0.04 },
        jaw: {
          pivotU: -0.32,
          pivotV: -0.05,
          gape: -0.035,
          ramusShape: (sx, sy) => standardJawRamus(0.86, 0.044, 0.012, sx, sy, false),
          chinLx: 0.85,
          chinV: -0.008,
        },
        teeth: { style: 'none', upperCount: 0, uStart: 0, uEnd: 0 },
      },
      scale,
      skullMat,
      jawMat,
      registerSkull,
      registerJaw,
    );
  }

  // 14. MARINE REPTILES (Liopleurodon, Mosasaurus, Elasmosaurus)
  const isPlio = bodyPlan === 'pliosaur';
  const isElasm = bodyPlan === 'plesiosaur-elasmosaur';
  return buildHollowSkullAndJaw(
    {
      uMin: -0.46,
      uMax: 0.54,
      halfWidth: isPlio ? narrowTheropodW(0.46, 0.13) : narrowTheropodW(0.42, 0.12),
      archStrength: 0.34,
      wallShape: (sx, sy) => {
        const s = new THREE.Shape();
        s.moveTo(-0.46 * sx, -0.05 * sy);
        s.lineTo(-0.45 * sx, 0.33 * sy);
        s.quadraticCurveTo(-0.1 * sx, 0.33 * sy, 0.28 * sx, 0.15 * sy);
        s.lineTo(0.54 * sx, 0.04 * sy);
        s.lineTo(0.52 * sx, -0.065 * sy);
        s.lineTo(-0.46 * sx, -0.05 * sy);
        s.closePath();
        s.holes.push(makeEllipseHole(-0.3, 0.16, 0.09, 0.1, sx, sy));
        s.holes.push(makeEllipseHole(-0.08, 0.14, 0.082, 0.08, sx, sy));
        return s;
      },
      roof: [
        { u: -0.42, v: 0.32, thick: 0.048 },
        { u: -0.1, v: 0.31, thick: 0.044 },
        { u: 0.26, v: 0.14, thick: 0.036 },
        { u: 0.5, v: 0.035, thick: 0.03 },
      ],
      snoutTip: { u: 0.51, v: -0.025, pushX: 0.028, rx: 0.036, ry: 0.032, widthScale: 0.88 },
      occiput: { u: -0.4, vBottom: 0.04, vMid: 0.19, vTop: 0.31, widthScale: 0.96 },
      palate: { u: 0.08, v: -0.015 },
      quadrate: { uTop: -0.4, vTop: 0.28, uBot: -0.44, vBot: -0.065 },
      jaw: {
        pivotU: -0.43,
        pivotV: -0.075,
        gape: -0.15,
        ramusShape: (sx, sy) => standardJawRamus(0.92, 0.076, 0.056, sx, sy, false),
        chinLx: 0.905,
        chinV: -0.025,
      },
      teeth: {
        style: isElasm ? 'needle' : 'cone',
        upperCount: isPlio ? 10 : 12,
        uStart: -0.1,
        uEnd: 0.5,
        lenFactor: isElasm ? 0.145 : isPlio ? 0.13 : 0.105,
        widthFactor: isElasm ? 0.018 : 0.026,
        splayX: isElasm ? 0.2 : 0,
        lowerCount: isPlio ? 8 : 10,
        lowerLxStart: 0.36,
        lowerLxEnd: 0.9,
      },
    },
    scale,
    skullMat,
    jawMat,
    registerSkull,
    registerJaw,
  );
}
