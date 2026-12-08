import type { Result } from "@studiocad/shared";
import type { DocumentModel } from "./document.js";
import { createSceneGraph } from "./sceneGraph.js";
import {
  import3DIntoDocument,
  type ImportOptions,
} from "./generic3d.js";

/**
 * Orchestrates foreign 3D → glTF → document insert.
 * SKP uses converter/spawner then ImportGLTF; glTF/GLB import directly.
 */
export interface Import3DOptions extends ImportOptions {
  path: string;
  displayName?: string;
  softEdges?: boolean;
}

export async function import3DFile(
  doc: DocumentModel,
  options: Import3DOptions,
): Promise<Result<DocumentModel>> {
  const graph = createSceneGraph(doc.title);
  const opts: ImportOptions = { ...options, markAsImported: options.markAsImported ?? true };
  const result = await import3DIntoDocument(doc, graph, options.path, opts);
  if (!result.ok) return result;
  return { ok: true, value: result.value.document };
}
