/**
 * ModelConverter façade — CLI /in: /out: [/flags:S] + in-process pipeline.
 * Refs: BINARY_RE_MODELCONVERTER.md, docs/specs/model-io.md
 */

import type { Result } from "@studiocad/shared";
import { err, ok } from "@studiocad/shared";
import {
  defaultCodecRegistry,
  extensionOf,
  type GapiCodecRegistry,
} from "./codecRegistry.js";
import { createModelApi, type ModelApiHost } from "./modelApi.js";
import type {
  ModelConverterArgs,
  ModelConverterCli,
  ModelConverterResult,
} from "./types.js";
import { hasSoftEdges, SOFT_EDGES_BIT } from "./types.js";
import { readModelFile, writeModelFile, isGltfFormat, type ModelFileInput, type ModelFileOutput } from "./gltfCodec.js";

export interface ConvertFlags {
  /** Soft edges when reading SketchUp-like models (/flags:S → bit 8 / 0x100). */
  softEdges?: boolean;
}

/** Preferred request shape (matches observed /in /out naming). */
export interface ModelConverterRequest {
  inPath: string;
  outPath: string;
  flags?: ConvertFlags;
  input?: ModelFileInput;
}

/** Alias kept for early scaffold call sites. */
export type ConvertRequest = {
  inputPath: string;
  outputPath: string;
  flags?: ConvertFlags;
  input?: ModelFileInput;
};

/** UX / log strings from ModelConverter.exe behaviour. */
export const CONVERT_MESSAGES = {
  converting: "Converting model",
  readFailed: "Error: Failed to read input file!",
  writeFailed: "Error: Failed to write output file!",
  success: "Model conversion completed successfully",
  failed: "Model conversion failed",
} as const;

export type ConvertSuccessMessage = typeof CONVERT_MESSAGES.success;

/**
 * Successful in-process convert payload.
 * Drawing Generic3D relies on `outputPath` (and Result.ok).
 */
interface ConversionMetadata {
  inputPath: string;
  outputPath: string;
  inputExtension: string;
  outputExtension: string;
  /** Options dword passed to both read and write. */
  optionsBitmask: number;
  /** Convenience: `(optionsBitmask & SOFT_EDGES_BIT) !== 0`. */
  softEdges: boolean;
  message: ConvertSuccessMessage;
}

export type ConvertResult = ConversionMetadata & (
  | { stub: true }
  | { stub: false; output: ModelFileOutput }
);

/** Map ConvertFlags.softEdges → options bitmask bit 8. */
export function softEdgesToBitmask(flags?: ConvertFlags): number {
  return flags?.softEdges ? SOFT_EDGES_BIT : 0;
}

/** Parse `/flags:` string — 'S'/'s' sets soft-edges bit 8 (0x100). */
export function parseFlagsString(flags?: string): number {
  if (!flags) return 0;
  let options = 0;
  for (const ch of flags) {
    if (ch.toLowerCase() === "s") options |= SOFT_EDGES_BIT;
  }
  return options;
}

function runConvertPipeline(
  api: ModelApiHost,
  inPath: string,
  outPath: string,
  optionsBitmask: number,
): ModelConverterResult {
  if (!inPath || !outPath) {
    return {
      ok: false,
      exitCode: 1,
      error: "usage",
      optionsBitmask,
      softEdges: hasSoftEdges(optionsBitmask),
      message: CONVERT_MESSAGES.failed,
    };
  }

  api.init();
  const model = api.modelCreate();
  const options = { flags: optionsBitmask };

  try {
    if (!api.modelRead(model, inPath, options)) {
      return {
        ok: false,
        exitCode: 2,
        error: "read_failed",
        optionsBitmask,
        softEdges: hasSoftEdges(optionsBitmask),
        message: CONVERT_MESSAGES.readFailed,
      };
    }
    if (!api.modelWrite(model, outPath, options)) {
      return {
        ok: false,
        exitCode: 1,
        error: "write_failed",
        optionsBitmask,
        softEdges: hasSoftEdges(optionsBitmask),
        message: CONVERT_MESSAGES.writeFailed,
      };
    }
    return {
      ok: true,
      exitCode: 0,
      optionsBitmask,
      softEdges: hasSoftEdges(optionsBitmask),
      outputPath: outPath,
      message: CONVERT_MESSAGES.success,
    };
  } finally {
    api.modelFree(model);
    api.free();
  }
}

export function createInProcessModelConverterCli(
  apiFactory: () => ModelApiHost = () => createModelApi(defaultCodecRegistry),
): ModelConverterCli {
  return {
    async convert(args: ModelConverterArgs) {
      const optionsBitmask = parseFlagsString(args.flags);
      return runConvertPipeline(
        apiFactory(),
        args.inPath,
        args.outPath,
        optionsBitmask,
      );
    },
  };
}

export function createModelConverter(
  registry: GapiCodecRegistry = defaultCodecRegistry,
  apiFactory: () => ModelApiHost = () => createModelApi(registry),
): ModelConverter {
  return {
    async convert(request) {
      const inExt = extensionOf(request.inPath);
      const outExt = extensionOf(request.outPath);

      if (!registry.getReader(inExt)) {
        return err(`No reader for .${inExt || "(none)"}`);
      }
      if (!registry.getWriter(outExt)) {
        return err(`No writer for .${outExt || "(none)"}`);
      }

      const optionsBitmask = softEdgesToBitmask(request.flags);
      if (request.input && isGltfFormat(inExt) && isGltfFormat(outExt)
        && registry.getReader(inExt)?.mode === "real" && registry.getWriter(outExt)?.mode === "real") {
        try {
          const decoded = readModelFile(inExt, request.input);
          return ok({
            inputPath: request.inPath, outputPath: request.outPath,
            inputExtension: inExt, outputExtension: outExt, optionsBitmask,
            softEdges: hasSoftEdges(optionsBitmask), stub: false,
            output: writeModelFile(outExt, decoded.asset), message: CONVERT_MESSAGES.success,
          });
        } catch (error) {
          return err(error instanceof Error ? error.message : CONVERT_MESSAGES.failed);
        }
      }
      const pipeline = runConvertPipeline(
        apiFactory(),
        request.inPath,
        request.outPath,
        optionsBitmask,
      );

      if (!pipeline.ok) {
        if (pipeline.error === "read_failed") {
          return err(CONVERT_MESSAGES.readFailed);
        }
        if (pipeline.error === "write_failed") {
          return err(CONVERT_MESSAGES.writeFailed);
        }
        return err(CONVERT_MESSAGES.failed);
      }

      const result: ConvertResult = {
        inputPath: request.inPath,
        outputPath: request.outPath,
        inputExtension: inExt,
        outputExtension: outExt,
        optionsBitmask,
        softEdges: hasSoftEdges(optionsBitmask),
        stub: true,
        message: CONVERT_MESSAGES.success,
      };
      return ok(result);
    },
  };
}

export interface ModelConverter {
  convert(request: ModelConverterRequest): Promise<Result<ConvertResult>>;
}

const defaultConverter = createModelConverter();
const defaultCli = createInProcessModelConverterCli();

/**
 * Convenience entry used by drawing import orchestration.
 * Accepts either inPath/outPath or inputPath/outputPath.
 * Success value always includes `outputPath` for Generic3D.
 */
export async function convertModel(
  request: ModelConverterRequest | ConvertRequest,
): Promise<Result<ConvertResult>> {
  if ("inPath" in request) {
    return defaultConverter.convert(request);
  }
  return defaultConverter.convert({
    inPath: request.inputPath,
    outPath: request.outputPath,
    flags: request.flags,
    input: request.input,
  });
}

/** CLI-shaped convert (exit codes 0 / 1 / 2). */
export async function convertModelCli(
  args: ModelConverterArgs,
): Promise<ModelConverterResult> {
  return defaultCli.convert(args);
}

export function listRegisteredExtensions(
  registry: GapiCodecRegistry = defaultCodecRegistry,
): { readers: string[]; writers: string[] } {
  return {
    readers: registry.list("reader").map((c) => c.extension),
    writers: registry.list("writer").map((c) => c.extension),
  };
}
