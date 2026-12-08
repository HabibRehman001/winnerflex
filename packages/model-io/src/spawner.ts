/**
 * Drawing-side ModelConverter spawn helpers — docs/specs/model-io.md
 * Ref: BINARY_RE_MODELCONVERTER.md §7 (behavioural only)
 */

import type { Result } from "@studiocad/shared";
import { err, ok } from "@studiocad/shared";
import {
  convertModel,
  parseFlagsString,
  type ConvertFlags,
} from "./converter.js";
import { hasSoftEdges } from "./types.js";

export interface ModelConverterArgs {
  inPath: string;
  outPath: string;
  flags?: string;
}

export interface ModelConverterResult {
  ok: boolean;
  exitCode: number;
  error?: "read_failed" | "write_failed" | "usage" | "conversion_failed";
  outputPath?: string;
  optionsBitmask?: number;
  softEdges?: boolean;
  message?: string;
}

export interface ModelConverterCli {
  convert(args: ModelConverterArgs): Promise<ModelConverterResult>;
}

export interface ModelConverterSpawner {
  quotePathIfNeeded(path: string): string;
  buildCmdLine(exeRelPath: string, inPath: string, outPath: string, flags?: ConvertFlags): string;
  buildImportOutPath(importRoot: string, sourcePath: string): string;
  runToGltf(
    sourcePath: string,
    importRoot?: string,
    flags?: ConvertFlags,
  ): Promise<string | null>;
}

/** Optional IGX stub — NOT used for SKP. */
export interface IgxSessionStub {
  createNewSession(): Promise<void>;
  read(): Promise<void>;
  write(): Promise<void>;
  updateCsoCatalogs(): Promise<void>;
  setNativeFileBlob(bytes: Uint8Array): void;
}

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

export function createModelConverterCli(): ModelConverterCli {
  return {
    async convert(args) {
      if (!args.inPath || !args.outPath) {
        return { ok: false, exitCode: 1, error: "usage" };
      }
      const optionsBitmask = parseFlagsString(args.flags);
      const softEdges = hasSoftEdges(optionsBitmask);
      const result = await convertModel({
        inPath: args.inPath,
        outPath: args.outPath,
        flags: { softEdges },
      });
      if (!result.ok) {
        return {
          ok: false,
          exitCode: 2,
          error: "read_failed",
          optionsBitmask,
          softEdges,
        };
      }
      return {
        ok: true,
        exitCode: 0,
        outputPath: result.value.outputPath,
        optionsBitmask: result.value.optionsBitmask,
        softEdges: result.value.softEdges,
        message: result.value.message,
      };
    },
  };
}

export function quotePathIfNeeded(path: string): string {
  return path.includes(" ") ? `"${path}"` : path;
}

export function buildModelConverterCmdLine(
  exeRelPath: string,
  inPath: string,
  outPath: string,
  flags?: ConvertFlags,
): string {
  const q = quotePathIfNeeded;
  return `${q(exeRelPath)} /in:${q(inPath)} /out:${q(outPath)}${flags?.softEdges ? " /flags:S" : ""}`;
}

export function buildImportOutPath(
  importRoot: string,
  sourcePath: string,
): string {
  const base =
    sourcePath.split(/[/\\]/).pop()?.replace(/\.[^.]+$/, "") ?? "model";
  const root = importRoot.replace(/[/\\]+$/, "");
  return `${root}/${base}.gltf`;
}

export function createModelConverterSpawner(): ModelConverterSpawner {
  return {
    quotePathIfNeeded,
    buildCmdLine: buildModelConverterCmdLine,
    buildImportOutPath,
    async runToGltf(sourcePath, importRoot = "StudioCAD/import", flags) {
      const out = buildImportOutPath(importRoot, sourcePath);
      const converted = await convertModel({
        inPath: sourcePath,
        outPath: out,
        flags,
      });
      return converted.ok ? converted.value.outputPath : null;
    },
  };
}

export function createIgxSessionStub(): IgxSessionStub {
  let blob: Uint8Array | undefined;
  return {
    async createNewSession() {},
    async read() {},
    async write() {},
    async updateCsoCatalogs() {},
    setNativeFileBlob(bytes) {
      blob = bytes;
      void blob;
    },
  };
}

/** Result-typed wrapper for drawing orchestration. */
export async function convertToGltf(
  sourcePath: string,
  importRoot?: string,
  softEdges?: boolean,
): Promise<Result<string>> {
  const spawner = createModelConverterSpawner();
  const out = await spawner.runToGltf(sourcePath, importRoot, {
    softEdges,
  });
  return out ? ok(out) : err("conversion_failed");
}
