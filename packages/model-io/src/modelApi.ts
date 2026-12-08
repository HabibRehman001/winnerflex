/**
 * GAPI-like ModelApi + geometry surface — docs/specs/model-io.md
 */

import { createEntityId } from "@studiocad/shared";
import {
  defaultCodecRegistry,
  type GapiCodecRegistry,
} from "./codecRegistry.js";
import { SOFT_EDGES_BIT } from "./types.js";

export type ModelHandle = { id: string };
export type BlockHandle = { id: string };
export type ShapeHandle = { id: string };
export type MaterialHandle = { id: string };
export type Mat4 = number[];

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

export interface ModelApi {
  init(): void;
  free(): void;
  modelCreate(): ModelHandle;
  modelFree(model: ModelHandle): void;
  modelRead(
    model: ModelHandle,
    path: string,
    options?: ModelIoOptions,
  ): boolean;
  modelReadWithTransform(
    model: ModelHandle,
    path: string,
    options?: ModelIoOptions,
    transform?: Mat4,
  ): boolean;
  modelWrite(
    model: ModelHandle,
    path: string,
    options?: ModelIoOptions,
  ): boolean;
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

interface InternalModel {
  id: string;
  blocks: BlockHandle[];
  meta: { path?: string; options?: ModelIoOptions };
}

function extOf(path: string): string {
  const i = path.lastIndexOf(".");
  return i >= 0 ? path.slice(i + 1).toLowerCase() : "";
}

/** Host surface used by the in-process converter pipeline. */
export type ModelApiHost = ModelApi & ModelGeometryApi;

export function createModelApi(
  registry: GapiCodecRegistry = defaultCodecRegistry,
): ModelApiHost {
  const models = new Map<string, InternalModel>();
  const shapes = new Map<string, { verts?: Float32Array; tris?: Uint32Array }>();
  let alive = false;

  return {
    init() {
      alive = true;
    },
    free() {
      models.clear();
      shapes.clear();
      alive = false;
    },
    modelCreate() {
      const id = createEntityId();
      models.set(id, { id, blocks: [], meta: {} });
      return { id };
    },
    modelFree(model) {
      models.delete(model.id);
    },
    modelRead(model, path, options) {
      if (!alive) return false;
      const m = models.get(model.id);
      if (!m) return false;
      if (!registry.getReader(extOf(path))) return false;
      m.meta = { path, options };
      return true;
    },
    modelReadWithTransform(model, path, options, _transform) {
      return this.modelRead(model, path, options);
    },
    modelWrite(model, path, options) {
      if (!alive) return false;
      const m = models.get(model.id);
      if (!m) return false;
      if (!registry.getWriter(extOf(path))) return false;
      m.meta = { ...m.meta, path, options };
      return true;
    },
    modelWriteWithVersion(model, path, options, _version) {
      return this.modelWrite(model, path, options);
    },

    modelAddBlock(model, block) {
      models.get(model.id)?.blocks.push(block);
    },
    modelGetBlockCount(model) {
      return models.get(model.id)?.blocks.length ?? 0;
    },
    blockCreate(name) {
      return { id: name ? `${name}-${createEntityId()}` : createEntityId() };
    },
    blockAddShape(_block, _shape) {},
    shapeCreate() {
      const id = createEntityId();
      shapes.set(id, {});
      return { id };
    },
    shapeSetVertices(shape, verts) {
      const s = shapes.get(shape.id);
      if (s) s.verts = verts;
    },
    shapeSetTriangles(shape, indices) {
      const s = shapes.get(shape.id);
      if (s) s.tris = indices;
    },
    materialCreate(name) {
      return { id: name ?? createEntityId() };
    },
  };
}

/** Parse /flags: string → options bitmask (S → bit 8 / 0x100). */
export function parseFlagsString(flags?: string): number {
  if (!flags) return 0;
  let options = 0;
  for (const ch of flags.toLowerCase()) {
    if (ch === "s") options |= SOFT_EDGES_BIT;
  }
  return options;
}
