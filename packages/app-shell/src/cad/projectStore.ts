/**
 * Project session for CadShell Design menu.
 *
 * Primary download format: .studiocad.json (walls, objects, meta, picklist, lighting).
 * Also opens Codex-compatible .scproj (workspace.scene = studiocad-cad-scene-v1).
 * Meta mirrors @studiocad/shared Project via @studiocad/project manager.
 */

import { useSyncExternalStore } from "react";
import {
  addProjectAlternative,
  createProjectManager,
  duplicateProjectAlternative,
  getAlternativeWorkspace,
  makeProjectFileName,
  markProjectDirty,
  removeProjectAlternative,
  renameProjectAlternative,
  setAlternativeWorkspace,
  type ProjectManager,
  type StudioProject,
} from "@studiocad/project";
import type { EntityId, Project as SharedProject } from "@studiocad/shared";
import {
  captureCadWorkspace,
  isCadWorkspace,
  restoreCadDocumentAttachments,
  restoreCadOffer,
  restoreCadScene,
} from "./cadWorkspace.js";
import { createEmptyProjectScene } from "./demoKitchen.js";
import {
  getAppPrefsSnapshot,
  getAutosaveIntervalMs,
  useGlobalSettingsStore,
} from "./globalSettingsStore.js";
import { applyGlobalDefaultsToScene } from "./GlobalSettingsDialog.js";
import { usePerspectiveStore } from "./perspectiveStore.js";
import {
  appendAlternativeToProjectDocument,
  applyLightingPreset,
  applyViewpointsFromScene,
  buildStudioCadProjectFile,
  cloneAlternativeSlot,
  cloneStudioCadProjectDocument,
  downloadTextFile,
  getRecentProjects,
  makeStudioCadDownloadName,
  mergeLiveViewpointsIntoScene,
  parseStudioCadProjectFile,
  persistDownloadName,
  pushRecentProject,
  readAutosaveDocument,
  readLastOpenAt,
  readPersistedDownloadName,
  removeRecentProject,
  serializeStudioCadProjectFile,
  STUDIOCAD_PROJECT_EXT,
  STUDIOCAD_PROJECT_KIND,
  writeAutosaveDocument,
  writeLastOpenAt,
  type RecentProjectStub,
  type StudioCadAlternativeSlot,
  type StudioCadProjectFile,
  type StudioCadProjectMeta,
} from "./projectFile.js";
import {
  clearProjectMacros,
  getProjectMacros,
  setProjectMacros,
} from "./catalogMacros.js";
import { capturePricingOfferSnapshot } from "./quoteModel.js";
import {
  captureHistorySnapshot,
  clearHistoryStacks,
  getCadScene,
  replaceCadScene,
  restoreHistorySnapshot,
  setCadViewpoints,
  setProjectName,
  subscribeCadScene,
  type CadHistorySnapshot,
} from "./sceneStore.js";
import type { SceneObject } from "./sceneTypes.js";
import { DEFAULT_CUSTOMER, useShellModulesStore } from "./shellModulesStore.js";

export type DesignAlternativeStatus = {
  id: string;
  name: string;
  dirty: boolean;
  active: boolean;
};

/** Pending local recovery candidate (autosave or vault backup). Wave 11 · Lane 15. */
export type AutosaveRecoverySource = "autosave" | "backup";

export type AutosaveRecoveryOffer = {
  source: AutosaveRecoverySource;
  savedAt: string;
  projectName: string;
  /** Set when source === "backup". */
  backupId?: string;
};

export type ProjectStatus = {
  hasProject: boolean;
  projectId: EntityId | null;
  number: number | null;
  description: string;
  dirty: boolean;
  fileHint: string | null;
  header: SharedProject | null;
  lastError: string | null;
  lastMessage: string | null;
  recent: RecentProjectStub[];
  /** Named design alternatives (milieus) for title-bar tabs. */
  alternatives: DesignAlternativeStatus[];
  activeAlternativeId: string | null;
  /**
   * Newer autosave/backup than last clean open — TitleBar recovery banner.
   * Cleared on Restore / Dismiss. Does not delete vault rows.
   */
  recoveryOffer: AutosaveRecoveryOffer | null;
};

type Listener = () => void;

const manager: ProjectManager = createProjectManager();
const listeners = new Set<Listener>();

let lastDownloadName: string | null = readPersistedDownloadName();
let fileMeta: StudioCadProjectMeta | null = null;
let autosaveTimer: number | null = null;
let autosaveStarted = false;

/**
 * Session-only undo/redo per alternative. Switching alts parks the active
 * stacks here and restores the target's. Not written to .scproj (too large /
 * ephemeral); a freshly opened project starts with empty stacks per alt.
 */
const historyByAlternative = new Map<string, CadHistorySnapshot>();

function emptyAltStatus(): Pick<
  ProjectStatus,
  "alternatives" | "activeAlternativeId"
> {
  return { alternatives: [], activeAlternativeId: null };
}

function listAlternatives(project: StudioProject | undefined): DesignAlternativeStatus[] {
  if (!project) return [];
  return project.milieus.map((m) => ({
    id: m.id,
    name: m.name,
    dirty: m.isDirty(),
    active: m.id === project.activeAlternativeId,
  }));
}

let status: ProjectStatus = {
  hasProject: false,
  projectId: null,
  number: null,
  description: "",
  dirty: false,
  fileHint: null,
  header: null,
  lastError: null,
  lastMessage: null,
  recent: getRecentProjects(),
  recoveryOffer: null,
  ...emptyAltStatus(),
};

function emit() {
  for (const l of listeners) l();
}

function toHeader(project: StudioProject): SharedProject {
  return {
    id: project.id,
    number: project.number,
    name:
      project.description ||
      getCadScene().projectName ||
      `Project ${project.number}`,
    description: project.description,
    roomIds: [],
    dirty: project.isDirty(),
  };
}

function syncFromManager(message?: string | null, error?: string | null) {
  const project = manager.getCurrent();
  const recoveryOffer = status.recoveryOffer;
  if (!project) {
    status = {
      hasProject: false,
      projectId: null,
      number: null,
      description: "",
      dirty: false,
      fileHint: lastDownloadName,
      header: null,
      lastError: error ?? null,
      lastMessage: message ?? null,
      recent: getRecentProjects(),
      recoveryOffer,
      ...emptyAltStatus(),
    };
  } else {
    status = {
      hasProject: true,
      projectId: project.id,
      number: project.number,
      description: project.description,
      dirty: project.isDirty(),
      fileHint:
        lastDownloadName ??
        makeStudioCadDownloadName(
          project.description || getCadScene().projectName,
        ),
      header: toHeader(project),
      lastError: error ?? null,
      lastMessage: message ?? null,
      recent: getRecentProjects(),
      alternatives: listAlternatives(project),
      activeAlternativeId: project.activeAlternativeId,
      recoveryOffer,
    };
  }
  emit();
}

function setRecoveryOffer(offer: AutosaveRecoveryOffer | null) {
  if (status.recoveryOffer === offer) return;
  status = { ...status, recoveryOffer: offer };
  emit();
}

/** Ack a clean open so the next mount won't re-offer the same snapshot. */
export function markProjectLastOpen(iso?: string) {
  writeLastOpenAt(iso);
}

function activeOfferForPersist() {
  const shell = useShellModulesStore.getState();
  // Always rebuild a real Offer snapshot from scene + pricing knobs.
  // Version history lite rides in quoteExtras for .scproj / alternatives.
  return capturePricingOfferSnapshot(
    getCadScene().objects,
    shell.getOfferPricingState(),
    { versionHistory: shell.offer.versionHistory ?? [] },
  );
}

function attachmentSnapshotForPersist() {
  const shell = useShellModulesStore.getState();
  return {
    customer: shell.offer.customer,
    attachments: shell.getAttachmentsSnapshot(),
    surveyPhotos: shell.getSurveyPhotosSnapshot(),
    surveyMeasures: shell.getSurveyMeasuresSnapshot(),
    deliveryChecklist: shell.getDeliveryChecklistSnapshot(),
    projectNotes: shell.getProjectNotesSnapshot(),
  };
}

function hydrateAttachmentsFromRefs(args: {
  attachments?: ReturnType<
    ReturnType<typeof useShellModulesStore.getState>["getAttachmentsSnapshot"]
  >;
  surveyPhotos?: ReturnType<
    ReturnType<typeof useShellModulesStore.getState>["getSurveyPhotosSnapshot"]
  >;
  surveyMeasures?: ReturnType<
    ReturnType<typeof useShellModulesStore.getState>["getSurveyMeasuresSnapshot"]
  > | null;
  deliveryChecklist?: ReturnType<
    ReturnType<
      typeof useShellModulesStore.getState
    >["getDeliveryChecklistSnapshot"]
  > | null;
  projectNotes?: ReturnType<
    ReturnType<typeof useShellModulesStore.getState>["getProjectNotesSnapshot"]
  >;
}) {
  const shell = useShellModulesStore.getState();
  if (args.attachments) {
    shell.hydrateAttachmentsMeta(args.attachments);
  }
  if (args.surveyPhotos) {
    useShellModulesStore.setState((s) => ({
      survey: {
        ...s.survey,
        photos: args.surveyPhotos ?? [],
        updatedAt: new Date().toISOString(),
      },
    }));
  }
  if (args.surveyMeasures) {
    shell.hydrateSurveyMeasures(args.surveyMeasures);
  }
  if (args.deliveryChecklist) {
    shell.hydrateDeliveryChecklist(args.deliveryChecklist);
  }
  if (args.projectNotes) {
    shell.hydrateProjectNotes(args.projectNotes);
  }
}

function bindWorkspace(project: StudioProject) {
  const cad = mergeLiveViewpointsIntoScene(getCadScene());
  setCadViewpoints(cad.viewpoints, cad.activeViewpointId);
  const attach = attachmentSnapshotForPersist();
  const workspace = captureCadWorkspace(project.activeAlternativeId, cad, {
    offer: activeOfferForPersist(),
    attachments: attach,
  });
  setAlternativeWorkspace(project, project.activeAlternativeId, workspace);
  const alt = project.milieus.find((m) => m.id === project.activeAlternativeId);
  if (alt) alt.dirty = true;
  project.description = cad.projectName;
}

function applyWorkspaceToEditor(
  workspace: Parameters<typeof restoreCadScene>[0],
  options?: { clearHistory?: boolean; history?: CadHistorySnapshot | null },
) {
  const cad = restoreCadScene(workspace);
  replaceCadScene(cad, { clearHistory: options?.clearHistory ?? true });
  applyViewpointsFromScene(cad);
  if (options?.history !== undefined) {
    restoreHistorySnapshot(options.history);
  } else if (options?.clearHistory !== false) {
    clearHistoryStacks();
  }
  hydrateOfferFromWorkspace(workspace);
  hydrateAttachmentsFromRefs(restoreCadDocumentAttachments(workspace));
}

function resetAlternativeSessionState() {
  historyByAlternative.clear();
}

function hydrateOfferFromWorkspace(workspace: {
  offer: unknown;
} | null | undefined) {
  if (!workspace) return;
  try {
    const offer = restoreCadOffer(workspace as Parameters<typeof restoreCadOffer>[0]);
    useShellModulesStore.getState().hydrateFromPricingOffer(offer);
  } catch {
    /* empty / legacy offer slot — leave UI knobs as-is */
  }
}

function collectAlternativeSlots(project: StudioProject): StudioCadAlternativeSlot[] {
  bindWorkspace(project);
  return project.milieus.map((m) => {
    const ws = getAlternativeWorkspace(project, m.id);
    let scene = getCadScene();
    let offer: StudioCadAlternativeSlot["offer"];
    if (m.id === project.activeAlternativeId) {
      scene = getCadScene();
      offer = activeOfferForPersist();
    } else if (ws && isCadWorkspace(ws)) {
      try {
        scene = restoreCadScene(ws);
      } catch {
        scene = getCadScene();
      }
      offer = ws.offer;
    }
    return {
      id: m.id,
      name: m.name,
      scene: structuredClone(scene),
      offer,
    };
  });
}

function snapshotDoc(): StudioCadProjectFile {
  const scene = mergeLiveViewpointsIntoScene(getCadScene());
  setCadViewpoints(scene.viewpoints, scene.activeViewpointId);
  const project = manager.getCurrent();
  const alternatives = project ? collectAlternativeSlots(project) : undefined;
  const attach = attachmentSnapshotForPersist();
  let brandingMeta: ReturnType<
    ReturnType<typeof useShellModulesStore.getState>["getBrandingSnapshot"]
  > | undefined;
  try {
    brandingMeta = useShellModulesStore.getState().getBrandingSnapshot();
  } catch {
    brandingMeta = undefined;
  }
  return buildStudioCadProjectFile({
    scene,
    meta: {
      id: fileMeta?.id ?? project?.id,
      number: fileMeta?.number ?? project?.number,
      name: scene.projectName || project?.description || fileMeta?.name,
      description: project?.description ?? fileMeta?.description ?? "",
      customer: attach.customer,
      ...(brandingMeta ? { branding: brandingMeta } : {}),
    },
    catalogMacros: getProjectMacros(),
    alternatives,
    activeAlternativeId: project?.activeAlternativeId,
    attachments: attach.attachments,
    surveyPhotos: attach.surveyPhotos,
    surveyMeasures: attach.surveyMeasures,
    deliveryChecklist: attach.deliveryChecklist,
    projectNotes: attach.projectNotes,
    appPrefs: getAppPrefsSnapshot(),
  });
}

function syncKanbanFromMeta(
  meta: StudioCadProjectMeta,
  fileName?: string | null,
) {
  try {
    useShellModulesStore.getState().upsertKanbanCard({
      projectId: meta.id,
      name: meta.name,
      fileName: fileName ?? lastDownloadName ?? "",
    });
  } catch {
    /* store may be unavailable in non-browser */
  }
}

function rememberDownload(fileName: string, doc: StudioCadProjectFile) {
  lastDownloadName = fileName;
  fileMeta = doc.meta;
  persistDownloadName(fileName);
  pushRecentProject({
    id: doc.meta.id,
    name: doc.meta.name,
    fileName,
    savedAt: doc.meta.savedAt,
  });
  syncKanbanFromMeta(doc.meta, fileName);
  writeAutosaveDocument(doc);
}

function slotFromAlternative(
  project: StudioProject,
  alternativeId: string,
): StudioCadAlternativeSlot | null {
  const alt = project.milieus.find((m) => m.id === alternativeId);
  if (!alt) return null;
  if (alternativeId === project.activeAlternativeId) {
    return {
      id: alt.id,
      name: alt.name,
      scene: structuredClone(getCadScene()),
      offer: activeOfferForPersist(),
    };
  }
  const ws = getAlternativeWorkspace(project, alternativeId);
  if (!ws || !isCadWorkspace(ws)) return null;
  try {
    return {
      id: alt.id,
      name: alt.name,
      scene: restoreCadScene(ws),
      offer: ws.offer,
    };
  } catch {
    return null;
  }
}

/**
 * Download a deep-cloned copy of the current project as `.scproj`
 * (alternatives + offers). Does not replace the open session.
 * Local only — not Flex Cloud.
 */
export function copyCurrentProjectDownload(): boolean {
  try {
    const project = ensureProject();
    bindWorkspace(project);
    const src = snapshotDoc();
    const cloned = cloneStudioCadProjectDocument(src, { nameSuffix: " (copy)" });

    const tmp = createProjectManager();
    const opened = tmp.open(cloned.meta.number);
    if (!opened.ok) {
      const name = makeStudioCadDownloadName(cloned.meta.name);
      downloadTextFile(serializeStudioCadProjectFile(cloned), name);
      useShellModulesStore.getState().upsertKanbanCard({
        projectId: cloned.meta.id,
        name: cloned.meta.name,
        fileName: name,
        status: "lead",
      });
      syncFromManager(`Copied project as ${name} (StudioCad JSON fallback)`);
      return true;
    }

    const copyProj = opened.value;
    copyProj.description = cloned.meta.name;
    copyProj.milieus = [];
    copyProj.workspaces = {};
    const slots =
      cloned.alternatives && cloned.alternatives.length > 0
        ? cloned.alternatives
        : [
            {
              id: copyProj.activeAlternativeId,
              name: "Design 1",
              scene: cloned.scene,
              offer: undefined,
            } satisfies StudioCadAlternativeSlot,
          ];
    for (const slot of slots) {
      const alt = addProjectAlternative(copyProj, {
        id: slot.id,
        name: slot.name,
      });
      setAlternativeWorkspace(
        copyProj,
        alt.id,
        captureCadWorkspace(alt.id, slot.scene, {
          offer: (slot.offer as never) ?? null,
        }),
      );
      alt.dirty = false;
    }
    const preferred =
      (cloned.activeAlternativeId &&
        copyProj.milieus.find((m) => m.id === cloned.activeAlternativeId)) ||
      copyProj.milieus[0];
    if (preferred) copyProj.setCurrentAlternative(preferred);
    copyProj.dirty = false;

    const scprojName = makeProjectFileName(copyProj.number);
    downloadTextFile(tmp.serialize(copyProj), scprojName);
    /* Also write full alternatives envelope for re-open fidelity. */
    const jsonName = makeStudioCadDownloadName(cloned.meta.name);
    downloadTextFile(serializeStudioCadProjectFile(cloned), jsonName);

    useShellModulesStore.getState().upsertKanbanCard({
      projectId: cloned.meta.id,
      name: cloned.meta.name,
      fileName: scprojName,
      status: "lead",
    });
    pushRecentProject({
      id: cloned.meta.id,
      name: cloned.meta.name,
      fileName: scprojName,
      savedAt: cloned.meta.savedAt,
    });
    syncFromManager(
      `Copied project → ${scprojName} (+ ${jsonName}). Local only — not Flex Cloud.`,
    );
    return true;
  } catch (e) {
    syncFromManager(
      null,
      e instanceof Error ? e.message : "Copy project failed",
    );
    return false;
  }
}

/**
 * Copy the active (or given) design alternative into another project file:
 * deep-clones scene+offer, appends as a new alternative, downloads the
 * modified target. Current session is unchanged.
 */
export async function copyDesignIntoProjectFile(
  targetFile: File,
  sourceAlternativeId?: string,
): Promise<boolean> {
  try {
    const project = ensureProject();
    bindWorkspace(project);
    const srcId = sourceAlternativeId ?? project.activeAlternativeId;
    const slot = slotFromAlternative(project, srcId);
    if (!slot) {
      syncFromManager(null, "Source design alternative not found");
      return false;
    }

    const text = await targetFile.text();
    let targetDoc: StudioCadProjectFile | null = null;
    const parsed = parseStudioCadProjectFile(text);
    if (parsed.ok) {
      targetDoc = parsed.value;
    } else {
      /* Fall back: Codex .scproj — lift milieus/workspaces without activating. */
      const tmp = createProjectManager();
      const result = tmp.deserialize(text, { activate: false });
      if (!result.ok) {
        syncFromManager(
          null,
          `Target project: ${parsed.error}; scproj: ${result.error}`,
        );
        return false;
      }
      const tp = result.value;
      const altSlots: StudioCadAlternativeSlot[] = [];
      for (const m of tp.milieus) {
        const ws = getAlternativeWorkspace(tp, m.id);
        if (ws && isCadWorkspace(ws)) {
          try {
            altSlots.push({
              id: m.id,
              name: m.name,
              scene: restoreCadScene(ws),
              offer: ws.offer,
            });
          } catch {
            /* skip broken workspace */
          }
        }
      }
      if (altSlots.length === 0 && tp.workspace && isCadWorkspace(tp.workspace)) {
        altSlots.push({
          id: tp.activeAlternativeId || "alt-1",
          name: "Design 1",
          scene: restoreCadScene(tp.workspace),
          offer: tp.workspace.offer,
        });
      }
      if (altSlots.length === 0) {
        syncFromManager(null, "Target .scproj has no CadShell scene to merge into");
        return false;
      }
      targetDoc = buildStudioCadProjectFile({
        scene: altSlots[0]!.scene,
        meta: {
          id: tp.id,
          number: tp.number,
          name: tp.description || `Project ${tp.number}`,
          description: tp.description,
        },
        alternatives: altSlots,
        activeAlternativeId: tp.activeAlternativeId,
      });
    }

    const merged = appendAlternativeToProjectDocument(targetDoc, slot, {
      name: `${slot.name} (from ${project.description || getCadScene().projectName})`,
    });
    let outName = targetFile.name.replace(/\.(scproj)$/i, STUDIOCAD_PROJECT_EXT);
    if (!/\.(studiocad\.json|json)$/i.test(outName)) {
      outName = makeStudioCadDownloadName(merged.meta.name);
    }
    if (
      !outName.toLowerCase().includes("copy") &&
      !outName.includes("with-design")
    ) {
      outName = outName.replace(
        STUDIOCAD_PROJECT_EXT,
        `-with-design${STUDIOCAD_PROJECT_EXT}`,
      );
    }
    downloadTextFile(serializeStudioCadProjectFile(merged), outName);
    syncFromManager(
      `Copied design "${slot.name}" into ${outName}. Local only — not Flex Cloud.`,
    );
    return true;
  } catch (e) {
    syncFromManager(
      null,
      e instanceof Error ? e.message : "Copy design into project failed",
    );
    return false;
  }
}

/**
 * Import a design alternative from another project file into the current
 * project (deep clone scene+offer as a new Wave-4 alternative slot).
 */
export async function importDesignFromProjectFile(
  sourceFile: File,
): Promise<boolean> {
  try {
    const text = await sourceFile.text();
    let alts: StudioCadAlternativeSlot[] = [];
    let activeId: string | undefined;
    const parsed = parseStudioCadProjectFile(text);
    if (parsed.ok) {
      alts = parsed.value.alternatives ?? [];
      activeId = parsed.value.activeAlternativeId;
    } else {
      const tmp = createProjectManager();
      const result = tmp.deserialize(text, { activate: false });
      if (!result.ok) {
        syncFromManager(null, parsed.error);
        return false;
      }
      const sp = result.value;
      activeId = sp.activeAlternativeId;
      for (const m of sp.milieus) {
        const ws = getAlternativeWorkspace(sp, m.id);
        if (ws && isCadWorkspace(ws)) {
          try {
            alts.push({
              id: m.id,
              name: m.name,
              scene: restoreCadScene(ws),
              offer: ws.offer,
            });
          } catch {
            /* skip */
          }
        }
      }
      if (alts.length === 0 && sp.workspace && isCadWorkspace(sp.workspace)) {
        alts.push({
          id: sp.activeAlternativeId || "alt-1",
          name: "Design 1",
          scene: restoreCadScene(sp.workspace),
          offer: sp.workspace.offer,
        });
      }
    }
    if (alts.length === 0) {
      syncFromManager(null, "Source file has no design alternatives");
      return false;
    }
    let pick = alts.find((a) => a.id === activeId) ?? alts[0]!;
    if (alts.length > 1) {
      const labels = alts.map((a, i) => `${i + 1}. ${a.name}`).join("\n");
      const choice = window.prompt(
        `Import which design?\n${labels}\n\nEnter number (1–${alts.length}):`,
        "1",
      );
      if (choice == null) {
        syncFromManager("Import design cancelled");
        return false;
      }
      const idx = Math.max(1, Math.min(alts.length, Number(choice) || 1)) - 1;
      pick = alts[idx]!;
    }

    const project = ensureProject();
    bindWorkspace(project);
    historyByAlternative.set(
      project.activeAlternativeId,
      captureHistorySnapshot(),
    );
    const cloned = cloneAlternativeSlot(pick, {
      name: `${pick.name} (imported)`,
    });
    const alt = addProjectAlternative(project, {
      id: cloned.id,
      name: cloned.name,
    });
    setAlternativeWorkspace(
      project,
      alt.id,
      captureCadWorkspace(alt.id, cloned.scene, {
        offer: (cloned.offer as never) ?? null,
      }),
    );
    markProjectDirty(project);
    switchDesignAlternative(alt.id, { force: true });
    syncFromManager(
      `Imported design "${cloned.name}" from ${sourceFile.name}. Local only.`,
    );
    return true;
  } catch (e) {
    syncFromManager(
      null,
      e instanceof Error ? e.message : "Import design failed",
    );
    return false;
  }
}

/** Soft-delete a Kanban / recent project entry into local trash (not cloud). */
export function softDeleteLocalProject(projectId: string): boolean {
  try {
    const shell = useShellModulesStore.getState();
    const card = shell.kanbanCards.find((c) => c.projectId === projectId);
    if (card) {
      shell.softDeleteKanbanCard(card.id);
    } else {
      const recent = removeRecentProject(projectId);
      shell.pushTrashEntry({
        kind: "project",
        name: recent?.name ?? projectId,
        projectId,
        fileName: recent?.fileName,
        kanbanStatus: "lead",
      });
    }
    removeRecentProject(projectId);
    syncFromManager(`Moved project to local trash`);
    return true;
  } catch (e) {
    syncFromManager(
      null,
      e instanceof Error ? e.message : "Soft-delete project failed",
    );
    return false;
  }
}

/**
 * Restore a trash entry. Project meta → Kanban/recent; alternative → re-add
 * to the open project (Wave-4 alternatives mechanism).
 */
export function restoreFromLocalTrash(trashId: string): boolean {
  try {
    const shell = useShellModulesStore.getState();
    const entry = shell.getTrashEntry(trashId);
    if (!entry) {
      syncFromManager(null, "Trash entry not found");
      return false;
    }

    if (entry.kind === "project") {
      const restored = shell.restoreTrashEntry(trashId);
      if (!restored) return false;
      if (restored.projectId) {
        pushRecentProject({
          id: restored.projectId,
          name: restored.name,
          fileName: restored.fileName || `${restored.name}${STUDIOCAD_PROJECT_EXT}`,
          savedAt: new Date().toISOString(),
        });
      }
      syncFromManager(`Restored project "${entry.name}" from local trash`);
      return true;
    }

    if (entry.kind === "alternative" && entry.alternativeJson) {
      let slot: StudioCadAlternativeSlot;
      try {
        slot = JSON.parse(entry.alternativeJson) as StudioCadAlternativeSlot;
      } catch {
        syncFromManager(null, "Trash alternative payload corrupt");
        return false;
      }
      const project = ensureProject();
      bindWorkspace(project);
      const cloned = cloneAlternativeSlot(slot, {
        name: slot.name,
        id: slot.id,
      });
      /* Avoid id collision with living alts. */
      if (project.milieus.some((m) => m.id === cloned.id)) {
        const fresh = cloneAlternativeSlot(slot, {
          name: `${slot.name} (restored)`,
        });
        Object.assign(cloned, fresh);
      }
      const alt = addProjectAlternative(project, {
        id: cloned.id,
        name: cloned.name,
      });
      const seedWs = captureCadWorkspace(alt.id, cloned.scene, {
        offer: (cloned.offer as never) ?? null,
      });
      setAlternativeWorkspace(project, alt.id, seedWs);
      markProjectDirty(project);
      shell.purgeTrashEntry(trashId);
      syncFromManager(`Restored design "${cloned.name}" from local trash`);
      return true;
    }

    shell.purgeTrashEntry(trashId);
    syncFromManager(null, "Nothing to restore for this trash entry");
    return false;
  } catch (e) {
    syncFromManager(
      null,
      e instanceof Error ? e.message : "Restore from trash failed",
    );
    return false;
  }
}

function applyStudioCadDoc(doc: StudioCadProjectFile, message: string) {
  fileMeta = doc.meta;
  resetAlternativeSessionState();
  setProjectMacros(doc.catalogMacros ?? []);
  useShellModulesStore.getState().setOfferCustomer(doc.meta.customer ?? DEFAULT_CUSTOMER);
  if (doc.appPrefs) {
    useGlobalSettingsStore.getState().hydrateFromPrefs(doc.appPrefs);
  }
  const docAttach = {
    customer: doc.meta.customer,
    attachments: doc.attachments ?? [],
    surveyPhotos: doc.surveyPhotos ?? [],
    surveyMeasures: doc.surveyMeasures ?? null,
    deliveryChecklist: doc.deliveryChecklist ?? null,
    projectNotes: doc.projectNotes ?? [],
  };
  hydrateAttachmentsFromRefs(docAttach);
  try {
    if (doc.meta.branding) {
      useShellModulesStore.getState().hydrateBranding(doc.meta.branding);
    }
  } catch {
    /* branding hydrate optional */
  }

  void manager.close();
  const n =
    doc.meta.number && doc.meta.number > 0
      ? doc.meta.number
      : manager.nextProjectNumber();
  const opened = manager.open(n);
  if (!opened.ok) {
    replaceCadScene(doc.scene, { clearHistory: true });
    applyLightingPreset(doc.lightingPreset);
    applyViewpointsFromScene(doc.scene);
    clearHistoryStacks();
    writeAutosaveDocument(doc);
    syncFromManager(message, opened.error);
    return;
  }

  const project = opened.value;
  project.description = doc.meta.name || doc.scene.projectName;

  const slots =
    doc.alternatives && doc.alternatives.length > 0
      ? doc.alternatives
      : [
          {
            id: project.activeAlternativeId,
            name: "Design 1",
            scene: doc.scene,
            offer: undefined,
          } satisfies StudioCadAlternativeSlot,
        ];

  project.milieus = [];
  project.workspaces = {};
  for (const slot of slots) {
    const alt = addProjectAlternative(project, {
      id: slot.id,
      name: slot.name,
    });
    const ws = captureCadWorkspace(alt.id, slot.scene, {
      offer: slot.offer ?? null,
      attachments: docAttach,
    });
    setAlternativeWorkspace(project, alt.id, ws);
    alt.dirty = false;
  }
  if (project.milieus.length === 0) {
    const fallback = addProjectAlternative(project, {
      id: "alt-1",
      name: "Design 1",
      workspace: captureCadWorkspace("alt-1", doc.scene, {
        offer: null,
        attachments: docAttach,
      }),
    });
    project.setCurrentAlternative(fallback);
  }

  const preferred =
    (doc.activeAlternativeId &&
      project.milieus.find((m) => m.id === doc.activeAlternativeId)) ||
    project.milieus[0]!;
  project.setCurrentAlternative(preferred);

  const activeWs =
    getAlternativeWorkspace(project, preferred.id) ??
    captureCadWorkspace(preferred.id, doc.scene, {
      offer: null,
      attachments: docAttach,
    });
  applyWorkspaceToEditor(activeWs, { clearHistory: true, history: null });
  applyLightingPreset(doc.lightingPreset);
  project.dirty = false;
  for (const alt of project.milieus) alt.dirty = false;

  writeAutosaveDocument(doc);
  syncKanbanFromMeta(doc.meta, lastDownloadName);
  syncFromManager(message);
}

/** Ensure a project session exists (opens next number if none). */
export function ensureProject(description?: string): StudioProject {
  let project = manager.getCurrent();
  if (!project) {
    const n = manager.nextProjectNumber();
    const opened = manager.open(n);
    if (!opened.ok) throw new Error(opened.error);
    project = opened.value;
    project.description = description ?? getCadScene().projectName;
    setProjectName(project.description || `Project ${project.number}`);
    fileMeta = {
      id: project.id,
      number: project.number,
      name: project.description,
      description: project.description,
      savedAt: new Date().toISOString(),
      app: "studiocad-cad-shell",
    };
  }
  bindWorkspace(project);
  syncFromManager(status.lastMessage ?? "Project ready");
  return project;
}

/** Design → New: empty room + fresh session (single Design 1 alternative). */
export function newProject(projectName = "Untitled project"): void {
  const name = projectName.trim() || "Untitled project";
  resetAlternativeSessionState();
  clearProjectMacros();
  useShellModulesStore.getState().setOfferCustomer(DEFAULT_CUSTOMER);
  const empty = createEmptyProjectScene(name, "Room 1", { blankPerimeter: true });
  replaceCadScene(empty, { clearHistory: true });
  applyGlobalDefaultsToScene({ applyLayers: true });
  applyViewpointsFromScene(empty);
  void manager.close();
  const n = manager.nextProjectNumber();
  const opened = manager.open(n);
  if (!opened.ok) {
    syncFromManager(null, opened.error);
    return;
  }
  const project = opened.value;
  project.description = name;
  setProjectName(name);
  bindWorkspace(project);
  markProjectDirty(project);
  fileMeta = {
    id: project.id,
    number: project.number,
    name,
    description: name,
    savedAt: new Date().toISOString(),
    app: "studiocad-cad-shell",
  };
  lastDownloadName = null;
  persistDownloadName(null);
  writeAutosaveDocument(snapshotDoc());
  if (fileMeta) syncKanbanFromMeta(fileMeta, null);
  setRecoveryOffer(null);
  writeLastOpenAt();
  syncFromManager(`New project ${name}`);
}

/** Attach current CadShell scene onto the active project and mark dirty. */
export function touchProjectFromScene(): void {
  const project = manager.getCurrent();
  if (!project) return;
  bindWorkspace(project);
  markProjectDirty(project);
  scheduleAutosave();
  syncFromManager();
}

/**
 * Design → Save / toolbar floppy / Ctrl+S:
 * download Codex-compatible `.scproj` (CadScene in ProjectWorkspace) via
 * `@studiocad/project` serialize. Local `.studiocad.json` autosave still runs.
 */
export function saveProject(): boolean {
  try {
    const project = ensureProject();
    bindWorkspace(project);
    markProjectDirty(project);
    const saved = manager.saveCurrent();
    if (!saved.ok) {
      syncFromManager(null, saved.error);
      return false;
    }
    bindWorkspace(saved.value);
    saved.value.dirty = false;
    for (const alt of saved.value.milieus) alt.dirty = false;

    const scprojName = makeProjectFileName(saved.value.number);
    try {
      useShellModulesStore.getState().appendAutoProjectNote({
        source: "save",
        projectId: saved.value.id,
        text: `Project saved (${scprojName})`,
      });
      /* Re-bind so the throttled stub rides in the download / autosave. */
      bindWorkspace(saved.value);
    } catch {
      /* changelog stub optional */
    }
    downloadTextFile(manager.serialize(saved.value), scprojName);

    const doc = snapshotDoc();
    writeAutosaveDocument(doc);
    fileMeta = {
      id: saved.value.id,
      number: saved.value.number,
      name: saved.value.description || doc.meta.name,
      description: saved.value.description,
      savedAt: new Date().toISOString(),
      app: "studiocad-cad-shell",
    };
    pushRecentProject({
      id: fileMeta.id,
      name: fileMeta.name,
      fileName: scprojName,
      savedAt: fileMeta.savedAt,
    });
    syncKanbanFromMeta(fileMeta, scprojName);
    lastDownloadName = scprojName;
    persistDownloadName(scprojName);
    syncFromManager(`Saved ${scprojName}`);
    return true;
  } catch (e) {
    syncFromManager(null, e instanceof Error ? e.message : "Save failed");
    return false;
  }
}

/** Design → Save As: prompt for file name, then download. */
export function saveProjectAs(): boolean {
  try {
    ensureProject();
    const doc = snapshotDoc();
    const suggested =
      lastDownloadName ??
      makeStudioCadDownloadName(doc.meta.name || doc.scene.projectName);
    const typed = window.prompt("Save project as:", suggested);
    if (typed == null) {
      syncFromManager("Save As cancelled");
      return false;
    }
    let name = typed.trim() || suggested;
    if (!/\.(studiocad\.json|json)$/i.test(name)) {
      name = `${name.replace(/\.+$/, "")}${STUDIOCAD_PROJECT_EXT}`;
    }
    const project = manager.getCurrent();
    if (project) {
      try {
        useShellModulesStore.getState().appendAutoProjectNote({
          source: "save",
          projectId: project.id,
          text: `Project saved as (${name})`,
        });
      } catch {
        /* changelog stub optional */
      }
      bindWorkspace(project);
      markProjectDirty(project);
      const saved = manager.saveCurrent();
      if (saved.ok) {
        bindWorkspace(saved.value);
        saved.value.dirty = false;
        for (const alt of saved.value.milieus) alt.dirty = false;
      }
    }
    const fresh = snapshotDoc();
    downloadTextFile(serializeStudioCadProjectFile(fresh), name);
    rememberDownload(name, fresh);
    syncFromManager(`Saved as ${name}`);
    return true;
  } catch (e) {
    syncFromManager(null, e instanceof Error ? e.message : "Save As failed");
    return false;
  }
}

function looksLikeScproj(parsed: unknown): boolean {
  if (!parsed || typeof parsed !== "object") return false;
  const o = parsed as Record<string, unknown>;
  return (
    typeof o.schemaVersion === "number" &&
    (typeof o.number === "number" || typeof o.numberString === "string") &&
    o.kind !== STUDIOCAD_PROJECT_KIND
  );
}

/** Design → Open: .studiocad.json / .json / .scproj. */
export async function openProjectFromFile(file: File): Promise<boolean> {
  try {
    const text = await file.text();

    const cadParse = parseStudioCadProjectFile(text);
    if (cadParse.ok) {
      lastDownloadName = file.name;
      persistDownloadName(file.name);
      applyStudioCadDoc(
        cadParse.value,
        `Opened ${file.name}${cadParse.source === "legacy-scene" ? " (legacy scene)" : ""}`,
      );
      pushRecentProject({
        id: cadParse.value.meta.id,
        name: cadParse.value.meta.name,
        fileName: file.name,
        savedAt: cadParse.value.meta.savedAt,
      });
      setRecoveryOffer(null);
      writeLastOpenAt();
      syncFromManager(
        `Opened ${file.name}${cadParse.source === "legacy-scene" ? " (legacy scene)" : ""}`,
      );
      return true;
    }

    let parsed: unknown = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      syncFromManager(null, cadParse.error);
      return false;
    }
    if (!looksLikeScproj(parsed)) {
      syncFromManager(null, cadParse.error);
      return false;
    }

    const result = manager.deserialize(text, { activate: true });
    if (!result.ok) {
      syncFromManager(null, result.error);
      return false;
    }
    const project = result.value;
    resetAlternativeSessionState();
    const customer = restoreCadDocumentAttachments(project.workspace).customer;
    useShellModulesStore.getState().setOfferCustomer(customer ?? DEFAULT_CUSTOMER);
    if (project.workspace && isCadWorkspace(project.workspace)) {
      applyWorkspaceToEditor(project.workspace, {
        clearHistory: true,
        history: null,
      });
    } else if (project.description) {
      setProjectName(project.description);
      clearHistoryStacks();
    }
    fileMeta = {
      id: project.id,
      number: project.number,
      name: project.description || getCadScene().projectName,
      description: project.description,
      savedAt: new Date().toISOString(),
      app: "studiocad-cad-shell",
    };
    lastDownloadName = file.name.endsWith(STUDIOCAD_PROJECT_EXT)
      ? file.name
      : makeStudioCadDownloadName(fileMeta.name);
    persistDownloadName(lastDownloadName);
    writeAutosaveDocument(snapshotDoc());
    pushRecentProject({
      id: fileMeta.id,
      name: fileMeta.name,
      fileName: file.name,
      savedAt: fileMeta.savedAt,
    });
    setRecoveryOffer(null);
    writeLastOpenAt();
    syncFromManager(`Opened ${makeProjectFileName(project.number)}`);
    return true;
  } catch (e) {
    syncFromManager(null, e instanceof Error ? e.message : "Open failed");
    return false;
  }
}

function scheduleAutosave() {
  if (typeof window === "undefined") return;
  /* Pause while recovery banner is up — do not clobber recoverable snapshots. */
  if (status.recoveryOffer) return;
  if (autosaveTimer != null) window.clearTimeout(autosaveTimer);
  autosaveTimer = window.setTimeout(() => {
    autosaveTimer = null;
    if (status.recoveryOffer) return;
    try {
      writeAutosaveDocument(snapshotDoc());
    } catch {
      /* ignore */
    }
  }, getAutosaveIntervalMs());
}

function isNewerThanLastOpen(iso: string, lastOpenMs: number): boolean {
  const t = Date.parse(iso);
  return Number.isFinite(t) && t > lastOpenMs;
}

/**
 * On CadShell load: if localStorage autosave or vault backup is newer than
 * last clean open, set `recoveryOffer` for the TitleBar banner (no auto-apply).
 * Returns true when a recovery offer is pending.
 */
export async function probeAutosaveRecovery(): Promise<boolean> {
  const lastOpenRaw = readLastOpenAt();
  const lastOpenMs = lastOpenRaw ? Date.parse(lastOpenRaw) : 0;
  const lastOpenSafe = Number.isFinite(lastOpenMs) ? lastOpenMs : 0;

  type Candidate = AutosaveRecoveryOffer & { ms: number };
  const candidates: Candidate[] = [];

  const autosave = readAutosaveDocument();
  if (autosave?.ok) {
    const savedAt = autosave.value.meta.savedAt;
    if (isNewerThanLastOpen(savedAt, lastOpenSafe)) {
      candidates.push({
        source: "autosave",
        savedAt,
        projectName:
          autosave.value.meta.name ||
          autosave.value.scene.projectName ||
          "Untitled",
        ms: Date.parse(savedAt),
      });
    }
  }

  try {
    const { getLatestProjectBackup } = await import("./projectBackup.js");
    const latest = await getLatestProjectBackup();
    if (latest && isNewerThanLastOpen(latest.createdAt, lastOpenSafe)) {
      candidates.push({
        source: "backup",
        savedAt: latest.createdAt,
        projectName: latest.projectName || "Untitled",
        backupId: latest.id,
        ms: Date.parse(latest.createdAt),
      });
    }
  } catch {
    /* vault unavailable — autosave-only probe still ok */
  }

  candidates.sort((a, b) => b.ms - a.ms);
  const best = candidates[0];
  if (!best) {
    setRecoveryOffer(null);
    writeLastOpenAt();
    return false;
  }

  setRecoveryOffer({
    source: best.source,
    savedAt: best.savedAt,
    projectName: best.projectName,
    ...(best.backupId ? { backupId: best.backupId } : {}),
  });
  return true;
}

/** Apply the pending recovery offer (autosave or vault backup). */
export async function restoreRecoveryOffer(): Promise<boolean> {
  const offer = status.recoveryOffer;
  if (!offer) return false;

  if (offer.source === "autosave") {
    const ok = restoreAutosaveIfPresent();
    if (!ok) {
      syncFromManager(null, "Autosave restore failed");
      return false;
    }
    setRecoveryOffer(null);
    writeLastOpenAt();
    syncFromManager("Restored autosave");
    return true;
  }

  if (offer.source === "backup" && offer.backupId) {
    const ok = await restoreProjectBackupById(offer.backupId);
    if (!ok) return false;
    setRecoveryOffer(null);
    writeLastOpenAt();
    return true;
  }

  syncFromManager(null, "Nothing to restore");
  return false;
}

/**
 * Dismiss recovery banner without applying. Keeps autosave + vault intact.
 */
export function dismissRecoveryOffer(): void {
  if (!status.recoveryOffer) return;
  setRecoveryOffer(null);
  writeLastOpenAt();
  syncFromManager("Recovery dismissed");
}

/**
 * Restore localStorage autosave into the scene (undo stacks cleared).
 * Returns true when a snapshot was applied.
 * Prefer `restoreRecoveryOffer` for the load-time banner path.
 */
export function restoreAutosaveIfPresent(): boolean {
  const result = readAutosaveDocument();
  if (!result || !result.ok) return false;
  applyStudioCadDoc(result.value, "Restored autosave");
  writeLastOpenAt();
  return true;
}

/** Debounced localStorage autosave on scene + lighting changes. */
export function startProjectAutosave(): () => void {
  if (autosaveStarted) {
    return () => undefined;
  }
  autosaveStarted = true;

  const offScene = subscribeCadScene(() => scheduleAutosave());
  const offCustomer = useShellModulesStore.subscribe((state, previous) => {
    if (state.offer.customer !== previous.offer.customer) scheduleAutosave();
  });
  const offPersp = usePerspectiveStore.subscribe((s, prev) => {
    if (s.lightingPreset !== prev.lightingPreset) scheduleAutosave();
    if (
      s.viewpoints !== prev.viewpoints ||
      s.activeViewpointId !== prev.activeViewpointId
    ) {
      setCadViewpoints(s.viewpoints, s.activeViewpointId);
      scheduleAutosave();
    }
  });
  /* Seed CadScene from live Perspective bookmarks once. */
  {
    const persp = usePerspectiveStore.getState();
    setCadViewpoints(persp.viewpoints, persp.activeViewpointId);
  }
  scheduleAutosave();

  return () => {
    offScene();
    offCustomer();
    offPersp();
    if (autosaveTimer != null) window.clearTimeout(autosaveTimer);
    autosaveStarted = false;
  };
}

/** Snapshot current CAD scene as a StudioCad project file (cloud / export). */
export function exportStudioCadSnapshot(): StudioCadProjectFile {
  return snapshotDoc();
}

/** Design → Save local backup (W9-E). Returns meta or null on failure. */
export async function saveProjectBackupNow(opts?: {
  note?: string;
  alsoDownload?: boolean;
}): Promise<import("./projectBackup.js").ProjectBackupMeta | null> {
  try {
    ensureProject();
    const doc = snapshotDoc();
    const { storeProjectBackup } = await import("./projectBackup.js");
    const meta = await storeProjectBackup(doc, {
      note: opts?.note,
      alsoDownload: opts?.alsoDownload ?? false,
    });
    syncFromManager(`Backup saved · ${meta.fileName}`);
    return meta;
  } catch (e) {
    syncFromManager(
      null,
      e instanceof Error ? e.message : "Backup save failed",
    );
    return null;
  }
}

/** Restore a vault backup into the editor (W9-E). */
export async function restoreProjectBackupById(id: string): Promise<boolean> {
  try {
    const { getProjectBackup, parseBackupJson } = await import(
      "./projectBackup.js"
    );
    const row = await getProjectBackup(id);
    if (!row) {
      syncFromManager(null, "Backup not found");
      return false;
    }
    const parsed = parseBackupJson(row.jsonText);
    if (!parsed.ok) {
      syncFromManager(null, parsed.error);
      return false;
    }
    applyStudioCadDoc(parsed.value, `Restored backup ${row.fileName}`);
    syncFromManager(`Restored backup ${row.fileName}`);
    return true;
  } catch (e) {
    syncFromManager(
      null,
      e instanceof Error ? e.message : "Backup restore failed",
    );
    return false;
  }
}

/** Replace scene from a parsed StudioCad project document (cloud pull). */
export function importStudioCadDocument(
  doc: StudioCadProjectFile,
  message = "Imported project",
): void {
  applyStudioCadDoc(doc, message);
}

/**
 * Switch the active design alternative.
 *
 * Parks the live CadScene + offer into `workspaces[current]`, restores the
 * target workspace into the editor, and swaps undo/redo stacks so the active
 * alt keeps its edit history for the session.
 *
 * Undo history is session-only (not in .scproj). Opening a file starts empty
 * stacks. Switching away and back within the same session restores stacks.
 *
 * When the current alt is dirty, prompts before switching (sibling state is
 * still kept in memory either way).
 */
export function switchDesignAlternative(
  alternativeId: string,
  options?: { force?: boolean },
): boolean {
  try {
    const project = ensureProject();
    if (alternativeId === project.activeAlternativeId) {
      syncFromManager("Already on this design");
      return true;
    }
    const target = project.milieus.find((m) => m.id === alternativeId);
    if (!target) {
      syncFromManager(null, "Design alternative not found");
      return false;
    }

    const current = project.milieus.find(
      (m) => m.id === project.activeAlternativeId,
    );
    if (current?.isDirty() && !options?.force) {
      const ok = window.confirm(
        `"${current.name}" has unsaved changes. Switch design anyway?\n\nSibling designs stay in memory until you Save.`,
      );
      if (!ok) {
        syncFromManager("Switch cancelled");
        return false;
      }
    }

    /* Park live editor + history for the current alt. */
    bindWorkspace(project);
    historyByAlternative.set(
      project.activeAlternativeId,
      captureHistorySnapshot(),
    );

    let workspace = getAlternativeWorkspace(project, alternativeId);
    if (!workspace || !isCadWorkspace(workspace)) {
      /* Brand-new empty slot — seed from a blank room under the project name. */
      const seed = createEmptyProjectScene(
        project.description || getCadScene().projectName,
        "Room 1",
        { blankPerimeter: true },
      );
      workspace = captureCadWorkspace(alternativeId, seed, { offer: null });
      setAlternativeWorkspace(project, alternativeId, workspace);
    }

    project.setCurrentAlternative(target);
    const parked = historyByAlternative.get(alternativeId) ?? null;
    applyWorkspaceToEditor(workspace, {
      clearHistory: true,
      history: parked,
    });
    syncFromManager(`Active design: ${target.name}`);
    return true;
  } catch (e) {
    syncFromManager(
      null,
      e instanceof Error ? e.message : "Failed to switch design",
    );
    return false;
  }
}

/** Duplicate the active (or given) alternative and optionally activate the copy. */
export function duplicateDesignAlternative(
  sourceId?: string,
  options?: { activate?: boolean; name?: string },
): string | null {
  try {
    const project = ensureProject();
    bindWorkspace(project);
    historyByAlternative.set(
      project.activeAlternativeId,
      captureHistorySnapshot(),
    );
    const copy = duplicateProjectAlternative(project, sourceId, {
      name: options?.name,
    });
    markProjectDirty(project);
    if (options?.activate !== false) {
      switchDesignAlternative(copy.id, { force: true });
    } else {
      syncFromManager(`Duplicated design: ${copy.name}`);
    }
    return copy.id;
  } catch (e) {
    syncFromManager(
      null,
      e instanceof Error ? e.message : "Duplicate design failed",
    );
    return null;
  }
}

/** Add a blank design alternative (empty room) and activate it. */
export function addDesignAlternative(name?: string): string | null {
  try {
    const project = ensureProject();
    bindWorkspace(project);
    historyByAlternative.set(
      project.activeAlternativeId,
      captureHistorySnapshot(),
    );
    const seed = createEmptyProjectScene(
      project.description || getCadScene().projectName,
      "Room 1",
      { blankPerimeter: true },
    );
    const alt = addProjectAlternative(project, {
      name: name?.trim() || undefined,
    });
    setAlternativeWorkspace(
      project,
      alt.id,
      captureCadWorkspace(alt.id, seed, { offer: null }),
    );
    markProjectDirty(project);
    switchDesignAlternative(alt.id, { force: true });
    return alt.id;
  } catch (e) {
    syncFromManager(
      null,
      e instanceof Error ? e.message : "Add design failed",
    );
    return null;
  }
}

/** Rename an alternative (defaults to active). */
export function renameDesignAlternative(
  alternativeId?: string,
  name?: string,
): boolean {
  try {
    const project = ensureProject();
    const id = alternativeId ?? project.activeAlternativeId;
    const current = project.milieus.find((m) => m.id === id);
    if (!current) {
      syncFromManager(null, "Design alternative not found");
      return false;
    }
    const next =
      name ??
      window.prompt("Rename design alternative", current.name) ??
      "";
    if (!next.trim()) {
      syncFromManager("Rename cancelled");
      return false;
    }
    if (!renameProjectAlternative(project, id, next)) {
      syncFromManager(null, "Rename failed");
      return false;
    }
    markProjectDirty(project);
    syncFromManager(`Renamed design to ${next.trim()}`);
    return true;
  } catch (e) {
    syncFromManager(
      null,
      e instanceof Error ? e.message : "Rename design failed",
    );
    return false;
  }
}

/**
 * Soft-delete an alternative into local trash (scene+offer snapshot) then
 * remove from the open project. Restore via CRM → Trash. Wave-4 multi-design
 * slots stay the in-file mechanism for living alternatives.
 */
export function deleteDesignAlternative(alternativeId?: string): boolean {
  try {
    const project = ensureProject();
    const id = alternativeId ?? project.activeAlternativeId;
    const target = project.milieus.find((m) => m.id === id);
    if (!target) {
      syncFromManager(null, "Design alternative not found");
      return false;
    }
    if (project.milieus.length <= 1) {
      syncFromManager(null, "Cannot delete the only design alternative");
      return false;
    }
    const dirtyNote = target.isDirty() ? " It has unsaved changes." : "";
    const ok = window.confirm(
      `Move design "${target.name}" to local trash?${dirtyNote}\n\nRestore from CRM → Trash (local only — not Flex Cloud).`,
    );
    if (!ok) {
      syncFromManager("Delete cancelled");
      return false;
    }

    const wasActive = project.activeAlternativeId === id;
    if (wasActive) {
      bindWorkspace(project);
      historyByAlternative.set(id, captureHistorySnapshot());
    } else {
      bindWorkspace(project);
    }

    const slot = slotFromAlternative(project, id);
    if (slot) {
      useShellModulesStore.getState().pushTrashEntry({
        kind: "alternative",
        name: target.name,
        projectId: project.id,
        sourceProjectId: project.id,
        sourceProjectName: project.description || getCadScene().projectName,
        alternativeJson: JSON.stringify(cloneAlternativeSlot(slot, {
          name: target.name,
          id: slot.id,
        })),
      });
    }

    const fallback = project.milieus.find((m) => m.id !== id);
    const removed = removeProjectAlternative(project, id, fallback?.id);
    if (!removed.ok) {
      syncFromManager(null, removed.error);
      return false;
    }
    historyByAlternative.delete(id);
    markProjectDirty(project);

    if (wasActive) {
      const nextId = project.activeAlternativeId;
      const ws = getAlternativeWorkspace(project, nextId);
      if (ws && isCadWorkspace(ws)) {
        applyWorkspaceToEditor(ws, {
          clearHistory: true,
          history: historyByAlternative.get(nextId) ?? null,
        });
      }
    }
    syncFromManager(
      `Moved design "${target.name}" to local trash (not Flex Cloud)`,
    );
    return true;
  } catch (e) {
    syncFromManager(
      null,
      e instanceof Error ? e.message : "Delete design failed",
    );
    return false;
  }
}

/**
 * Snapshot quote inputs for every design alternative without switching the
 * active editor. Used by combined multi-alternative quotations (Wave 5).
 */
export function listAlternativeQuoteSources(): Array<{
  id: string;
  name: string;
  active: boolean;
  objects: SceneObject[];
}> {
  const project = manager.getCurrent();
  if (!project) {
    const scene = getCadScene();
    return [
      {
        id: "active",
        name: scene.projectName || "Design 1",
        active: true,
        objects: [...scene.objects],
      },
    ];
  }
  /* Park live scene/offer so sibling workspaces stay consistent. */
  bindWorkspace(project);
  return project.milieus.map((m) => {
    if (m.id === project.activeAlternativeId) {
      return {
        id: m.id,
        name: m.name,
        active: true,
        objects: [...getCadScene().objects],
      };
    }
    const ws = getAlternativeWorkspace(project, m.id);
    let objects: SceneObject[] = [];
    if (ws && isCadWorkspace(ws)) {
      try {
        objects = [...restoreCadScene(ws).objects];
      } catch {
        objects = [];
      }
    }
    return {
      id: m.id,
      name: m.name,
      active: false,
      objects,
    };
  });
}

export function getProjectManager(): ProjectManager {
  return manager;
}

export function getProjectStatus(): ProjectStatus {
  return status;
}

export function subscribeProject(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useProjectStatus(): ProjectStatus {
  return useSyncExternalStore(
    subscribeProject,
    getProjectStatus,
    getProjectStatus,
  );
}

export function useProjectSession(): {
  status: ProjectStatus;
  manager: ProjectManager;
  newProject: typeof newProject;
  saveProject: typeof saveProject;
  saveProjectAs: typeof saveProjectAs;
  openProjectFromFile: typeof openProjectFromFile;
  ensureProject: typeof ensureProject;
  touchProjectFromScene: typeof touchProjectFromScene;
  switchDesignAlternative: typeof switchDesignAlternative;
  duplicateDesignAlternative: typeof duplicateDesignAlternative;
  addDesignAlternative: typeof addDesignAlternative;
  renameDesignAlternative: typeof renameDesignAlternative;
  deleteDesignAlternative: typeof deleteDesignAlternative;
  copyCurrentProjectDownload: typeof copyCurrentProjectDownload;
  copyDesignIntoProjectFile: typeof copyDesignIntoProjectFile;
  importDesignFromProjectFile: typeof importDesignFromProjectFile;
  softDeleteLocalProject: typeof softDeleteLocalProject;
  restoreFromLocalTrash: typeof restoreFromLocalTrash;
} {
  const projectStatus = useProjectStatus();
  return {
    status: projectStatus,
    manager,
    newProject,
    saveProject,
    saveProjectAs,
    openProjectFromFile,
    ensureProject,
    touchProjectFromScene,
    switchDesignAlternative,
    duplicateDesignAlternative,
    addDesignAlternative,
    renameDesignAlternative,
    deleteDesignAlternative,
    copyCurrentProjectDownload,
    copyDesignIntoProjectFile,
    importDesignFromProjectFile,
    softDeleteLocalProject,
    restoreFromLocalTrash,
  };
}
