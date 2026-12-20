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

## Verification
- After edits, run `npm run build` (`tsc --noEmit && vite build`) before reporting completion.
