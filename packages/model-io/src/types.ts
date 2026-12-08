/**
 * Model I/O contracts — clean-room from docs/specs/model-io.md.
 * Refs: BINARY_RE_GAPI_SKP.md, BINARY_RE_MODELCONVERTER.md
 */

import type { EntityId } from "@studiocad/shared";

/**
 * Soft-edges flag from ModelConverter `/flags:S`.
 * Observed mapping: `options |= (1 << 8)` → bit 8 / 0x100.
 * Passed to both ModelRead and ModelWrite.
 */
export const SOFT_EDGES_BIT = 1 << 8;

/** True when options dword has soft-edges bit 8. */
export function hasSoftEdges(flags: number): boolean {
  return (flags & SOFT_EDGES_BIT) !== 0;
}

/** Set soft-edges bit 8 on an options dword. */
export function withSoftEdges(flags = 0): number {
  return flags | SOFT_EDGES_BIT;
}

export type ModelHandle = { id: EntityId };
export type BlockHandle = { id: EntityId };
export type ShapeHandle = { id: EntityId };
export type MaterialHandle = { id: EntityId };

export type Mat4 = number[]; // length 16

export interface ModelIoOptions {
  /** Bit flags; bit 8 (0x100) = soft-edges for SketchUp-like sources */
  flags?: number;
}

export interface ModelReader {
  readonly extensions: string[];
  read(model: ModelHandle, path: string, options?: ModelIoOptions): boolean;
}

export interface ModelWriter {
  readonly extensions: string[];
  write(model: ModelHandle, path: string, options?: ModelIoOptions): boolean;
}

export interface CodecRegistry {
  registerReader(ext: string, reader: ModelReader): void;
  registerWriter(ext: string, writer: ModelWriter): void;
  findReader(path: string): ModelReader | null;
  findWriter(path: string): ModelWriter | null;
  initialize(): void;
  terminate(): void;
  listExtensions(): { readers: string[]; writers: string[] };
}

/**
 * Built-in extension catalog from GAPI .rdata — support incrementally.
 * FBX is not in the observed GAPI list; it is registered as an extra stub codec.
 */
export const KNOWN_EXTENSIONS = [
  "gapi",
  "axs",
  "skp",
  "dwg",
  "dxf",
  "3ds",
  "dae",
  "obj",
  "stl",
  "json",
  "gltf",
  "glb",
  "wrl",
  "vprt",
] as const;

export type KnownExtension = (typeof KNOWN_EXTENSIONS)[number];

/** MVP stub extensions explicitly requested for StudioCAD (includes FBX beyond GAPI list). */
export const STUB_CODEC_EXTENSIONS = [
  "skp",
  "gltf",
  "glb",
  "obj",
  "fbx",
  "dwg",
] as const;

export type StubCodecExtension = (typeof STUB_CODEC_EXTENSIONS)[number];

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
    transform?: Mat4,
  ): boolean;
  modelWrite(model: ModelHandle, path: string, options?: ModelIoOptions): boolean;
  modelWriteWithVersion(
    model: ModelHandle,
    path: string,
    options?: ModelIoOptions,
    version?: number,
  ): boolean;
}

export interface ModelGeometryApi {
  modelAddBlock(model: ModelHandle, block: BlockHandle): void;
  modelGetBlockCount(model: ModelHandle): number;
  blockCreate(name?: string): BlockHandle;
  blockAddShape(block: BlockHandle, shape: ShapeHandle): void;
  shapeCreate(): ShapeHandle;
  shapeSetVertices(shape: ShapeHandle, verts: Float32Array): void;
  shapeSetTriangles(shape: ShapeHandle, indices: Uint32Array): void;
  materialCreate(name?: string): MaterialHandle;
}

export interface ModelConverterArgs {
  inPath: string;
  outPath: string;
  /** e.g. "S" → options |= SOFT_EDGES_BIT */
  flags?: string;
}

export type ModelConverterErrorCode =
  | "read_failed"
  | "write_failed"
  | "usage"
  | "conversion_failed";

export interface ModelConverterResult {
  ok: boolean;
  /** 0 success; 1 write/usage; 2 read failure (observed). */
  exitCode: number;
  error?: ModelConverterErrorCode;
  optionsBitmask?: number;
  softEdges?: boolean;
  outputPath?: string;
  message?: string;
}

export interface ModelConverterCli {
  convert(args: ModelConverterArgs): Promise<ModelConverterResult>;
}

export interface ModelConverterSpawner {
  quotePathIfNeeded(path: string): string;
  buildCmdLine(exeRelPath: string, inPath: string, outPath: string, flags?: { softEdges?: boolean }): string;
  buildImportOutPath(importRoot: string, sourcePath: string): string;
  runToGltf(sourcePath: string, importRoot?: string, flags?: { softEdges?: boolean }): Promise<string | null>;
}

export interface IgxSessionStub {
  createNewSession(): Promise<void>;
  read(): Promise<void>;
  write(): Promise<void>;
  updateCsoCatalogs(): Promise<void>;
  setNativeFileBlob(bytes: Uint8Array): void;
}

/** Internal mesh bag held by ModelApi between read and write. */
export interface ModelMeshState {
  pathRead?: string;
  options?: ModelIoOptions;
  transform?: Mat4;
  version?: number;
  blocks: BlockHandle[];
  stubPayload: true;
}
