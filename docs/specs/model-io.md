# Spec: Model I/O (GAPI codec registry + ModelConverter CLI)

**Package:** `packages/model-io`  
**Product:** StudioCAD clean-room  
**Status:** Behavioral contract from RE (`GAPI.dll`, `ModelConverter.exe`, drawing spawn)  
**Finish note:** Spec authored **2026-11-25 00:24 PKT**

---

## Purpose

Specify a **format-agnostic model bridge**:

1. A codec registry that selects readers/writers by **file extension** (not a numeric format enum).
2. A CLI converter process (or in-process equivalent) with `/in:`, `/out:`, optional `/flags:`.
3. Integration points for SketchUp-like and DWG-like backends as **pluggable codecs**.

StudioCAD may use Assimp, glTF-Transform, or future native helpers — interfaces stay engine-neutral.

**Note:** `Integration3Cad` is **IGX cloud articles only**, not SKP. Do not route `.skp` through an IGX module.

---

## Public interfaces (TypeScript)

```ts
export type ModelHandle = { id: string };

export interface ModelApi {
  init(): void;
  free(): void;
  modelCreate(): ModelHandle;
  modelFree(model: ModelHandle): void;
  modelRead(model: ModelHandle, path: string, options?: ModelIoOptions): boolean;
  modelReadWithTransform(
    model: ModelHandle,
    path: string,
    options?: ModelIoOptions,
    transform?: Mat4
  ): boolean;
  modelWrite(model: ModelHandle, path: string, options?: ModelIoOptions): boolean;
  modelWriteWithVersion(
    model: ModelHandle,
    path: string,
    options?: ModelIoOptions,
    version?: number
  ): boolean;
}

export interface ModelIoOptions {
  /** Bit flags; bit 8 (0x100) = soft-edges when reading SketchUp-like sources */
  flags?: number;
}

export type Mat4 = number[]; // length 16

/** Extension → codec registry */
export interface CodecRegistry {
  registerReader(ext: string, reader: ModelReader): void;
  registerWriter(ext: string, writer: ModelWriter): void;
  /** Lowercase suffix after last '.' */
  findReader(path: string): ModelReader | null;
  findWriter(path: string): ModelWriter | null;
  initialize(): void; // register built-ins + optional native SU init
  terminate(): void;
}

export interface ModelReader {
  readonly extensions: string[];
  read(model: ModelHandle, path: string, options?: ModelIoOptions): boolean;
}

export interface ModelWriter {
  readonly extensions: string[];
  write(model: ModelHandle, path: string, options?: ModelIoOptions): boolean;
}

/** Built-in extension catalog (from GAPI .rdata) — support incrementally */
export const KNOWN_EXTENSIONS = [
  "gapi", "axs", "skp", "dwg", "dxf", "3ds", "dae",
  "obj", "stl", "json", "gltf", "glb", "wrl", "vprt",
] as const;

export type KnownExtension = (typeof KNOWN_EXTENSIONS)[number];

/** Geometry building surface used by codecs (DWG shim imports these families) */
export interface ModelGeometryApi {
  modelAddBlock(model: ModelHandle, block: BlockHandle): void;
  modelGetBlockCount(model: ModelHandle): number;
  blockCreate(name?: string): BlockHandle;
  blockAddShape(block: BlockHandle, shape: ShapeHandle): void;
  shapeCreate(): ShapeHandle;
  shapeSetVertices(shape: ShapeHandle, verts: Float32Array): void;
  shapeSetTriangles(shape: ShapeHandle, indices: Uint32Array): void;
  materialCreate(name?: string): MaterialHandle;
  // … layer / triangle edge helpers as needed
}

export type BlockHandle = { id: string };
export type ShapeHandle = { id: string };
export type MaterialHandle = { id: string };

/** ModelConverter CLI / host */
export interface ModelConverterCli {
  /**
   * Convert by path extensions only — no local format enum.
   * Exit codes: 0 success; 2 observed on read failure.
   */
  convert(args: ModelConverterArgs): Promise<ModelConverterResult>;
}

export interface ModelConverterArgs {
  inPath: string;   // /in:
  outPath: string;  // /out:
  flags?: string;   // /flags: e.g. "S" → options |= 1<<8
}

export interface ModelConverterResult {
  ok: boolean;
  exitCode: number;
  error?: "read_failed" | "write_failed" | "usage";
}

/** Drawing-side spawn helper (used by Generic3D skp path) */
export interface ModelConverterSpawner {
  quotePathIfNeeded(path: string): string;
  buildCmdLine(exeRelPath: string, inPath: string, outPath: string): string;
  buildImportOutPath(importRoot: string, sourcePath: string): string;
  /** Run with infinite timeout analogy; log on failure */
  runToGltf(sourcePath: string, importRoot?: string): Promise<string | null>;
}

/** Optional IGX stub — NOT used for SKP */
export interface IgxSessionStub {
  createNewSession(): Promise<void>;
  read(): Promise<void>;
  write(): Promise<void>;
  updateCsoCatalogs(): Promise<void>;
  setNativeFileBlob(bytes: Uint8Array): void;
}
```

---

## Data models

### Options / flags

| Source | Mapping |
| --- | --- |
| CLI `/flags:S` (case-insensitive) | `options \|= (1 << 8)` — “read soft edges when converting from SketchUp models” |
| Same options dword | Passed to **both** Read and Write |
| `param_3` / `param_4` in GAPI | Options/flags — **not** format id |

### Dispatch algorithm

```
read(model, path, options):
  ext = lowercase(suffix after last '.')
  if no '.' → fail
  for each registered reader:
    if ext_match(ext, reader.extensions): return reader.read(...)
  fail

write: symmetric with writers
```

Extension match is `memcmp`-style equality on the suffix string.

### Converter pipeline

```
GAPI_Init → ModelCreate → ModelRead(in, options) → ModelWrite(out, options) → ModelFree → Free
```

Status strings (for logs/UX): `Converting model`, `Error: Failed to read input file!`, `Error: Failed to write output file!`, `Model conversion completed successfully` / `failed`.

### Drawing spawn defaults

| Piece | Value |
| --- | --- |
| EXE relative | `ModelConverter\ModelConverter.exe` |
| Cmdline | `%s /in:%s /out:%s` (quote paths containing spaces) |
| Out dir | `WinnerDesign\import` → StudioCAD should use configurable `StudioCAD/import` or `import/` |
| Timeout | effectively infinite (`0xFFFFFFFF`) |

### Codec families (registration intent)

| Readers (observed) | Writers (observed) |
| --- | --- |
| Assimp, DWG, GAPI, PCS, AXS, **SKP**, base | AXS, Collada, DWG, OBJ, **SKP**, STL, base |

SKP reader/writer historically wrap Trimble SketchUpAPI (`SUModelCreateFromFileWithStatus` / `SUModelSaveToFile`). Clean-room: optional stub or third-party SKP library behind `ModelReader`/`ModelWriter`.

### DWG bridge (related)

`DWGReaderWriter_Read` / `_Write` build/walk GAPI Model→Block→Shape (vertices/triangles/materials). Exports are separate from ModelRead/Write; register as DWG codec using `ModelGeometryApi`.

---

## Sequence notes

### CLI convert

```
parse argv → require /in and /out
options = parseFlags(/flags)   // 'S' → bit 8
init(); model = create()
if !read(model, in, options): print read error; exit 2
optional soft-edges prep
if !write(model, out, options): print write error
free(model); free(); exit 0/1
```

### Drawing SKP import (caller)

```
RunModelConverterToGltf(skpPath):
  out = buildImportOutPath("…/import", skpPath)  // .gltf
  cmd = buildCmdLine("ModelConverter/ModelConverter.exe", skp, out)
  ok = runCommandLineTask(cmd)
  if !ok: log "Failed to convert 3D object. Error code: %d"; return null
  return out
→ ImportGLTF(out)   // packages/drawing
```

### Registry init

```
initialize():
  optional native SUInitialize
  register readers/writers for supported KNOWN_EXTENSIONS
terminate():
  SUTerminate analogy per codec dtor
```

---

## RE evidence links

| Artifact | Role |
| --- | --- |
| `iso_re_artifacts/BINARY_RE_GAPI_SKP.md` | Extension dispatch, SKP codecs, call graph |
| `iso_re_artifacts/BINARY_RE_MODELCONVERTER.md` | CLI flags, convert path, drawing spawn |
| `iso_re_artifacts/BINARY_RE_DWG_GAPI.md` | DWG geometry import surface |
| `iso_re_artifacts/BINARY_RE_INTEGRATION3CAD.md` | IGX ≠ SKP |
| `…/ghidra_out/GAPI_RegisterReadersWriters_0x18000b210.c` | Registry init |
| `…/ghidra_out/GAPI_ModelRead_dispatch_0x18000e260.c` | Read dispatch |
| `…/ghidra_out/GAPI_ModelWrite_dispatch_0x18000e520.c` | Write dispatch |
| `…/ghidra_out/GAPI_ext_match_0x180010f60.c` | Ext compare |
| `…/ghidra_out/GAPI_CGAPIReaderSKP_Read_*.c` / `WriterSKP_Write_*.c` | SKP I/O |
| `…/ghidra_out/GAPI_Model{Read,Write,Create}_*.c` | Public C API |
| `…/ghidra_out/drawing_ModelConverter_spawn_reconstructed.c` | Spawn builders |
| Citations | ModelRead `0x1800071a0`; dispatch `0x18000e260`/`e520`; register `0x18000b210`; MC flags parse `0x140011e30`; drawing `0x104cd150`/`0x104cd440` |

---

## Open unknowns

1. Exact soft-edges (bit 8) consumption inside SKP Read mesh builders.
2. Full Assimp/PCS/AXS/GAPI native codec behaviours — implement only formats needed for MVP (skp→gltf, gltf/glb, obj/stl stubs).
3. ModelConverter Ghidra decompile still deferred (objdump sufficient for CLI behaviour).
4. DWGReaderWriter Read/Write bodies deferred — geometry API surface known from imports only.
5. Version argument on `ModelWriteWithVersion` — SKP versioning TBD.
6. Whether StudioCAD ships an external converter binary or in-process `ModelConverterCli` — both must honor `/in` `/out` `/flags` semantics.
