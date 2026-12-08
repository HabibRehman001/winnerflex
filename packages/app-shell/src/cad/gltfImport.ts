/**
 * CadShell glTF / GLB import helpers.
 * Ports the Codex live-format filter (.gltf/.glb + optional companions) and
 * materializes bounds for plan footprints via Three.js GLTFLoader.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

/** Soft size guard — mirrors Codex model-io MAX_GLTF_BYTES. */
export const MAX_GLTF_BYTES = 32 * 1024 * 1024;

export type GltfFormat = "gltf" | "glb";

export interface GltfProbeResult {
  /** Object URL for the primary model file (caller owns revoke). */
  url: string;
  /** Companion object URLs keyed by file name (caller owns revoke). */
  companionUrlsByName: Record<string, string>;
  sourceFileName: string;
  format: GltfFormat;
  /** Axis-aligned size in millimetres (Three metres → mm). */
  widthMm: number;
  depthMm: number;
  heightMm: number;
  /** Local min corner of the loaded scene AABB (metres). */
  originOffset: { x: number; y: number; z: number };
}

export function extensionOfFileName(name: string): string {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i + 1).toLowerCase() : "";
}

export function isGltfFormat(ext: string): ext is GltfFormat {
  const lower = ext.replace(/^\./, "").toLowerCase();
  return lower === "gltf" || lower === "glb";
}

export function gltfAcceptAttr(): string {
  return ".gltf,.glb";
}

function baseName(path: string): string {
  return path.split(/[/\\]/).pop() ?? path;
}

/**
 * Load one .gltf/.glb (plus optional companion buffers for external .gltf URIs).
 * Returns a blob URL and AABB-derived footprint sizes in mm.
 */
export async function probeGltfFiles(
  files: readonly File[],
): Promise<GltfProbeResult> {
  const models = files.filter((f) => isGltfFormat(extensionOfFileName(f.name)));
  if (models.length !== 1) {
    throw new Error(
      "Select one .gltf or .glb model (and any companion buffer files).",
    );
  }
  const file = models[0]!;
  const companions = files.filter((f) => f !== file);
  const totalBytes = files.reduce((n, f) => n + f.size, 0);
  if (totalBytes > MAX_GLTF_BYTES) {
    throw new Error("Selected model and buffers exceed the 32 MiB import limit.");
  }
  if (new Set(companions.map((c) => c.name)).size !== companions.length) {
    throw new Error("Companion file names must be unique.");
  }

  const url = URL.createObjectURL(file);
  const companionUrlsByName: Record<string, string> = {};
  const urlByName = new Map<string, string>();
  urlByName.set(file.name, url);
  for (const part of companions) {
    const partUrl = URL.createObjectURL(part);
    companionUrlsByName[part.name] = partUrl;
    urlByName.set(part.name, partUrl);
  }

  const manager = new THREE.LoadingManager();
  manager.setURLModifier((requestUrl) => {
    const name = baseName(requestUrl.split("?")[0] ?? requestUrl);
    return urlByName.get(name) ?? requestUrl;
  });

  const loader = new GLTFLoader(manager);
  try {
    const gltf = await loader.loadAsync(url);
    const box = new THREE.Box3().setFromObject(gltf.scene);
    if (box.isEmpty()) {
      throw new Error("Model has no visible geometry.");
    }
    const size = box.getSize(new THREE.Vector3());
    const min = box.min;
    // Floor very small / flat assets so plan hit-tests still work.
    const widthMm = Math.max(50, size.x * 1000);
    const depthMm = Math.max(50, size.z * 1000);
    const heightMm = Math.max(20, size.y * 1000);
    return {
      url,
      companionUrlsByName,
      sourceFileName: file.name,
      format: extensionOfFileName(file.name) as GltfFormat,
      widthMm,
      depthMm,
      heightMm,
      originOffset: { x: min.x, y: min.y, z: min.z },
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    for (const u of Object.values(companionUrlsByName)) URL.revokeObjectURL(u);
    const message =
      err instanceof Error ? err.message : "Could not read the model.";
    throw new Error(message);
  }
}
