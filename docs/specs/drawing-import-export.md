# Spec: Drawing import / export (Generic3D, SKP bridge, glTF, IFC)

**Package:** `packages/drawing` (+ orchestrates `packages/model-io`)  
**Product:** StudioCAD clean-room  
**Status:** Behavioral contract from RE (2026-11-25)  
**Finish note:** Spec authored **2026-11-25 00:22 PKT**

---

## Purpose

Define how StudioCAD imports external 3D assets into the document and exports scene content to glTF / IFC-oriented pipelines. Behaviour mirrors the observed `drawing.dll` Generic3D → ModelConverter → GAPI → `ImportGLTF` path and VRML/IFC helpers — implemented as **original** TypeScript interfaces, not vendor code.

---

## Public interfaces (TypeScript)

```ts
/** File-dialog filter row for generic 3D import. */
export interface ImportFormatRow {
  displayName: string;   // e.g. "glTF", "Binary glTF", "SketchUp"
  extension: string;     // lowercase, no dot: "gltf" | "glb" | "skp"
  /** null ⇒ convert via ModelConverter then re-import as glTF */
  handler: ImportHandler | null;
}

export type ImportHandler = (
  path: string,
  options?: ImportOptions
) => Promise<DocumentObjectRef | null>;

export interface ImportOptions {
  displayName?: string;
  /** Maps to observed flagA — mark object as imported supplier object */
  markAsImported?: boolean;
  /** Maps to observed flagB — reserved; SKP re-import used (true, false) */
  secondaryFlag?: boolean;
}

export interface Generic3DImporter {
  /** Build "Display (*.ext)|*.ext|…" for native/open dialogs */
  getSupportedFormatFilter(): string;
  /** Extension table registered at construction */
  formats(): readonly ImportFormatRow[];
  /** Main entry: resolve ext → handler or convert-then-ImportGltf */
  import(path: string, options?: ImportOptions): Promise<ImportResult>;
}

export interface ImportResult {
  ok: boolean;
  object?: DocumentObjectRef;
  error?: "empty_path" | "unsupported_format" | "conversion_failed" | "import_failed";
  /** Temp glTF path when SKP was converted */
  intermediatePath?: string;
}

export interface GltfImporter {
  /**
   * Land a glTF/GLB into the active document as a base object.
   * Signature analogy: ImportGLTF(path, name?, flagA, flagB) → TPhBaseObject*
   */
  importGltf(
    path: string,
    name?: string | null,
    options?: ImportOptions
  ): Promise<DocumentObjectRef | null>;
}

export interface DocumentInsertHooks {
  insertObjectSupplier(obj: DocumentObjectRef): void;
  restoreSupplierValues(obj: DocumentObjectRef): void;
  pushMaterials(obj: DocumentObjectRef): void;
  pushPalette(obj: DocumentObjectRef): void;
  resetUsedColorList(): void;
}

/** Export surfaces */
export interface GltfExporter {
  exportFile(doc: DocumentRef, outPath: string): Promise<void>;
}

export interface IfcExportHints {
  /** Map object → IFC category code (observed 0/1/3/4) */
  objectType(obj: DocumentObjectRef): IfcObjectCategory;
  composeLayerName(obj: DocumentObjectRef, base: string): string;
}

export type IfcObjectCategory =
  | 0 // null / missing subtype
  | 1 // default furniture-like
  | 3 // flagged / selected subtypes
  | 4; // bit 0x100 set on subtype flags

export interface DrawingExporter {
  prepareTextures(doc: DocumentRef): void;
  prepareObjects(doc: DocumentRef): void;
  prepareViews(doc: DocumentRef): void;
  prepareExport(doc: DocumentRef): void;
  exportFile(doc: DocumentRef, path: string, format: "gltf" | "glb" | "wrl" | "ifc"): Promise<void>;
}

export interface DocumentObjectRef { id: string }
export interface DocumentRef { id: string }
```

---

## Data models

| Concept | Fields / notes |
| --- | --- |
| Format table row | `{ displayName, extension, handler }` — ctor registers gltf/glb → `importGltf`; skp → `handler = null` |
| Import context holder | Opaque load context: create mesh → optional `TPhBaseObject`-like shell → bind to doc data mgr |
| Document object | Display name, import flag bit, supplier string (default “No supplier”), materials/palette |
| Export paths | Templates `%s/%s.gltf`, `.glb`, `.wrl`; IFC layered on VRML export helpers, not a separate class |
| IFC category | From object subtype flags: null→0; selected subtypes / mask `0x10050`→3; flag `0x100`→4; else→1 |

---

## Sequence notes

### A. Format filter

1. Iterate format rows.
2. Emit `Display (*.ext)|*.ext|` concatenations for the open dialog.

### B. Import (Generic3D)

```
import(path):
  if path empty → error empty_path
  ext = after last '.'
  row = formats[ext]
  if missing → unsupported_format
  if row.handler == null:          // SketchUp / skp
    out = modelIo.convertToGltf(path)   // spawn ModelConverter /in /out under import dir
    if out empty → conversion_failed
    return importGltf(out, …, markAsImported=true, secondaryFlag=false)
  else:
    return row.handler(path)
```

### C. ImportGLTF landing

1. Create import-context holder (texture MIME helpers: png/jpeg; `.png`/`.jpg`/`.glb`).
2. Bind to current document manager.
3. Materialize mesh → document object (alloc if needed).
4. Optional display name; set import flag; resolve supplier label.
5. `insertObjectSupplier` → `restoreSupplierValues` → palette/materials push.
6. Finalize object; return ref.

### D. SKP path (end-to-end)

```
drawing Generic3D (skp, null handler)
  → RunModelConverterToGltf
       cmdline: ModelConverter\ModelConverter.exe /in:<skp> /out:<importDir\….gltf>
  → GAPI_ModelRead (.skp) / GAPI_ModelWrite (.gltf)   [see model-io.md]
  → ImportGLTF(out)
```

### E. Export highlights

- **glTF:** path split → export wrapper → enumerate VBO/objects → textures → write file. Room-object enumerate may be a stub initially.
- **IFC:** use VRML export manager helpers: `composeLayerName`, `objectType` category ints; not a free-standing IFC SDK in v1.
- **DrawingExporter:** `prepare{Textures,Objects,Views,Export}` then write.

---

## RE evidence links

| Artifact | Role |
| --- | --- |
| `iso_re_artifacts/BINARY_RE_DRAWING.md` | Domain report: Generic3D, ImportGLTF, IFC, exporters |
| `iso_re_artifacts/BINARY_RE_MODELCONVERTER.md` | Spawn builders / CLI |
| `iso_re_artifacts/BINARY_RE_GAPI_SKP.md` | GAPI SKP codecs |
| `…/ghidra_out/drawing_Generic3D_Import_flow_annotated.c` | Import control flow |
| `…/ghidra_out/drawing_Generic3DObjectImporter_{ctor,Import,GetSupportedFormatFilter}_*.c` | Format table |
| `…/ghidra_out/drawing_ImportGLTF_0x104ccf10_reconstructed.c` | ImportGLTF landing |
| `…/ghidra_out/drawing_FUN_104a6920_reconstructed.c` | Materialize / InsertObjectSupplier |
| `…/ghidra_out/drawing_TPhVRMLExportMgr_IFCObjectType_0x10815230.c` | IFC categories |
| `…/ghidra_out/drawing_DrawingExporter_Prepare*.c` | Export prepare |
| Citations | `Import` `0x104cd6a0`; `ImportGLTF` `0x104ccf10`; MC spawn `0x104cd440`; IFC `0x10815230` |

---

## Open unknowns

1. Exact semantics of ImportGLTF `flagA` / `flagB` beyond SKP re-import args `(true, false)`.
2. Microsoft glTF stack method VAs (`LoadDocument` / `Convert*`) — RTTI only; implement with three.js / glTF-Transform instead of cloning.
3. Full IFC entity mapping beyond category ints 0/1/3/4 and layer name compose.
4. Whether `EnumerateRoomObjects` remains a no-op or must list room suppliers for export.
5. DWG path is separate (`DWGReaderWriter` ↔ GAPI geometry) — out of scope for this Generic3D table.
