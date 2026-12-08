# StudioCAD — Architecture

Clean-room component design driven by RE **behaviour and module boundaries**.  
Evidence is cited as paths under `iso_re_artifacts/`; no vendor source is imported into packages.

**Status legend**

| Tag | Meaning |
| --- | --- |
| **Stub** | Implemented TypeScript surface + demo wiring; not production mesh/DB/render |
| **Planned** | Spec’d or sketched; not built yet |

Doc refresh: **2026-11-25 00:48 PKT**.

---

## 1. Component diagram (as implemented)

```mermaid
flowchart TB
  subgraph shell["packages/app-shell — Stub"]
    UI[React UI / Vite]
    FF[FeatureFlags stub]
    UI --> FF
  end

  subgraph cad["packages/drawing — Stub"]
    Doc[Document model]
    VP[Scene summary placeholder]
    Imp[Generic3D import orchestrator]
    Exp[Export JSON stubs]
    Decor[Decor / palette helpers]
    Doc --> VP
    Imp --> Doc
    Doc --> Exp
    Decor --> Doc
  end

  subgraph cat["packages/catalog — Stub"]
    PA[ProductAccess facade]
    Cache[Article / override caches]
    Seed[Demo seed + search]
    Wig[.wig awareness helpers]
    Store[In-memory storage]
    PA --> Cache --> Store
    PA --> Seed
    PA --> Wig
  end

  subgraph prj["packages/project — Stub"]
    PM[ProjectManager]
    Stream[Chunked project stream]
    Ser[.scproj JSON serialize]
    PM --> Stream
    PM --> Ser
  end

  subgraph price["packages/pricing — Stub"]
    Offer[Offer / quote engine]
    Margin[Margin / discount steps]
    Offer --> Margin
  end

  subgraph mio["packages/model-io — Stub"]
    MC[ModelConverter façade]
    GAPI[Extension codec registry]
    Codecs[skp/gltf/glb/obj/fbx/dwg stubs]
    Soft[softEdges bit8 /flags:S]
    MC --> GAPI
    GAPI --> Codecs
    MC --> Soft
  end

  subgraph render["packages/render-bridge — Stub"]
    RB[RenderBridge / Cycles queue]
    Cloud[ConnectModule / Showcase hooks]
    Red[Red engine host stub]
    RB --> Cloud
    RB --> Red
  end

  shared["packages/shared"]

  UI --> Doc
  UI --> PA
  UI --> PM
  UI --> Offer
  UI --> RB
  Imp --> MC
  Doc --> PA
  PM --> Doc
  Offer --> PA
  Offer --> PM
  shell -.-> shared
  cad -.-> shared
  cat -.-> shared
  prj -.-> shared
  price -.-> shared
  mio -.-> shared
  render -.-> shared
```

---

## 2. Data flows

### 2.1 SKP → ModelConverter → glTF → Import

Observed vendor path (behavioural reference):

1. Drawing importer lists `skp` with a null direct handler.
2. Spawns `ModelConverter` with `/in:` `/out:` (optional `/flags:S` soft edges).
3. Converter: `GAPI_Init` → `Create` → `ModelRead` → `ModelWrite` → free.
4. GAPI selects codecs by **file extension** (not a numeric format enum).
5. SKP read uses SketchUpAPI; write emits glTF/GLB.
6. Drawing re-imports via `ImportGLTF` and inserts into the document / supplier context.

**Our design (stub now):** `drawing` orchestrates via `import3DIntoDocument` / Generic3D; `model-io` owns `convertModel` + spawner + codec registry. Soft-edges maps to bit 8 (`0x100`). Conversion returns a stub `ConvertResult` (paths + flags); insert creates document objects / scene nodes — **no real mesh decode**.

```mermaid
sequenceDiagram
  participant UI as app-shell
  participant D as drawing
  participant M as model-io
  participant Doc as Document

  UI->>D: importFile(path.skp)
  D->>M: convert({ in: skp, out: gltf, flags?: softEdges })
  M->>M: read by extension → write by extension
  M-->>D: ConvertResult.outputPath
  D->>D: landGltf / insertObject
  Doc-->>UI: object + scene node counts
```

| Piece | Now | Planned |
| --- | --- | --- |
| Codec registry | Stub readers/writers for skp/gltf/glb/obj/fbx/dwg (+ GAPI catalog) | Real Assimp / glTF-Transform / SKP SDK |
| Soft-edges bit 8 | Plumbed end-to-end | Honoured by SKP reader |
| Document insert | Object + scene graph stubs | WebGL mesh + materials |
| Native spawn | In-process façade / path helpers | Electron spawn of converter sidecar |

References:

- `iso_re_artifacts/BINARY_RE_DRAWING.md`
- `iso_re_artifacts/BINARY_RE_MODELCONVERTER.md`
- `iso_re_artifacts/BINARY_RE_GAPI_SKP.md`
- `iso_re_artifacts/BINARY_RE_DWG_GAPI.md`
- `iso_re_artifacts/BINARY_RE_INTEGRATION3CAD.md` (IGX only — **not** on the SKP path)

### 2.2 Catalog (Btrieve-like)

Observed: `TPhProductAccess` façade with Article / Overrides storages, supplier collections, use-cache flag, and FlushCache fan-out.

**Our design (stub now):** in-memory `ProductAccess`, demo seed, search, status snapshot. `.wig` helpers classify ZIP-of-one + proprietary picture magic — **awareness only**, not a full WIG decoder. Storage adapter for SQLite / file JSON is **planned**.

Reference: `iso_re_artifacts/BINARY_RE_PRODACC.md`; notes: `docs/specs/wig-catalog-notes.md`.

### 2.3 Project load / save

Observed: `OpenProject` / `SaveCurrentProject` / chunked stream (`Description`, `Milieus`, `Catalogs`, …). Filenames like `H%07ld.prj`.

**Our design (stub now):** `createProjectManager` — new/open/save, dirty flag, JSON `.scproj` download/round-trip in the browser. Chunk stream API exists; drawing payload is still a linked stub document (reset on open), not a full proprietary schema clone.

| Now | Planned |
| --- | --- |
| `.scproj` JSON serialize/deserialize | Versioned binary or richer chunk payloads |
| Browser download save | Electron native dialogs + autosave |
| Dirty / skip-if-clean | Full document + quote + catalog refs in stream |

Reference: `iso_re_artifacts/BINARY_RE_WINPRJ_WINPRICE.md`.

### 2.4 Pricing

Observed: offer recalculation, discounts, margin steps, min sales floor.

**Our design (stub now):** pure TS offer engine — lines, totals, total discount, margin helpers. App-shell quote panel adds lines from catalog seed. Print/VAT/supplier filters remain thin stubs.

Reference: same WINPRJ/WINPRICE report §3.

### 2.5 Cloud / Cycles / Red

Observed: FeatureFlags CLI; CloudAccess / Showcase gateway; CyclesEngine x64 + pipes + ERAPI; RedEngine offline.

**Our design (stub now):**

- `createFeatureFlags` + `createAppShellCloudHooks` (ConnectModule / Showcase360 log)
- `createRenderBridge().startJob({ engine: "cycles" })` — in-memory Cycles **queue status**
- Red host / job-driver stubs exported, lightly used

**Planned:** real IPC/named-pipe workers, cloud gateway product, no in-process path tracer in v1.

Reference: `iso_re_artifacts/BINARY_RE_CLOUD_RENDER.md`.

### 2.6 Export

**Stub now:** `exportDocumentStub` → downloadable JSON summaries for glTF / GLB / WRL / IFC hints.  
**Planned:** real glTF binary / mesh encode; IFC product mapping beyond category hints.

---

## 3. Package responsibilities

| Package | Owns | Does not own | Maturity |
| --- | --- | --- | --- |
| `app-shell` | Menus, panels, wiring domain stubs | Domain algorithms | **Stub** SPA |
| `drawing` | Document, scene graph, import orchestration, export stubs, decor helpers | Catalog DB, pricing math, real WebGL | **Stub** (viewport = summary) |
| `catalog` | ProductAccess, demo seed, search, `.wig` awareness | Scene geometry | **Stub** in-memory |
| `project` | Persistence identity, chunks, `.scproj` | Offer line math | **Stub** |
| `pricing` | Quotes, margins, discounts | File converters | **Stub** domain |
| `model-io` | Codec registry, convert façade, soft-edges flags, IGX stub | Document insert semantics | **Stub** codecs |
| `render-bridge` | FeatureFlags, cloud hooks, Cycles queue, Red stubs | In-app WebGL preview | **Stub** contracts |
| `shared` | IDs, `Result`, events, soft-edges constant | Feature UI | Shared |

---

## 4. Host evolution

```
Phase 1 (now):  Vite SPA in app-shell — stub domain packages wired ✅
Phase 2:        Electron main (file dialogs, spawn model-io helpers)     [Planned]
Phase 3:        Optional native converter sidecar (Assimp/SketchUp SDK)  [Planned]
Phase 4:        render-bridge → real Cycles/Red-like workers             [Planned]
Phase 5:        Drawing WebGL / Three.js viewport                        [Planned]
```

---

## 5. Implementation specs (clean-room contracts)

Behavioural TypeScript interfaces live under [`specs/`](specs/):

| Spec | Package focus |
| --- | --- |
| [`drawing-import-export.md`](specs/drawing-import-export.md) | `drawing` + `model-io` orchestration |
| [`decor3d.md`](specs/decor3d.md) | `drawing` decor submodule |
| [`catalog-prodacc.md`](specs/catalog-prodacc.md) | `catalog` repositories / cache |
| [`wig-catalog-notes.md`](specs/wig-catalog-notes.md) | `.wig` container awareness |
| [`project-pricing.md`](specs/project-pricing.md) | `project` + `pricing` |
| [`cloud-render.md`](specs/cloud-render.md) | `render-bridge` + shell hooks |
| [`model-io.md`](specs/model-io.md) | `model-io` codec registry + converter |

---

## 6. Gaps / stubs (from RE failure ledger)

Do not pretend these are fully understood:

- Some drawing room enumeration stubs (`EnumerateRoomObjects` empty in vendor)
- prodacc InitServices / Btrieve file path binding historically contended in RE
- DWGReaderWriter Read/Write bodies deferred in RE (PE surface only) — our DWG codec is a **stub**
- Integration3Cad is IGX/cloud articles — keep separate from SKP
- Viewport OpenGL/WebGL not started — scene **summary** only in UI

See `List_of_failed_points_frm_rea.md` and `iso_re_artifacts/full_extract/FULL_EXTRACT_STATUS.md`.

---

## 7. Clean-room reminders

- RE reports are **references only** — no Ghidra `.c` / proprietary code in this tree.
- No Sentinel / license cracking; no trademarked “Winner Design” branding in the UI.
- Prefer stub interfaces over inventing vendor internals for open RE blockers.
