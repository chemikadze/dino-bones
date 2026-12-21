---
name: upgrade-skeleton-geometry
description: >-
  Use this skill when upgrading or expanding realistic low-poly procedural 3D
  skeleton geometry (hollow-frame skulls, lofted vertebrae, open-acetabulum
  pelvis, curved scapulocoracoids, sculpted limbs, articulated hands/feet, and
  per-boneId geometry merging) in PaleoBone 3D while keeping performance smooth
  on phones.
---

# Upgrading Procedural Skeleton Geometry (Mobile-Friendly v2)

Follow this workflow when extending the *Allosaurus* v2 builders (`src/three/skullBuilder.ts`, v2 builders in `src/three/boneGeometry.ts`, and merge pass in `src/three/skeletonBuilder.ts`) to additional species or body plans.

## 1. Geometry Patterns & Mobile Budget
- **Use `createLoftedGeometry()`** (Bishop parallel-transport frame in `src/three/boneGeometry.ts`) instead of Frenet frames for S-curved or twisted bones so cross-sections never invert at inflection points.
- **Avoid schematic primitives**: replace `BoxGeometry` transverse processes / pubic boots, `SphereGeometry` coracoids, `CylinderGeometry` foot pucks, uniform `TubeGeometry` ribs, and straight `ConeGeometry` teeth/claws with tapered lofted blades, curved extruded plates, and organic curves.
- **Hollow-frame skulls** (`src/three/skullBuilder.ts`):
  - Build separate left/right thin extruded walls deformed via a lateral half-width function (`halfWidthAtX`) + `dorsalArchFactor` so snouts taper forward and curve dorsally (pure Z shift keeps outward winding intact).
  - Use multi-curve organic fenestrae rather than `absellipse` ovals.
  - Bridge left/right walls with curved skull roof, occipital braincase/condyle, and anterior snout/palate arch; keep mandibular rami separate meeting at a chin symphysis.
- **Target mobile tessellation**: `4–5` segs for small parts (teeth, phalanges, claws, zygopophyses, chevrons, gastralia), `5–7` segs for medium parts (ribs, scapula, pubis, tibia, humerus), `7–8` segs for large shafts/centra, and `bevelSegments: 1`, `curveSegments: 5–8` on extrusions.

## 2. Per-`boneId` `mergeGeometries` Pass
After building a skeleton (`src/three/skeletonBuilder.ts`), collapse sub-meshes per `boneId` to cut draw calls ~10× (e.g., `326 → 32`):
1. Call `root.updateMatrixWorld(true)` before reading `mesh.matrixWorld`.
2. For each `[boneId, meshes]` entry:
   - If `meshes.length <= 1`, push `meshes[0].geometry` (when length is 1) into `mergedGeos` so `dispose()` never leaks single unmerged meshes.
   - Otherwise, for each mesh: convert indexed geometry with `toNonIndexed()` (or `.clone()`), call `applyMatrix4(mesh.matrixWorld)`, ensure `normal` exists, and strip unused attributes (`uv`) for untextured bone materials.
   - Merge with `mergeGeometries(normalized, false)`, dispose normalized buffers immediately, and deduplicate disposed original geometries using a `Set` (shared geometries like teeth must not be double-disposed).
3. Replace each `boneId`'s meshes with a single merged `Mesh` preserving `userData.boneId`, `castShadow`, `receiveShadow`, `boneCenters`, `setViewMode`, and `setHighlight`. Prune empty intermediate `THREE.Group` nodes.

## 3. Exact Stats & Floor-Contact Check
Run the checked-in stats helper before opening the browser:
- `npm run stats` (all species + summary)
- `npm run stats -- <id1> <id2>` (specific species)
- `npm run stats -- --breakdown <id>` (per-`boneId` triangle counts)

Confirm `minY ≈ 0.000` for walking species and draw calls stay low (~25–35 for merged species).

## 4. Build & Browser Verification
1. Run `npm run build` (`tsc --noEmit && vite build`).
2. Inspect at `1440×900` with zero console/page errors:
   - Close-ups of skull (side & 3/4 front), shoulder girdle/coracoid seam, open acetabulum & pelvis, vertebrae/ribs/gastralia, and ankle/toes/hands.
   - Verify direct 3D clicks on merged meshes highlight and open `#bone-detail-card`.
   - Check `Found Only`, `Ghost Speculated`, dark/light theme, and at least one untouched species for regression comparison.
