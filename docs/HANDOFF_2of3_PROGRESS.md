# Handoff 2/3 progress log

## 2026-12-02 — Unify app trees (PRIORITY 1)

- **CadShell is the product UI**; stub `App.tsx` stays unmounted.
- Synced Codex domain package sources into `winnerdesign_app/packages/{shared,project,catalog,pricing,model-io,drawing}` (incl. `gltfCodec`, `staticGltf`, `offerSnapshot`, `drawingMesh`, `ProjectWorkspace`).
- CadShell now imports **`@studiocad/shared`** + **`@studiocad/project`** (+ **`@studiocad/pricing`** in workspace bridge):
  - `cad/projectStore.ts` — `createProjectManager`, `useProjectSession` / `useProjectStatus`
  - `cad/cadWorkspace.ts` — CadScene → `ProjectWorkspace` for `.scproj`
  - Design menu **New / Open / Save / Save As** (`DesignMenu.tsx`); TitleBar shows project nr + dirty; Ctrl+S / toolbar Save → **`.scproj`** (`manager.serialize`); Save As / autosave → `.studiocad.json`
  - Open accepts `.scproj` and `.studiocad.json`
- Package graph: `docs/PACKAGE_GRAPH.md`. Audit updated: `FEATURE_COVERAGE_AUDIT.md` §2 / MVP project row / gap #1–2.
- **No new npm deps.** APPROVAL NEEDED: none.

## 2026-12-02 — WF 12.6a4 three-tier top nav

- Replaced sparse menubar/toolbars with WF chrome: **dark TitleBar** (`StudioCAD 12.6a4` + project subtitle) → **light MenuBar** (Design…Help + Perspective after Plan) → **dense icon toolbar** with vertical separators.
- Wired: Undo/Redo → scene history; Zoom ±/fit → PlanViewport events + perspective camera cmds; Save → JSON download; Print → `window.print`; view icons → plan/elevation/perspective maximize focus.
- Files: `TitleBar.tsx`, `MenuBar.tsx`, `DrawingToolbar.tsx`, `CadShell.tsx`, `PlanViewport.tsx`, `editStore.ts` (`viewFocus`), `cad-shell.css`.

## 2026-12-02 — Perspective + Edit menus (WF 12.6a4)

- **Perspective** dropdown: Viewpoints, Settings, Sun position, Lighting presets (+ Define profile), Export PNG/JPG, Visible objects, Zoom, Render/Tonemapper dialogs, VRMode, fullscreen, clone, refresh, maximize, print. Wired to `perspectiveStore` + live R3F lights/visibility/camera.
- **Edit** dropdown: Undo/Repeat, Cut/Copy/Paste/Delete, Select All, Mode submenu (Select/Move/Rotate/Measure). Scene history + clipboard in `sceneStore`; shortcuts on CadShell.
- Stubs: 360° preview (disabled), Export 3D/VR panorama (disabled), photoreal render = draft PNG progress, Move/Rotate/Measure modes flag only (no gizmos yet).
- Files: `MenuBar.tsx`, `PerspectiveMenu.tsx`, `EditMenu.tsx`, `perspectiveStore.ts`, `editStore.ts`, `PerspectiveDialogs.tsx`, `PerspectiveViewport.tsx`, `CadShell.tsx`, `DrawingToolbar.tsx`, `cad-shell.css`.

## 2026-12-02 — Three.js GO + Perspective live

- User **GO**: installed into `@studiocad/app-shell` — `three@0.170.0`, `@react-three/fiber@8.18.0`, `@react-three/drei@9.122.0`, `zustand@5.1.0`, `@types/three@0.187.0` (dev).
- `PerspectiveViewport` replaced with real R3F Canvas: OrbitControls, day lighting, demo kitchen meshes, click-to-select + `selectedId` sync with Plan/Elevation.
- Scene store left on `useSyncExternalStore` (zustand installed for later; sync already works).
- Open: `npm run dev` from `winnerdesign_app` → http://localhost:5173

## 2026-12-02 — Visual north star correction

- Updated `WINNERFLEX_CODEX_HANDOFF_2of3.md` with **VISUAL NORTH STAR**: Winner Flex multi-viewport CAD (not Seed/Import stub).
- User annotated Perspective = Three.js + React Three Fiber (install still GO-gated).
- Implemented `packages/app-shell/src/cad/*` Winner Flex–like shell:
  - Menu bar + drawing toolbars
  - Plan (SVG) + Perspective placeholder + Elevation
  - Right Cursor / Properties / Catalog / Objects
  - Shared scene store (`useSyncExternalStore`) + demo kitchen seed + selection sync + dimension chains
- Entry: `main.tsx` → `CadShell` (legacy `App.tsx` stub retained, not mounted).
