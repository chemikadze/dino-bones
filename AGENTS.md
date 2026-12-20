# PaleoBone 3D Workspace Guidelines

## Coordinate & Skeleton Conventions
- World axes: `+X` anterior (forward toward snout), `-X` posterior (tail), `+Y` dorsal (up, `y = 0` is the museum floor), `+Z` right side of the animal.
- Walking limbs must plant feet on `y = 0`; aquatic species (`isAquatic: true`) float on museum mount stanchions with horizontal flippers (`buildFlipperMeshes`).
- Never hardcode approximate `y` heights for dorsal plates/armor—sample the actual spine `CatmullRomCurve3` curves so elements seat flush on vertebrae.

## Preservation Status Semantics
- `found`: solid amber/ochre (`#dca556`) — recovered fossilized bone.
- `partial`: solid terracotta (`#d87b44`) — fragmentary, partial, or referred/composite fossil material.
- `speculated`: translucent slate-blue (`#6ea0d6`) — reconstructed/mirrored/missing element; hidden in `found-only` mode and dimmed in `ghost-speculated` mode.
- Always pair status colors with text labels (never color alone).

## Camera Framing & UI Invariants
- Compute fit distances from **both** `camera.fov` and `camera.aspect` (`computeFitDistance`), and include the 1.8 m human scale figure in the fit bounds (`getFitBounds()`) when visible.
- Keep `.status-pill` single-line (`white-space: nowrap; flex-shrink: 0`).
- Reset `.inspector-panel` `scrollTop = 0` when switching species; on bone selection, scroll `#bone-detail-card` into view without competing `scrollIntoView()` calls on inventory buttons.
- Maintain light/dark support (`color-scheme: light dark`, `light-dark()` with `prefers-color-scheme` fallback) and sync Three.js background/grid colors on theme changes.

## Project Structure
- `src/data/` — species specifications (packs 1–5) and clade tree data (`cladeTree.ts`).
- `src/three/` — Three.js scene (`DinoScene.ts`), procedural bone geometry (`boneGeometry.ts`), and skeleton builder (`skeletonBuilder.ts`).
- `src/ui/` — Tree of Clades modal view (`cladeTreeView.ts`).
- `src/styles/` — light/dark stylesheets.
- `src/types/` — TypeScript interfaces.

## Development & Deployment
- Dev server: `npm run dev`; production build: `npm run build` (`tsc --noEmit && vite build` → `dist/`); local preview: `npm run preview`.
- Static deployment: `vite.config.ts` sets `base: './'` for subpath hosting on GitHub Pages. Run `make deploy` (executes `./deploy.sh`) to build `dist/`, add `.nojekyll`, and force-push only `dist/` to the `gh-pages` branch (override with `REMOTE=<url-or-name>` or `DEPLOY_BRANCH=<branch>`).
- GitHub Pages must be configured under **Settings → Pages → Source: Deploy from a branch** → `gh-pages` / `/ (root)`.

## Verification
- After edits, run `npm run build` (`tsc --noEmit && vite build`) before reporting completion.
