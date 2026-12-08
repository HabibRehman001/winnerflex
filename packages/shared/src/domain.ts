/**
 * Shared domain placeholders for StudioCAD MVP.
 * Behavioural boundaries from RE reports / docs/specs — original schemas only.
 */

import type { EntityId } from "./ids.js";

/** High-level project header (winprj-like identity; not vendor .prj layout). */
export interface Project {
  id: EntityId;
  number: number;
  name: string;
  description?: string;
  roomIds: EntityId[];
  dirty: boolean;
}

/** Room / space container. */
export interface Room {
  id: EntityId;
  name: string;
  /** Floor outline placeholder (mm). */
  footprintMm: { width: number; depth: number };
  /** Ceiling height placeholder (mm); default 2500 when unset. */
  heightMm: number;
  wallIds: EntityId[];
  cabinetIds: EntityId[];
  worktopIds: EntityId[];
  decorIds: EntityId[];
}

/** Cabinet entity placeholder. */
export interface Cabinet {
  id: EntityId;
  /** Optional room assignment (null/omit = unassigned), décor-like. */
  roomId?: EntityId | null;
  articleCode?: string;
  name: string;
  widthMm: number;
  heightMm: number;
  depthMm: number;
  opened?: boolean;
}

/** Worktop / countertop placeholder. */
export interface Worktop {
  id: EntityId;
  roomId: EntityId;
  name: string;
  thicknessMm: number;
  /** Polyline outline stub. */
  outlineMm: Array<{ x: number; y: number }>;
}

/** Decor / finish placeholder (drawsupp-like; see docs/specs/decor3d.md). */
export interface DecorPlaceholder {
  id: EntityId;
  name: string;
  materialHint?: string;
  colorId?: string;
  /** Geometry seed slots (six doubles in RE Decor3D ctor). */
  geometry: [number, number, number, number, number, number];
}

/** Catalogue article row (prodacc-like). */
export interface CatalogArticle {
  id: EntityId;
  code: string;
  name: string;
  supplierId?: EntityId;
  /** Product family label (e.g. Base, Wall, Sink) for catalog filters. */
  category?: string;
  model?: string;
  unitPrice?: number;
  /** Optional list / catalog price (falls back to unitPrice in UI). */
  listPrice?: number;
  finishCodes?: string[];
}

/** Quote / offer line (winprice-like). */
export interface QuoteLine {
  id: EntityId;
  articleCode: string;
  description?: string;
  qty: number;
  unitPrice: number;
  unitCost?: number;
  articleId?: EntityId;
  discountPct: number;
  /** Optional free-text note printed on offer / quote sheets. */
  notes?: string;
}
