# StudioCAD (FlexDesign)

**Clean-room** kitchen / interior CAD workbench inspired by *behavioural* module boundaries recovered from Winner Design–family binaries — **not** a pirate clone of vendor source.

| | |
| --- | --- |
| **Product name (UI)** | StudioCAD |
| **Repo folder** | `winnerdesign_app/` (historical name; do not rename) |
| **Policy** | Original TypeScript. RE reports are **references only**. No Ghidra `.c` / proprietary code in this tree. No Sentinel / license cracking. No trademarked “Winner Design” branding in the UI. |

---

## Clean-room policy (always)

1. Read RE reports under `../iso_re_artifacts/BINARY_RE_*.md` for **module roles, data flows, and APIs at a behavioural level** only.
2. Design original packages that mirror those **boundaries**, not vendor class layouts or decompiled bodies.
3. Cite evidence paths in docs/comments as references (e.g. `iso_re_artifacts/BINARY_RE_DRAWING.md`).
4. Known RE gaps: `../List_of_failed_points_frm_rea.md` — do not invent vendor internals for open blockers; stub with interfaces.
5. **Non-goals:** copying/translating Ghidra `.c`, license/Sentinel bypass, pixel-perfect vendor UI/trademarks, in-process Cycles/Red path tracers in v1.

---

## Current capabilities (stub workbench)

The Vite app-shell wires domain packages into a usable demo UI. Most I/O is **JSON / in-memory stubs** — no native mesh codecs or path tracers yet.

### Import / export (`drawing` + `model-io`)

| Capability | Status |
| --- | --- |
| **Import 3D** (`.skp` → convert → glTF path; `.gltf` / `.glb` direct) | Stub pipeline via Generic3D + `convertModel` / spawner; inserts document objects + scene nodes |
| **Soft-edges** (`/flags:S` → bit 8 / `0x100`) | Flag plumbed through convert API |
| **Codec registry** | Stub readers/writers: skp, gltf, glb, obj, fbx, dwg (+ remaining GAPI catalog exts) |
| **Export** glTF / GLB / WRL / IFC | Downloadable **JSON stub summaries** (`exportDocumentStub` / `downloadExportJson`) — not real mesh files |
| Room / worktop placeholders | In-document stubs for scene demo |

### Project open / save (`project`)

| Capability | Status |
| --- | --- |
| **New project** | `createProjectManager().openProject` — empty session |
| **Open** | Deserialize `.scproj` JSON from file picker |
| **Save** | Serialize current project; browser download of `.scproj`; dirty/skip-if-clean behaviour |
| Stream chunks | Named chunk helpers (`PROJECT_CHUNK_NAMES`) — stub stream API |

### Pricing (`pricing`)

| Capability | Status |
| --- | --- |
| Offer lines | Add lines from catalog or manual codes; qty / unit / discount |
| Totals | Recalc + total-discount update |
| Margin helpers | Margin steps / min sales price stubs exported from package |

### Catalog (`catalog`)

| Capability | Status |
| --- | --- |
| Product access init | In-memory “products folder” + supplier key |
| Demo seed | Articles (e.g. BASE-600) seeded into UI |
| Search | Filter articles by query |
| **`.wig` awareness** | Magic/classify/inspect helpers for ZIP-of-one + proprietary picture payload notes — **not** a full WIG reader |

### Render queue (`render-bridge`)

| Capability | Status |
| --- | --- |
| **Cycles job queue** | `createRenderBridge().startJob({ engine: "cycles", … })` — stub status message |
| Cloud gateway hooks | ConnectModule / Showcase360 stub init + drainable log |
| Feature flags | CLI-style stub flags (e.g. `STUB-RENDER=1`) |
| Red engine | Host / job-driver stubs (not wired as primary UI action) |

---

## How to run

```bash
cd winnerdesign_app
npm install          # only after explicit user approval (project policy)
npm run dev          # Vite app-shell → http://localhost:5173 (default)
```

- **Hot reload** is the normal workflow. Do **not** run production `npm run build` unless asked.
- Workspaces: `@studiocad/app-shell` hosts the UI; domain packages are linked via Vite aliases to `packages/*/src`.

### Desktop

Use Node.js 22.12 or later. Electron runs the same StudioCAD workflow in a desktop window.

| Command | Result |
| --- | --- |
| `npm run desktop` | Build and open StudioCAD with its bundled renderer. |
| `npm run desktop:dev` | Start a local Vite server and open StudioCAD with hot reload. |
| `npm run desktop:package` | Create a portable bundle for the current OS and architecture in `build/desktop/`. |

On Linux x64, the portable app is `build/desktop/StudioCAD-linux-x64/StudioCAD`.
It runs from the bundle without a development server. The browser and Electron
have separate autosave and attachment stores. Use **Design → Save** and
**Design → Open** to move a project file between them.

The [master-feature audit](docs/master-feature-coverage.csv) includes one row per
item in the master list, with the status and supporting code path.

### Declared npm deps (workspace)

Root / app-shell expect (versions pinned in manifests; install gated):

- `react`, `react-dom`
- `vite`, `@vitejs/plugin-react`
- `typescript`
- `three`, `@react-three/fiber`, `@react-three/drei`
- `electron`, `@electron/packager`, `@electron/fuses`

---

## Stack choice

**Vite + React + TypeScript monorepo** (`packages/*`).

| Why this stack | Why not Python + Qt (for v1) |
| --- | --- |
| Fast UI iteration for shell, catalog, project, pricing panels | Qt is strong for native CAD, but slower for web-first iteration |
| WebGL / Three.js later for viewport (drawing package) | Can still add a native helper process later for heavy I/O |
| One language across shell ↔ domain packages | Electron main process when desktop packaging is needed |

---

## Module map (RE → packages)

| RE component (vendor DLL / process) | Our package | Role |
| --- | --- | --- |
| `Winner.exe` / `WinnerFlex.exe` (OWL shell) | `packages/app-shell` | App chrome, File menu, panels |
| `drawing.dll` + OpenGL preview | `packages/drawing` | Document model, import/export stubs, scene graph |
| `drawsupp.dll` / decor (DRAWSUPP) | `packages/drawing` (decor) | Materials / palette helpers |
| `prodacc.dll` + Btrieve-like catalog | `packages/catalog` | Product access, demo seed, `.wig` awareness |
| `winprj32.dll` (`.prj` / project mgr) | `packages/project` | Open / save / stream chunks |
| `winprice.dll` (offers / margins) | `packages/pricing` | Quote totals, discounts, margin steps |
| `ModelConverter.exe` + `GAPI.dll` (+ SKP/DWG) | `packages/model-io` | Codec registry + convert façade (stubs) |
| `Integration3Cad.dll` (IGX, not SKP) | `packages/model-io` (`igx` stub) | Cloud article session — **not** SketchUp |
| Cloud / Cycles / Red engines | `packages/render-bridge` | Gateway + Cycles queue + Red stubs |
| Shared types / events | `packages/shared` | IDs, `Result`, event map |

Detailed table: [`docs/RE_MODULE_MAP.md`](docs/RE_MODULE_MAP.md).  
Architecture: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).  
Specs: [`docs/specs/`](docs/specs/).

---

## Key behavioural flows (from RE)

```
SKP import (observed):
  drawing Generic3D (skp → null handler)
    → ModelConverter /in: /out: [/flags:S]
      → GAPI_ModelRead (SKP) → GAPI_ModelWrite (.gltf)
    → ImportGLTF → document insert

Catalog (observed):
  TPhProductAccess + Btrieve_*Storage + use-cache / FlushCache

Project (observed):
  OpenProject / SaveCurrentProject / Read|WriteProjectToStream chunks

Render (observed):
  CyclesEngine / RedEngine as separate processes + pipes — stub queue only here
```

---

## Repo layout

```
winnerdesign_app/
  README.md
  package.json                 # npm workspaces root
  tsconfig.base.json
  docs/
    ARCHITECTURE.md
    RE_MODULE_MAP.md
    specs/
  packages/
    app-shell/                 # Vite + React SPA
    drawing/
    catalog/
    project/
    pricing/
    model-io/
    render-bridge/
    shared/
```

---

*Capabilities doc refresh: 2026-11-25 00:46 PKT (Asia/Karachi).*
