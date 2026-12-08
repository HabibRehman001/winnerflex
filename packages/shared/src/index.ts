/**
 * Shared types for StudioCAD packages.
 * RE refs (boundaries only): iso_re_artifacts/BINARY_RE_REPORT.md
 */

import type { EntityId } from "./ids.js";

export type { Result } from "./result.js";
export { ok, err } from "./result.js";

export type { EntityId } from "./ids.js";
export { createEntityId } from "./ids.js";

export type {
  Project,
  Room,
  Cabinet,
  Worktop,
  DecorPlaceholder,
  CatalogArticle,
  QuoteLine,
} from "./domain.js";

/** Soft-edges bit shared by model-io converter flags (/flags:S). Additive export. */
export const MODEL_IO_SOFT_EDGES_BIT = 1 << 8;

export type StudioEventMap = {
  "project:opened": { projectId: EntityId };
  "project:closed": { projectId: EntityId };
  "project:saved": { projectId: EntityId; skipped?: boolean };
  "document:changed": { documentId: EntityId };
  "catalog:flushed": { reason: string };
  "catalog:initialized": { supplierKey: number };
  "model-io:converted": { inPath: string; outPath: string };
  "quote:recalculated": { offerId: EntityId; grandTotal: number };
};

export type StudioEventName = keyof StudioEventMap;
