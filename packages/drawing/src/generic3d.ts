/**
 * Generic 3D import pipeline (extension router).
 * Spec: docs/specs/drawing-import-export.md
 * Flow: skp → model-io convert → gltf; gltf/glb direct.
 */

import type { Result } from "@studiocad/shared";
import { err, ok, createEntityId } from "@studiocad/shared";
import {
  convertModel,
  createModelConverterSpawner,
  isGltfFormat,
  readModelFile,
  type ModelFileInput,
  type StaticAsset,
  type StaticBufferSources,
} from "@studiocad/model-io";
import type { DocumentModel, DocumentObjectRef } from "./document.js";
import { insertObject } from "./document.js";
import type { SceneGraph } from "./sceneGraph.js";
import { addChild } from "./sceneGraph.js";
import {
  createDocumentInsertHooks,
  type DocumentInsertHooks,
} from "./hooks.js";
import type { PaletteState } from "./decor.js";
import {
  parseGltfJson,
  type GltfJsonSummary,
} from "./gltfJson.js";

export type { DocumentObjectRef } from "./document.js";

export type ImportHandler = (
  path: string,
  options?: ImportOptions,
) => Promise<DocumentObjectRef | null>;

export interface ImportFormatRow {
  displayName: string;
  /** Lowercase, no dot: gltf | glb | skp */
  extension: string;
  /** null ⇒ convert via ModelConverter then re-import as glTF */
  handler: ImportHandler | null;
}

export interface ImportOptions {
  displayName?: string;
  /** Maps to observed flagA — mark object as imported supplier object */
  markAsImported?: boolean;
  /** Maps to observed flagB — SKP re-import used (true, false) */
  secondaryFlag?: boolean;
  softEdges?: boolean;
  sourceText?: string;
  sourceBytes?: Uint8Array;
  input?: ModelFileInput;
  bufferSources?: StaticBufferSources;
}

export interface ImportResult {
  ok: boolean;
  object?: DocumentObjectRef;
  error?:
    | "empty_path"
    | "unsupported_format"
    | "conversion_failed"
    | "import_failed"
    | "gltf_parse_failed";
  /** Human-readable detail when `error` is set (e.g. parse reason). */
  errorDetail?: string;
  intermediatePath?: string;
  document?: DocumentModel;
  graph?: SceneGraph;
  palette?: PaletteState;
  /** Populated when .gltf JSON was parsed. */
  gltfSummary?: GltfJsonSummary;
}

function formatGltfParseFailure(
  parsed: Extract<ReturnType<typeof parseGltfJson>, { ok: false }>,
): string {
  const base =
    parsed.error === "empty"
      ? "file is empty"
      : parsed.error === "invalid_json"
        ? "invalid JSON"
        : parsed.error === "not_object"
          ? "root is not a JSON object"
          : parsed.error === "not_gltf"
            ? "not a glTF JSON document"
            : parsed.error;
  return parsed.detail ? `${base} (${parsed.detail})` : base;
}

export interface GltfImporter {
  importGltf(
    path: string,
    name?: string | null,
    options?: ImportOptions,
  ): Promise<DocumentObjectRef | null>;
}

export interface Generic3DImporter {
  getSupportedFormatFilter(): string;
  formats(): readonly ImportFormatRow[];
  import(path: string, options?: ImportOptions): Promise<ImportResult>;
}

function extensionOf(path: string): string {
  const i = path.lastIndexOf(".");
  return i >= 0 ? path.slice(i + 1).toLowerCase() : "";
}

function defaultOutGltfPath(skpPath: string): string {
  const base = skpPath.replace(/\.skp$/i, "");
  return `${base}.gltf`;
}

/**
 * Land a glTF/GLB into the active document (ImportGLTF analogy).
 * Real imports attach an asset and mirror the selected scene hierarchy.
 */
export async function landGltf(
  doc: DocumentModel,
  graph: SceneGraph,
  path: string,
  name?: string | null,
  options?: ImportOptions,
  hooks?: DocumentInsertHooks & {
    readonly state: { document: DocumentModel; palette: PaletteState };
  },
  summary?: GltfJsonSummary,
  meshAsset?: StaticAsset,
): Promise<{
  doc: DocumentModel;
  ref: DocumentObjectRef;
  graph: SceneGraph;
  palette: PaletteState;
  gltfSummary?: GltfJsonSummary;
}> {
  const display =
    name?.trim() ||
    options?.displayName ||
    path.split(/[/\\]/).pop() ||
    path;

  const mark = options?.markAsImported ?? false;
  const rootName = summary
    ? `${display} (${summary.counts.meshes} meshes / ${summary.counts.nodes} nodes)`
    : display;

  const working = insertObject(doc, {
    kind: "generic3d",
    name: rootName,
    supplierHint: mark ? "No supplier" : undefined,
    importFlag: mark,
    transform: { x: 0, y: 0, z: 0 },
    meshSource: path,
    materialIds: [],
    paletteIds: [],
    gltfSummary: summary,
    meshAsset,
  });
  const inserted = working.objects[working.objects.length - 1]!;
  const ref: DocumentObjectRef = { id: inserted.id };

  const parentNode = addChild(graph.root, {
    id: inserted.id,
    name: inserted.name,
    kind: "generic3d",
    transform: { ...inserted.transform },
    meshSource: path,
  });

  if (meshAsset) {
    function append(index: number, parent: typeof parentNode) {
      const node = meshAsset!.nodes[index]!;
      const child = addChild(parent, {
        name: node.name,
        kind: "generic3d",
        transform: {
          x: (node.matrix?.[12] ?? 0) * 1000,
          y: (node.matrix?.[13] ?? 0) * 1000,
          z: (node.matrix?.[14] ?? 0) * 1000,
        },
      });
      for (const childIndex of node.children) append(childIndex, child);
    }
    for (const index of meshAsset.roots) append(index, parentNode);
  }

  const bag =
    hooks ??
    createDocumentInsertHooks(working, { colors: [], materials: [] });
  bag.state.document = working;

  bag.insertObjectSupplier(ref);
  bag.restoreSupplierValues(ref);
  bag.pushMaterials(ref);
  bag.pushPalette(ref);

  return {
    doc: bag.state.document,
    ref,
    graph,
    palette: bag.state.palette,
    gltfSummary: summary,
  };
}

function parseImport(path: string, options?: ImportOptions): Result<{
  summary: GltfJsonSummary;
  asset: StaticAsset;
}> {
  const format = extensionOf(path);
  if (!isGltfFormat(format)) return err("Expected a glTF or GLB model.");
  const data = options?.sourceBytes ?? options?.sourceText;
  const input = options?.input ?? (data === undefined ? undefined : { data, files: options?.bufferSources?.files });
  if (!input) return err("Select a model file with its buffer data.");
  try {
    const decoded = readModelFile(format, input);
    const parsed = parseGltfJson(decoded.text);
    if (!parsed.ok) return err(formatGltfParseFailure(parsed));
    return ok({ summary: parsed.summary, asset: decoded.asset });
  } catch (error) {
    return err(error instanceof Error ? error.message : "Invalid glTF geometry.");
  }
}

export function createGltfImporter(
  getDoc: () => DocumentModel,
  getGraph: () => SceneGraph,
  setDoc: (d: DocumentModel) => void,
): GltfImporter {
  return {
    async importGltf(path, name, options) {
      const model = parseImport(path, options);
      if (!model.ok) return null;
      const landed = await landGltf(
        getDoc(), getGraph(), path, name, options, undefined,
        model.value.summary, model.value.asset,
      );
      setDoc(landed.doc);
      return landed.ref;
    },
  };
}

/**
 * Build format table. gltf/glb → ImportGLTF; skp → null (convert first).
 */
export function buildFormatTable(
  gltfHandler: ImportHandler,
): ImportFormatRow[] {
  return [
    { displayName: "glTF", extension: "gltf", handler: gltfHandler },
    { displayName: "Binary glTF", extension: "glb", handler: gltfHandler },
    { displayName: "SketchUp", extension: "skp", handler: null },
  ];
}

export function getSupportedFormatFilter(
  rows: readonly ImportFormatRow[] = buildFormatTable(async () => null),
): string {
  return rows
    .map(
      (row) =>
        `${row.displayName} (*.${row.extension})|*.${row.extension}|`,
    )
    .join("");
}

/** Default static table for dialog filters (handlers filled by importer). */
const FILTER_ROWS: ImportFormatRow[] = [
  { displayName: "glTF", extension: "gltf", handler: null },
  { displayName: "Binary glTF", extension: "glb", handler: null },
  { displayName: "SketchUp", extension: "skp", handler: null },
];

export function formats(): readonly ImportFormatRow[] {
  return FILTER_ROWS;
}

export function createGeneric3DImporter(
  ctx: {
    getDocument: () => DocumentModel;
    setDocument: (d: DocumentModel) => void;
    getGraph: () => SceneGraph;
  },
): Generic3DImporter {
  const direct = createGltfImporter(ctx.getDocument, ctx.getGraph, ctx.setDocument);
  const gltfHandler: ImportHandler = (path, options) =>
    direct.importGltf(path, options?.displayName, options);

  const table = buildFormatTable(gltfHandler);

  return {
    getSupportedFormatFilter: () => getSupportedFormatFilter(table),
    formats: () => table,
    async import(path, options) {
      if (!path.trim()) {
        return { ok: false, error: "empty_path" };
      }
      const ext = extensionOf(path);
      const row = table.find((f) => f.extension === ext);
      if (!row) {
        return { ok: false, error: "unsupported_format" };
      }

      try {
        if (row.handler === null) {
          // SKP: ModelConverter spawner → glTF → ImportGLTF
          // Refs: docs/specs/drawing-import-export.md §D; model-io.md
          const spawner = createModelConverterSpawner();
          let intermediate =
            (await spawner.runToGltf(path, "StudioCAD/import", {
              softEdges: options?.softEdges,
            })) ?? null;
          if (!intermediate) {
            const converted = await convertModel({
              inPath: path,
              outPath: defaultOutGltfPath(path),
              flags: { softEdges: options?.softEdges },
            });
            if (!converted.ok) {
              return { ok: false, error: "conversion_failed" };
            }
            intermediate = converted.value.outputPath;
          }
          const landed = await landGltf(
            ctx.getDocument(),
            ctx.getGraph(),
            intermediate,
            options?.displayName,
            {
              ...options,
              markAsImported: options?.markAsImported ?? true,
              secondaryFlag: options?.secondaryFlag ?? false,
            },
          );
          ctx.setDocument(landed.doc);
          return {
            ok: true,
            object: landed.ref,
            intermediatePath: intermediate,
            document: landed.doc,
            graph: landed.graph,
            palette: landed.palette,
          };
        }

        const model = parseImport(path, options);
        if (!model.ok) {
          return { ok: false, error: "gltf_parse_failed", errorDetail: model.error };
        }
        const landed = await landGltf(
          ctx.getDocument(), ctx.getGraph(), path, options?.displayName,
          options, undefined, model.value.summary, model.value.asset,
        );
        ctx.setDocument(landed.doc);
        return {
          ok: true,
          object: landed.ref,
          document: landed.doc,
          graph: landed.graph,
          palette: landed.palette,
          gltfSummary: landed.gltfSummary,
        };
      } catch {
        return { ok: false, error: "import_failed" };
      }
    },
  };
}

/**
 * Main import entry used by app-shell — resolve ext → handler or convert-then-land.
 */
export async function importGeneric3D(
  doc: DocumentModel,
  graph: SceneGraph,
  path: string,
  options?: ImportOptions,
): Promise<ImportResult> {
  let current = doc;
  const nextGraph = { root: { ...graph.root, children: [...graph.root.children] } };
  const importer = createGeneric3DImporter({
    getDocument: () => current,
    setDocument: (d) => {
      current = d;
    },
    getGraph: () => nextGraph,
  });
  return importer.import(path, options);
}

/** Thin Result-typed wrapper for app-shell call sites. */
export async function import3DIntoDocument(
  doc: DocumentModel,
  graph: SceneGraph,
  path: string,
  options?: ImportOptions,
): Promise<
  Result<{
    document: DocumentModel;
    objectId: string;
    graph: SceneGraph;
    gltfSummary?: GltfJsonSummary;
  }>
> {
  const result = await importGeneric3D(doc, graph, path, options);
  if (!result.ok || !result.document || !result.object) {
    const code = result.error ?? "import_failed";
    const detail = result.errorDetail?.trim();
    return err(detail ? `${code}: ${detail}` : code);
  }
  return ok({
    document: result.document,
    objectId: result.object.id,
    graph: result.graph ?? graph,
    gltfSummary: result.gltfSummary,
  });
}

export function newObjectRef(): DocumentObjectRef {
  return { id: createEntityId() };
}
