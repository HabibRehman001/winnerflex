import { parseCatalogJson, type CatalogJsonArticle } from "@studiocad/catalog";
import {
  captureDecor, coerceGltfJsonSummary, restoreDecor,
  type Decor3D, type DocumentModel, type SceneGraph, type SceneObject,
} from "@studiocad/drawing";
import { assertStaticAsset } from "@studiocad/model-io";
import { captureOffer, restoreOffer, type Offer } from "@studiocad/pricing";
import type { ProjectWorkspace } from "@studiocad/project";

export const MAX_PROJECT_BYTES = 128 * 1024 * 1024;
const KINDS = new Set(["room", "wall", "cabinet", "worktop", "sink", "generic3d", "other"]);

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`Invalid saved ${label}.`);
  return value as Record<string, unknown>;
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function vector(value: unknown): boolean {
  const v = record(value, "placement");
  return finite(v.x) && finite(v.y) && finite(v.z) && (v.rotYDeg === undefined || finite(v.rotYDeg));
}

function strings(value: unknown): boolean {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}

function drawingObject(value: unknown, ids: Set<string>): SceneObject {
  const entry = record(value, "drawing object");
  if (typeof entry.id !== "string" || !entry.id || ids.has(entry.id)
    || typeof entry.name !== "string" || typeof entry.kind !== "string" || !KINDS.has(entry.kind)
    || !vector(entry.transform)
    || (entry.roomId != null && typeof entry.roomId !== "string")
    || (entry.meshSource !== undefined && typeof entry.meshSource !== "string")
    || (entry.supplierHint !== undefined && typeof entry.supplierHint !== "string")
    || (entry.decorId !== undefined && !Number.isSafeInteger(entry.decorId))
    || (entry.materialIds !== undefined && !strings(entry.materialIds))
    || (entry.paletteIds !== undefined && !strings(entry.paletteIds))) {
    throw new Error("Invalid saved drawing object.");
  }
  ids.add(entry.id);
  if (entry.dimensions !== undefined) {
    const dimensions = record(entry.dimensions, "dimensions");
    for (const key of ["widthMm", "depthMm", "heightMm"]) {
      const value = dimensions[key];
      if (!finite(value) || value <= 0) throw new Error("Invalid saved drawing dimensions.");
    }
  }
  if (entry.worktop !== undefined) {
    const worktop = record(entry.worktop, "worktop");
    if (!finite(worktop.thicknessMm) || worktop.thicknessMm <= 0
      || !Array.isArray(worktop.outlineMm) || worktop.outlineMm.length < 3) {
      throw new Error("Invalid saved worktop dimensions.");
    }
    for (const point of worktop.outlineMm) {
      const xy = record(point, "worktop point");
      if (!finite(xy.x) || !finite(xy.y)) throw new Error("Invalid saved worktop point.");
    }
  }
  if (entry.meshAsset !== undefined) assertStaticAsset(entry.meshAsset);
  if (entry.article !== undefined) {
    const article = record(entry.article, "article");
    if (typeof article.id !== "string" || !parseCatalogJson({ articles: [article] }).ok) {
      throw new Error("Invalid saved article reference.");
    }
  }
  const summary = coerceGltfJsonSummary(entry.gltfSummary);
  if (entry.gltfSummary !== undefined && !summary) throw new Error("Invalid saved glTF metadata.");
  return { ...(entry as unknown as SceneObject), gltfSummary: summary ?? undefined };
}

function validateScene(value: unknown) {
  const root = record(value, "scene").root;
  const stack = [{ node: root, depth: 0 }];
  const ids = new Set<string>();
  while (stack.length) {
    const { node, depth } = stack.pop()!;
    const entry = record(node, "scene node");
    if (depth > 132 || ids.size >= 100_000 || typeof entry.id !== "string" || !entry.id || ids.has(entry.id)
      || typeof entry.name !== "string" || typeof entry.kind !== "string" || !KINDS.has(entry.kind)
      || !vector(entry.transform) || !Array.isArray(entry.children)
      || (entry.meshSource !== undefined && typeof entry.meshSource !== "string")) {
      throw new Error("Invalid saved scene hierarchy.");
    }
    ids.add(entry.id);
    for (const child of entry.children) stack.push({ node: child, depth: depth + 1 });
  }
}

export function captureWorkspace(
  alternativeId: string, document: DocumentModel, scene: SceneGraph, decors: Decor3D[],
  offer: Offer, supplierKey: number, articles: CatalogJsonArticle[],
): ProjectWorkspace {
  return {
    alternativeId, document, scene,
    decors: decors.map(captureDecor), offer: captureOffer(offer),
    catalog: { supplierKey, articles },
  };
}

export function restoreWorkspace(workspace: ProjectWorkspace) {
  const drawing = record(workspace.document, "drawing");
  if (typeof drawing.id !== "string" || typeof drawing.title !== "string"
    || !Array.isArray(drawing.objects) || !strings(drawing.usedColors)
    || (drawing.frontDecorId !== undefined && !Number.isSafeInteger(drawing.frontDecorId))) {
    throw new Error("Invalid saved drawing document.");
  }
  const objectIds = new Set<string>();
  const document = {
    ...(drawing as unknown as DocumentModel),
    objects: drawing.objects.map((object) => drawingObject(object, objectIds)),
  };
  validateScene(workspace.scene);
  const decors = workspace.decors.map(restoreDecor);
  if (new Set(decors.map((decor) => decor.id)).size !== decors.length) throw new Error("Saved décor IDs must be distinct.");
  const offer = restoreOffer(workspace.offer);
  const rawArticles = workspace.catalog.articles;
  const parsed = rawArticles.length ? parseCatalogJson({ articles: rawArticles }) : null;
  if (parsed && !parsed.ok) throw new Error(`Invalid saved catalog references. ${parsed.error}`);
  return {
    document,
    scene: workspace.scene as SceneGraph,
    decors,
    offer,
    articles: parsed?.value.articles ?? [],
  };
}

export function downloadLocalFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  try {
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
