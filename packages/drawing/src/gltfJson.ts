/**
 * Minimal glTF 2.0 JSON parser (no npm deps, no Three.js).
 * Counts asset / meshes / nodes / materials — does not decode accessors or buffers.
 * ROADMAP P0.1 — stub→real first step.
 */

/** Structured summary extracted from a .gltf (JSON) document. */
export interface GltfJsonSummary {
  asset: {
    version: string;
    generator?: string;
    copyright?: string;
  };
  counts: {
    scenes: number;
    nodes: number;
    meshes: number;
    materials: number;
    animations: number;
    cameras: number;
    skins: number;
    accessors: number;
    bufferViews: number;
    buffers: number;
    textures: number;
    images: number;
  };
  sceneNames: string[];
  nodeNames: string[];
  meshNames: string[];
  materialNames: string[];
  animationNames: string[];
  cameraNames: string[];
  textureNames: string[];
  imageNames: string[];
  skinNames: string[];
  /** Root `extensionsUsed` string list (empty when absent). */
  extensionsUsed: string[];
  /** Root `extensionsRequired` string list (empty when absent). */
  extensionsRequired: string[];
  /**
   * Root `scene` property — index into `scenes[]` when present and valid.
   * `null` when omitted or not a non-negative integer.
   */
  defaultSceneIndex: number | null;
  /**
   * Top-level roots of the default scene (`scenes[default].nodes`).
   * Empty when no default scene or scene has no `nodes` array.
   */
  defaultSceneTopLevelNodeNames: string[];
  defaultSceneTopLevelNodeCount: number;
  /**
   * Meshes referenced directly on those top-level nodes (`node.mesh`) —
   * not a deep walk of children.
   */
  defaultSceneDirectMeshNames: string[];
  defaultSceneDirectMeshCount: number;
  /** Short one-line for status bars. */
  label: string;
}

export type GltfJsonParseError =
  | "empty"
  | "invalid_json"
  | "not_object"
  | "not_gltf";

export type GltfJsonParseResult =
  | { ok: true; summary: GltfJsonSummary }
  | { ok: false; error: GltfJsonParseError; detail?: string };

const MAX_NAME_LIST = 48;

function asArray(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

function nameOf(entry: unknown, fallback: string): string {
  if (entry && typeof entry === "object" && "name" in entry) {
    const n = (entry as { name?: unknown }).name;
    if (typeof n === "string" && n.trim()) return n.trim();
  }
  return fallback;
}

function collectNames(list: unknown[], prefix: string): string[] {
  return list
    .slice(0, MAX_NAME_LIST)
    .map((entry, i) => nameOf(entry, `${prefix}_${i}`));
}

/** Prefer `name`, else basename of `uri` (data: URIs stay truncated). */
function imageLabel(entry: unknown, fallback: string): string {
  if (entry && typeof entry === "object" && !Array.isArray(entry)) {
    const o = entry as Record<string, unknown>;
    if (typeof o.name === "string" && o.name.trim()) return o.name.trim();
    if (typeof o.uri === "string" && o.uri.trim()) {
      const uri = o.uri.trim();
      if (uri.startsWith("data:")) {
        const semi = uri.indexOf(";");
        const mime = semi > 5 ? uri.slice(5, semi) : "image";
        return `embedded:${mime}`;
      }
      const base = uri.split(/[/\\?#]/).pop() ?? uri;
      return base.slice(0, 64) || fallback;
    }
  }
  return fallback;
}

function collectImageNames(images: unknown[]): string[] {
  return images
    .slice(0, MAX_NAME_LIST)
    .map((entry, i) => imageLabel(entry, `image_${i}`));
}

/** Prefer texture.name; else image label via `source` index. */
function collectTextureNames(
  textures: unknown[],
  images: unknown[],
): string[] {
  return textures.slice(0, MAX_NAME_LIST).map((entry, i) => {
    if (entry && typeof entry === "object" && !Array.isArray(entry)) {
      const o = entry as Record<string, unknown>;
      if (typeof o.name === "string" && o.name.trim()) return o.name.trim();
      if (
        typeof o.source === "number" &&
        Number.isInteger(o.source) &&
        o.source >= 0 &&
        o.source < images.length
      ) {
        return imageLabel(images[o.source], `texture_${i}`);
      }
    }
    return `texture_${i}`;
  });
}

/** Collect unique non-empty strings from a glTF extension name array. */
function collectExtensionNames(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const v of list) {
    if (typeof v !== "string") continue;
    const name = v.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push(name);
    if (out.length >= MAX_NAME_LIST) break;
  }
  return out;
}

function integerIndices(list: unknown[]): number[] {
  const out: number[] = [];
  for (const v of list) {
    if (typeof v === "number" && Number.isInteger(v) && v >= 0) out.push(v);
  }
  return out;
}

/**
 * Resolve top-level node names + direct mesh refs for `scenes[defaultSceneIndex]`.
 */
export function resolveDefaultSceneRoots(
  scenes: unknown[],
  nodes: unknown[],
  meshes: unknown[],
  defaultSceneIndex: number | null,
): {
  topLevelNodeNames: string[];
  topLevelNodeCount: number;
  directMeshNames: string[];
  directMeshCount: number;
} {
  if (
    defaultSceneIndex == null ||
    defaultSceneIndex < 0 ||
    defaultSceneIndex >= scenes.length
  ) {
    return {
      topLevelNodeNames: [],
      topLevelNodeCount: 0,
      directMeshNames: [],
      directMeshCount: 0,
    };
  }

  const sceneEntry = scenes[defaultSceneIndex];
  const rootIdxs =
    sceneEntry && typeof sceneEntry === "object" && !Array.isArray(sceneEntry)
      ? integerIndices(asArray((sceneEntry as { nodes?: unknown }).nodes))
      : [];

  const topLevelNodeCount = rootIdxs.length;
  const topLevelNodeNames = rootIdxs
    .slice(0, MAX_NAME_LIST)
    .map((i) => nameOf(nodes[i], `node_${i}`));

  const meshIdxSet = new Set<number>();
  for (const i of rootIdxs) {
    const node = nodes[i];
    if (node && typeof node === "object" && !Array.isArray(node)) {
      const mesh = (node as { mesh?: unknown }).mesh;
      if (typeof mesh === "number" && Number.isInteger(mesh) && mesh >= 0) {
        meshIdxSet.add(mesh);
      }
    }
  }
  const meshIdxs = [...meshIdxSet].filter((i) => i < meshes.length);
  const directMeshCount = meshIdxs.length;
  const directMeshNames = meshIdxs
    .slice(0, MAX_NAME_LIST)
    .map((i) => nameOf(meshes[i], `mesh_${i}`));

  return {
    topLevelNodeNames,
    topLevelNodeCount,
    directMeshNames,
    directMeshCount,
  };
}

/**
 * Parse glTF JSON text. Accepts File contents or any UTF-8 string.
 * Rejects GLB (binary) — caller should only pass `.gltf` JSON.
 */
export function parseGltfJson(text: string): GltfJsonParseResult {
  const trimmed = text?.trim() ?? "";
  if (!trimmed) {
    return { ok: false, error: "empty" };
  }
  // Quick reject of GLB magic
  if (
    trimmed.charCodeAt(0) === 0x67 /* g */ &&
    trimmed.length >= 4 &&
    trimmed.slice(0, 4) === "glTF"
  ) {
    return {
      ok: false,
      error: "not_gltf",
      detail: "Binary GLB detected; JSON .gltf only",
    };
  }

  let raw: unknown;
  try {
    raw = JSON.parse(trimmed);
  } catch (e) {
    return {
      ok: false,
      error: "invalid_json",
      detail: e instanceof Error ? e.message : "parse error",
    };
  }

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "not_object" };
  }

  const root = raw as Record<string, unknown>;
  const assetRaw = root.asset;
  if (!assetRaw || typeof assetRaw !== "object" || Array.isArray(assetRaw)) {
    return {
      ok: false,
      error: "not_gltf",
      detail: "missing asset object",
    };
  }

  const assetObj = assetRaw as Record<string, unknown>;
  const version =
    typeof assetObj.version === "string" && assetObj.version.trim()
      ? assetObj.version.trim()
      : "";
  if (!version) {
    return {
      ok: false,
      error: "not_gltf",
      detail: "asset.version required",
    };
  }

  const scenes = asArray(root.scenes);
  const nodes = asArray(root.nodes);
  const meshes = asArray(root.meshes);
  const materials = asArray(root.materials);
  const animations = asArray(root.animations);
  const cameras = asArray(root.cameras);
  const skins = asArray(root.skins);
  const accessors = asArray(root.accessors);
  const bufferViews = asArray(root.bufferViews);
  const buffers = asArray(root.buffers);
  const textures = asArray(root.textures);
  const images = asArray(root.images);

  const sceneNames = collectNames(scenes, "scene");
  const nodeNames = collectNames(nodes, "node");
  const meshNames = collectNames(meshes, "mesh");
  const materialNames = collectNames(materials, "material");
  const animationNames = collectNames(animations, "animation");
  const cameraNames = collectNames(cameras, "camera");
  const skinNames = collectNames(skins, "skin");
  const imageNames = collectImageNames(images);
  const textureNames = collectTextureNames(textures, images);
  const extensionsUsed = collectExtensionNames(root.extensionsUsed);
  const extensionsRequired = collectExtensionNames(root.extensionsRequired);

  let defaultSceneIndex: number | null = null;
  if (
    typeof root.scene === "number" &&
    Number.isInteger(root.scene) &&
    root.scene >= 0
  ) {
    defaultSceneIndex = root.scene;
  }

  const defaultRoots = resolveDefaultSceneRoots(
    scenes,
    nodes,
    meshes,
    defaultSceneIndex,
  );

  const generator =
    typeof assetObj.generator === "string" ? assetObj.generator : undefined;
  const copyright =
    typeof assetObj.copyright === "string" ? assetObj.copyright : undefined;

  const summary: GltfJsonSummary = {
    asset: { version, generator, copyright },
    counts: {
      scenes: scenes.length,
      nodes: nodes.length,
      meshes: meshes.length,
      materials: materials.length,
      animations: animations.length,
      cameras: cameras.length,
      skins: skins.length,
      accessors: accessors.length,
      bufferViews: bufferViews.length,
      buffers: buffers.length,
      textures: textures.length,
      images: images.length,
    },
    sceneNames,
    nodeNames,
    meshNames,
    materialNames,
    animationNames,
    cameraNames,
    textureNames,
    imageNames,
    skinNames,
    extensionsUsed,
    extensionsRequired,
    defaultSceneIndex,
    defaultSceneTopLevelNodeNames: defaultRoots.topLevelNodeNames,
    defaultSceneTopLevelNodeCount: defaultRoots.topLevelNodeCount,
    defaultSceneDirectMeshNames: defaultRoots.directMeshNames,
    defaultSceneDirectMeshCount: defaultRoots.directMeshCount,
    label: "",
  };
  summary.label = formatGltfSummaryLabel(summary);
  return { ok: true, summary };
}

/** Dedicated asset.version / generator / copyright line for readouts. */
export function formatGltfAssetMeta(s: GltfJsonSummary): string {
  const parts = [`version ${s.asset.version}`];
  if (s.asset.generator) parts.push(`generator ${s.asset.generator}`);
  if (s.asset.copyright) parts.push(`copyright ${s.asset.copyright}`);
  return parts.join(" · ");
}

export function formatGltfSummaryLabel(s: GltfJsonSummary): string {
  const gen = s.asset.generator ? ` · ${s.asset.generator}` : "";
  const copy = s.asset.copyright ? ` · © ${s.asset.copyright}` : "";
  const sceneBit =
    s.defaultSceneIndex != null
      ? ` · scenes ${s.counts.scenes} (default ${s.defaultSceneIndex})`
      : ` · scenes ${s.counts.scenes}`;
  const rootBit =
    s.defaultSceneIndex != null
      ? ` · default roots ${s.defaultSceneTopLevelNodeCount} · root meshes ${s.defaultSceneDirectMeshCount}`
      : "";
  const animBit =
    s.counts.animations > 0 ? ` · animations ${s.counts.animations}` : "";
  const camBit =
    s.counts.cameras > 0 ? ` · cameras ${s.counts.cameras}` : "";
  const texBit =
    s.counts.textures > 0 || s.counts.images > 0
      ? ` · textures ${s.counts.textures} · images ${s.counts.images}`
      : "";
  const skinBit = s.counts.skins > 0 ? ` · skins ${s.counts.skins}` : "";
  const extUsed = s.extensionsUsed ?? [];
  const extReq = s.extensionsRequired ?? [];
  const extBit =
    extUsed.length > 0 || extReq.length > 0
      ? ` · extUsed ${extUsed.length} · extReq ${extReq.length}`
      : "";
  return `glTF ${s.asset.version}${gen}${copy}${sceneBit} · meshes ${s.counts.meshes} · nodes ${s.counts.nodes}${rootBit} · materials ${s.counts.materials}${animBit}${camBit}${texBit}${skinBit}${extBit}`;
}

/** Convenience: summary or null. */
export function tryParseGltfJson(text: string): GltfJsonSummary | null {
  const r = parseGltfJson(text);
  return r.ok ? r.summary : null;
}

function asStringList(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is string => typeof x === "string")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_NAME_LIST);
}

function asCount(v: unknown, fallback = 0): number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0
    ? Math.floor(v)
    : fallback;
}

/**
 * Coerce a stored / attached summary object into a full GltfJsonSummary
 * for readout without re-parsing a file. Returns null if unusable.
 */
export function coerceGltfJsonSummary(raw: unknown): GltfJsonSummary | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const assetRaw =
    o.asset && typeof o.asset === "object" && !Array.isArray(o.asset)
      ? (o.asset as Record<string, unknown>)
      : null;
  const version =
    typeof assetRaw?.version === "string" && assetRaw.version.trim()
      ? assetRaw.version.trim()
      : typeof o.version === "string" && o.version.trim()
        ? o.version.trim()
        : "2.0";

  const countsRaw =
    o.counts && typeof o.counts === "object" && !Array.isArray(o.counts)
      ? (o.counts as Record<string, unknown>)
      : {};

  const meshNames = asStringList(o.meshNames);
  const nodeNames = asStringList(o.nodeNames);
  const sceneNames = asStringList(o.sceneNames);
  const materialNames = asStringList(o.materialNames);
  const animationNames = asStringList(o.animationNames);
  const cameraNames = asStringList(o.cameraNames);
  const textureNames = asStringList(o.textureNames);
  const imageNames = asStringList(o.imageNames);
  const skinNames = asStringList(o.skinNames);
  const extensionsUsed = asStringList(o.extensionsUsed);
  const extensionsRequired = asStringList(o.extensionsRequired);

  let defaultSceneIndex: number | null = null;
  if (
    typeof o.defaultSceneIndex === "number" &&
    Number.isInteger(o.defaultSceneIndex) &&
    o.defaultSceneIndex >= 0
  ) {
    defaultSceneIndex = o.defaultSceneIndex;
  }

  const summary: GltfJsonSummary = {
    asset: {
      version,
      generator:
        typeof assetRaw?.generator === "string"
          ? assetRaw.generator
          : undefined,
      copyright:
        typeof assetRaw?.copyright === "string"
          ? assetRaw.copyright
          : undefined,
    },
    counts: {
      scenes: asCount(countsRaw.scenes, sceneNames.length),
      nodes: asCount(countsRaw.nodes, nodeNames.length),
      meshes: asCount(countsRaw.meshes, meshNames.length),
      materials: asCount(countsRaw.materials, materialNames.length),
      animations: asCount(countsRaw.animations, animationNames.length),
      cameras: asCount(countsRaw.cameras, cameraNames.length),
      skins: asCount(countsRaw.skins, skinNames.length),
      accessors: asCount(countsRaw.accessors),
      bufferViews: asCount(countsRaw.bufferViews),
      buffers: asCount(countsRaw.buffers),
      textures: asCount(countsRaw.textures, textureNames.length),
      images: asCount(countsRaw.images, imageNames.length),
    },
    sceneNames,
    nodeNames,
    meshNames,
    materialNames,
    animationNames,
    cameraNames,
    textureNames,
    imageNames,
    skinNames,
    extensionsUsed,
    extensionsRequired,
    defaultSceneIndex,
    defaultSceneTopLevelNodeNames: asStringList(
      o.defaultSceneTopLevelNodeNames,
    ),
    defaultSceneTopLevelNodeCount: asCount(
      o.defaultSceneTopLevelNodeCount,
      asStringList(o.defaultSceneTopLevelNodeNames).length,
    ),
    defaultSceneDirectMeshNames: asStringList(o.defaultSceneDirectMeshNames),
    defaultSceneDirectMeshCount: asCount(
      o.defaultSceneDirectMeshCount,
      asStringList(o.defaultSceneDirectMeshNames).length,
    ),
    label: typeof o.label === "string" ? o.label : "",
  };
  if (!summary.label) summary.label = formatGltfSummaryLabel(summary);
  return summary;
}
