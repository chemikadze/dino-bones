---
name: add-dino-species
description: >-
  Use this skill when adding or revising dinosaur or marine reptile species
  in the PaleoBone 3D app, including fossil specimen research, procedural
  Three.js body plans, armor/flipper geometry, data packs, and browser verification.
---

# Adding a Species to PaleoBone 3D

Follow these steps to add paleontologically accurate, visually distinct species without duplicating boilerplate or breaking framing/alignment.

## 1. Research Specimen Evidence First
- Look up the actual holotype or primary mounted specimen ID (e.g. `MCF-PVPH 1`, `NHMUK PV R36730`, `MNHN AC 9648`), realistic completeness %, and which exact regions are **found**, **partial / referred**, or **speculated / missing**.
- Preserve real paleontological caveats (e.g., missing skulls like `CM 84` *Diplodocus*, lost holotypes, referred/composite tails or femora, or skull-only taxa like *Mosasaurus* and *Pachycephalosaurus*).
- Use realistic adult dimensions (for example, *Liopleurodon ferox* at ~5–7 m, not exaggerated media estimates).

## 2. Reuse or Extend 3D Body Plans
- Check `BodyPlanType` in `src/types/dino.ts` first:
  - Reuse `sauropod` with `sauropodStyle` (`'titanosaur' | 'diplodocid' | 'brachiosaur'`).
  - Reuse `isAquatic: true` (and optional `hasTailFluke: true`) for marine reptiles so limbs render via `buildFlipperMeshes(...)` floating on stanchions.
  - Reuse `stegosaurArmor` or `ankylosaurArmor` for plates, osteoderms, shoulder spikes, or tail clubs.
- Add a new `BodyPlanType` only when the skull silhouette or posture requires distinct geometry in `src/three/boneGeometry.ts` and `src/three/skeletonBuilder.ts`.

## 3. Procedural Geometry & Alignment Guardrails
- **Anchor dorsal plates/armor to the actual spine splines**: sample `neckCurve`, `dorsalCurve`, `sacralCurve`, and `tailCurve` (as done for Stegosaurus plates in `src/three/skeletonBuilder.ts`) instead of hardcoding approximate `y` heights that cause floating gaps.
- **Scale derived parts proportionally to `hipHeight`**: keep `iliumScale`, stride offsets, and museum mount stanchions proportional so tiny taxa (like ~1.8 m *Protoceratops*) are not dwarfed by oversized pelvis/pole geometry.
- **Use `createTaperedTubeGeometry`** for curved horns, spikes, and thagomizers.
- **Keep bone IDs aligned with `BoneRecord` keys** so hover tooltips, raycast click selection, `Found Only`, and `X-Ray Speculated` modes stay synchronized.

## 4. Add Species Data Modularly
- Add new species entries in a dedicated pack file under `src/data/` (e.g. `src/data/speciesPack2.ts` or a new `speciesPack3.ts`) using `makeBone` / `buildStandardBones` to avoid repeating boilerplate bone entries.
- Re-export the pack into `SPECIES_LIST` in `src/data/species.ts` (keep `argentinosaurus` first as the default species unless asked otherwise).

## 5. Build & Verify
1. Run `npm run build` (`tsc --noEmit && vite build`) and fix any TypeScript errors.
2. Verify in the browser at `http://localhost:5173/` (at desktop `1440×900`):
   - Confirm zero console or uncaught page errors.
   - Inspect **All Bones** and **Found Only** modes (especially for fragmentary taxa).
   - Check silhouette accuracy, armor/plate seating (no floating gaps), limb/flipper orientation, ground contact, and the 1.8 m human scale figure.
   - Click a bone in the Skeletal Inventory to verify highlighting, Bone Detail card scrolling, and `Side Profile` camera reset.
