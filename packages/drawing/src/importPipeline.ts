/**
 * Clean-room import pipeline stages (behavioural map of Winner SKP→glTF path).
 * Refs (do not paste decompiled .c): BINARY_RE_DRAWING.md, BINARY_RE_MODELCONVERTER.md,
 * BINARY_RE_GAPI_SKP.md, docs/ARCHITECTURE.md §2.1
 */

export type ImportPipelineStageId =
  | "drawing_router"
  | "model_converter"
  | "gapi"
  | "sketchup_api"
  | "import_gltf";

/** Chip states for the stub panel. */
export type ImportPipelineStageStatus =
  | "idle"
  | "ready"
  | "stub"
  | "live"
  | "error";

export interface ImportPipelineStage {
  id: ImportPipelineStageId;
  label: string;
  /** Short vendor boundary name — behavioural only. */
  vendorHint: string;
  status: ImportPipelineStageStatus;
  note: string;
}

/** Click-chip detail: purpose + why stub/live (clean-room, no decompiled source). */
export interface ImportPipelineStageDetail {
  id: ImportPipelineStageId;
  label: string;
  vendorHint: string;
  purpose: string;
  whyStatus: string;
  /** Behavioural doc refs only — never paste Ghidra .c. */
  refs: string;
}

/**
 * How a file extension is treated by the live ImportGLTF stage (or stubs).
 * - live: parsed and landed
 * - error: entered the stage but returns a structured unsupported/error
 * - none: stub stages — no acceptance yet
 */
export type ImportPipelineFormatKind = "live" | "error" | "none";

export interface ImportPipelineFormatRow {
  extension: string;
  kind: ImportPipelineFormatKind;
  /** Short panel copy. */
  note: string;
}

export interface ImportPipelineFormatsSection {
  /** Live ImportGLTF rows (.gltf / .glb). */
  liveStageId: "import_gltf";
  liveLabel: string;
  formats: ImportPipelineFormatRow[];
  /** Stub stages accept nothing yet. */
  stubNote: string;
}

export interface ImportPipelineSnapshot {
  stages: ImportPipelineStage[];
  architectureNote: string;
  formats: ImportPipelineFormatsSection;
  /** True when the live glTF JSON summary path is active. */
  gltfLive: boolean;
}

/** Accepted / reported formats for the live ImportGLTF stage. */
export const IMPORT_PIPELINE_LIVE_FORMATS: ImportPipelineFormatRow[] = [
  {
    extension: ".gltf",
    kind: "live",
    note: "JSON model with embedded or selected local buffers",
  },
  {
    extension: ".glb",
    kind: "live",
    note: "Binary glTF 2.0 model",
  },
];

export const IMPORT_PIPELINE_STUB_FORMATS_NOTE =
  "Stub stages (ModelConverter, GAPI, SketchUpAPI) accept nothing yet — no SKP/native codecs.";

export const IMPORT_PIPELINE_FORMATS_SECTION: ImportPipelineFormatsSection = {
  liveStageId: "import_gltf",
  liveLabel: "ImportGLTF",
  formats: IMPORT_PIPELINE_LIVE_FORMATS,
  stubNote: IMPORT_PIPELINE_STUB_FORMATS_NOTE,
};

/** Last pipeline attempt (ImportGLTF live or ModelConverter stub). */
export type ImportPipelineLastRunOutcome = "ok" | "error" | "stub";

export interface ImportPipelineLastRun {
  fileName: string;
  outcome: ImportPipelineLastRunOutcome;
  /** Epoch ms when the attempt finished. */
  atMs: number;
  /** Which stage produced this Last run (optional). */
  stageId?: ImportPipelineStageId;
}

/**
 * Common CAD extensions ModelConverter/GAPI would see (behavioural RE notes).
 * Picker accepts these; StudioCAD does not convert.
 */
export const IMPORT_PIPELINE_MODELCONVERTER_EXTENSIONS = [
  "skp",
  "dwg",
  "dxf",
  "obj",
  "stl",
  "dae",
  "3ds",
  "axs",
  "gltf",
  "glb",
] as const;

export type ImportPipelineModelConverterExt =
  (typeof IMPORT_PIPELINE_MODELCONVERTER_EXTENSIONS)[number];

/** `accept` attribute for the stub ModelConverter file picker. */
export function modelConverterStubAcceptAttr(): string {
  return IMPORT_PIPELINE_MODELCONVERTER_EXTENSIONS.map((e) => `.${e}`).join(
    ",",
  );
}

export function isModelConverterStubExtension(ext: string): boolean {
  const lower = ext.replace(/^\./, "").toLowerCase();
  return (IMPORT_PIPELINE_MODELCONVERTER_EXTENSIONS as readonly string[]).includes(
    lower,
  );
}

/** Clean-room status when the user tries the ModelConverter stub picker. */
export const MODELCONVERTER_STUB_STATUS_MESSAGE =
  "ModelConverter stage is stubbed — no CreateProcess, no GAPI ModelRead/Write, " +
  "no SketchUpAPI. File was not converted. Use Import .gltf… for the live path.";

/**
 * Extensions GAPI extension-dispatch would see (readers/writers from RE notes).
 * Same CAD set as ModelConverter; StudioCAD does not call GAPI.dll.
 */
export const IMPORT_PIPELINE_GAPI_EXTENSIONS = [
  "skp",
  "dwg",
  "dxf",
  "obj",
  "stl",
  "dae",
  "3ds",
  "axs",
  "pcs",
  "gltf",
  "glb",
] as const;

export type ImportPipelineGapiExt =
  (typeof IMPORT_PIPELINE_GAPI_EXTENSIONS)[number];

/** `accept` attribute for the stub GAPI file picker. */
export function gapiStubAcceptAttr(): string {
  return IMPORT_PIPELINE_GAPI_EXTENSIONS.map((e) => `.${e}`).join(",");
}

export function isGapiStubExtension(ext: string): boolean {
  const lower = ext.replace(/^\./, "").toLowerCase();
  return (IMPORT_PIPELINE_GAPI_EXTENSIONS as readonly string[]).includes(lower);
}

/** Clean-room status when the user tries the GAPI stub picker. */
export const GAPI_STUB_STATUS_MESSAGE =
  "GAPI hub stage is stubbed — no GAPI.dll, no ModelRead/Write, no extension " +
  "codec dispatch. File was not opened. Use Import .gltf… for the live path.";

/**
 * Build a Last-run record for a finished pipeline attempt.
 */
export function makeImportPipelineLastRun(
  fileName: string,
  outcome: ImportPipelineLastRunOutcome,
  atMs: number = Date.now(),
  stageId?: ImportPipelineStageId,
): ImportPipelineLastRun {
  const base = fileName.split(/[/\\]/).pop() ?? fileName;
  return {
    fileName: base || "(unnamed)",
    outcome,
    atMs,
    ...(stageId ? { stageId } : {}),
  };
}

/**
 * Format Last run for the pipeline panel (filename · ok|error|stub · time PKT).
 */
export function formatImportPipelineLastRun(
  run: ImportPipelineLastRun,
): string {
  const time = new Date(run.atMs).toLocaleString("en-GB", {
    timeZone: "Asia/Karachi",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const stageBit =
    run.stageId === "model_converter"
      ? " · ModelConverter"
      : run.stageId === "gapi"
        ? " · GAPI"
        : run.stageId === "import_gltf"
          ? " · ImportGLTF"
          : "";
  return `${run.fileName} · ${run.outcome}${stageBit} · ${time} PKT`;
}

export const IMPORT_PIPELINE_ARCHITECTURE_NOTE =
  "glTF and GLB land directly in the document. SketchUp conversion is a separate pipeline planned for the desktop host.";

interface StageDef {
  id: ImportPipelineStageId;
  label: string;
  vendorHint: string;
  defaultStatus: ImportPipelineStageStatus;
  note: string;
  purpose: string;
  /** Base why-text; status-specific suffixes applied at detail time. */
  whyBase: string;
  refs: string;
}

const STAGE_DEFS: StageDef[] = [
  {
    id: "drawing_router",
    label: "Drawing router",
    vendorHint: "Generic3DObjectImporter",
    defaultStatus: "ready",
    note: "Format table: gltf/glb → ImportGLTF; skp → convert first (null handler).",
    purpose:
      "Pick the importer by file extension after the last dot. Vendor table " +
      "registers glTF/glb to ImportGLTF and SketchUp (.skp) with a null " +
      "handler so SKP is converted to glTF first, then re-imported.",
    whyBase:
      "StudioCAD Generic3D mirrors that format table and filter string. " +
      "Ready to route glTF and GLB models.",
    refs: "BINARY_RE_DRAWING.md §SKP/Import flow; docs/ARCHITECTURE.md §2.1",
  },
  {
    id: "model_converter",
    label: "ModelConverter",
    vendorHint: "ModelConverter.exe",
    defaultStatus: "stub",
    note: "CLI /in: /out: [/flags:S]; StudioCAD in-process convert façade is stub.",
    purpose:
      "Out-of-process host that drawing spawns with /in: /out: (optional " +
      "/flags:S soft edges). Runs GAPI Init → Create → ModelRead → ModelWrite " +
      "→ Free so .skp becomes .gltf under the import folder.",
    whyBase:
      "Stub: we do not ship or spawn the vendor EXE. model-io exposes a " +
      "convert façade and soft-edges bit mapping only — no CreateProcess, " +
      "no real mesh convert.",
    refs: "BINARY_RE_MODELCONVERTER.md; BINARY_RE_DRAWING.md F-DRW-MC",
  },
  {
    id: "gapi",
    label: "GAPI hub",
    vendorHint: "GAPI.dll",
    defaultStatus: "stub",
    note: "Extension-dispatch ModelRead/Write; codec registry stubs only.",
    purpose:
      "Shared model hub: ModelRead/Write pick a reader/writer by lowercase " +
      "extension (not a numeric format enum). SKP codecs sit here; other " +
      "extensions (gltf, dwg, …) register the same way.",
    whyBase:
      "Stub: codec registry and ConvertResult are clean-room placeholders. " +
      "No GAPI.dll, no native ModelRead/Write, no block/shape mesh build.",
    refs: "BINARY_RE_GAPI_SKP.md §verdict + call graph; model-io codecRegistry",
  },
  {
    id: "sketchup_api",
    label: "SketchUpAPI",
    vendorHint: "SketchUpAPI.dll",
    defaultStatus: "stub",
    note: "Trimble SKP behind GAPI — not bundled; .skp path remains stub.",
    purpose:
      "Trimble C API used by GAPI’s SKP reader/writer (open model from file, " +
      "entities → vertices/triangles/blocks, save). Drawing never imports " +
      "SketchUpAPI directly — only via ModelConverter → GAPI.",
    whyBase:
      "Stub: SketchUpAPI is not bundled and we do not link Trimble SDK. " +
      ".skp import stays offline until a licensed/native path exists.",
    refs: "BINARY_RE_GAPI_SKP.md §engine + CGAPIReaderSKP; no Sentinel work",
  },
  {
    id: "import_gltf",
    label: "ImportGLTF",
    vendorHint: "ImportGLTF → DocDataMgr",
    defaultStatus: "ready",
    note: "Reads static glTF and GLB into the drawing.",
    purpose:
      "Vendor end of the path: load glTF, materialize a drawing object, " +
      "insert into DocDataMgr (supplier/palette hooks). After SKP convert, " +
      "drawing re-enters here with the written .gltf path.",
    whyBase:
      "Reads standard triangle buffers, node transforms and basic materials for the mesh inspector.",
    refs: "BINARY_RE_DRAWING.md ImportGLTF / materialize; drawing gltfJson + landGltf",
  },
];

export interface ImportPipelineContext {
  /** Successful .gltf summary currently in the drawing. */
  hasGltfSummary: boolean;
  /** Last .gltf/.glb parse/import error. */
  hasGltfError: boolean;
}

function statusWhySuffix(
  id: ImportPipelineStageId,
  status: ImportPipelineStageStatus,
): string {
  if (id === "import_gltf") {
    if (status === "live") {
      return " Current chip: live — a .gltf summary is in the document.";
    }
    if (status === "error") {
      return " Current chip: error — last parse/import failed; see glTF readout.";
    }
    return " Current chip: ready — Import .gltf… or drop a .gltf file.";
  }
  if (id === "drawing_router") {
    if (status === "live") {
      return " Current chip: live — last import routed a .gltf file.";
    }
    return " Current chip: ready — awaiting the next import.";
  }
  if (status === "stub") {
    return " Current chip: stub — not executed in StudioCAD.";
  }
  if (status === "idle") {
    return " Current chip: idle.";
  }
  return "";
}

/**
 * Build stage chip snapshot for the Import pipeline panel.
 */
export function buildImportPipelineSnapshot(
  ctx: ImportPipelineContext,
): ImportPipelineSnapshot {
  const stages: ImportPipelineStage[] = STAGE_DEFS.map((def) => {
    let status = def.defaultStatus;
    let note = def.note;

    if (def.id === "drawing_router") {
      if (ctx.hasGltfSummary) {
        status = "live";
        note = "Routed the model to the static glTF codec.";
      } else if (ctx.hasGltfError) {
        status = "ready";
        note = "Router ready — last import failed at parse/land.";
      } else {
        status = "ready";
      }
    }

    if (def.id === "import_gltf") {
      if (ctx.hasGltfSummary) {
        status = "live";
        note = "Model data added to the drawing.";
      } else if (ctx.hasGltfError) {
        status = "error";
        note = "Parse/import failed — see glTF error readout.";
      } else {
        status = "ready";
        note = "Import a glTF or GLB model.";
      }
    }

    // SKP chain stays stub until native spawn / SDK.
    if (
      def.id === "model_converter" ||
      def.id === "gapi" ||
      def.id === "sketchup_api"
    ) {
      status = "stub";
    }

    return {
      id: def.id,
      label: def.label,
      vendorHint: def.vendorHint,
      status,
      note,
    };
  });

  return {
    stages,
    architectureNote: IMPORT_PIPELINE_ARCHITECTURE_NOTE,
    formats: IMPORT_PIPELINE_FORMATS_SECTION,
    gltfLive: ctx.hasGltfSummary,
  };
}

/**
 * Clean-room detail for a clicked stage chip (purpose + why stub/live).
 */
export function getImportPipelineStageDetail(
  id: ImportPipelineStageId,
  ctx: ImportPipelineContext,
): ImportPipelineStageDetail | null {
  const def = STAGE_DEFS.find((s) => s.id === id);
  if (!def) return null;
  const snap = buildImportPipelineSnapshot(ctx);
  const stage = snap.stages.find((s) => s.id === id);
  const status = stage?.status ?? def.defaultStatus;
  return {
    id: def.id,
    label: def.label,
    vendorHint: def.vendorHint,
    purpose: def.purpose,
    whyStatus: def.whyBase + statusWhySuffix(def.id, status),
    refs: def.refs,
  };
}
