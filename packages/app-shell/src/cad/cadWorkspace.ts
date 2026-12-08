/**
 * CadShell ↔ @studiocad/project workspace bridge.
 *
 * Stores the CadShell scene graph inside ProjectWorkspace.scene while keeping
 * document/offer/catalog slots valid for .scproj schema v2 (Codex-compatible).
 * Does not depend on the rejected stub App.tsx.
 */

import {
  captureOffer,
  createEmptyOffer,
  restoreOffer,
  type Offer,
  type OfferSnapshot,
} from "@studiocad/pricing";
import type { ProjectWorkspace } from "@studiocad/project";
import type { EntityId } from "@studiocad/shared";
import { createEntityId } from "@studiocad/shared";
import {
  getAppPrefsSnapshot,
  normalizeGlobalAppPrefs,
  useGlobalSettingsStore,
  type GlobalAppPrefs,
} from "./globalSettingsStore.js";
import { normalizeCadScene } from "./projectFile.js";
import type { CadScene } from "./sceneTypes.js";
import type {
  DeliveryChecklistDoc,
  OfferCustomer,
  ProjectAttachmentMeta,
  ProjectNote,
  SurveyMeasuresSnapshot,
  SurveyPhotoStub,
} from "./shellModulesStore.js";
import {
  normalizeDeliveryChecklist,
  normalizeOfferCustomer,
  normalizeProjectNote,
  normalizeSurveyMeasuresSnapshot,
} from "./shellModulesStore.js";

export const CAD_SCENE_FORMAT = "studiocad-cad-scene-v1" as const;
export const CAD_DOC_FORMAT = "studiocad-cad-shell-doc-v1" as const;

export interface CadSceneEnvelope {
  format: typeof CAD_SCENE_FORMAT;
  cad: CadScene;
  /** Optional Global settings prefs riding along in .scproj (local only). */
  appPrefs?: GlobalAppPrefs;
}

/** Attachment / survey photo id refs embedded in workspace.document (no blobs). */
export interface CadDocumentAttachments {
  customer?: OfferCustomer;
  attachments: ProjectAttachmentMeta[];
  surveyPhotos: SurveyPhotoStub[];
  /** Typed laser / wall-leg measures (no hardware blobs). */
  surveyMeasures?: SurveyMeasuresSnapshot | null;
  /** Delivery / install checklist ticks (local — not Flex field-service). */
  deliveryChecklist?: DeliveryChecklistDoc | null;
  /** Project notes / design changelog (timestamped). */
  projectNotes?: ProjectNote[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function emptyDocument(
  title: string,
  id?: EntityId,
  attach?: CadDocumentAttachments,
) {
  return {
    format: CAD_DOC_FORMAT,
    id: id ?? createEntityId(),
    title,
    objects: [] as unknown[],
    usedColors: [] as string[],
    /** Metadata only — blobs stay in IndexedDB keyed by id. */
    attachments: attach?.attachments ?? ([] as ProjectAttachmentMeta[]),
    customer: attach?.customer ? structuredClone(attach.customer) : undefined,
    surveyPhotos: attach?.surveyPhotos ?? ([] as SurveyPhotoStub[]),
    surveyMeasures: attach?.surveyMeasures
      ? structuredClone(attach.surveyMeasures)
      : undefined,
    deliveryChecklist: attach?.deliveryChecklist
      ? structuredClone(attach.deliveryChecklist)
      : undefined,
    projectNotes: attach?.projectNotes
      ? structuredClone(attach.projectNotes)
      : ([] as ProjectNote[]),
  };
}

function toOfferSnapshot(
  offer?: Offer | OfferSnapshot | null,
): OfferSnapshot {
  if (!offer) return captureOffer(createEmptyOffer());
  if ("recalcTotals" in offer && typeof offer.recalcTotals === "function") {
    return captureOffer(offer);
  }
  return offer as OfferSnapshot;
}

/** Capture current CadShell scene into a ProjectWorkspace for .scproj. */
export function captureCadWorkspace(
  alternativeId: string,
  cad: CadScene,
  options?: {
    documentId?: EntityId;
    supplierKey?: number;
    /** Live Offer or previously captured snapshot — persists as workspace.offer. */
    offer?: Offer | OfferSnapshot | null;
    /** Attachment + survey photo id refs (no blobs). */
    attachments?: CadDocumentAttachments;
  },
): ProjectWorkspace {
  const appPrefs = getAppPrefsSnapshot();
  const envelope: CadSceneEnvelope = {
    format: CAD_SCENE_FORMAT,
    cad: structuredClone(cad),
    appPrefs,
  };
  return {
    alternativeId,
    document: emptyDocument(
      cad.projectName,
      options?.documentId,
      options?.attachments,
    ),
    scene: envelope,
    decors: [],
    offer: toOfferSnapshot(options?.offer),
    catalog: {
      supplierKey: options?.supplierKey ?? 0,
      articles: [],
    },
  };
}

/** Restore CadScene from a ProjectWorkspace (CadShell envelope or fail soft). */
export function restoreCadScene(workspace: ProjectWorkspace): CadScene {
  const scene = workspace.scene;
  if (!isRecord(scene) || scene.format !== CAD_SCENE_FORMAT || !isRecord(scene.cad)) {
    throw new Error("Project workspace has no CadShell scene (studiocad-cad-scene-v1).");
  }
  /* Hydrate Global settings from .scproj envelope when present (local only). */
  if (scene.appPrefs && typeof scene.appPrefs === "object") {
    useGlobalSettingsStore
      .getState()
      .hydrateFromPrefs(
        normalizeGlobalAppPrefs(scene.appPrefs as GlobalAppPrefs),
      );
  }
  const cad = scene.cad as unknown as CadScene;
  if (typeof cad.projectName !== "string" || !Array.isArray(cad.walls) || !Array.isArray(cad.objects)) {
    throw new Error("Invalid CadShell scene in project workspace.");
  }
  const normalized = normalizeCadScene(cad);
  return structuredClone(normalized ?? cad);
}

/** Restore pricing Offer from workspace.offer (throws on invalid snapshot). */
export function restoreCadOffer(workspace: ProjectWorkspace): Offer {
  return restoreOffer(workspace.offer);
}

/** Read attachment / survey photo metadata refs from workspace.document. */
export function restoreCadDocumentAttachments(
  workspace: ProjectWorkspace | undefined | null,
): CadDocumentAttachments {
  const empty: CadDocumentAttachments = {
    attachments: [],
    surveyPhotos: [],
    projectNotes: [],
  };
  if (!workspace || !isRecord(workspace.document)) return empty;
  const doc = workspace.document;
  const attachments = Array.isArray(doc.attachments)
    ? (doc.attachments as ProjectAttachmentMeta[])
    : [];
  const surveyPhotos = Array.isArray(doc.surveyPhotos)
    ? (doc.surveyPhotos as SurveyPhotoStub[])
    : [];
  const surveyMeasures = normalizeSurveyMeasuresSnapshot(doc.surveyMeasures);
  const deliveryChecklist = normalizeDeliveryChecklist(doc.deliveryChecklist);
  const projectNotes = Array.isArray(doc.projectNotes)
    ? (doc.projectNotes as unknown[])
        .map(normalizeProjectNote)
        .filter((x): x is ProjectNote => x != null)
    : [];
  return {
    customer: normalizeOfferCustomer(doc.customer) ?? undefined,
    attachments: structuredClone(attachments),
    surveyPhotos: structuredClone(surveyPhotos),
    surveyMeasures: surveyMeasures ?? undefined,
    deliveryChecklist: deliveryChecklist ?? undefined,
    projectNotes: structuredClone(projectNotes),
  };
}

export function isCadWorkspace(workspace: ProjectWorkspace | undefined): boolean {
  if (!workspace) return false;
  return isRecord(workspace.scene) && workspace.scene.format === CAD_SCENE_FORMAT;
}

/**
 * Deep-clone a CadShell workspace (scene envelope + offer + attachment refs).
 * Used by copy-design / trash restore — local only, not Flex Cloud.
 */
export function cloneCadWorkspace(
  workspace: ProjectWorkspace,
  nextAlternativeId: string,
): ProjectWorkspace {
  const cad = restoreCadScene(workspace);
  let offer: Offer | OfferSnapshot | null = null;
  try {
    offer = restoreCadOffer(workspace);
  } catch {
    offer = workspace.offer ?? null;
  }
  const attach = restoreCadDocumentAttachments(workspace);
  return captureCadWorkspace(nextAlternativeId, cad, {
    offer,
    attachments: attach,
  });
}
