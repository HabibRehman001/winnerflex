# RE module map — vendor DLL → StudioCAD package

Maps observed Winner Design–family binaries to **clean-room** packages.  
Use RE reports for behaviour only; never paste Ghidra `.c` into product source.

Primary evidence: `iso_re_artifacts/BINARY_RE_*.md`, host overview `BINARY_RE_REPORT.md`.

**Status:** **Stub** = TypeScript surface + (where noted) app-shell wiring. **Planned** = not built.  
Doc refresh: **2026-11-25 00:48 PKT**.

---

## Mapping table

| Vendor artifact | Approx role (RE) | Our package | Implementation now | Notes |
| --- | --- | --- | --- | --- |
| `Winner.exe` / `WinnerFlex.exe` | OWLNext host shell, MDI, FeatureFlags, late init | `app-shell` | **Stub** Vite SPA: File menu, panels, domain wiring | Neutral **StudioCAD** branding |
| `Shared_Interfaces.dll` FeatureFlags | `/FeatureFlags:` parse / IsActive | `render-bridge` (+ shell) | **Stub** `createFeatureFlags` | CLI-style string parse only |
| `drawing.dll` | CAD core: DocDataMgr, OpenGL, glTF I/O, importer | `drawing` | **Stub** document + scene graph + Generic3D import/export JSON | WebGL viewport **planned** |
| `drawsupp.dll` (DRAWSUPP) | Materials / palette / decor | `drawing` (`decor`) | **Stub** palette / decor helpers | RE: PushMaterials / PushPalette |
| `viewadd.dll` / `glmgr` / OpenGL | Preview / GL helpers | `drawing` (viewport) | Scene **summary** placeholder only | Three.js / WebGL **planned** |
| `prodacc.dll` | `TPhProductAccess`, Btrieve article/overrides, cache | `catalog` | **Stub** in-memory ProductAccess, demo seed, search | Disk/SQLite adapter **planned** |
| Catalog `.wig` packs | ZIP-of-one + proprietary picture payload | `catalog` (`wig.ts`) | **Stub** magic/classify/inspect awareness | Full WIG decode **planned** / optional |
| `bt32` / SystemData BTR | On-disk catalog records | `catalog` (adapter) | Not started | Not a Btrieve reimplementation in v1 |
| `winprj32.dll` | `TPhProjectManager`, `.prj` streams | `project` | **Stub** open/save, dirty, `.scproj` JSON, chunk names | Richer chunks / Electron dialogs **planned** |
| `winprice.dll` | `TPhOffer`, margins, discounts, print | `pricing` | **Stub** offer lines, totals, discount, margin helpers | Print/VAT polish **planned** |
| `ModelConverter.exe` | CLI `/in:` `/out:` `/flags:` → GAPI | `model-io` | **Stub** in-process convert + spawner helpers | Native spawn **planned** (Electron) |
| `GAPI.dll` | Extension-dispatch model hub | `model-io` | **Stub** codec registry (skp/gltf/glb/obj/fbx/dwg + catalog) | Real codecs **planned** |
| Soft-edges `/flags:S` | `options \|= 1<<8` on read/write | `model-io` | **Stub** plumbed (`SOFT_EDGES_BIT`) | Honoured by real SKP reader later |
| `SketchUpAPI.dll` | Trimble SKP I/O behind GAPI | *external / optional* | Not bundled | Stub path or licensed SDK later |
| `DWGReaderWriter.dll` | DWG ↔ GAPI shapes | `model-io` | **Stub** extension registration only | Bodies deferred in RE; real bridge **planned** |
| `Integration3Cad.dll` | IGX / 3CAD cloud articles (**not** SKP) | `model-io` (`igx` stub) | **Stub** session API | Do not conflate with SKP |
| `CloudAccess_*` / Gateway | Showcase360, ConnectModule, cloud projects | `render-bridge` | **Stub** hooks + drainable gateway log | Full cloud product **planned** / separate |
| `CyclesEngine.exe` | x64 path-tracer, ERAPI + pipes | `render-bridge` | **Stub** job queue / status messages | Real worker IPC **planned** |
| `RedEngine.exe` | REDCore offline renderer | `render-bridge` | **Stub** host + job-driver exports | Real worker **planned** |
| `docview.dll` / `util32` / `BaseUtil` | Host utilities | `app-shell` / `shared` | Thin as needed | Helpers only |
| `AppSecurity.dll` | Cloud user id etc. | **out of scope** | — | No security circumvention |

---

## Import / call edges (contracts × status)

| From | To | Behavioural contract | Now |
| --- | --- | --- | --- |
| `drawing` | `model-io` | Convert foreign 3D → glTF; then import | **Stub** `convertModel` / spawner → document insert |
| `drawing` | `catalog` | Supplier name / article bind on insert | Hook stubs; demo catalog separate |
| `app-shell` | `project` | Open / save / close project | **Stub** wired (`.scproj` download) |
| `app-shell` | `drawing` | Import 3D / export stubs / placeholders | **Stub** wired |
| `app-shell` | `catalog` | Init ProductAccess, seed, search, add-to-quote | **Stub** wired |
| `app-shell` | `pricing` | Quote panel lines / discount | **Stub** wired |
| `project` | `pricing` | Quotation headers ↔ offers | Partial (headers exist; deep link **planned**) |
| `pricing` | `catalog` | Article cost/sales lookups | UI adds from catalog seed |
| `app-shell` | `render-bridge` | Start offline render job | **Stub** Cycles queue button |
| Host | FeatureFlags | Optional CLI-like config | **Stub** `STUB-RENDER=1` at boot |

---

## Explicit non-mappings (clean-room)

| Vendor | Why not mapped into product |
| --- | --- |
| Sentinel / license modules | Policy: no cracking |
| Trademarked UI strings / logos | Neutral StudioCAD identity |
| Decompiled `.c` under `rea_evidence/ghidra_out/` | Reference only — rewrite originally |
| In-process Cycles/Red path tracers | Contract stubs only in v1 |

---

## Evidence index (read these)

| Report | Covers |
| --- | --- |
| `BINARY_RE_REPORT.md` | Host layering, boot |
| `BINARY_RE_DRAWING.md` | CAD / glTF / SKP spawn |
| `BINARY_RE_PRODACC.md` | Catalog / cache |
| `BINARY_RE_WINPRJ_WINPRICE.md` | Project + pricing |
| `BINARY_RE_MODELCONVERTER.md` | Converter CLI |
| `BINARY_RE_GAPI_SKP.md` | GAPI + SketchUp |
| `BINARY_RE_DWG_GAPI.md` | DWG bridge PE |
| `BINARY_RE_INTEGRATION3CAD.md` | IGX ≠ SKP |
| `BINARY_RE_CLOUD_RENDER.md` | Cloud + Cycles/Red |
| `full_extract/FULL_EXTRACT_STATUS.md` | Unpack inventory status |
| `List_of_failed_points_frm_rea.md` | Known RE gaps |

Package overview + how to run: [`../README.md`](../README.md).  
Architecture flows: [`ARCHITECTURE.md`](ARCHITECTURE.md).
