import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  captureOffer,
  readOfferQuoteExtras,
  withQuoteExtras,
  type Offer,
  type OfferSnapshot,
} from "@studiocad/pricing";
import {
  deleteAttachmentBlob,
  newAttachmentId,
  putAttachmentBlob,
  type AttachmentBlobKind,
} from "./attachmentIdb.js";
import {
  denyUnlessFeature,
  type FeatureFlagId,
} from "./featureFlagsStore.js";
import { usePerspectiveStore } from "./perspectiveStore.js";
import {
  DEFAULT_OFFER_PRICING,
  DEFAULT_QUOTE_TAX_PCT,
  QUOTE_VERSION_HISTORY_LIMIT,
  normalizePaymentSchedule,
  normalizeQuoteVersionHistory,
  quoteExtrasToPricingPatch,
  type OfferPaymentStage,
  type OfferPricingState,
  type QuoteVersionDraftClone,
  type QuoteVersionEntry,
  type QuoteVersionTrigger,
  type SceneQuoteLine,
} from "./quoteModel.js";

export type {
  QuoteVersionDraftClone,
  QuoteVersionEntry,
  QuoteVersionTrigger,
};
import {
  defaultPresentationBranding,
  normalizePresentationBranding,
  type PresentationBranding,
} from "./printSheets.js";

export type { PresentationBranding } from "./printSheets.js";

/** CadShell Window / Additional modules panels. */
export type ShellModuleId =
  | "dashboard"
  | "offer"
  | "ordering"
  | "crm"
  | "survey";

/** Map shell modules → local entitlement flags (not Flex licenses). */
export const SHELL_MODULE_FEATURE_FLAGS: Record<ShellModuleId, FeatureFlagId> =
  {
    dashboard: "dashboard",
    offer: "offer",
    ordering: "ordering",
    crm: "crm",
    survey: "survey",
  };

function gateShellModule(id: ShellModuleId): boolean {
  const denied = denyUnlessFeature(SHELL_MODULE_FEATURE_FLAGS[id]);
  if (denied) {
    usePerspectiveStore.getState().showToast(denied);
    return false;
  }
  return true;
}

/** Local project-board statuses (not Flex Cloud Kanban). */
export type KanbanStatus =
  | "lead"
  | "design"
  | "quote"
  | "ordered"
  | "done";

export const KANBAN_COLUMNS: ReadonlyArray<{
  id: KanbanStatus;
  label: string;
}> = [
  { id: "lead", label: "Lead" },
  { id: "design", label: "Design" },
  { id: "quote", label: "Quote" },
  { id: "ordered", label: "Ordered" },
  { id: "done", label: "Done" },
];

export type CrmPanelTab =
  | "contacts"
  | "board"
  | "notes"
  | "trash"
  | "shop";

/** How a project note / design-changelog row was created. */
export type ProjectNoteSource = "manual" | "save" | "accept_order";

/**
 * Timestamped project note / design changelog entry.
 * Author is optional local salesperson label (org prefs) — not Flex user.
 */
export interface ProjectNote {
  id: string;
  projectId: string;
  createdAt: string;
  text: string;
  /** Org-prefs salesperson id when known. */
  authorId: string | null;
  /** Display name captured at write time (survives salesperson rename). */
  authorName: string;
  source: ProjectNoteSource;
}

const PROJECT_NOTE_SOURCES = new Set<ProjectNoteSource>([
  "manual",
  "save",
  "accept_order",
]);

/** Min gap between auto “save” changelog stubs (avoid Ctrl+S spam). */
const AUTO_SAVE_NOTE_THROTTLE_MS = 10 * 60 * 1000;
/** Min gap between duplicate accept-order stubs (double-click guard). */
const AUTO_ACCEPT_NOTE_THROTTLE_MS = 60 * 1000;

export function normalizeProjectNote(raw: unknown): ProjectNote | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || typeof r.text !== "string") return null;
  const createdAt =
    typeof r.createdAt === "string" && r.createdAt ? r.createdAt : nowIsoSafe();
  const source =
    typeof r.source === "string" &&
    PROJECT_NOTE_SOURCES.has(r.source as ProjectNoteSource)
      ? (r.source as ProjectNoteSource)
      : "manual";
  return {
    id: r.id,
    projectId:
      typeof r.projectId === "string" && r.projectId.trim()
        ? r.projectId.trim()
        : "local-unsaved",
    createdAt,
    text: r.text,
    authorId:
      typeof r.authorId === "string" && r.authorId.trim()
        ? r.authorId.trim()
        : null,
    authorName: typeof r.authorName === "string" ? r.authorName : "",
    source,
  };
}

/** Toggleable / reorderable dashboard KPI widget ids (Wave 6). */
export type DashboardWidgetId =
  | "recent"
  | "dirty"
  | "lastOpened"
  | "contacts"
  | "openQuotes"
  | "orders"
  | "altCount"
  | "quoteTotal"
  | "kanban";

export const DEFAULT_DASHBOARD_WIDGETS: ReadonlyArray<DashboardWidgetId> = [
  "recent",
  "dirty",
  "lastOpened",
  "contacts",
  "openQuotes",
  "orders",
  "altCount",
  "quoteTotal",
  "kanban",
];

export interface DashboardWidgetPrefs {
  /** Visible widgets in display order. */
  order: DashboardWidgetId[];
  /** Explicitly hidden widget ids. */
  hidden: DashboardWidgetId[];
}

export function defaultDashboardWidgetPrefs(): DashboardWidgetPrefs {
  return {
    order: [...DEFAULT_DASHBOARD_WIDGETS],
    hidden: [],
  };
}

export interface KanbanCard {
  id: string;
  projectId: string;
  name: string;
  fileName: string;
  status: KanbanStatus;
  contactId: string | null;
  /** Local salesperson label id (org prefs list) — not Flex user. */
  salespersonId: string | null;
  notes: string;
  updatedAt: string;
  createdAt: string;
}

/** Single-shop salesperson row (localStorage only). */
export interface OrgSalesperson {
  id: string;
  name: string;
}

/**
 * Single-shop organisation prefs — local browser store, not Flex multi-tenant.
 */
export interface OrgPrefs {
  /** Display / legal shop or company name. */
  orgName: string;
  /** Short shop / showroom code stamped on quotes & orders. */
  shopCode: string;
  /** Editable salesperson label list. */
  salespeople: OrgSalesperson[];
  /** Default salesperson assigned to new quotes / board cards. */
  defaultSalespersonId: string | null;
  /** Default VAT / tax % for new offers. */
  defaultTaxPct: number;
  /** Default ISO currency for new offers. */
  defaultCurrencyCode: string;
  updatedAt: string;
}

export const LOCAL_ORG_PREFS_HONESTY =
  "Single-shop local prefs — not multi-tenant team admin / Flex Cloud org.";

export const ORG_PREFS_EXPORT_VERSION = 1 as const;

export interface OrgPrefsExportPayload {
  version: typeof ORG_PREFS_EXPORT_VERSION;
  kind: "studiocad.org-prefs";
  exportedAt: string;
  prefs: OrgPrefs;
}

export function defaultOrgPrefs(): OrgPrefs {
  return {
    orgName: "",
    shopCode: "",
    salespeople: [],
    defaultSalespersonId: null,
    defaultTaxPct: DEFAULT_QUOTE_TAX_PCT,
    defaultCurrencyCode: "EUR",
    updatedAt: nowIsoSafe(),
  };
}

/** Resolve salesperson display name from org prefs (empty if unset). */
export function resolveSalespersonName(
  prefs: OrgPrefs,
  salespersonId: string | null | undefined,
): string {
  if (!salespersonId) return "";
  const hit = prefs.salespeople.find((s) => s.id === salespersonId);
  return hit?.name?.trim() ?? "";
}

/** Build print / meta stamp line from org prefs + optional salesperson. */
export function formatOrgStampMeta(
  prefs: OrgPrefs,
  salespersonId?: string | null,
): string {
  const parts: string[] = [];
  const org = prefs.orgName.trim();
  const code = prefs.shopCode.trim();
  if (org) parts.push(org);
  if (code) parts.push(`Shop ${code}`);
  const sp = resolveSalespersonName(prefs, salespersonId);
  if (sp) parts.push(`Sales: ${sp}`);
  else if (salespersonId) parts.push(`Sales: ${salespersonId}`);
  return parts.join(" · ");
}

export function exportOrgPrefsPayload(prefs: OrgPrefs): OrgPrefsExportPayload {
  return {
    version: ORG_PREFS_EXPORT_VERSION,
    kind: "studiocad.org-prefs",
    exportedAt: new Date().toISOString(),
    prefs: normalizeOrgPrefs(prefs),
  };
}

export function parseOrgPrefsImport(raw: unknown): OrgPrefs | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.kind === "studiocad.org-prefs" && r.prefs != null) {
    return normalizeOrgPrefs(r.prefs);
  }
  // Allow bare OrgPrefs JSON for hand-share convenience.
  if (
    typeof r.orgName === "string" ||
    typeof r.shopCode === "string" ||
    Array.isArray(r.salespeople)
  ) {
    return normalizeOrgPrefs(r);
  }
  return null;
}

function nowIsoSafe(): string {
  try {
    return new Date().toISOString();
  } catch {
    return "";
  }
}

export function normalizeOrgPrefs(raw: unknown): OrgPrefs {
  const fallback = defaultOrgPrefs();
  if (!raw || typeof raw !== "object") return fallback;
  const r = raw as Record<string, unknown>;
  const salesRaw = Array.isArray(r.salespeople) ? r.salespeople : [];
  const salespeople: OrgSalesperson[] = [];
  const seen = new Set<string>();
  for (const item of salesRaw) {
    if (!item || typeof item !== "object") continue;
    const s = item as Record<string, unknown>;
    const id =
      typeof s.id === "string" && s.id.trim()
        ? s.id.trim()
        : `sp-${salespeople.length + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const name =
      typeof s.name === "string" && s.name.trim() ? s.name.trim() : "Salesperson";
    salespeople.push({ id, name });
  }
  let defaultSalespersonId =
    typeof r.defaultSalespersonId === "string" && r.defaultSalespersonId
      ? r.defaultSalespersonId
      : null;
  if (
    defaultSalespersonId &&
    !salespeople.some((s) => s.id === defaultSalespersonId)
  ) {
    defaultSalespersonId = null;
  }
  const tax =
    typeof r.defaultTaxPct === "number" && Number.isFinite(r.defaultTaxPct)
      ? Math.max(0, r.defaultTaxPct)
      : fallback.defaultTaxPct;
  const currency =
    typeof r.defaultCurrencyCode === "string" &&
    r.defaultCurrencyCode.trim()
      ? r.defaultCurrencyCode.trim().toUpperCase()
      : fallback.defaultCurrencyCode;
  return {
    orgName: typeof r.orgName === "string" ? r.orgName : "",
    shopCode: typeof r.shopCode === "string" ? r.shopCode : "",
    salespeople,
    defaultSalespersonId,
    defaultTaxPct: tax,
    defaultCurrencyCode: currency,
    updatedAt:
      typeof r.updatedAt === "string" && r.updatedAt
        ? r.updatedAt
        : fallback.updatedAt,
  };
}

export type TrashKind = "project" | "alternative";

/** Soft-deleted local project meta or design alternative (restore from CRM Trash). */
export interface TrashEntry {
  id: string;
  kind: TrashKind;
  name: string;
  deletedAt: string;
  projectId?: string;
  fileName?: string;
  kanbanStatus?: KanbanStatus;
  /** Serialized alternative slot (scene + offer) for design restore. */
  alternativeJson?: string;
  sourceProjectId?: string;
  sourceProjectName?: string;
}

export type OfferStatus = "draft" | "sent" | "accepted";

export type OrderStatus =
  | "draft"
  | "accepted"
  | "sent"
  | "confirmed"
  | "ordered"
  | "partial"
  | "shipped"
  | "cancelled";

/** Audited status transition for local sales-order workflow (Wave 8). */
export interface OrderStatusAuditEntry {
  status: OrderStatus;
  at: string;
  note?: string;
}

export interface OfferCustomer {
  name: string;
  email: string;
  phone: string;
  address: string;
  company: string;
}

export interface OfferDoc {
  customer: OfferCustomer;
  status: OfferStatus;
  notes: string;
  /** Frozen quote lines when status leaves draft (or last sync). */
  snapshotLines: SceneQuoteLine[];
  snapshotSubtotal: number;
  snapshotTaxPct: number;
  snapshotTaxAmount: number;
  snapshotGrandTotal: number;
  snapshotMarginPercent: number | null;
  snapshotMarginAmount: number | null;
  snapshotAt: string | null;
  /** Last captured @studiocad/pricing Offer snapshot (persists into .scproj). */
  pricingSnapshot: OfferSnapshot | null;
  taxPct: number;
  totalDiscount: number;
  customerDiscount: number;
  currencyCode: string;
  validUntil: string | null;
  lineDiscountPct: Record<string, number>;
  lineNotes: Record<string, string>;
  /** Quote / project reminder free-text. */
  reminderNotes: string;
  /** Follow-up date ISO `YYYY-MM-DD`. */
  followUpDate: string | null;
  dismissedReminderIds: string[];
  globalOffsetPct: number;
  globalOffsetFixed: number;
  lineOffsetPct: Record<string, number>;
  lineOffsetFixed: Record<string, number>;
  /**
   * Project-level price-book overrides (article → unit). Wins over shop
   * localStorage price-book. Local only — not manufacturer sync.
   */
  priceBookOverrides: Record<string, number>;
  /** Deposit % of grand total (0–100). */
  depositPct: number;
  /** Fixed deposit amount; when >0 overrides depositPct. */
  depositAmount: number;
  /** Remaining payment stages after deposit. */
  paymentSchedule: OfferPaymentStage[];
  /** Merge hardware / fittings into quote lines (Wave 13 · W13-H). */
  explodeBomFittings: boolean;
  /** Upgrade covering runs to linear metres on quote (Wave 13 · W13-H). */
  explodeBomCoverings: boolean;
  /** Local salesperson label id from org prefs — not Flex user id. */
  salespersonId: string | null;
  /**
   * Quote version history lite — totals + line counts + draft clone.
   * Persists in localStorage + project offer.quoteExtras.
   */
  versionHistory: QuoteVersionEntry[];
  updatedAt: string;
}

export interface OrderLine {
  id: string;
  code: string;
  description: string;
  qty: number;
  unitPrice: number;
  status: OrderStatus;
}

export interface OrderDoc {
  id: string;
  status: OrderStatus;
  lines: OrderLine[];
  createdAt: string;
  updatedAt: string;
  sourceOfferSnapshotAt: string | null;
  /** ISO timestamp when sales-order was accepted (local). */
  acceptedAt: string | null;
  /** ISO timestamp when sales-order was marked sent (local). */
  sentAt: string | null;
  /** Free-text note captured at acceptance. */
  acceptanceNote: string;
  /** Customer block frozen for print pack. */
  customerSnapshot: OfferCustomer | null;
  /** Status change audit trail with timestamps. */
  statusHistory: OrderStatusAuditEntry[];
  /** Linked project id for Kanban sync on accept. */
  linkedProjectId: string | null;
  /** Local salesperson label id from org prefs — not Flex user id. */
  salespersonId: string | null;
}

export interface CrmContact {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  notes: string;
  updatedAt: string;
}

export interface SurveyCheckItem {
  id: string;
  label: string;
  done: boolean;
  measureMm: string;
}

/** Delivery / install checklist categories (Wave 13 · W13-F). */
export type DeliveryCheckCategory =
  | "measure"
  | "siteAccess"
  | "services"
  | "plinths"
  | "appliances"
  | "snagging";

export const DELIVERY_CHECK_CATEGORY_LABELS: Record<
  DeliveryCheckCategory,
  string
> = {
  measure: "Measure",
  siteAccess: "Site access",
  services: "Services",
  plinths: "Plinths",
  appliances: "Appliances",
  snagging: "Snagging",
};

export const DELIVERY_CHECK_CATEGORIES: DeliveryCheckCategory[] = [
  "measure",
  "siteAccess",
  "services",
  "plinths",
  "appliances",
  "snagging",
];

export interface DeliveryCheckItem {
  id: string;
  category: DeliveryCheckCategory;
  label: string;
  done: boolean;
  notes: string;
}

/**
 * Delivery / install handoff checklist — persists localStorage + .scproj.
 * Honesty: local checklist — not Flex field-service / MSA.
 */
export interface DeliveryChecklistDoc {
  items: DeliveryCheckItem[];
  notes: string;
  updatedAt: string;
}

export const DELIVERY_CHECKLIST_HONESTY =
  "Local checklist — not Flex field-service / MSA";

/**
 * One sequential wall leg for laser-style room survey.
 * Lengths rebuild the room polygon; turnDeg is the exterior CCW turn after the leg.
 */
export interface SurveyWallLeg {
  id: string;
  /** Length mm as typed (laser-style numeric entry). */
  lengthMm: string;
  /** Exterior turn after this leg (degrees, CCW +). Empty → 90 on apply. */
  turnDeg: string;
  label: string;
}

export type SurveyOpeningKind = "door" | "window" | "niche" | "other";

/** Opening dim entry (manual mm) — applied to a CadScene opening when linked. */
export interface SurveyOpeningMeasure {
  id: string;
  /** Scene opening object id when linked; null = note-only. */
  openingId: string | null;
  kind: SurveyOpeningKind;
  label: string;
  widthMm: string;
  heightMm: string;
  /** Sill / off-floor height (mm). */
  sillMm: string;
}

/**
 * Survey measure fields persisted with the project (.scproj / .studiocad.json).
 * Photos stay on SurveyDoc + surveyPhotos refs (IndexedDB blobs).
 */
export interface SurveyMeasuresSnapshot {
  roomName: string;
  notes: string;
  checklist: SurveyCheckItem[];
  wallLegs: SurveyWallLeg[];
  laserEntryMm: string;
  ceilingHeightMm: string;
  openingMeasures: SurveyOpeningMeasure[];
  updatedAt: string;
}

/** Survey photo metadata — blob bytes live in IndexedDB under `id`. */
export interface SurveyPhotoStub {
  id: string;
  fileName: string;
  attachedAt: string;
  mimeType: string;
  sizeBytes: number;
  projectId: string;
  /** False only if even the memory fallback rejected the blob. */
  blobStored: boolean;
}

export interface SurveyDoc {
  roomName: string;
  checklist: SurveyCheckItem[];
  photos: SurveyPhotoStub[];
  notes: string;
  updatedAt: string;
  /** Sequential wall lengths (+ optional turns) for polygon rebuild. */
  wallLegs: SurveyWallLeg[];
  /** Manual laser entry buffer (mm) applied to the selected wall edge. */
  laserEntryMm: string;
  /** Ceiling / room height from survey (mm). */
  ceilingHeightMm: string;
  /** Door / window / niche opening dims. */
  openingMeasures: SurveyOpeningMeasure[];
}

/** Project document/photo attachment metadata (blobs in IndexedDB by id). */
export interface ProjectAttachmentMeta {
  id: string;
  projectId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  kind: AttachmentBlobKind;
  blobStored: boolean;
}

function nowIso(): string {
  return new Date().toISOString();
}

const MAX_TRASH = 24;
const KANBAN_STATUSES = new Set<KanbanStatus>([
  "lead",
  "design",
  "quote",
  "ordered",
  "done",
]);

function normalizeKanbanStatus(raw: unknown): KanbanStatus {
  return typeof raw === "string" && KANBAN_STATUSES.has(raw as KanbanStatus)
    ? (raw as KanbanStatus)
    : "lead";
}

const DASHBOARD_WIDGET_IDS = new Set<DashboardWidgetId>(
  DEFAULT_DASHBOARD_WIDGETS,
);

export function normalizeDashboardWidgetPrefs(
  raw: unknown,
): DashboardWidgetPrefs {
  const fallback = defaultDashboardWidgetPrefs();
  if (!raw || typeof raw !== "object") return fallback;
  const r = raw as Record<string, unknown>;
  const orderRaw = Array.isArray(r.order) ? r.order : [];
  const hiddenRaw = Array.isArray(r.hidden) ? r.hidden : [];
  const seen = new Set<DashboardWidgetId>();
  const order: DashboardWidgetId[] = [];
  for (const item of orderRaw) {
    if (
      typeof item === "string" &&
      DASHBOARD_WIDGET_IDS.has(item as DashboardWidgetId) &&
      !seen.has(item as DashboardWidgetId)
    ) {
      const id = item as DashboardWidgetId;
      seen.add(id);
      order.push(id);
    }
  }
  for (const id of DEFAULT_DASHBOARD_WIDGETS) {
    if (!seen.has(id)) order.push(id);
  }
  const hidden = hiddenRaw.filter(
    (item): item is DashboardWidgetId =>
      typeof item === "string" &&
      DASHBOARD_WIDGET_IDS.has(item as DashboardWidgetId),
  );
  return { order, hidden };
}

function normalizeKanbanCard(raw: unknown): KanbanCard | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || typeof r.projectId !== "string") return null;
  if (typeof r.name !== "string") return null;
  const createdAt = typeof r.createdAt === "string" ? r.createdAt : nowIso();
  return {
    id: r.id,
    projectId: r.projectId,
    name: r.name,
    fileName: typeof r.fileName === "string" ? r.fileName : "",
    status: normalizeKanbanStatus(r.status),
    contactId: typeof r.contactId === "string" ? r.contactId : null,
    salespersonId:
      typeof r.salespersonId === "string" && r.salespersonId
        ? r.salespersonId
        : null,
    notes: typeof r.notes === "string" ? r.notes : "",
    updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : createdAt,
    createdAt,
  };
}

function normalizeTrashEntry(raw: unknown): TrashEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || typeof r.name !== "string") return null;
  const kind: TrashKind = r.kind === "alternative" ? "alternative" : "project";
  return {
    id: r.id,
    kind,
    name: r.name,
    deletedAt: typeof r.deletedAt === "string" ? r.deletedAt : nowIso(),
    projectId: typeof r.projectId === "string" ? r.projectId : undefined,
    fileName: typeof r.fileName === "string" ? r.fileName : undefined,
    kanbanStatus:
      typeof r.kanbanStatus === "string"
        ? normalizeKanbanStatus(r.kanbanStatus)
        : undefined,
    alternativeJson:
      typeof r.alternativeJson === "string" ? r.alternativeJson : undefined,
    sourceProjectId:
      typeof r.sourceProjectId === "string" ? r.sourceProjectId : undefined,
    sourceProjectName:
      typeof r.sourceProjectName === "string" ? r.sourceProjectName : undefined,
  };
}

const ATTACH_ACCEPT_PREFIXES = ["image/", "application/pdf"] as const;

function isAttachableFile(file: File): boolean {
  const mime = (file.type || "").toLowerCase();
  if (ATTACH_ACCEPT_PREFIXES.some((p) => mime.startsWith(p))) return true;
  const name = file.name.toLowerCase();
  return (
    /\.(png|jpe?g|gif|webp|bmp|heic|pdf)$/i.test(name) || name.endsWith(".pdf")
  );
}

function mimeForFile(file: File): string {
  if (file.type) return file.type;
  const n = file.name.toLowerCase();
  if (n.endsWith(".pdf")) return "application/pdf";
  if (/\.png$/i.test(n)) return "image/png";
  if (/\.jpe?g$/i.test(n)) return "image/jpeg";
  if (/\.gif$/i.test(n)) return "image/gif";
  if (/\.webp$/i.test(n)) return "image/webp";
  return "application/octet-stream";
}

function normalizeSurveyPhoto(raw: unknown): SurveyPhotoStub | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || typeof r.fileName !== "string") return null;
  return {
    id: r.id,
    fileName: r.fileName,
    attachedAt:
      typeof r.attachedAt === "string" ? r.attachedAt : nowIso(),
    mimeType: typeof r.mimeType === "string" ? r.mimeType : "image/*",
    sizeBytes: typeof r.sizeBytes === "number" ? r.sizeBytes : 0,
    projectId: typeof r.projectId === "string" ? r.projectId : "local-unsaved",
    blobStored: typeof r.blobStored === "boolean" ? r.blobStored : false,
  };
}

function normalizeAttachmentMeta(raw: unknown): ProjectAttachmentMeta | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || typeof r.fileName !== "string") return null;
  const kind: AttachmentBlobKind =
    r.kind === "survey-photo" ? "survey-photo" : "document";
  return {
    id: r.id,
    projectId: typeof r.projectId === "string" ? r.projectId : "local-unsaved",
    fileName: r.fileName,
    mimeType: typeof r.mimeType === "string" ? r.mimeType : "application/octet-stream",
    sizeBytes: typeof r.sizeBytes === "number" ? r.sizeBytes : 0,
    createdAt: typeof r.createdAt === "string" ? r.createdAt : nowIso(),
    kind,
    blobStored: typeof r.blobStored === "boolean" ? r.blobStored : false,
  };
}

export type AttachFilesResult = {
  ok: boolean;
  error?: string;
  added: ProjectAttachmentMeta[];
};

export type AttachSurveyPhotosResult = {
  ok: boolean;
  error?: string;
  added: SurveyPhotoStub[];
};

export const DEFAULT_CUSTOMER: OfferCustomer = {
  name: "",
  email: "",
  phone: "",
  address: "",
  company: "",
};

const DEFAULT_SURVEY_CHECKS: SurveyCheckItem[] = [
  { id: "chk-width", label: "Room width (mm)", done: false, measureMm: "" },
  { id: "chk-depth", label: "Room depth (mm)", done: false, measureMm: "" },
  { id: "chk-height", label: "Ceiling height (mm)", done: false, measureMm: "" },
  { id: "chk-doors", label: "Door openings noted", done: false, measureMm: "" },
  { id: "chk-windows", label: "Window openings noted", done: false, measureMm: "" },
  { id: "chk-services", label: "Services (water/gas/power)", done: false, measureMm: "" },
  { id: "chk-obstructions", label: "Obstructions / pillars", done: false, measureMm: "" },
];

const DEFAULT_DELIVERY_CHECKS: DeliveryCheckItem[] = [
  {
    id: "dlv-measure-dims",
    category: "measure",
    label: "Verify room dims vs survey / plan",
    done: false,
    notes: "",
  },
  {
    id: "dlv-measure-height",
    category: "measure",
    label: "Confirm ceiling / soffit heights",
    done: false,
    notes: "",
  },
  {
    id: "dlv-measure-level",
    category: "measure",
    label: "Check floor level / falls",
    done: false,
    notes: "",
  },
  {
    id: "dlv-access-route",
    category: "siteAccess",
    label: "Delivery route / parking clear",
    done: false,
    notes: "",
  },
  {
    id: "dlv-access-site",
    category: "siteAccess",
    label: "Site access / keys confirmed",
    done: false,
    notes: "",
  },
  {
    id: "dlv-svc-water",
    category: "services",
    label: "Water / waste ready",
    done: false,
    notes: "",
  },
  {
    id: "dlv-svc-power",
    category: "services",
    label: "Power / sockets ready",
    done: false,
    notes: "",
  },
  {
    id: "dlv-svc-gas",
    category: "services",
    label: "Gas (if applicable) capped / ready",
    done: false,
    notes: "",
  },
  {
    id: "dlv-plinth-fit",
    category: "plinths",
    label: "Plinths cut / fitted",
    done: false,
    notes: "",
  },
  {
    id: "dlv-plinth-vents",
    category: "plinths",
    label: "Plinth vents / returns checked",
    done: false,
    notes: "",
  },
  {
    id: "dlv-app-dims",
    category: "appliances",
    label: "Appliances on site / dims checked",
    done: false,
    notes: "",
  },
  {
    id: "dlv-app-conn",
    category: "appliances",
    label: "Appliance connections ready",
    done: false,
    notes: "",
  },
  {
    id: "dlv-app-hood",
    category: "appliances",
    label: "Hood / extract duct confirmed",
    done: false,
    notes: "",
  },
  {
    id: "dlv-snag-walk",
    category: "snagging",
    label: "Visual snag walk completed",
    done: false,
    notes: "",
  },
  {
    id: "dlv-snag-hw",
    category: "snagging",
    label: "Doors / hardware aligned",
    done: false,
    notes: "",
  },
  {
    id: "dlv-snag-signoff",
    category: "snagging",
    label: "Client punch list / sign-off",
    done: false,
    notes: "",
  },
];

function isDeliveryCheckCategory(raw: unknown): raw is DeliveryCheckCategory {
  return (
    raw === "measure" ||
    raw === "siteAccess" ||
    raw === "services" ||
    raw === "plinths" ||
    raw === "appliances" ||
    raw === "snagging"
  );
}

export function normalizeDeliveryCheckItem(
  raw: unknown,
): DeliveryCheckItem | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || typeof r.label !== "string") return null;
  return {
    id: r.id,
    category: isDeliveryCheckCategory(r.category) ? r.category : "snagging",
    label: r.label,
    done: Boolean(r.done),
    notes: typeof r.notes === "string" ? r.notes : String(r.notes ?? ""),
  };
}

export function createEmptyDeliveryChecklist(): DeliveryChecklistDoc {
  return {
    items: DEFAULT_DELIVERY_CHECKS.map((c) => ({ ...c })),
    notes: "",
    updatedAt: nowIso(),
  };
}

export function normalizeDeliveryChecklist(
  raw: unknown,
): DeliveryChecklistDoc | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const items = Array.isArray(r.items)
    ? r.items
        .map(normalizeDeliveryCheckItem)
        .filter((x): x is DeliveryCheckItem => x != null)
    : DEFAULT_DELIVERY_CHECKS.map((c) => ({ ...c }));
  return {
    items: items.length > 0 ? items : DEFAULT_DELIVERY_CHECKS.map((c) => ({ ...c })),
    notes: typeof r.notes === "string" ? r.notes : "",
    updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : nowIso(),
  };
}

export function deliveryChecklistSnapshot(
  doc: DeliveryChecklistDoc,
): DeliveryChecklistDoc {
  return {
    items: doc.items.map((c) => ({ ...c })),
    notes: doc.notes,
    updatedAt: doc.updatedAt,
  };
}

/** Default legs match the seeded demo kitchen outline (4200×3600). */
const DEFAULT_SURVEY_WALL_LEGS: SurveyWallLeg[] = [
  { id: "leg-south", lengthMm: "4200", turnDeg: "90", label: "Wall 1 (South)" },
  { id: "leg-east", lengthMm: "3600", turnDeg: "90", label: "Wall 2 (East)" },
  { id: "leg-north", lengthMm: "4200", turnDeg: "90", label: "Wall 3 (North)" },
  { id: "leg-west", lengthMm: "3600", turnDeg: "90", label: "Wall 4 (West)" },
];

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function normalizeSurveyWallLeg(raw: unknown): SurveyWallLeg | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string") return null;
  return {
    id: r.id,
    lengthMm: typeof r.lengthMm === "string" ? r.lengthMm : String(r.lengthMm ?? ""),
    turnDeg: typeof r.turnDeg === "string" ? r.turnDeg : String(r.turnDeg ?? "90"),
    label: typeof r.label === "string" ? r.label : `Wall`,
  };
}

function normalizeSurveyOpeningMeasure(raw: unknown): SurveyOpeningMeasure | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string") return null;
  const kindRaw = r.kind;
  const kind: SurveyOpeningKind =
    kindRaw === "door" ||
    kindRaw === "window" ||
    kindRaw === "niche" ||
    kindRaw === "other"
      ? kindRaw
      : "other";
  return {
    id: r.id,
    openingId: typeof r.openingId === "string" ? r.openingId : null,
    kind,
    label: typeof r.label === "string" ? r.label : "Opening",
    widthMm: typeof r.widthMm === "string" ? r.widthMm : String(r.widthMm ?? ""),
    heightMm:
      typeof r.heightMm === "string" ? r.heightMm : String(r.heightMm ?? ""),
    sillMm: typeof r.sillMm === "string" ? r.sillMm : String(r.sillMm ?? ""),
  };
}

function normalizeSurveyCheckItem(raw: unknown): SurveyCheckItem | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || typeof r.label !== "string") return null;
  return {
    id: r.id,
    label: r.label,
    done: Boolean(r.done),
    measureMm:
      typeof r.measureMm === "string" ? r.measureMm : String(r.measureMm ?? ""),
  };
}

export function createEmptySurveyDoc(): SurveyDoc {
  return {
    roomName: "Kitchen",
    checklist: DEFAULT_SURVEY_CHECKS.map((c) => ({ ...c })),
    photos: [],
    notes: "",
    updatedAt: nowIso(),
    wallLegs: DEFAULT_SURVEY_WALL_LEGS.map((l) => ({ ...l })),
    laserEntryMm: "",
    ceilingHeightMm: "2500",
    openingMeasures: [],
  };
}

/** Strip photos — measures/checklist only for .scproj embed. */
export function surveyMeasuresSnapshotFromDoc(
  survey: SurveyDoc,
): SurveyMeasuresSnapshot {
  return {
    roomName: survey.roomName,
    notes: survey.notes,
    checklist: survey.checklist.map((c) => ({ ...c })),
    wallLegs: survey.wallLegs.map((l) => ({ ...l })),
    laserEntryMm: survey.laserEntryMm,
    ceilingHeightMm: survey.ceilingHeightMm,
    openingMeasures: survey.openingMeasures.map((o) => ({ ...o })),
    updatedAt: survey.updatedAt,
  };
}

export function normalizeSurveyMeasuresSnapshot(
  raw: unknown,
): SurveyMeasuresSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const checklist = Array.isArray(r.checklist)
    ? r.checklist
        .map(normalizeSurveyCheckItem)
        .filter((x): x is SurveyCheckItem => x != null)
    : DEFAULT_SURVEY_CHECKS.map((c) => ({ ...c }));
  const wallLegs = Array.isArray(r.wallLegs)
    ? r.wallLegs
        .map(normalizeSurveyWallLeg)
        .filter((x): x is SurveyWallLeg => x != null)
    : DEFAULT_SURVEY_WALL_LEGS.map((l) => ({ ...l }));
  const openingMeasures = Array.isArray(r.openingMeasures)
    ? r.openingMeasures
        .map(normalizeSurveyOpeningMeasure)
        .filter((x): x is SurveyOpeningMeasure => x != null)
    : [];
  return {
    roomName: typeof r.roomName === "string" ? r.roomName : "Kitchen",
    notes: typeof r.notes === "string" ? r.notes : "",
    checklist,
    wallLegs,
    laserEntryMm:
      typeof r.laserEntryMm === "string"
        ? r.laserEntryMm
        : String(r.laserEntryMm ?? ""),
    ceilingHeightMm:
      typeof r.ceilingHeightMm === "string"
        ? r.ceilingHeightMm
        : String(r.ceilingHeightMm ?? "2500"),
    openingMeasures,
    updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : nowIso(),
  };
}

export interface ShellModulesState {
  openModule: ShellModuleId | null;
  /** CRM sub-tab when CRM module is open (contacts / local Kanban / trash). */
  crmTab: CrmPanelTab;
  offer: OfferDoc;
  order: OrderDoc;
  contacts: CrmContact[];
  survey: SurveyDoc;
  /**
   * Delivery / install checklist (measure, plinths, appliances, snag…).
   * Persists localStorage + .scproj — not Flex field-service.
   */
  deliveryChecklist: DeliveryChecklistDoc;
  /** Project file/photo refs — blobs in IndexedDB keyed by id + projectId. */
  attachments: ProjectAttachmentMeta[];
  /**
   * Project notes / design changelog (timestamped).
   * Persisted localStorage + .scproj / .studiocad.json — not Flex Cloud.
   */
  projectNotes: ProjectNote[];
  /** Local project board cards (localStorage) — not Flex Cloud. */
  kanbanCards: KanbanCard[];
  /** Soft-deleted projects / design alternatives for local restore. */
  trash: TrashEntry[];
  /** Local dashboard KPI widget visibility / order (not Flex Cloud BI). */
  dashboardWidgets: DashboardWidgetPrefs;
  /** Single-shop org / salesperson prefs (localStorage — not Flex org). */
  orgPrefs: OrgPrefs;
  /** Settings dialog for org prefs. */
  orgPrefsOpen: boolean;
  /**
   * Shop / presentation branding + print title-block fields.
   * Persisted localStorage; optional copy in project meta (.scproj).
   * Honesty: local only — not Flex Cloud brand kit sync.
   */
  branding: PresentationBranding;
  /** Settings → Branding dialog visibility (ephemeral). */
  brandingSettingsOpen: boolean;
  /** Design → Local backup vault dialog (ephemeral). */
  backupVaultOpen: boolean;

  open: (id: ShellModuleId) => void;
  close: () => void;
  setCrmTab: (tab: CrmPanelTab) => void;
  openCrmTab: (tab: CrmPanelTab) => void;
  setDashboardWidgetHidden: (id: DashboardWidgetId, hidden: boolean) => void;
  moveDashboardWidget: (id: DashboardWidgetId, dir: -1 | 1) => void;
  resetDashboardWidgets: () => void;

  openBrandingSettings: () => void;
  closeBrandingSettings: () => void;
  openBackupVault: () => void;
  closeBackupVault: () => void;
  setBranding: (patch: Partial<PresentationBranding>) => void;
  resetBranding: () => void;
  /** Snapshot for .scproj / .studiocad.json meta (falls back to org name). */
  getBrandingSnapshot: () => PresentationBranding;
  /** Hydrate from project meta (no-op when null/undefined). */
  hydrateBranding: (raw: unknown) => void;

  openOrgPrefs: () => void;
  closeOrgPrefs: () => void;
  setOrgPrefs: (patch: Partial<Omit<OrgPrefs, "updatedAt">>) => void;
  replaceOrgPrefs: (prefs: OrgPrefs) => void;
  resetOrgPrefs: () => void;
  addOrgSalesperson: (name?: string) => string;
  updateOrgSalesperson: (id: string, name: string) => void;
  removeOrgSalesperson: (id: string) => void;
  /** Apply org default tax / currency / salesperson onto the open offer. */
  applyOrgDefaultsToOffer: () => void;
  setOfferSalespersonId: (salespersonId: string | null) => void;
  setOrderSalespersonId: (salespersonId: string | null) => void;

  setOfferCustomer: (patch: Partial<OfferCustomer>) => void;
  setOfferStatus: (status: OfferStatus) => void;
  setOfferNotes: (notes: string) => void;
  setOfferTaxPct: (taxPct: number) => void;
  setOfferTotalDiscount: (totalDiscount: number) => void;
  setOfferCustomerDiscount: (customerDiscount: number) => void;
  setOfferCurrencyCode: (currencyCode: string) => void;
  setOfferValidUntil: (validUntil: string | null) => void;
  setOfferDepositPct: (pct: number) => void;
  setOfferDepositAmount: (amount: number) => void;
  setOfferPaymentSchedule: (schedule: OfferPaymentStage[]) => void;
  setOfferExplodeBomFittings: (explode: boolean) => void;
  setOfferExplodeBomCoverings: (explode: boolean) => void;
  setOfferLineDiscountPct: (code: string, discountPct: number) => void;
  setOfferLineNotes: (code: string, notes: string) => void;
  setOfferReminderNotes: (notes: string) => void;
  setOfferFollowUpDate: (followUpDate: string | null) => void;
  dismissQuoteReminder: (id: string) => void;
  clearDismissedQuoteReminders: () => void;
  setOfferGlobalOffsetPct: (pct: number) => void;
  setOfferGlobalOffsetFixed: (fixed: number) => void;
  setOfferLineOffsetPct: (code: string, pct: number) => void;
  setOfferLineOffsetFixed: (code: string, fixed: number) => void;
  /** Set / clear a project price-book unit override for an article code. */
  setOfferPriceBookOverride: (code: string, unitPrice: number | null) => void;
  syncOfferSnapshot: (
    payload: {
      lines: SceneQuoteLine[];
      subtotal: number;
      taxPct: number;
      taxAmount: number;
      grandTotal: number;
      totalDiscount?: number;
      marginPercent?: number | null;
      marginAmount?: number | null;
      currencyCode?: string;
      pricingSnapshot?: OfferSnapshot | null;
    },
    opts?: { historyTrigger?: QuoteVersionTrigger },
  ) => void;
  /** Restore a version-history entry as a new draft (clone). */
  restoreOfferVersionAsDraft: (versionId: string) => boolean;
  /** Hydrate UI offer knobs from a restored pricing Offer (.scproj). */
  hydrateFromPricingOffer: (offer: Offer) => void;
  getOfferPricingState: () => OfferPricingState;

  createOrderFromOffer: (opts?: {
    projectId?: string | null;
    requireAcceptedOffer?: boolean;
  }) => boolean;
  setOrderStatus: (status: OrderStatus, note?: string) => void;
  setOrderLineStatus: (lineId: string, status: OrderStatus) => void;
  /** Accept sales order: persist date/meta, audit, optional Kanban → ordered. */
  acceptOrder: (opts?: {
    note?: string;
    projectId?: string | null;
    projectName?: string;
    fileName?: string;
  }) => boolean;
  setOrderAcceptanceNote: (note: string) => void;

  addContact: (draft?: Partial<Omit<CrmContact, "id" | "updatedAt">>) => void;
  updateContact: (id: string, patch: Partial<Omit<CrmContact, "id">>) => void;
  removeContact: (id: string) => void;

  upsertKanbanCard: (
    draft: Partial<KanbanCard> & { projectId: string; name: string },
  ) => void;
  setKanbanStatus: (cardId: string, status: KanbanStatus) => void;
  updateKanbanCard: (
    cardId: string,
    patch: Partial<Omit<KanbanCard, "id" | "createdAt">>,
  ) => void;
  softDeleteKanbanCard: (cardId: string) => void;
  pushTrashEntry: (entry: Omit<TrashEntry, "id" | "deletedAt"> & { id?: string }) => string;
  restoreTrashEntry: (trashId: string) => TrashEntry | null;
  purgeTrashEntry: (trashId: string) => void;
  emptyTrash: () => void;
  getTrashEntry: (trashId: string) => TrashEntry | undefined;

  setSurveyRoomName: (name: string) => void;
  setSurveyNotes: (notes: string) => void;
  toggleSurveyCheck: (id: string) => void;
  setSurveyMeasure: (id: string, measureMm: string) => void;
  setSurveyLaserEntryMm: (laserEntryMm: string) => void;
  setSurveyCeilingHeightMm: (ceilingHeightMm: string) => void;
  addSurveyWallLeg: (draft?: Partial<SurveyWallLeg>) => string;
  updateSurveyWallLeg: (
    id: string,
    patch: Partial<Omit<SurveyWallLeg, "id">>,
  ) => void;
  removeSurveyWallLeg: (id: string) => void;
  setSurveyWallLegs: (legs: SurveyWallLeg[]) => void;
  moveSurveyWallLeg: (id: string, dir: -1 | 1) => void;
  addSurveyOpeningMeasure: (
    draft?: Partial<SurveyOpeningMeasure>,
  ) => string;
  updateSurveyOpeningMeasure: (
    id: string,
    patch: Partial<Omit<SurveyOpeningMeasure, "id">>,
  ) => void;
  removeSurveyOpeningMeasure: (id: string) => void;
  /** @deprecated Prefer addSurveyPhotoFiles — name-only stubs kept for migration. */
  addSurveyPhotos: (fileNames: string[]) => void;
  addSurveyPhotoFiles: (
    projectId: string,
    files: File[],
  ) => Promise<AttachSurveyPhotosResult>;
  removeSurveyPhoto: (id: string) => Promise<void>;

  addProjectAttachments: (
    projectId: string,
    files: File[],
  ) => Promise<AttachFilesResult>;
  removeProjectAttachment: (id: string) => Promise<void>;
  /** Hydrate metadata from project JSON (does not touch blobs). */
  hydrateAttachmentsMeta: (items: ProjectAttachmentMeta[]) => void;
  /** Snapshot metadata for project JSON (id refs only). */
  getAttachmentsSnapshot: () => ProjectAttachmentMeta[];
  getSurveyPhotosSnapshot: () => SurveyPhotoStub[];
  /** Measure sequence + checklist (no photo blobs) for .scproj. */
  getSurveyMeasuresSnapshot: () => SurveyMeasuresSnapshot;
  /** Hydrate survey measures from project JSON; keeps existing photos. */
  hydrateSurveyMeasures: (snap: SurveyMeasuresSnapshot | null | undefined) => void;

  toggleDeliveryCheck: (id: string) => void;
  setDeliveryCheckNotes: (id: string, notes: string) => void;
  setDeliveryChecklistNotes: (notes: string) => void;
  resetDeliveryChecklist: () => void;
  getDeliveryChecklistSnapshot: () => DeliveryChecklistDoc;
  hydrateDeliveryChecklist: (
    snap: DeliveryChecklistDoc | null | undefined,
  ) => void;

  /** Add a manual or stamped project note (newest first). */
  addProjectNote: (draft: {
    text: string;
    projectId?: string | null;
    authorId?: string | null;
    source?: ProjectNoteSource;
  }) => string | null;
  updateProjectNote: (id: string, text: string) => void;
  removeProjectNote: (id: string) => void;
  /**
   * Auto changelog stub for major actions (save / accept order).
   * Throttled — returns null when suppressed to avoid spam.
   */
  appendAutoProjectNote: (draft: {
    text: string;
    projectId?: string | null;
    source: Exclude<ProjectNoteSource, "manual">;
    authorId?: string | null;
  }) => string | null;
  /** Replace notes from project JSON (.scproj / .studiocad.json). */
  hydrateProjectNotes: (items: ProjectNote[]) => void;
  /** Snapshot for project JSON round-trip. */
  getProjectNotesSnapshot: () => ProjectNote[];
}

const ORDER_STATUSES = new Set<OrderStatus>([
  "draft",
  "accepted",
  "sent",
  "confirmed",
  "ordered",
  "partial",
  "shipped",
  "cancelled",
]);

function normalizeOrderStatus(raw: unknown): OrderStatus {
  return typeof raw === "string" && ORDER_STATUSES.has(raw as OrderStatus)
    ? (raw as OrderStatus)
    : "draft";
}

export function normalizeOfferCustomer(raw: unknown): OfferCustomer | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  return {
    name: typeof r.name === "string" ? r.name : "",
    email: typeof r.email === "string" ? r.email : "",
    phone: typeof r.phone === "string" ? r.phone : "",
    address: typeof r.address === "string" ? r.address : "",
    company: typeof r.company === "string" ? r.company : "",
  };
}

function normalizeOrderStatusHistory(raw: unknown): OrderStatusAuditEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: OrderStatusAuditEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const status = normalizeOrderStatus(r.status);
    const at = typeof r.at === "string" ? r.at : nowIso();
    const note = typeof r.note === "string" ? r.note : undefined;
    out.push(note ? { status, at, note } : { status, at });
  }
  return out;
}

function normalizeOrderDoc(raw: unknown, fallback: OrderDoc): OrderDoc {
  if (!raw || typeof raw !== "object") return fallback;
  const r = raw as Record<string, unknown>;
  const linesRaw = Array.isArray(r.lines) ? r.lines : fallback.lines;
  const lines: OrderLine[] = linesRaw
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const l = item as Record<string, unknown>;
      if (typeof l.id !== "string" || typeof l.code !== "string") return null;
      return {
        id: l.id,
        code: l.code,
        description: typeof l.description === "string" ? l.description : "",
        qty: typeof l.qty === "number" ? l.qty : Number(l.qty) || 0,
        unitPrice:
          typeof l.unitPrice === "number" ? l.unitPrice : Number(l.unitPrice) || 0,
        status: normalizeOrderStatus(l.status),
      } satisfies OrderLine;
    })
    .filter((x): x is OrderLine => x != null);
  const status = normalizeOrderStatus(r.status);
  const history = normalizeOrderStatusHistory(r.statusHistory);
  return {
    id: typeof r.id === "string" ? r.id : fallback.id,
    status,
    lines,
    createdAt: typeof r.createdAt === "string" ? r.createdAt : fallback.createdAt,
    updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : fallback.updatedAt,
    sourceOfferSnapshotAt:
      typeof r.sourceOfferSnapshotAt === "string"
        ? r.sourceOfferSnapshotAt
        : r.sourceOfferSnapshotAt === null
          ? null
          : fallback.sourceOfferSnapshotAt,
    acceptedAt:
      typeof r.acceptedAt === "string"
        ? r.acceptedAt
        : r.acceptedAt === null
          ? null
          : status === "accepted" || status === "sent" || status === "ordered"
            ? (typeof r.updatedAt === "string" ? r.updatedAt : null)
            : null,
    sentAt:
      typeof r.sentAt === "string"
        ? r.sentAt
        : r.sentAt === null
          ? null
          : status === "sent"
            ? (typeof r.updatedAt === "string" ? r.updatedAt : null)
            : null,
    acceptanceNote:
      typeof r.acceptanceNote === "string" ? r.acceptanceNote : "",
    customerSnapshot: normalizeOfferCustomer(r.customerSnapshot),
    statusHistory:
      history.length > 0
        ? history
        : [{ status, at: typeof r.createdAt === "string" ? r.createdAt : nowIso() }],
    linkedProjectId:
      typeof r.linkedProjectId === "string"
        ? r.linkedProjectId
        : r.linkedProjectId === null
          ? null
          : fallback.linkedProjectId,
    salespersonId:
      typeof r.salespersonId === "string" && r.salespersonId
        ? r.salespersonId
        : r.salespersonId === null
          ? null
          : (fallback.salespersonId ?? null),
  };
}

const emptyOrder = (): OrderDoc => {
  const ts = nowIso();
  return {
    id: newId("ord"),
    status: "draft",
    lines: [],
    createdAt: ts,
    updatedAt: ts,
    sourceOfferSnapshotAt: null,
    acceptedAt: null,
    sentAt: null,
    acceptanceNote: "",
    customerSnapshot: null,
    statusHistory: [{ status: "draft", at: ts }],
    linkedProjectId: null,
    salespersonId: null,
  };
};

function cloneQuoteLines(lines: readonly SceneQuoteLine[]): SceneQuoteLine[] {
  return lines.map((l) => ({
    ...l,
    discountPct: l.discountPct ?? 0,
    notes: l.notes ?? "",
    objectIds: [...(l.objectIds ?? [])],
    source: l.source ?? "scene",
    offsetPct: l.offsetPct ?? 0,
    offsetFixed: l.offsetFixed ?? 0,
    optionCodes: l.optionCodes ? [...l.optionCodes] : undefined,
  }));
}

function buildVersionDraftClone(
  offer: OfferDoc,
  payload: {
    lines: SceneQuoteLine[];
    subtotal: number;
    taxPct: number;
    taxAmount: number;
    grandTotal: number;
    totalDiscount?: number;
    marginPercent?: number | null;
    marginAmount?: number | null;
    currencyCode?: string;
    pricingSnapshot?: OfferSnapshot | null;
  },
): QuoteVersionDraftClone {
  return {
    lines: cloneQuoteLines(payload.lines),
    subtotal: payload.subtotal,
    taxPct: payload.taxPct,
    taxAmount: payload.taxAmount,
    grandTotal: payload.grandTotal,
    totalDiscount: payload.totalDiscount ?? offer.totalDiscount,
    marginPercent: payload.marginPercent ?? null,
    marginAmount: payload.marginAmount ?? null,
    currencyCode: payload.currencyCode ?? offer.currencyCode,
    pricingSnapshot: payload.pricingSnapshot
      ? structuredClone(payload.pricingSnapshot)
      : offer.pricingSnapshot
        ? structuredClone(offer.pricingSnapshot)
        : null,
    customerDiscount: offer.customerDiscount,
    validUntil: offer.validUntil,
    lineDiscountPct: { ...offer.lineDiscountPct },
    lineNotes: { ...offer.lineNotes },
    reminderNotes: offer.reminderNotes,
    followUpDate: offer.followUpDate,
    dismissedReminderIds: [...offer.dismissedReminderIds],
    globalOffsetPct: offer.globalOffsetPct,
    globalOffsetFixed: offer.globalOffsetFixed,
    lineOffsetPct: { ...offer.lineOffsetPct },
    lineOffsetFixed: { ...offer.lineOffsetFixed },
    priceBookOverrides: { ...(offer.priceBookOverrides ?? {}) },
    depositPct: offer.depositPct ?? DEFAULT_OFFER_PRICING.depositPct,
    depositAmount: offer.depositAmount ?? DEFAULT_OFFER_PRICING.depositAmount,
    paymentSchedule: normalizePaymentSchedule(
      offer.paymentSchedule ?? DEFAULT_OFFER_PRICING.paymentSchedule,
    ),
    explodeBomFittings: offer.explodeBomFittings === true,
    explodeBomCoverings: offer.explodeBomCoverings === true,
  };
}

function prependOfferVersion(
  history: QuoteVersionEntry[],
  entry: QuoteVersionEntry,
): QuoteVersionEntry[] {
  return [entry, ...history].slice(0, QUOTE_VERSION_HISTORY_LIMIT);
}

function pushOrderHistory(
  history: OrderStatusAuditEntry[],
  status: OrderStatus,
  note?: string,
): OrderStatusAuditEntry[] {
  const entry: OrderStatusAuditEntry = note
    ? { status, at: nowIso(), note }
    : { status, at: nowIso() };
  return [...history, entry].slice(-40);
}

function orderStatusPropagatesToLines(status: OrderStatus): boolean {
  return (
    status === "accepted" ||
    status === "sent" ||
    status === "confirmed" ||
    status === "ordered" ||
    status === "shipped"
  );
}

function syncKanbanForOrder(
  get: () => ShellModulesState,
  opts: {
    projectId?: string | null;
    projectName?: string;
    fileName?: string;
    kanbanStatus: KanbanStatus;
  },
) {
  const projectId = opts.projectId?.trim();
  if (!projectId) return;
  get().upsertKanbanCard({
    projectId,
    name: opts.projectName?.trim() || projectId,
    fileName: opts.fileName,
    status: opts.kanbanStatus,
  });
}

export const useShellModulesStore = create<ShellModulesState>()(
  persist(
    (set, get) => ({
      openModule: null,
      crmTab: "contacts",
      offer: {
        customer: { ...DEFAULT_CUSTOMER },
        status: "draft",
        notes: "",
        snapshotLines: [],
        snapshotSubtotal: 0,
        snapshotTaxPct: DEFAULT_QUOTE_TAX_PCT,
        snapshotTaxAmount: 0,
        snapshotGrandTotal: 0,
        snapshotMarginPercent: null,
        snapshotMarginAmount: null,
        snapshotAt: null,
        pricingSnapshot: null,
        taxPct: DEFAULT_OFFER_PRICING.taxPct,
        totalDiscount: DEFAULT_OFFER_PRICING.totalDiscount,
        customerDiscount: DEFAULT_OFFER_PRICING.customerDiscount,
        currencyCode: DEFAULT_OFFER_PRICING.currencyCode,
        validUntil: DEFAULT_OFFER_PRICING.validUntil,
        lineDiscountPct: {},
        lineNotes: {},
        reminderNotes: DEFAULT_OFFER_PRICING.reminderNotes,
        followUpDate: DEFAULT_OFFER_PRICING.followUpDate,
        dismissedReminderIds: [],
        globalOffsetPct: DEFAULT_OFFER_PRICING.globalOffsetPct,
        globalOffsetFixed: DEFAULT_OFFER_PRICING.globalOffsetFixed,
        lineOffsetPct: {},
        lineOffsetFixed: {},
        priceBookOverrides: {},
        depositPct: DEFAULT_OFFER_PRICING.depositPct,
        depositAmount: DEFAULT_OFFER_PRICING.depositAmount,
        paymentSchedule: [...DEFAULT_OFFER_PRICING.paymentSchedule],
        explodeBomFittings: DEFAULT_OFFER_PRICING.explodeBomFittings,
        explodeBomCoverings: DEFAULT_OFFER_PRICING.explodeBomCoverings,
        salespersonId: null,
        versionHistory: [],
        updatedAt: nowIso(),
      },
      order: emptyOrder(),
      contacts: [],
      survey: createEmptySurveyDoc(),
      deliveryChecklist: createEmptyDeliveryChecklist(),
      attachments: [],
      projectNotes: [],
      kanbanCards: [],
      trash: [],
      dashboardWidgets: defaultDashboardWidgetPrefs(),
      orgPrefs: defaultOrgPrefs(),
      orgPrefsOpen: false,
      branding: defaultPresentationBranding(),
      brandingSettingsOpen: false,
      backupVaultOpen: false,

      open: (id) => {
        if (!gateShellModule(id)) return;
        set({ openModule: id });
      },
      close: () => set({ openModule: null }),
      setCrmTab: (tab) => set({ crmTab: tab }),
      openCrmTab: (tab) => {
        if (!gateShellModule("crm")) return;
        set({ openModule: "crm", crmTab: tab });
      },

      openOrgPrefs: () => set({ orgPrefsOpen: true }),
      closeOrgPrefs: () => set({ orgPrefsOpen: false }),
      setOrgPrefs: (patch) =>
        set((s) => ({
          orgPrefs: normalizeOrgPrefs({
            ...s.orgPrefs,
            ...patch,
            updatedAt: nowIso(),
          }),
        })),
      replaceOrgPrefs: (prefs) =>
        set({
          orgPrefs: normalizeOrgPrefs({
            ...prefs,
            updatedAt: nowIso(),
          }),
        }),
      resetOrgPrefs: () => set({ orgPrefs: defaultOrgPrefs() }),
      addOrgSalesperson: (name) => {
        const id = newId("sp");
        set((s) => {
          const salespeople = [
            ...s.orgPrefs.salespeople,
            { id, name: (name ?? "").trim() || "Salesperson" },
          ];
          return {
            orgPrefs: {
              ...s.orgPrefs,
              salespeople,
              defaultSalespersonId:
                s.orgPrefs.defaultSalespersonId ?? id,
              updatedAt: nowIso(),
            },
          };
        });
        return id;
      },
      updateOrgSalesperson: (id, name) =>
        set((s) => ({
          orgPrefs: {
            ...s.orgPrefs,
            salespeople: s.orgPrefs.salespeople.map((sp) =>
              sp.id === id
                ? { ...sp, name: name.trim() || sp.name }
                : sp,
            ),
            updatedAt: nowIso(),
          },
        })),
      removeOrgSalesperson: (id) =>
        set((s) => {
          const salespeople = s.orgPrefs.salespeople.filter((sp) => sp.id !== id);
          return {
            orgPrefs: {
              ...s.orgPrefs,
              salespeople,
              defaultSalespersonId:
                s.orgPrefs.defaultSalespersonId === id
                  ? (salespeople[0]?.id ?? null)
                  : s.orgPrefs.defaultSalespersonId,
              updatedAt: nowIso(),
            },
            offer:
              s.offer.salespersonId === id
                ? { ...s.offer, salespersonId: null, updatedAt: nowIso() }
                : s.offer,
            order:
              s.order.salespersonId === id
                ? { ...s.order, salespersonId: null, updatedAt: nowIso() }
                : s.order,
            kanbanCards: s.kanbanCards.map((c) =>
              c.salespersonId === id ? { ...c, salespersonId: null } : c,
            ),
          };
        }),
      applyOrgDefaultsToOffer: () =>
        set((s) => {
          const p = s.orgPrefs;
          return {
            offer: {
              ...s.offer,
              taxPct: p.defaultTaxPct,
              currencyCode: p.defaultCurrencyCode,
              salespersonId:
                p.defaultSalespersonId ?? s.offer.salespersonId,
              updatedAt: nowIso(),
            },
          };
        }),
      setOfferSalespersonId: (salespersonId) =>
        set((s) => ({
          offer: { ...s.offer, salespersonId, updatedAt: nowIso() },
        })),
      setOrderSalespersonId: (salespersonId) =>
        set((s) => ({
          order: { ...s.order, salespersonId, updatedAt: nowIso() },
        })),

      setDashboardWidgetHidden: (id, hidden) =>
        set((s) => {
          const prefs = normalizeDashboardWidgetPrefs(s.dashboardWidgets);
          const hiddenSet = new Set(prefs.hidden);
          if (hidden) hiddenSet.add(id);
          else hiddenSet.delete(id);
          return {
            dashboardWidgets: {
              order: prefs.order,
              hidden: DEFAULT_DASHBOARD_WIDGETS.filter((w) => hiddenSet.has(w)),
            },
          };
        }),

      moveDashboardWidget: (id, dir) =>
        set((s) => {
          const prefs = normalizeDashboardWidgetPrefs(s.dashboardWidgets);
          const order = [...prefs.order];
          const idx = order.indexOf(id);
          if (idx < 0) return {};
          const next = idx + dir;
          if (next < 0 || next >= order.length) return {};
          const tmp = order[idx]!;
          order[idx] = order[next]!;
          order[next] = tmp;
          return {
            dashboardWidgets: { order, hidden: prefs.hidden },
          };
        }),

      resetDashboardWidgets: () =>
        set({ dashboardWidgets: defaultDashboardWidgetPrefs() }),

      openBrandingSettings: () => set({ brandingSettingsOpen: true }),
      closeBrandingSettings: () => set({ brandingSettingsOpen: false }),
      openBackupVault: () => set({ backupVaultOpen: true }),
      closeBackupVault: () => set({ backupVaultOpen: false }),
      setBranding: (patch) =>
        set((s) => ({
          branding: normalizePresentationBranding({
            ...s.branding,
            ...patch,
          }),
        })),
      resetBranding: () => set({ branding: defaultPresentationBranding() }),
      getBrandingSnapshot: () => {
        const b = normalizePresentationBranding(get().branding);
        if (!b.shopName.trim()) {
          const orgName = get().orgPrefs?.orgName?.trim() ?? "";
          if (orgName) return { ...b, shopName: orgName };
        }
        return b;
      },
      hydrateBranding: (raw) => {
        if (raw == null) return;
        set({ branding: normalizePresentationBranding(raw) });
      },

      setOfferCustomer: (patch) =>
        set((s) => ({
          offer: {
            ...s.offer,
            customer: { ...s.offer.customer, ...patch },
            updatedAt: nowIso(),
          },
        })),

      setOfferStatus: (status) =>
        set((s) => ({
          offer: { ...s.offer, status, updatedAt: nowIso() },
        })),

      setOfferNotes: (notes) =>
        set((s) => ({
          offer: { ...s.offer, notes, updatedAt: nowIso() },
        })),

      setOfferTaxPct: (taxPct) =>
        set((s) => ({
          offer: {
            ...s.offer,
            taxPct: Number.isFinite(taxPct) ? Math.max(0, taxPct) : 0,
            updatedAt: nowIso(),
          },
        })),

      setOfferTotalDiscount: (totalDiscount) =>
        set((s) => ({
          offer: {
            ...s.offer,
            totalDiscount: Number.isFinite(totalDiscount)
              ? Math.max(0, totalDiscount)
              : 0,
            updatedAt: nowIso(),
          },
        })),

      setOfferCustomerDiscount: (customerDiscount) =>
        set((s) => ({
          offer: {
            ...s.offer,
            customerDiscount: Number.isFinite(customerDiscount)
              ? Math.max(0, customerDiscount)
              : 0,
            updatedAt: nowIso(),
          },
        })),

      setOfferCurrencyCode: (currencyCode) =>
        set((s) => ({
          offer: {
            ...s.offer,
            currencyCode: currencyCode.trim().toUpperCase() || "EUR",
            updatedAt: nowIso(),
          },
        })),

      setOfferValidUntil: (validUntil) =>
        set((s) => ({
          offer: { ...s.offer, validUntil, updatedAt: nowIso() },
        })),

      setOfferDepositPct: (pct) =>
        set((s) => ({
          offer: {
            ...s.offer,
            depositPct: Number.isFinite(pct)
              ? Math.min(100, Math.max(0, pct))
              : 0,
            updatedAt: nowIso(),
          },
        })),

      setOfferDepositAmount: (amount) =>
        set((s) => ({
          offer: {
            ...s.offer,
            depositAmount: Number.isFinite(amount) ? Math.max(0, amount) : 0,
            updatedAt: nowIso(),
          },
        })),

      setOfferPaymentSchedule: (schedule) =>
        set((s) => ({
          offer: {
            ...s.offer,
            paymentSchedule: normalizePaymentSchedule(schedule),
            updatedAt: nowIso(),
          },
        })),

      setOfferLineDiscountPct: (code, discountPct) =>
        set((s) => ({
          offer: {
            ...s.offer,
            lineDiscountPct: {
              ...s.offer.lineDiscountPct,
              [code]: Number.isFinite(discountPct)
                ? Math.min(100, Math.max(0, discountPct))
                : 0,
            },
            updatedAt: nowIso(),
          },
        })),

      setOfferLineNotes: (code, notes) =>
        set((s) => ({
          offer: {
            ...s.offer,
            lineNotes: { ...s.offer.lineNotes, [code]: notes },
            updatedAt: nowIso(),
          },
        })),

      setOfferReminderNotes: (notes) =>
        set((s) => ({
          offer: { ...s.offer, reminderNotes: notes, updatedAt: nowIso() },
        })),

      setOfferFollowUpDate: (followUpDate) =>
        set((s) => ({
          offer: { ...s.offer, followUpDate, updatedAt: nowIso() },
        })),

      dismissQuoteReminder: (id) =>
        set((s) => {
          if (s.offer.dismissedReminderIds.includes(id)) return s;
          return {
            offer: {
              ...s.offer,
              dismissedReminderIds: [...s.offer.dismissedReminderIds, id],
              updatedAt: nowIso(),
            },
          };
        }),

      clearDismissedQuoteReminders: () =>
        set((s) => ({
          offer: {
            ...s.offer,
            dismissedReminderIds: [],
            updatedAt: nowIso(),
          },
        })),

      setOfferGlobalOffsetPct: (pct) =>
        set((s) => ({
          offer: {
            ...s.offer,
            globalOffsetPct: Number.isFinite(pct) ? pct : 0,
            updatedAt: nowIso(),
          },
        })),

      setOfferGlobalOffsetFixed: (fixed) =>
        set((s) => ({
          offer: {
            ...s.offer,
            globalOffsetFixed: Number.isFinite(fixed) ? fixed : 0,
            updatedAt: nowIso(),
          },
        })),

      setOfferLineOffsetPct: (code, pct) =>
        set((s) => ({
          offer: {
            ...s.offer,
            lineOffsetPct: {
              ...s.offer.lineOffsetPct,
              [code]: Number.isFinite(pct) ? pct : 0,
            },
            updatedAt: nowIso(),
          },
        })),

      setOfferLineOffsetFixed: (code, fixed) =>
        set((s) => ({
          offer: {
            ...s.offer,
            lineOffsetFixed: {
              ...s.offer.lineOffsetFixed,
              [code]: Number.isFinite(fixed) ? fixed : 0,
            },
            updatedAt: nowIso(),
          },
        })),

      setOfferPriceBookOverride: (code, unitPrice) =>
        set((s) => {
          const trimmed = code.trim();
          if (!trimmed) return s;
          const next = { ...(s.offer.priceBookOverrides ?? {}) };
          if (unitPrice == null || !Number.isFinite(unitPrice) || unitPrice < 0) {
            delete next[trimmed];
          } else {
            next[trimmed] = unitPrice;
          }
          return {
            offer: {
              ...s.offer,
              priceBookOverrides: next,
              updatedAt: nowIso(),
            },
          };
        }),

      setOfferExplodeBomFittings: (explode) =>
        set((s) => ({
          offer: {
            ...s.offer,
            explodeBomFittings: Boolean(explode),
            updatedAt: nowIso(),
          },
        })),

      setOfferExplodeBomCoverings: (explode) =>
        set((s) => ({
          offer: {
            ...s.offer,
            explodeBomCoverings: Boolean(explode),
            updatedAt: nowIso(),
          },
        })),

      syncOfferSnapshot: (payload, opts) =>
        set((s) => {
          const at = nowIso();
          const lines = cloneQuoteLines(payload.lines);
          const currencyCode = payload.currencyCode ?? s.offer.currencyCode;
          const nextOffer: OfferDoc = {
            ...s.offer,
            snapshotLines: lines,
            snapshotSubtotal: payload.subtotal,
            snapshotTaxPct: payload.taxPct,
            snapshotTaxAmount: payload.taxAmount,
            snapshotGrandTotal: payload.grandTotal,
            snapshotMarginPercent: payload.marginPercent ?? null,
            snapshotMarginAmount: payload.marginAmount ?? null,
            pricingSnapshot: payload.pricingSnapshot ?? s.offer.pricingSnapshot,
            taxPct: payload.taxPct,
            totalDiscount: payload.totalDiscount ?? s.offer.totalDiscount,
            currencyCode,
            snapshotAt: at,
            updatedAt: at,
          };
          const trigger = opts?.historyTrigger;
          if (trigger) {
            const draftClone = buildVersionDraftClone(nextOffer, {
              ...payload,
              lines,
              currencyCode,
              pricingSnapshot: nextOffer.pricingSnapshot,
            });
            nextOffer.versionHistory = prependOfferVersion(
              s.offer.versionHistory ?? [],
              {
                id: newId("qv"),
                at,
                trigger,
                lineCount: lines.length,
                subtotal: payload.subtotal,
                taxAmount: payload.taxAmount,
                grandTotal: payload.grandTotal,
                currencyCode,
                draftClone,
              },
            );
          }
          return { offer: nextOffer };
        }),

      restoreOfferVersionAsDraft: (versionId) => {
        const { offer } = get();
        const entry = (offer.versionHistory ?? []).find(
          (v) => v.id === versionId,
        );
        if (!entry?.draftClone) return false;
        const clone = structuredClone(entry.draftClone);
        const at = nowIso();
        set({
          offer: {
            ...offer,
            status: "draft",
            snapshotLines: cloneQuoteLines(clone.lines),
            snapshotSubtotal: clone.subtotal,
            snapshotTaxPct: clone.taxPct,
            snapshotTaxAmount: clone.taxAmount,
            snapshotGrandTotal: clone.grandTotal,
            snapshotMarginPercent: clone.marginPercent,
            snapshotMarginAmount: clone.marginAmount,
            snapshotAt: at,
            pricingSnapshot: clone.pricingSnapshot
              ? structuredClone(clone.pricingSnapshot)
              : null,
            taxPct: clone.taxPct,
            totalDiscount: clone.totalDiscount,
            customerDiscount: clone.customerDiscount,
            currencyCode: clone.currencyCode,
            validUntil: clone.validUntil,
            lineDiscountPct: { ...clone.lineDiscountPct },
            lineNotes: { ...clone.lineNotes },
            reminderNotes: clone.reminderNotes,
            followUpDate: clone.followUpDate,
            dismissedReminderIds: [...clone.dismissedReminderIds],
            globalOffsetPct: clone.globalOffsetPct,
            globalOffsetFixed: clone.globalOffsetFixed,
            lineOffsetPct: { ...clone.lineOffsetPct },
            lineOffsetFixed: { ...clone.lineOffsetFixed },
            priceBookOverrides: { ...clone.priceBookOverrides },
            depositPct: clone.depositPct,
            depositAmount: clone.depositAmount,
            paymentSchedule: normalizePaymentSchedule(clone.paymentSchedule),
            explodeBomFittings: clone.explodeBomFittings === true,
            explodeBomCoverings: clone.explodeBomCoverings === true,
            updatedAt: at,
          },
        });
        return true;
      },

      hydrateFromPricingOffer: (offer) =>
        set((s) => {
          const lineDiscountPct: Record<string, number> = {
            ...s.offer.lineDiscountPct,
          };
          const lineNotes: Record<string, string> = { ...s.offer.lineNotes };
          for (const line of offer.lines) {
            lineDiscountPct[line.articleCode] = line.discountPct;
            if (line.notes) lineNotes[line.articleCode] = line.notes;
          }
          const rawExtras = readOfferQuoteExtras(offer);
          const extras = quoteExtrasToPricingPatch(rawExtras);
          // Extras map is authoritative for UI overrides when present (parity with offsets).
          if (extras.lineDiscountPct) {
            Object.assign(lineDiscountPct, extras.lineDiscountPct);
          }
          const mergedExtras = {
            reminderNotes: extras.reminderNotes ?? s.offer.reminderNotes,
            followUpDate:
              extras.followUpDate !== undefined
                ? extras.followUpDate
                : s.offer.followUpDate,
            dismissedReminderIds:
              extras.dismissedReminderIds ?? s.offer.dismissedReminderIds,
            globalOffsetPct:
              extras.globalOffsetPct ?? s.offer.globalOffsetPct,
            globalOffsetFixed:
              extras.globalOffsetFixed ?? s.offer.globalOffsetFixed,
            lineOffsetPct: {
              ...s.offer.lineOffsetPct,
              ...(extras.lineOffsetPct ?? {}),
            },
            lineOffsetFixed: {
              ...s.offer.lineOffsetFixed,
              ...(extras.lineOffsetFixed ?? {}),
            },
            explodeBomFittings:
              extras.explodeBomFittings !== undefined
                ? extras.explodeBomFittings === true
                : s.offer.explodeBomFittings === true,
            explodeBomCoverings:
              extras.explodeBomCoverings !== undefined
                ? extras.explodeBomCoverings === true
                : s.offer.explodeBomCoverings === true,
          };
          const fromProject = normalizeQuoteVersionHistory(
            rawExtras?.versionHistory,
          );
          const versionHistory =
            fromProject.length > 0
              ? fromProject
              : (s.offer.versionHistory ?? []);
          return {
            offer: {
              ...s.offer,
              taxPct: offer.vatRate * 100,
              totalDiscount: offer.totalDiscount,
              customerDiscount: offer.customerDiscount,
              currencyCode: offer.currencyCode || "EUR",
              validUntil: offer.validUntil,
              lineDiscountPct,
              lineNotes,
              ...mergedExtras,
              versionHistory,
              pricingSnapshot: withQuoteExtras(captureOffer(offer), {
                ...mergedExtras,
                lineDiscountPct,
                versionHistory:
                  versionHistory.length > 0
                    ? versionHistory.map((v) => ({
                        id: v.id,
                        at: v.at,
                        trigger: v.trigger,
                        lineCount: v.lineCount,
                        subtotal: v.subtotal,
                        taxAmount: v.taxAmount,
                        grandTotal: v.grandTotal,
                        currencyCode: v.currencyCode,
                        draftClone: structuredClone(v.draftClone),
                      }))
                    : undefined,
              }),
              updatedAt: nowIso(),
            },
          };
        }),

      getOfferPricingState: () => {
        const { offer } = get();
        return {
          taxPct: offer.taxPct,
          totalDiscount: offer.totalDiscount,
          customerDiscount: offer.customerDiscount,
          currencyCode: offer.currencyCode,
          validUntil: offer.validUntil,
          lineDiscountPct: { ...offer.lineDiscountPct },
          lineNotes: { ...offer.lineNotes },
          reminderNotes: offer.reminderNotes,
          followUpDate: offer.followUpDate,
          dismissedReminderIds: [...offer.dismissedReminderIds],
          globalOffsetPct: offer.globalOffsetPct,
          globalOffsetFixed: offer.globalOffsetFixed,
          lineOffsetPct: { ...offer.lineOffsetPct },
          lineOffsetFixed: { ...offer.lineOffsetFixed },
          priceBookOverrides: { ...(offer.priceBookOverrides ?? {}) },
          depositPct: offer.depositPct ?? DEFAULT_OFFER_PRICING.depositPct,
          depositAmount:
            offer.depositAmount ?? DEFAULT_OFFER_PRICING.depositAmount,
          paymentSchedule: normalizePaymentSchedule(
            offer.paymentSchedule ?? DEFAULT_OFFER_PRICING.paymentSchedule,
          ),
          explodeBomFittings: offer.explodeBomFittings === true,
          explodeBomCoverings: offer.explodeBomCoverings === true,
        };
      },

      createOrderFromOffer: (opts) => {
        if (!gateShellModule("ordering")) return false;
        const { offer } = get();
        if (offer.snapshotLines.length === 0) return false;
        if (opts?.requireAcceptedOffer && offer.status !== "accepted") {
          return false;
        }
        const ts = nowIso();
        const lines: OrderLine[] = offer.snapshotLines.map((line) => ({
          id: newId("ol"),
          code: line.code,
          description: line.description,
          qty: line.qty,
          unitPrice: line.unitPrice ?? 0,
          status: "draft" as OrderStatus,
        }));
        const projectId = opts?.projectId?.trim() || null;
        set({
          order: {
            id: newId("ord"),
            status: "draft",
            lines,
            createdAt: ts,
            updatedAt: ts,
            sourceOfferSnapshotAt: offer.snapshotAt,
            acceptedAt: null,
            sentAt: null,
            acceptanceNote: "",
            customerSnapshot: { ...offer.customer },
            statusHistory: [
              {
                status: "draft",
                at: ts,
                note:
                  offer.status === "accepted"
                    ? "Created from accepted quote"
                    : "Created from offer snapshot",
              },
            ],
            linkedProjectId: projectId,
            salespersonId:
              offer.salespersonId ??
              get().orgPrefs.defaultSalespersonId ??
              null,
          },
          openModule: "ordering",
        });
        return true;
      },

      setOrderStatus: (status, note) => {
        const s = get();
        const ts = nowIso();
        const history = pushOrderHistory(s.order.statusHistory ?? [], status, note);
        set({
          order: {
            ...s.order,
            status,
            lines: orderStatusPropagatesToLines(status)
              ? s.order.lines.map((l) =>
                  l.status === "cancelled" ? l : { ...l, status },
                )
              : s.order.lines,
            updatedAt: ts,
            acceptedAt:
              status === "accepted"
                ? s.order.acceptedAt ?? ts
                : s.order.acceptedAt,
            sentAt:
              status === "sent" ? s.order.sentAt ?? ts : s.order.sentAt,
            statusHistory: history,
          },
        });
        if (
          status === "accepted" ||
          status === "sent" ||
          status === "ordered" ||
          status === "confirmed"
        ) {
          syncKanbanForOrder(get, {
            projectId: s.order.linkedProjectId,
            kanbanStatus: "ordered",
          });
        }
      },

      setOrderLineStatus: (lineId, status) =>
        set((s) => ({
          order: {
            ...s.order,
            lines: s.order.lines.map((l) =>
              l.id === lineId ? { ...l, status } : l,
            ),
            updatedAt: nowIso(),
          },
        })),

      acceptOrder: (opts) => {
        if (!gateShellModule("ordering")) return false;
        const s = get();
        if (s.order.lines.length === 0) return false;
        const ts = nowIso();
        const note = opts?.note?.trim() || s.order.acceptanceNote || undefined;
        const projectId =
          opts?.projectId?.trim() || s.order.linkedProjectId || null;
        const customer =
          s.order.customerSnapshot ?? { ...s.offer.customer };
        set({
          order: {
            ...s.order,
            status: "accepted",
            lines: s.order.lines.map((l) =>
              l.status === "cancelled" ? l : { ...l, status: "accepted" },
            ),
            updatedAt: ts,
            acceptedAt: s.order.acceptedAt ?? ts,
            acceptanceNote: note ?? s.order.acceptanceNote,
            customerSnapshot: customer,
            linkedProjectId: projectId,
            statusHistory: pushOrderHistory(
              s.order.statusHistory ?? [],
              "accepted",
              note ?? "Sales order accepted",
            ),
          },
        });
        syncKanbanForOrder(get, {
          projectId,
          projectName: opts?.projectName,
          fileName: opts?.fileName,
          kanbanStatus: "ordered",
        });
        /* Design changelog stub — throttled; not a full Flex audit trail. */
        get().appendAutoProjectNote({
          source: "accept_order",
          projectId,
          authorId: get().order.salespersonId ?? get().offer.salespersonId,
          text: note
            ? `Sales order accepted — ${note}`
            : "Sales order accepted",
        });
        return true;
      },

      setOrderAcceptanceNote: (note) =>
        set((s) => ({
          order: {
            ...s.order,
            acceptanceNote: note,
            updatedAt: nowIso(),
          },
        })),

      addContact: (draft) =>
        set((s) => ({
          contacts: [
            {
              id: newId("crm"),
              name: draft?.name?.trim() || "New contact",
              email: draft?.email ?? "",
              phone: draft?.phone ?? "",
              company: draft?.company ?? "",
              notes: draft?.notes ?? "",
              updatedAt: nowIso(),
            },
            ...s.contacts,
          ],
        })),

      updateContact: (id, patch) =>
        set((s) => ({
          contacts: s.contacts.map((c) =>
            c.id === id ? { ...c, ...patch, updatedAt: nowIso() } : c,
          ),
        })),

      removeContact: (id) =>
        set((s) => ({
          contacts: s.contacts.filter((c) => c.id !== id),
        })),

      upsertKanbanCard: (draft) =>
        set((s) => {
          const existing = s.kanbanCards.find(
            (c) => c.projectId === draft.projectId,
          );
          const ts = nowIso();
          if (existing) {
            return {
              kanbanCards: s.kanbanCards.map((c) =>
                c.projectId === draft.projectId
                  ? {
                      ...c,
                      name: draft.name || c.name,
                      fileName:
                        draft.fileName !== undefined
                          ? draft.fileName
                          : c.fileName,
                      status: draft.status ?? c.status,
                      contactId:
                        draft.contactId !== undefined
                          ? draft.contactId
                          : c.contactId,
                      salespersonId:
                        draft.salespersonId !== undefined
                          ? draft.salespersonId
                          : c.salespersonId,
                      notes: draft.notes !== undefined ? draft.notes : c.notes,
                      updatedAt: ts,
                    }
                  : c,
              ),
            };
          }
          const card: KanbanCard = {
            id: draft.id ?? newId("kb"),
            projectId: draft.projectId,
            name: draft.name,
            fileName: draft.fileName ?? "",
            status: draft.status ?? "lead",
            contactId: draft.contactId ?? null,
            salespersonId:
              draft.salespersonId ??
              s.orgPrefs.defaultSalespersonId ??
              null,
            notes: draft.notes ?? "",
            createdAt: ts,
            updatedAt: ts,
          };
          return { kanbanCards: [card, ...s.kanbanCards] };
        }),

      setKanbanStatus: (cardId, status) =>
        set((s) => ({
          kanbanCards: s.kanbanCards.map((c) =>
            c.id === cardId
              ? { ...c, status, updatedAt: nowIso() }
              : c,
          ),
        })),

      updateKanbanCard: (cardId, patch) =>
        set((s) => ({
          kanbanCards: s.kanbanCards.map((c) =>
            c.id === cardId
              ? {
                  ...c,
                  ...patch,
                  updatedAt: nowIso(),
                }
              : c,
          ),
        })),

      softDeleteKanbanCard: (cardId) => {
        const card = get().kanbanCards.find((c) => c.id === cardId);
        if (!card) return;
        get().pushTrashEntry({
          kind: "project",
          name: card.name,
          projectId: card.projectId,
          fileName: card.fileName,
          kanbanStatus: card.status,
        });
        set((s) => ({
          kanbanCards: s.kanbanCards.filter((c) => c.id !== cardId),
        }));
      },

      pushTrashEntry: (entry) => {
        const id = entry.id ?? newId("trash");
        const next: TrashEntry = {
          ...entry,
          id,
          deletedAt: nowIso(),
        };
        set((s) => ({
          trash: [next, ...s.trash].slice(0, MAX_TRASH),
        }));
        return id;
      },

      restoreTrashEntry: (trashId) => {
        const entry = get().trash.find((t) => t.id === trashId) ?? null;
        if (!entry) return null;
        if (entry.kind === "project" && entry.projectId) {
          get().upsertKanbanCard({
            projectId: entry.projectId,
            name: entry.name,
            fileName: entry.fileName ?? "",
            status: entry.kanbanStatus ?? "lead",
          });
        }
        set((s) => ({
          trash: s.trash.filter((t) => t.id !== trashId),
        }));
        return entry;
      },

      purgeTrashEntry: (trashId) =>
        set((s) => ({
          trash: s.trash.filter((t) => t.id !== trashId),
        })),

      emptyTrash: () => set({ trash: [] }),

      getTrashEntry: (trashId) => get().trash.find((t) => t.id === trashId),

      setSurveyRoomName: (roomName) =>
        set((s) => ({
          survey: { ...s.survey, roomName, updatedAt: nowIso() },
        })),

      setSurveyNotes: (notes) =>
        set((s) => ({
          survey: { ...s.survey, notes, updatedAt: nowIso() },
        })),

      toggleSurveyCheck: (id) =>
        set((s) => ({
          survey: {
            ...s.survey,
            checklist: s.survey.checklist.map((c) =>
              c.id === id ? { ...c, done: !c.done } : c,
            ),
            updatedAt: nowIso(),
          },
        })),

      setSurveyMeasure: (id, measureMm) =>
        set((s) => ({
          survey: {
            ...s.survey,
            checklist: s.survey.checklist.map((c) =>
              c.id === id ? { ...c, measureMm } : c,
            ),
            updatedAt: nowIso(),
          },
        })),

      setSurveyLaserEntryMm: (laserEntryMm) =>
        set((s) => ({
          survey: { ...s.survey, laserEntryMm, updatedAt: nowIso() },
        })),

      setSurveyCeilingHeightMm: (ceilingHeightMm) =>
        set((s) => ({
          survey: { ...s.survey, ceilingHeightMm, updatedAt: nowIso() },
        })),

      addSurveyWallLeg: (draft) => {
        const id = draft?.id?.trim() || newId("leg");
        const leg: SurveyWallLeg = {
          id,
          lengthMm: draft?.lengthMm ?? "",
          turnDeg: draft?.turnDeg ?? "90",
          label: draft?.label?.trim() || `Wall ${Date.now().toString(36).slice(-3)}`,
        };
        set((s) => ({
          survey: {
            ...s.survey,
            wallLegs: [...(s.survey.wallLegs ?? []), leg],
            updatedAt: nowIso(),
          },
        }));
        return id;
      },

      updateSurveyWallLeg: (id, patch) =>
        set((s) => ({
          survey: {
            ...s.survey,
            wallLegs: (s.survey.wallLegs ?? []).map((l) =>
              l.id === id ? { ...l, ...patch } : l,
            ),
            updatedAt: nowIso(),
          },
        })),

      removeSurveyWallLeg: (id) =>
        set((s) => ({
          survey: {
            ...s.survey,
            wallLegs: (s.survey.wallLegs ?? []).filter((l) => l.id !== id),
            updatedAt: nowIso(),
          },
        })),

      setSurveyWallLegs: (legs) =>
        set((s) => ({
          survey: {
            ...s.survey,
            wallLegs: legs.map((l) => ({ ...l })),
            updatedAt: nowIso(),
          },
        })),

      moveSurveyWallLeg: (id, dir) =>
        set((s) => {
          const legs = [...(s.survey.wallLegs ?? [])];
          const idx = legs.findIndex((l) => l.id === id);
          if (idx < 0) return s;
          const next = idx + dir;
          if (next < 0 || next >= legs.length) return s;
          const tmp = legs[idx]!;
          legs[idx] = legs[next]!;
          legs[next] = tmp;
          return {
            survey: { ...s.survey, wallLegs: legs, updatedAt: nowIso() },
          };
        }),

      addSurveyOpeningMeasure: (draft) => {
        const id = draft?.id?.trim() || newId("sop");
        const row: SurveyOpeningMeasure = {
          id,
          openingId: draft?.openingId ?? null,
          kind: draft?.kind ?? "door",
          label: draft?.label?.trim() || "Opening",
          widthMm: draft?.widthMm ?? "",
          heightMm: draft?.heightMm ?? "",
          sillMm: draft?.sillMm ?? "",
        };
        set((s) => ({
          survey: {
            ...s.survey,
            openingMeasures: [...(s.survey.openingMeasures ?? []), row],
            updatedAt: nowIso(),
          },
        }));
        return id;
      },

      updateSurveyOpeningMeasure: (id, patch) =>
        set((s) => ({
          survey: {
            ...s.survey,
            openingMeasures: (s.survey.openingMeasures ?? []).map((o) =>
              o.id === id ? { ...o, ...patch } : o,
            ),
            updatedAt: nowIso(),
          },
        })),

      removeSurveyOpeningMeasure: (id) =>
        set((s) => ({
          survey: {
            ...s.survey,
            openingMeasures: (s.survey.openingMeasures ?? []).filter(
              (o) => o.id !== id,
            ),
            updatedAt: nowIso(),
          },
        })),

      addSurveyPhotos: (fileNames) =>
        set((s) => ({
          survey: {
            ...s.survey,
            photos: [
              ...s.survey.photos,
              ...fileNames
                .filter((n) => n.trim())
                .map((fileName) => ({
                  id: newId("ph"),
                  fileName: fileName.trim(),
                  attachedAt: nowIso(),
                  mimeType: "image/*",
                  sizeBytes: 0,
                  projectId: "local-unsaved",
                  blobStored: false,
                })),
            ],
            updatedAt: nowIso(),
          },
        })),

      addSurveyPhotoFiles: async (projectId, files) => {
        const pid = projectId.trim() || "local-unsaved";
        const accepted = files.filter(isAttachableFile);
        if (accepted.length === 0) {
          return {
            ok: true,
            added: [],
            error: files.length
              ? "No image files selected"
              : "No files selected",
          };
        }
        const added: SurveyPhotoStub[] = [];
        for (const file of accepted) {
          if (!file.type.startsWith("image/") && !/\.(png|jpe?g|gif|webp|bmp|heic)$/i.test(file.name)) {
            continue;
          }
          const id = newAttachmentId("ph");
          const createdAt = nowIso();
          const mimeType = mimeForFile(file);
          let blobStored = false;
          try {
            const put = await putAttachmentBlob({
              id,
              projectId: pid,
              blob: file,
              mimeType,
              fileName: file.name,
              sizeBytes: file.size,
              createdAt,
              kind: "survey-photo",
            });
            blobStored = put.blobStored;
          } catch {
            blobStored = false;
          }
          added.push({
            id,
            fileName: file.name,
            attachedAt: createdAt,
            mimeType,
            sizeBytes: file.size,
            projectId: pid,
            blobStored,
          });
        }
        if (added.length === 0) {
          return { ok: true, added: [], error: "No image files selected" };
        }
        set((s) => ({
          survey: {
            ...s.survey,
            photos: [...s.survey.photos, ...added],
            updatedAt: nowIso(),
          },
        }));
        return { ok: true, added };
      },

      removeSurveyPhoto: async (id) => {
        await deleteAttachmentBlob(id);
        set((s) => ({
          survey: {
            ...s.survey,
            photos: s.survey.photos.filter((p) => p.id !== id),
            updatedAt: nowIso(),
          },
        }));
      },

      addProjectAttachments: async (projectId, files) => {
        const pid = projectId.trim() || "local-unsaved";
        const accepted = files.filter(isAttachableFile);
        if (accepted.length === 0) {
          return {
            ok: true,
            added: [],
            error: files.length
              ? "No PDF/image files selected"
              : "No files selected",
          };
        }
        const added: ProjectAttachmentMeta[] = [];
        for (const file of accepted) {
          const id = newAttachmentId("att");
          const createdAt = nowIso();
          const mimeType = mimeForFile(file);
          let blobStored = false;
          try {
            const put = await putAttachmentBlob({
              id,
              projectId: pid,
              blob: file,
              mimeType,
              fileName: file.name,
              sizeBytes: file.size,
              createdAt,
              kind: "document",
            });
            blobStored = put.blobStored;
          } catch {
            blobStored = false;
          }
          added.push({
            id,
            projectId: pid,
            fileName: file.name,
            mimeType,
            sizeBytes: file.size,
            createdAt,
            kind: "document",
            blobStored,
          });
        }
        set((s) => ({
          attachments: [...s.attachments, ...added],
        }));
        return { ok: true, added };
      },

      removeProjectAttachment: async (id) => {
        await deleteAttachmentBlob(id);
        set((s) => ({
          attachments: s.attachments.filter((a) => a.id !== id),
        }));
      },

      hydrateAttachmentsMeta: (items) => {
        const cleaned = items
          .map(normalizeAttachmentMeta)
          .filter((x): x is ProjectAttachmentMeta => x != null);
        set({ attachments: cleaned });
      },

      getAttachmentsSnapshot: () =>
        get().attachments.map((a) => ({ ...a })),

      getSurveyPhotosSnapshot: () =>
        get().survey.photos.map((p) => ({ ...p })),

      getSurveyMeasuresSnapshot: () =>
        surveyMeasuresSnapshotFromDoc(get().survey),

      hydrateSurveyMeasures: (snap) => {
        if (!snap) return;
        const normalized = normalizeSurveyMeasuresSnapshot(snap);
        if (!normalized) return;
        set((s) => ({
          survey: {
            ...s.survey,
            roomName: normalized.roomName,
            notes: normalized.notes,
            checklist: normalized.checklist,
            wallLegs: normalized.wallLegs,
            laserEntryMm: normalized.laserEntryMm,
            ceilingHeightMm: normalized.ceilingHeightMm,
            openingMeasures: normalized.openingMeasures,
            updatedAt: normalized.updatedAt,
            // keep photos
            photos: s.survey.photos,
          },
        }));
      },

      toggleDeliveryCheck: (id) =>
        set((s) => ({
          deliveryChecklist: {
            ...s.deliveryChecklist,
            items: s.deliveryChecklist.items.map((c) =>
              c.id === id ? { ...c, done: !c.done } : c,
            ),
            updatedAt: nowIso(),
          },
        })),

      setDeliveryCheckNotes: (id, notes) =>
        set((s) => ({
          deliveryChecklist: {
            ...s.deliveryChecklist,
            items: s.deliveryChecklist.items.map((c) =>
              c.id === id ? { ...c, notes } : c,
            ),
            updatedAt: nowIso(),
          },
        })),

      setDeliveryChecklistNotes: (notes) =>
        set((s) => ({
          deliveryChecklist: {
            ...s.deliveryChecklist,
            notes,
            updatedAt: nowIso(),
          },
        })),

      resetDeliveryChecklist: () =>
        set({ deliveryChecklist: createEmptyDeliveryChecklist() }),

      getDeliveryChecklistSnapshot: () =>
        deliveryChecklistSnapshot(get().deliveryChecklist),

      hydrateDeliveryChecklist: (snap) => {
        if (!snap) return;
        const normalized = normalizeDeliveryChecklist(snap);
        if (!normalized) return;
        set({ deliveryChecklist: normalized });
      },

      addProjectNote: (draft) => {
        const text = draft.text?.trim() ?? "";
        if (!text) return null;
        const s = get();
        const projectId =
          draft.projectId?.trim() ||
          s.order.linkedProjectId?.trim() ||
          "local-unsaved";
        const authorId =
          draft.authorId !== undefined
            ? draft.authorId
            : (s.offer.salespersonId ??
              s.order.salespersonId ??
              s.orgPrefs.defaultSalespersonId);
        const authorName = resolveSalespersonName(s.orgPrefs, authorId);
        const id = newId("note");
        const entry: ProjectNote = {
          id,
          projectId,
          createdAt: nowIso(),
          text,
          authorId: authorId ?? null,
          authorName,
          source: draft.source ?? "manual",
        };
        set((state) => ({
          projectNotes: [entry, ...state.projectNotes],
        }));
        return id;
      },

      updateProjectNote: (id, text) => {
        const next = text.trim();
        if (!next) return;
        set((s) => ({
          projectNotes: s.projectNotes.map((n) =>
            n.id === id ? { ...n, text: next } : n,
          ),
        }));
      },

      removeProjectNote: (id) =>
        set((s) => ({
          projectNotes: s.projectNotes.filter((n) => n.id !== id),
        })),

      appendAutoProjectNote: (draft) => {
        const text = draft.text?.trim() ?? "";
        if (!text) return null;
        const s = get();
        const projectId =
          draft.projectId?.trim() ||
          s.order.linkedProjectId?.trim() ||
          "local-unsaved";
        const throttleMs =
          draft.source === "save"
            ? AUTO_SAVE_NOTE_THROTTLE_MS
            : AUTO_ACCEPT_NOTE_THROTTLE_MS;
        const last = s.projectNotes.find(
          (n) => n.projectId === projectId && n.source === draft.source,
        );
        if (last) {
          const age = Date.now() - Date.parse(last.createdAt);
          if (Number.isFinite(age) && age >= 0 && age < throttleMs) {
            return null;
          }
        }
        return get().addProjectNote({
          text,
          projectId,
          authorId: draft.authorId,
          source: draft.source,
        });
      },

      hydrateProjectNotes: (items) => {
        const cleaned = items
          .map(normalizeProjectNote)
          .filter((x): x is ProjectNote => x != null)
          .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
        set({ projectNotes: cleaned });
      },

      getProjectNotesSnapshot: () =>
        get().projectNotes.map((n) => ({ ...n })),
    }),
    {
      name: "studiocad.shell-modules.v1",
      partialize: (s) => ({
        offer: s.offer,
        order: s.order,
        contacts: s.contacts,
        survey: s.survey,
        deliveryChecklist: s.deliveryChecklist,
        attachments: s.attachments,
        projectNotes: s.projectNotes,
        kanbanCards: s.kanbanCards,
        trash: s.trash,
        dashboardWidgets: s.dashboardWidgets,
        orgPrefs: s.orgPrefs,
        branding: s.branding,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<ShellModulesState>;
        const offer = {
          ...current.offer,
          ...(p.offer ?? {}),
          customer: {
            ...current.offer.customer,
            ...(p.offer?.customer ?? {}),
          },
          snapshotLines: (p.offer?.snapshotLines ?? []).map((line) => ({
            ...line,
            discountPct: line.discountPct ?? 0,
            notes: line.notes ?? "",
            objectIds: [...(line.objectIds ?? [])],
            source: line.source ?? "scene",
            offsetPct: line.offsetPct ?? 0,
            offsetFixed: line.offsetFixed ?? 0,
          })),
          snapshotMarginPercent: p.offer?.snapshotMarginPercent ?? null,
          snapshotMarginAmount: p.offer?.snapshotMarginAmount ?? null,
          pricingSnapshot: p.offer?.pricingSnapshot ?? null,
          taxPct: p.offer?.taxPct ?? current.offer.taxPct,
          totalDiscount: p.offer?.totalDiscount ?? 0,
          customerDiscount: p.offer?.customerDiscount ?? 0,
          currencyCode: p.offer?.currencyCode ?? "EUR",
          validUntil: p.offer?.validUntil ?? null,
          lineDiscountPct: p.offer?.lineDiscountPct ?? {},
          lineNotes: p.offer?.lineNotes ?? {},
          reminderNotes: p.offer?.reminderNotes ?? "",
          followUpDate: p.offer?.followUpDate ?? null,
          dismissedReminderIds: p.offer?.dismissedReminderIds ?? [],
          globalOffsetPct: p.offer?.globalOffsetPct ?? 0,
          globalOffsetFixed: p.offer?.globalOffsetFixed ?? 0,
          lineOffsetPct: p.offer?.lineOffsetPct ?? {},
          lineOffsetFixed: p.offer?.lineOffsetFixed ?? {},
          priceBookOverrides: p.offer?.priceBookOverrides ?? {},
          depositPct:
            typeof p.offer?.depositPct === "number"
              ? p.offer.depositPct
              : (current.offer.depositPct ?? DEFAULT_OFFER_PRICING.depositPct),
          depositAmount:
            typeof p.offer?.depositAmount === "number"
              ? p.offer.depositAmount
              : (current.offer.depositAmount ??
                DEFAULT_OFFER_PRICING.depositAmount),
          paymentSchedule: normalizePaymentSchedule(
            p.offer?.paymentSchedule ??
              current.offer.paymentSchedule ??
              DEFAULT_OFFER_PRICING.paymentSchedule,
          ),
          salespersonId:
            typeof p.offer?.salespersonId === "string"
              ? p.offer.salespersonId
              : p.offer?.salespersonId === null
                ? null
                : (current.offer.salespersonId ?? null),
          versionHistory: normalizeQuoteVersionHistory(
            p.offer?.versionHistory ?? current.offer.versionHistory,
          ),
        };
        const surveyRaw = p.survey ?? current.survey;
        const empty = createEmptySurveyDoc();
        const wallLegsRaw = Array.isArray(surveyRaw.wallLegs)
          ? surveyRaw.wallLegs
              .map(normalizeSurveyWallLeg)
              .filter((x): x is SurveyWallLeg => x != null)
          : empty.wallLegs;
        const openingMeasuresRaw = Array.isArray(surveyRaw.openingMeasures)
          ? surveyRaw.openingMeasures
              .map(normalizeSurveyOpeningMeasure)
              .filter((x): x is SurveyOpeningMeasure => x != null)
          : empty.openingMeasures;
        const survey: SurveyDoc = {
          ...empty,
          ...current.survey,
          ...surveyRaw,
          checklist: surveyRaw.checklist ?? current.survey.checklist ?? empty.checklist,
          photos: (surveyRaw.photos ?? [])
            .map(normalizeSurveyPhoto)
            .filter((x): x is SurveyPhotoStub => x != null),
          wallLegs: wallLegsRaw.length > 0 ? wallLegsRaw : empty.wallLegs,
          laserEntryMm:
            typeof surveyRaw.laserEntryMm === "string"
              ? surveyRaw.laserEntryMm
              : (current.survey.laserEntryMm ?? empty.laserEntryMm),
          ceilingHeightMm:
            typeof surveyRaw.ceilingHeightMm === "string"
              ? surveyRaw.ceilingHeightMm
              : (current.survey.ceilingHeightMm ?? empty.ceilingHeightMm),
          openingMeasures: openingMeasuresRaw,
        };
        const attachments = (p.attachments ?? current.attachments ?? [])
          .map(normalizeAttachmentMeta)
          .filter((x): x is ProjectAttachmentMeta => x != null);
        const projectNotes = (p.projectNotes ?? current.projectNotes ?? [])
          .map(normalizeProjectNote)
          .filter((x): x is ProjectNote => x != null)
          .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
        const kanbanCards = (p.kanbanCards ?? current.kanbanCards ?? [])
          .map(normalizeKanbanCard)
          .filter((x): x is KanbanCard => x != null);
        const trash = (p.trash ?? current.trash ?? [])
          .map(normalizeTrashEntry)
          .filter((x): x is TrashEntry => x != null)
          .slice(0, MAX_TRASH);
        const dashboardWidgets = normalizeDashboardWidgetPrefs(
          p.dashboardWidgets ?? current.dashboardWidgets,
        );
        const orgPrefs = normalizeOrgPrefs(p.orgPrefs ?? current.orgPrefs);
        const branding = normalizePresentationBranding(
          p.branding ?? current.branding,
        );
        const deliveryChecklist =
          normalizeDeliveryChecklist(
            p.deliveryChecklist ?? current.deliveryChecklist,
          ) ?? createEmptyDeliveryChecklist();
        return {
          ...current,
          ...p,
          offer,
          order: normalizeOrderDoc(p.order ?? current.order, current.order),
          contacts: p.contacts ?? current.contacts,
          survey,
          deliveryChecklist,
          attachments,
          projectNotes,
          kanbanCards,
          trash,
          dashboardWidgets,
          orgPrefs,
          branding,
          openModule: null,
          crmTab: "contacts",
          orgPrefsOpen: false,
          brandingSettingsOpen: false,
          backupVaultOpen: false,
        };
      },
    },
  ),
);

export const SHELL_MODULE_LABELS: Record<ShellModuleId, string> = {
  dashboard: "Dashboard",
  offer: "Offer",
  ordering: "Ordering",
  crm: "CRM",
  survey: "Room Survey",
};
