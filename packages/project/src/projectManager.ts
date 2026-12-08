/**
 * Project manager — docs/specs/project-pricing.md
 * RE: iso_re_artifacts/BINARY_RE_WINPRJ_WINPRICE.md
 */

import {
  createEntityId,
  type EntityId,
  type Result,
  ok,
  err,
} from "@studiocad/shared";
import {
  createProjectStream,
  type ProjectStream,
  type ProjectChunkName,
} from "./stream.js";

export type { ProjectChunkName } from "./stream.js";

export interface ProjectRef {
  number: number;
  guid?: string;
}

export type OpenModeFlags = {
  cloudActive?: boolean;
  internal?: number;
};

export interface MilieuAlternative {
  id: string;
  /** Display name for multi-design tabs (e.g. "Design 1", "Island option"). */
  name: string;
  dirty: boolean;
  isDirty(): boolean;
}

export interface QuotationHeader {
  id: string;
}

/**
 * Linked glTF parse summary on a project (metadata only — never raw binary).
 * Clean-room field for StudioCAD `.scproj` round-trip.
 */
export interface ProjectGltfSummaryLink {
  id: string;
  attachedAt: string;
  sourceName: string;
  meshSource?: string | null;
  /** One-line label from the parser when available. */
  label?: string;
  /** Serialized GltfJsonSummary (or compatible plain object). */
  summary: unknown;
}

export const PROJECT_SCHEMA_VERSION = 2;

/** Domain payloads are interpreted by their owning packages through the shell. */
export interface ProjectWorkspace {
  alternativeId: string;
  document: unknown;
  scene: unknown;
  decors: unknown[];
  offer: unknown;
  catalog: { supplierKey: number; articles: unknown[] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function readWorkspace(raw: unknown, activeId: string): ProjectWorkspace {
  if (!isRecord(raw) || raw.alternativeId !== activeId || !isRecord(raw.document)
    || !isRecord(raw.scene) || !Array.isArray(raw.decors) || !isRecord(raw.offer)
    || !isRecord(raw.catalog) || !Array.isArray(raw.catalog.articles)
    || typeof raw.catalog.supplierKey !== "number" || !Number.isSafeInteger(raw.catalog.supplierKey)
    || raw.catalog.supplierKey < 0) {
    throw new Error("Invalid StudioCAD workspace snapshot.");
  }
  return raw as unknown as ProjectWorkspace;
}

export interface StudioProject {
  id: EntityId;
  ref: ProjectRef;
  number: number;
  description: string;
  numberString: string;
  dirty: boolean;
  milieus: MilieuAlternative[];
  activeAlternativeId: string;
  /**
   * Active alternative workspace (CadScene envelope + offer). Kept for
   * schema v2 back-compat; mirrors `workspaces[activeAlternativeId]`.
   */
  workspace?: ProjectWorkspace;
  /**
   * All design-alternative workspaces keyed by milieu id. Save writes every
   * entry; only `activeAlternativeId` is bound to the live CadShell editor.
   */
  workspaces: Record<string, ProjectWorkspace>;
  collections: unknown[];
  quotationHeaders: QuotationHeader[];
  catalogs: unknown[];
  invoices: unknown[];
  settlements: unknown[];
  vatConfig: unknown;
  defaultSettlement?: unknown;
  supplierInfo?: unknown;
  guid?: string;
  chunks: Record<string, unknown>;
  /** Attached glTF JSON parse summaries (not mesh bytes). */
  gltfSummaries: ProjectGltfSummaryLink[];
  /** Clean-room décor quote VAT percent (e.g. 21). Round-trips in .scproj JSON. */
  pricingVatPct: number;
  /** Clean-room décor quote discount percent before VAT. Round-trips in .scproj JSON. */
  pricingDiscountPct: number;

  isDirty(): boolean;
  prepareVatConfiguration(): void;
  setCurrentAlternative(alt: MilieuAlternative): void;
  readFromStream(stream: ProjectStream): void;
  writeToStream(stream: ProjectStream): void;
}

export interface ProjectSession {
  project: StudioProject;
  setCurrent(): void;
}

export type SaveResult = { ok: boolean; skipped?: boolean; resultCode?: number };
export type CloseResult = { ok: boolean; projectNr?: number };

export interface ProjectManager {
  openProject(
    ref: ProjectRef,
    _a?: boolean,
    _b?: boolean,
    _c?: boolean,
    flags?: OpenModeFlags,
  ): Promise<Result<ProjectSession>>;
  /** Sync convenience for UI bootstrap. */
  open(number: number): Result<StudioProject>;
  saveCurrentProject(
    alt?: MilieuAlternative | null,
    _arg?: number,
  ): Promise<SaveResult>;
  saveCurrent(): Result<StudioProject>;
  closeProject(
    _param1?: boolean,
    _teardownUi?: boolean,
  ): Promise<CloseResult>;
  close(): Result<void>;
  importProject(
    path: string,
    _a?: number,
    _b?: number,
  ): Promise<Result<ProjectSession>>;
  makeProjectFileName(projectNumber: number): string;
  makeLegacyPrjFileName(projectNumber: number): string;
  getCurrent(): StudioProject | undefined;
  serialize(project: StudioProject): string;
  deserialize(json: string, options?: { activate: boolean }): Result<StudioProject>;
  activate(project: StudioProject): void;
  nextProjectNumber(): number;
  /** When true, saveCurrentProject skips (readonly gate). */
  readonly: boolean;
}

function defaultAlternativeName(id: string, index = 0): string {
  const match = /^alt-(\d+)$/i.exec(id);
  if (match) return `Design ${match[1]}`;
  return `Design ${index + 1}`;
}

function createMilieu(id: string, name?: string, index = 0): MilieuAlternative {
  const trimmed = typeof name === "string" ? name.trim() : "";
  return {
    id,
    name: trimmed || defaultAlternativeName(id, index),
    dirty: false,
    isDirty() {
      return this.dirty;
    },
  };
}

function nextAlternativeId(project: StudioProject): string {
  let max = 0;
  for (const alt of project.milieus) {
    const match = /^alt-(\d+)$/i.exec(alt.id);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `alt-${max + 1}`;
}

function ensureWorkspaces(project: StudioProject): Record<string, ProjectWorkspace> {
  if (!project.workspaces || typeof project.workspaces !== "object") {
    project.workspaces = {};
  }
  return project.workspaces;
}

/** Persist / replace the workspace snapshot for one alternative. */
export function setAlternativeWorkspace(
  project: StudioProject,
  alternativeId: string,
  workspace: ProjectWorkspace,
): void {
  const map = ensureWorkspaces(project);
  const cloned = structuredClone(workspace) as ProjectWorkspace;
  cloned.alternativeId = alternativeId;
  map[alternativeId] = cloned;
  if (project.activeAlternativeId === alternativeId) {
    project.workspace = cloned;
  }
}

/** Read a stored workspace for an alternative (undefined if never captured). */
export function getAlternativeWorkspace(
  project: StudioProject,
  alternativeId: string,
): ProjectWorkspace | undefined {
  const map = ensureWorkspaces(project);
  return map[alternativeId] ?? (
    project.activeAlternativeId === alternativeId ? project.workspace : undefined
  );
}

/** Add an empty-named design alternative (caller supplies workspace). */
export function addProjectAlternative(
  project: StudioProject,
  options?: { name?: string; id?: string; workspace?: ProjectWorkspace },
): MilieuAlternative {
  const id = options?.id?.trim() || nextAlternativeId(project);
  if (project.milieus.some((m) => m.id === id)) {
    throw new Error(`Alternative id already exists: ${id}`);
  }
  const alt = createMilieu(id, options?.name, project.milieus.length);
  project.milieus = [...project.milieus, alt];
  if (options?.workspace) {
    setAlternativeWorkspace(project, id, options.workspace);
  }
  project.dirty = true;
  return alt;
}

/** Duplicate an alternative (defaults to active). Returns the new milieu. */
export function duplicateProjectAlternative(
  project: StudioProject,
  sourceId?: string,
  options?: { name?: string },
): MilieuAlternative {
  const srcId = sourceId ?? project.activeAlternativeId;
  const source = project.milieus.find((m) => m.id === srcId);
  if (!source) throw new Error("Source alternative not found.");
  const workspace = getAlternativeWorkspace(project, srcId);
  const name =
    options?.name?.trim() ||
    `${source.name} copy`;
  const alt = addProjectAlternative(project, {
    name,
    workspace: workspace
      ? (structuredClone(workspace) as ProjectWorkspace)
      : undefined,
  });
  alt.dirty = true;
  return alt;
}

/** Rename a design alternative. */
export function renameProjectAlternative(
  project: StudioProject,
  alternativeId: string,
  name: string,
): boolean {
  const alt = project.milieus.find((m) => m.id === alternativeId);
  if (!alt) return false;
  const trimmed = name.trim();
  if (!trimmed) return false;
  alt.name = trimmed;
  project.dirty = true;
  return true;
}

/**
 * Remove a design alternative. Refuses to delete the last remaining one.
 * If the active alt is removed, activates `fallbackId` or the first remaining.
 */
export function removeProjectAlternative(
  project: StudioProject,
  alternativeId: string,
  fallbackId?: string,
): Result<MilieuAlternative[]> {
  if (project.milieus.length <= 1) {
    return err("A project must keep at least one design alternative.");
  }
  if (!project.milieus.some((m) => m.id === alternativeId)) {
    return err("Alternative not found.");
  }
  project.milieus = project.milieus.filter((m) => m.id !== alternativeId);
  const map = ensureWorkspaces(project);
  delete map[alternativeId];
  if (project.activeAlternativeId === alternativeId) {
    const next =
      project.milieus.find((m) => m.id === fallbackId) ?? project.milieus[0];
    if (!next) return err("A project must keep at least one design alternative.");
    project.setCurrentAlternative(next);
    project.workspace = map[next.id];
  }
  project.dirty = true;
  return ok(project.milieus);
}

function buildProject(number: number, description = ""): StudioProject {
  const id = createEntityId();
  const guid = createEntityId();
  const project: StudioProject = {
    id,
    ref: { number, guid },
    number,
    description,
    numberString: String(number),
    dirty: false,
    milieus: [createMilieu("alt-1")],
    activeAlternativeId: "alt-1",
    workspaces: {},
    collections: [],
    quotationHeaders: [],
    catalogs: [],
    invoices: [],
    settlements: [],
    vatConfig: { rate: 0.2 },
    guid,
    chunks: {
      NumberString: String(number),
      Description: description,
    },
    gltfSummaries: [],
    pricingVatPct: 21,
    pricingDiscountPct: 0,
    isDirty() {
      return this.dirty || this.milieus.some((m) => m.isDirty());
    },
    prepareVatConfiguration() {
      if (!this.vatConfig) this.vatConfig = { rate: 0.2 };
    },
    setCurrentAlternative(alt) {
      if (this.milieus.some((entry) => entry.id === alt.id)) {
        this.activeAlternativeId = alt.id;
        const stored = this.workspaces?.[alt.id];
        if (stored) this.workspace = stored;
      }
    },
    readFromStream(stream) {
      const names: ProjectChunkName[] = [
        "NumberString",
        "Description",
        "SupplierInfo",
        "Milieus",
        "Collections",
        "QutationHeaders",
        "Catalogs",
        "Invoices",
        "Settlements",
        "VATConfig",
        "DefaultSettlement",
      ];
      for (const name of names) {
        const c = stream.locateChunk(name) ?? stream.locateChunk(
          name === "QutationHeaders" ? "QuotationHeaders" : name,
        );
        if (!c && name !== "SupplierInfo") {
          // Missing-chunk soft fail for optional chunks
          continue;
        }
        if (c) this.chunks[name] = c.data;
      }
      if (typeof this.chunks.Description === "string") {
        this.description = this.chunks.Description;
      }
      if (typeof this.chunks.NumberString === "string") {
        this.numberString = this.chunks.NumberString;
      }
    },
    writeToStream(stream) {
      stream.addChunk("_FixedRecord", {
        guid: this.guid,
        number: this.number,
        ref: this.ref,
      });
      stream.chunk("Description", true, -1)!.data = this.description;
      stream.chunk("NumberString", true, -1)!.data = this.numberString;
      stream.chunk("Milieus", true, -1)!.data = this.milieus;
      stream.chunk("Collections", true, -1)!.data = this.collections;
      stream.chunk("QutationHeaders", true, -1)!.data = this.quotationHeaders;

      for (const name of [
        "Catalogs",
        "Invoices",
        "Settlements",
        "VATConfig",
        "DefaultSettlement",
      ] as const) {
        stream.deleteChunk(name);
        const data =
          name === "Catalogs"
            ? this.catalogs
            : name === "Invoices"
              ? this.invoices
              : name === "Settlements"
                ? this.settlements
                : name === "VATConfig"
                  ? this.vatConfig
                  : this.defaultSettlement;
        stream.addChunk(name, data);
      }
      stream.deleteChunk("SupplierInfo");
      stream.deleteChunk("MaxQuotationRefs");
      this.chunks = stream.toJSON();
    },
  };
  return project;
}

/** Mark project dirty (UI convenience). */
export function markProjectDirty(project: StudioProject): void {
  project.dirty = true;
}

function ensureGltfSummaries(project: StudioProject): ProjectGltfSummaryLink[] {
  if (!Array.isArray(project.gltfSummaries)) {
    project.gltfSummaries = [];
  }
  return project.gltfSummaries;
}

/**
 * Attach a glTF parse summary to the project (metadata only).
 * Marks the project dirty.
 */
export function attachGltfSummaryToProject(
  project: StudioProject,
  entry: {
    sourceName: string;
    meshSource?: string | null;
    label?: string;
    summary: unknown;
    id?: string;
  },
): ProjectGltfSummaryLink {
  const list = ensureGltfSummaries(project);
  const link: ProjectGltfSummaryLink = {
    id: entry.id ?? createEntityId(),
    attachedAt: new Date().toISOString(),
    sourceName: entry.sourceName,
    meshSource: entry.meshSource ?? null,
    label: entry.label,
    summary: entry.summary,
  };
  list.push(link);
  markProjectDirty(project);
  return link;
}

/**
 * Remove a linked glTF parse summary by id.
 * Marks dirty when an entry was removed.
 */
export function detachGltfSummaryFromProject(
  project: StudioProject,
  linkId: string,
): boolean {
  const list = ensureGltfSummaries(project);
  const next = list.filter((entry) => entry.id !== linkId);
  if (next.length === list.length) return false;
  project.gltfSummaries = next;
  markProjectDirty(project);
  return true;
}

/**
 * Clear all linked glTF parse summaries.
 * Marks dirty when any entries were removed. Returns removed count.
 */
export function detachAllGltfSummariesFromProject(
  project: StudioProject,
): number {
  const list = ensureGltfSummaries(project);
  const removed = list.length;
  if (removed === 0) {
    project.gltfSummaries = [];
    return 0;
  }
  project.gltfSummaries = [];
  markProjectDirty(project);
  return removed;
}

/** StudioCAD project file name (clean-room). */
export function makeProjectFileName(projectNumber: number): string {
  return `S${String(projectNumber).padStart(7, "0")}.scproj`;
}

/** Interop helper mirroring observed H%07ld.prj pattern. */
export function makeLegacyPrjFileName(projectNumber: number): string {
  return `H${String(projectNumber).padStart(7, "0")}.prj`;
}

export function createProjectManager(): ProjectManager {
  let current: StudioProject | undefined;
  let nextNum = 1;

  const setCurrent = (p: StudioProject | undefined) => {
    current = p;
  };

  const asSession = (project: StudioProject): ProjectSession => ({
    project,
    setCurrent() {
      setCurrent(project);
    },
  });

  const mgr: ProjectManager = {
    readonly: false,
    makeProjectFileName,
    makeLegacyPrjFileName,

    nextProjectNumber() {
      return nextNum++;
    },

    async openProject(ref, _a, _b, _c, flags) {
      if (!Number.isFinite(ref.number) || ref.number < 0) {
        return err("Illegal parameter");
      }
      if (flags?.cloudActive) {
        // Cloud path stub — local empty project for now.
      }
      const project = buildProject(ref.number);
      project.prepareVatConfiguration();
      if (project.milieus[0]) project.setCurrentAlternative(project.milieus[0]);
      setCurrent(project);
      if (project.number >= nextNum) nextNum = project.number + 1;
      return ok(asSession(project));
    },

    open(number) {
      const project = buildProject(number);
      project.prepareVatConfiguration();
      setCurrent(project);
      if (number >= nextNum) nextNum = number + 1;
      return ok(project);
    },

    async saveCurrentProject(alt) {
      if (mgr.readonly) return { ok: true, skipped: true, resultCode: 0 };
      if (!current) return { ok: false, resultCode: -1 };
      const altDirty = alt?.isDirty() ?? false;
      if (!current.isDirty() && !altDirty) {
        return { ok: true, skipped: true, resultCode: 0 };
      }
      const stream = createProjectStream(current.chunks);
      current.writeToStream(stream);
      current.dirty = false;
      if (alt) alt.dirty = false;
      for (const m of current.milieus) m.dirty = false;
      return { ok: true, resultCode: 0 };
    },

    saveCurrent() {
      if (!current) return err("No current project");
      if (!current.isDirty()) return ok(current);
      const stream = createProjectStream(current.chunks);
      current.writeToStream(stream);
      current.dirty = false;
      for (const alternative of current.milieus) alternative.dirty = false;
      return ok(current);
    },

    async closeProject(_p1, _teardownUi) {
      const nr = current?.number;
      setCurrent(undefined);
      return { ok: true, projectNr: nr };
    },

    close() {
      setCurrent(undefined);
      return ok(undefined);
    },

    async importProject(path) {
      const number = nextNum++;
      const project = buildProject(number, path.split(/[/\\]/).pop() ?? "");
      project.dirty = true;
      project.prepareVatConfiguration();
      setCurrent(project);
      return ok(asSession(project));
    },

    getCurrent() {
      return current;
    },

    activate(project) {
      setCurrent(project);
      nextNum = Math.max(nextNum, project.number + 1);
    },

    serialize(project) {
      const stream = createProjectStream(project.chunks);
      project.writeToStream(stream);
      const workspaces = ensureWorkspaces(project);
      /* Keep active workspace mirrored before write. */
      if (project.workspace) {
        const activeId = project.activeAlternativeId;
        const mirrored = structuredClone(project.workspace) as ProjectWorkspace;
        mirrored.alternativeId = activeId;
        workspaces[activeId] = mirrored;
        project.workspace = mirrored;
      }
      return JSON.stringify(
        {
          format: "studiocad-project-v1",
          schemaVersion: PROJECT_SCHEMA_VERSION,
          activeAlternativeId: project.activeAlternativeId,
          alternatives: project.milieus.map(({ id, name }) => ({ id, name })),
          /** All design alternatives (CadScene + offer each). */
          workspaces,
          /** Active workspace — same as workspaces[activeAlternativeId]. */
          workspace: project.workspace,
          fileHint: makeProjectFileName(project.number),
          legacyHint: makeLegacyPrjFileName(project.number),
          id: project.id,
          number: project.number,
          description: project.description,
          guid: project.guid,
          pricingVatPct: project.pricingVatPct,
          pricingDiscountPct: project.pricingDiscountPct,
          chunks: stream.toJSON(),
          gltfSummaries: ensureGltfSummaries(project),
        },
        null,
        2,
      );
    },

    deserialize(json, options) {
      try {
        const parsed: unknown = JSON.parse(json);
        if (!isRecord(parsed)) return err("Project JSON must be an object.");
        if (parsed.format !== undefined && parsed.format !== "studiocad-project-v1") {
          return err(`Unknown project format: ${String(parsed.format)}`);
        }
        const version = parsed.schemaVersion ?? 1;
        if (version !== 1 && version !== PROJECT_SCHEMA_VERSION) {
          return err(`Unsupported .scproj schema version: ${String(version)}.`);
        }
        if (typeof parsed.number !== "number" || !Number.isSafeInteger(parsed.number) || parsed.number < 0) {
          return err("Project number must be a nonnegative integer.");
        }
        const project = buildProject(parsed.number, typeof parsed.description === "string" ? parsed.description : "");
        if (typeof parsed.id === "string" && parsed.id) project.id = createEntityId(parsed.id);
        if (typeof parsed.guid === "string" && parsed.guid) {
          project.guid = parsed.guid;
          project.ref.guid = parsed.guid;
        }
        if (typeof parsed.pricingVatPct === "number" && Number.isFinite(parsed.pricingVatPct)) {
          project.pricingVatPct = Math.max(0, parsed.pricingVatPct);
        }
        if (typeof parsed.pricingDiscountPct === "number" && Number.isFinite(parsed.pricingDiscountPct)) {
          project.pricingDiscountPct = Math.min(100, Math.max(0, parsed.pricingDiscountPct));
        }
        const chunks = isRecord(parsed.chunks) ? parsed.chunks : undefined;
        project.readFromStream(createProjectStream(chunks));
        const rawAlternatives = version === PROJECT_SCHEMA_VERSION ? parsed.alternatives : chunks?.Milieus;
        if (rawAlternatives !== undefined) {
          if (!Array.isArray(rawAlternatives) || rawAlternatives.length === 0) {
            return err("Project alternatives must contain at least one entry.");
          }
          const ids = new Set<string>();
          project.milieus = rawAlternatives.map((alternative, index) => {
            if (!isRecord(alternative) || typeof alternative.id !== "string" || !alternative.id || ids.has(alternative.id)) {
              throw new Error("Project alternatives must have distinct IDs.");
            }
            ids.add(alternative.id);
            const name =
              typeof alternative.name === "string" ? alternative.name : undefined;
            return createMilieu(alternative.id, name, index);
          });
        }
        const selected = parsed.activeAlternativeId ?? project.milieus[0]?.id;
        const alternative = project.milieus.find((item) => item.id === selected);
        if (!alternative) return err("The active project alternative is missing.");

        const workspaces: Record<string, ProjectWorkspace> = {};
        if (version === PROJECT_SCHEMA_VERSION && isRecord(parsed.workspaces)) {
          for (const [key, rawWs] of Object.entries(parsed.workspaces)) {
            if (!project.milieus.some((m) => m.id === key)) continue;
            try {
              workspaces[key] = readWorkspace(rawWs, key);
            } catch {
              /* skip corrupt sibling slot — active still required below */
            }
          }
        }
        if (version === PROJECT_SCHEMA_VERSION && parsed.workspace !== undefined) {
          const activeWs = readWorkspace(parsed.workspace, alternative.id);
          workspaces[alternative.id] = activeWs;
          project.workspace = activeWs;
        } else if (workspaces[alternative.id]) {
          project.workspace = workspaces[alternative.id];
        }
        project.workspaces = workspaces;
        project.setCurrentAlternative(alternative);
        if (Array.isArray(chunks?.Collections)) project.collections = chunks.Collections;
        const quotationHeaders = chunks?.QutationHeaders ?? chunks?.QuotationHeaders;
        if (Array.isArray(quotationHeaders)) {
          project.quotationHeaders = quotationHeaders.filter((item): item is QuotationHeader =>
            isRecord(item) && typeof item.id === "string");
        }
        if (Array.isArray(chunks?.Catalogs)) project.catalogs = chunks.Catalogs;
        if (Array.isArray(chunks?.Invoices)) project.invoices = chunks.Invoices;
        if (Array.isArray(chunks?.Settlements)) project.settlements = chunks.Settlements;
        project.vatConfig = chunks?.VATConfig ?? project.vatConfig;
        project.defaultSettlement = chunks?.DefaultSettlement;
        project.supplierInfo = chunks?.SupplierInfo;
        if (Array.isArray(parsed.gltfSummaries)) {
          project.gltfSummaries = parsed.gltfSummaries.filter((entry): entry is ProjectGltfSummaryLink =>
            isRecord(entry) && typeof entry.id === "string" && typeof entry.attachedAt === "string"
            && typeof entry.sourceName === "string"
            && (entry.meshSource == null || typeof entry.meshSource === "string")
            && (entry.label === undefined || typeof entry.label === "string"));
        }
        if (options?.activate !== false) mgr.activate(project);
        return ok(project);
      } catch (e) {
        return err(e instanceof Error ? e.message : "Invalid project JSON");
      }
    },
  };

  return mgr;
}
