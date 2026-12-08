/**
 * Extension-dispatched codec registry (GAPI-like hub).
 * Format selected by file extension — not a numeric enum.
 * Ref: BINARY_RE_GAPI_SKP.md; docs/specs/model-io.md
 */

import type {
  CodecRegistry,
  KnownExtension,
  ModelHandle,
  ModelIoOptions,
  ModelReader,
  ModelWriter,
} from "./types.js";
import {
  KNOWN_EXTENSIONS,
  SOFT_EDGES_BIT,
  STUB_CODEC_EXTENSIONS,
} from "./types.js";

import { isGltfFormat } from "./gltfCodec.js";

export type CodecRole = "reader" | "writer";

/** Descriptor retained for UI / diagnostics (scaffold compat). */
export interface CodecDescriptor {
  extension: string;
  role: CodecRole;
  label: string;
  /** Stub registered and callable (may still be opaque mesh). */
  implemented: boolean;
  mode?: "real" | "stub";
}

export interface GapiCodecRegistry {
  register(codec: CodecDescriptor): void;
  getReader(extension: string): CodecDescriptor | undefined;
  getWriter(extension: string): CodecDescriptor | undefined;
  list(role?: CodecRole): CodecDescriptor[];
}

function normalizeExt(extension: string): string {
  return extension.replace(/^\./, "").toLowerCase();
}

export function extensionOf(path: string): string {
  const base = path.split(/[/\\]/).pop() ?? path;
  const i = base.lastIndexOf(".");
  return i >= 0 ? base.slice(i + 1).toLowerCase() : "";
}

const LABELS: Partial<Record<string, string>> = {
  skp: "SketchUp",
  gltf: "glTF",
  glb: "Binary glTF",
  dwg: "DWG",
  dxf: "DXF",
  obj: "OBJ",
  fbx: "FBX",
  stl: "STL",
  dae: "Collada",
  "3ds": "3DS",
  wrl: "VRML",
  json: "JSON",
  gapi: "GAPI",
  axs: "AXS",
  vprt: "VPRT",
};

/**
 * MVP stub codec — accepts path with matching ext.
 * Soft-edges bit is recorded for SketchUp-like reads (no mesh decode yet).
 */
function createStubReader(extensions: string[]): ModelReader {
  return {
    extensions,
    read(_model: ModelHandle, path: string, options?: ModelIoOptions) {
      const ext = extensionOf(path);
      if (!ext || !extensions.map(normalizeExt).includes(ext)) return false;
      void options?.flags;
      return true;
    },
  };
}

function createStubWriter(extensions: string[]): ModelWriter {
  return {
    extensions,
    write(_model: ModelHandle, path: string, options?: ModelIoOptions) {
      const ext = extensionOf(path);
      if (!ext || !extensions.map(normalizeExt).includes(ext)) return false;
      void options?.flags;
      return true;
    },
  };
}

/**
 * Operational stub set: requested MVP (skp/gltf/glb/obj/fbx/dwg)
 * plus remaining GAPI-catalog extensions as stubs.
 */
const STUB_READERS = [
  ...STUB_CODEC_EXTENSIONS,
  "dxf",
  "stl",
  "dae",
  "3ds",
  "json",
  "wrl",
  "gapi",
  "axs",
  "vprt",
] as const;

const STUB_WRITERS = [
  ...STUB_CODEC_EXTENSIONS,
  "dxf",
  "stl",
  "dae",
  "json",
  "wrl",
  "axs",
] as const;

function buildDefaultDescriptorSeed(): CodecDescriptor[] {
  const rows: CodecDescriptor[] = [];
  for (const ext of STUB_READERS) {
    rows.push({
      extension: ext,
      role: "reader",
      label: LABELS[ext] ?? ext.toUpperCase(),
      implemented: true,
      mode: isGltfFormat(ext) ? "real" : "stub",
    });
  }
  for (const ext of STUB_WRITERS) {
    rows.push({
      extension: ext,
      role: "writer",
      label: LABELS[ext] ?? ext.toUpperCase(),
      implemented: true,
      mode: isGltfFormat(ext) ? "real" : "stub",
    });
  }
  return rows;
}

const DEFAULT_DESCRIPTOR_SEED: CodecDescriptor[] = buildDefaultDescriptorSeed();

export function createGapiCodecRegistry(
  seed: CodecDescriptor[] = DEFAULT_DESCRIPTOR_SEED,
): GapiCodecRegistry {
  const readers = new Map<string, CodecDescriptor>();
  const writers = new Map<string, CodecDescriptor>();

  const register = (codec: CodecDescriptor) => {
    const ext = normalizeExt(codec.extension);
    const row = { ...codec, extension: ext };
    if (row.role === "reader") readers.set(ext, row);
    else writers.set(ext, row);
  };

  for (const c of seed) register(c);

  return {
    register,
    getReader(extension) {
      return readers.get(normalizeExt(extension));
    },
    getWriter(extension) {
      return writers.get(normalizeExt(extension));
    },
    list(role) {
      const all = [...readers.values(), ...writers.values()];
      return role ? all.filter((c) => c.role === role) : all;
    },
  };
}

/** Spec CodecRegistry with pluggable ModelReader / ModelWriter. */
export function createCodecRegistry(): CodecRegistry {
  const readers = new Map<string, ModelReader>();
  const writers = new Map<string, ModelWriter>();
  let alive = false;

  const registerReader = (ext: string, reader: ModelReader) => {
    readers.set(normalizeExt(ext), reader);
  };
  const registerWriter = (ext: string, writer: ModelWriter) => {
    writers.set(normalizeExt(ext), writer);
  };

  return {
    registerReader,
    registerWriter,
    findReader(path) {
      if (!alive) return null;
      const ext = extensionOf(path);
      if (!ext) return null;
      return readers.get(ext) ?? null;
    },
    findWriter(path) {
      if (!alive) return null;
      const ext = extensionOf(path);
      if (!ext) return null;
      return writers.get(ext) ?? null;
    },
    initialize() {
      readers.clear();
      writers.clear();
      for (const ext of STUB_READERS) {
        registerReader(ext, createStubReader([ext]));
      }
      for (const ext of STUB_WRITERS) {
        registerWriter(ext, createStubWriter([ext]));
      }
      alive = true;
    },
    terminate() {
      readers.clear();
      writers.clear();
      alive = false;
    },
    listExtensions() {
      return {
        readers: [...readers.keys()].sort(),
        writers: [...writers.keys()].sort(),
      };
    },
  };
}

/** Process-wide descriptor registry (scaffold / UI). */
export const defaultCodecRegistry = createGapiCodecRegistry();

/** Process-wide operational codec registry. */
export const defaultOperationalRegistry = createCodecRegistry();
defaultOperationalRegistry.initialize();

export function knownExtensionLabel(ext: string): string {
  const n = normalizeExt(ext);
  return LABELS[n] ?? n.toUpperCase();
}

/** True when options.flags has soft-edges bit 8 (0x100). */
export function optionsHaveSoftEdges(options?: ModelIoOptions): boolean {
  return ((options?.flags ?? 0) & SOFT_EDGES_BIT) !== 0;
}

export function knownExtensionsList(): readonly KnownExtension[] {
  return KNOWN_EXTENSIONS;
}
