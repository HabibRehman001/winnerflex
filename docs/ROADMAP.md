# StudioCAD roadmap — stub → real

Prioritized next steps from the current **stub workbench** (Phase 1) toward useful CAD behaviour.  
Clean-room rules still apply: original TypeScript, RE reports as behavioural references only, no Sentinel/license work, no vendor UI clone.

**Now:** Vite SPA + domain stubs wired (see [`README.md`](../README.md), [`ARCHITECTURE.md`](ARCHITECTURE.md)).  
**Policy:** New npm dependencies (e.g. `three`, Electron, Assimp wrappers) need **explicit user approval** before install or `package.json` edits. No production build unless asked.

Doc authored: **2026-11-25 00:50 PKT**.

---

## Priority overview

| P | Theme | Outcome |
| --- | --- | --- |
| **P0** | Real glTF into the document | Import lands mesh data, not only object placeholders |
| **P0** | 3D canvas / Three.js viewport | See rooms / imports in a WebGL view |
| **P1** | Real ModelConverter spawn | SKP (and friends) convert via OS process or Electron main |
| **P1** | Project payload fidelity | `.scproj` carries drawing + offer + catalog refs |
| **P2** | Catalog storage adapter | File/SQLite (Btrieve-shaped later); `.wig` decode next |
| **P2** | Real export writers | Download actual `.gltf` / `.glb` (then WRL/IFC) |
| **P3** | Desktop host + render workers | Electron dialogs; Cycles/Red IPC contracts → workers |
| **P4** | Optional native codecs | Licensed SketchUp SDK / Assimp / DWG bridge behind registry |

---

## P0 — Viewport + real glTF (highest leverage)

### 1. Real glTF / GLB parse → document / scene

| | |
| --- | --- |
| **From** | Generic3D inserts stub objects; convert returns path only |
| **To** | Parse glTF/GLB buffers into vertices/materials; attach to document + scene graph |
| **Package** | `drawing` (+ thin helpers in `model-io` or shared) |
| **Deps** | Prefer zero-dep JSON glTF first; GLB binary parser next. Optional later: `@gltf-transform/*` or similar — **needs npm approval** |
| **Done when** | Import of a small `.gltf` populates mesh state readable by the viewport |

### 2. 3D canvas (Three.js) — **npm approval required**

| | |
| --- | --- |
| **From** | Scene summary counts / tree text in app-shell |
| **To** | WebGL canvas: camera, grid, imported meshes, room/worktop placeholders |
| **Package** | `drawing` viewport module; mount from `app-shell` |
| **Deps** | `three` (+ types) — **do not add until user approves** |
| **Done when** | User can orbit a demo room and see last import |

*If Three.js is deferred:* keep a canvas-less mesh inspector (triangle counts, bbox) so P0.1 still lands value.

---

## P1 — Conversion host + project truth

### 3. Real ModelConverter spawn

| | |
| --- | --- |
| **From** | In-process stub `convertModel` / path helpers |
| **To** | Spawn real CLI (or Electron `utilityProcess`) with `/in:` `/out:` `/flags:S`; map exit codes 0/1/2 |
| **Package** | `model-io` spawner + **Electron main** (or Node sidecar) |
| **Deps** | Electron (or keep Node-only spawn in a small main) — **npm approval** for Electron |
| **Done when** | Picking a `.skp` produces a real `.gltf` on disk that P0.1 can parse |

Keep soft-edges bit 8 (`0x100`) on both read and write options.

### 4. Codec registry: first real writers/readers

| | |
| --- | --- |
| **From** | Extension stubs (skp/gltf/glb/obj/fbx/dwg) |
| **To** | Real glTF read/write first; OBJ optional; SKP/DWG/FBX stay stub until spawn or SDK |
| **Package** | `model-io` |
| **Done when** | Round-trip glTF without stub `ConvertResult.stub === true` for that path |

### 5. Project open/save carries CAD state

| | |
| --- | --- |
| **From** | `.scproj` JSON identity + dirty; drawing reset on open |
| **To** | Chunks include document snapshot, scene graph, offer header/lines, catalog supplier key |
| **Package** | `project` + app-shell bind on open/save |
| **Done when** | Save → reload restores objects and quote lines |

---

## P2 — Catalog + export depth

### 6. Catalog storage adapter (Btrieve-shaped later)

| | |
| --- | --- |
| **From** | In-memory ProductAccess + demo seed |
| **To** | Pluggable adapter: JSON/SQLite file under products folder; cache on/off + FlushCache |
| **Package** | `catalog` |
| **Later** | Optional Btrieve-compatible reader **only** if RE + legal path clear — not a crack of vendor DBs |
| **Done when** | Restart app → articles reload from disk without demo-only seed |

### 7. `.wig` beyond awareness

| | |
| --- | --- |
| **From** | Magic / ZIP-of-one / picture-payload classify |
| **To** | Extract member → article/image bind where format is understood; opaque payload stays flagged |
| **Package** | `catalog` |
| **Done when** | Demo `.wig` (if available) lists members + attaches known images |

### 8. Real export (glTF/GLB first)

| | |
| --- | --- |
| **From** | JSON export stubs download |
| **To** | Write real glTF/GLB from document mesh state; then WRL; IFC remains hints longer |
| **Package** | `drawing` export + `model-io` writers |
| **Done when** | Exported `.glb` opens in an external viewer |

---

## P3 — Desktop host + offline render

### 9. Electron shell (file dialogs, spawn)

| | |
| --- | --- |
| **From** | Browser file picker + blob download |
| **To** | Native open/save; spawn ModelConverter; secure path APIs |
| **Package** | `app-shell` main process |
| **Deps** | Electron — **npm approval** |
| **Done when** | Open/save project and SKP convert work without browser download hacks |

### 10. Cycles / Red worker contracts → processes

| | |
| --- | --- |
| **From** | In-memory queue status + Red host stubs |
| **To** | Named-pipe / ERAPI-shaped IPC to helper processes (clean-room workers — **not** vendor engines) |
| **Package** | `render-bridge` |
| **Done when** | Job transitions queued → running → done with an output path |

Cloud Showcase/ConnectModule stays stub until a separate clean-room gateway is scoped.

---

## P4 — Optional native / licensed codecs

| Step | Notes |
| --- | --- |
| SketchUp SDK or third-party SKP | Behind `ModelReader`/`ModelWriter`; license required |
| Assimp or glTF-Transform | Multi-format import; **npm approval** |
| DWG bridge | Only after RE gaps allow a clean-room geometry walk; PE surface alone is not enough |
| IGX session | Keep off SKP path; cloud articles only |

---

## Explicit non-goals (still)

- Copying Ghidra `.c` or proprietary binaries into the product tree  
- Sentinel / license bypass  
- In-process vendor Cycles/Red path tracers  
- Pixel-perfect Winner Design UI / trademarks  

---

## Suggested sequencing (concrete)

```
1. glTF parse into document mesh state          [no new deps]
2. Ask user → approve `three` → WebGL viewport
3. Electron (or Node main) + real converter spawn
4. Project chunks: document + offer round-trip
5. Catalog JSON/SQLite adapter
6. Real glTF/GLB export
7. .wig extract where understood
8. Render-bridge worker IPC
9. Optional Assimp / SKP SDK / DWG (approval + RE)
```

---

## Tracking links

| Doc | Role |
| --- | --- |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | Stub vs planned architecture |
| [`RE_MODULE_MAP.md`](RE_MODULE_MAP.md) | Vendor DLL → package |
| [`specs/`](specs/) | Behavioural contracts |
| [`../README.md`](../README.md) | Current capabilities + how to run |
