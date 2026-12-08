/**
 * Smart design error-check suite (Wave 8 · W8-C).
 * Aggregates clashes, quote reminders, openings without wall, zero-price lines,
 * open wall loops, orphan install symbols, missing finishes, cabinets without wallId,
 * and aisle clearance-band overlaps (advisory).
 * Heuristic local rules — not a manufacturer validation engine.
 */

import { useSyncExternalStore } from "react";
import {
  DEFAULT_CEILING_FINISH,
  DEFAULT_FLOOR_FINISH,
  DEFAULT_WALL_FINISH,
} from "@studiocad/drawing";
import { detectClashes, type ClashHit } from "./clash.js";
import { isWallCabinetLike } from "./covering.js";
import {
  DEFAULT_AISLE_CLEARANCE_MM,
  findClearanceOverlaps,
  resolveObjectAisleClearanceMm,
} from "./furnitureClearance.js";
import { resolveInstallMount } from "./install.js";
import { isOpeningKind } from "./openings.js";
import {
  detectQuoteReminders,
  detectZeroPriceQuoteLines,
  type OfferPricingState,
  type QuoteReminder,
  type QuoteReminderAction,
  type SceneQuoteLine,
} from "./quoteModel.js";
import type {
  CadScene,
  InstallSymbol,
  SceneObject,
  Wall,
  WallFeature,
} from "./sceneTypes.js";
import { WALL_JOIN_GAP_TOL_MM, dist2 } from "./wallEdit.js";

export type DesignCheckKind =
  | "clash"
  | "missing_worktop"
  | "missing_plinth"
  | "missing_cornice"
  | "missing_pelmet"
  | "opening_without_wall"
  | "zero_price"
  | "open_wall_loop"
  | "orphan_install"
  | "missing_finishes"
  | "cabinet_without_wall"
  | "clearance_overlap";

export type DesignCheckSeverity = "error" | "warning" | "info";

export type DesignCheckFixAction =
  | "nudge_clash"
  | "ignore_clash"
  | QuoteReminderAction
  | "attach_opening_wall"
  | "attach_cabinet_wall"
  | "attach_install_wall"
  | "open_materials"
  | "open_quote"
  | "select_only";

export type DesignCheckFinding = {
  /** Stable id for list keys / selectors. */
  id: string;
  kind: DesignCheckKind;
  severity: DesignCheckSeverity;
  message: string;
  /** Scene entity ids to select / focus. */
  entityIds: string[];
  fixAction?: DesignCheckFixAction;
  /** Clash pair key when kind === "clash". */
  clashKey?: string;
  clashHit?: ClashHit;
};

export type DesignCheckResult = {
  findings: DesignCheckFinding[];
  ranAt: number;
  counts: Record<DesignCheckKind, number>;
};

type DesignCheckUiState = {
  findings: DesignCheckFinding[];
  ranAt: number | null;
};

const EMPTY_FINDINGS: DesignCheckFinding[] = [];

let uiState: DesignCheckUiState = {
  findings: EMPTY_FINDINGS,
  ranAt: null,
};

const listeners = new Set<() => void>();

function emitUi() {
  for (const l of listeners) l();
}

function subscribeUi(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getUiSnapshot(): DesignCheckUiState {
  return uiState;
}

export function useDesignCheckUi(): DesignCheckUiState {
  return useSyncExternalStore(subscribeUi, getUiSnapshot, getUiSnapshot);
}

export function getDesignCheckUi(): DesignCheckUiState {
  return uiState;
}

export function clearDesignCheckResults(): void {
  if (uiState.findings.length === 0 && uiState.ranAt == null) return;
  uiState = { findings: EMPTY_FINDINGS, ranAt: null };
  emitUi();
}

export function publishDesignCheckResults(result: DesignCheckResult): void {
  uiState = {
    findings: result.findings,
    ranAt: result.ranAt,
  };
  emitUi();
}

function emptyCounts(): Record<DesignCheckKind, number> {
  return {
    clash: 0,
    missing_worktop: 0,
    missing_plinth: 0,
    missing_cornice: 0,
    missing_pelmet: 0,
    opening_without_wall: 0,
    zero_price: 0,
    open_wall_loop: 0,
    orphan_install: 0,
    missing_finishes: 0,
    cabinet_without_wall: 0,
    clearance_overlap: 0,
  };
}

function finishEquals(
  a: { materialId: string; color?: string } | undefined,
  b: { materialId: string; color?: string },
): boolean {
  if (!a) return false;
  return a.materialId === b.materialId && (a.color ?? "") === (b.color ?? "");
}

/**
 * Open (dangling) wall endpoints — no partner within join gap tolerance.
 * Closed rooms pair every endpoint with exactly one neighbor.
 */
export function findOpenWallEndpoints(
  walls: readonly Wall[],
  tolMm = WALL_JOIN_GAP_TOL_MM,
): Array<{ wallId: string; end: "start" | "end"; x: number; y: number }> {
  type End = {
    wallId: string;
    end: "start" | "end";
    point: { x: number; y: number };
  };
  const ends: End[] = [];
  for (const w of walls) {
    ends.push({ wallId: w.id, end: "start", point: w.start });
    ends.push({ wallId: w.id, end: "end", point: w.end });
  }
  const open: Array<{
    wallId: string;
    end: "start" | "end";
    x: number;
    y: number;
  }> = [];
  for (let i = 0; i < ends.length; i++) {
    const e = ends[i]!;
    let partners = 0;
    for (let j = 0; j < ends.length; j++) {
      if (i === j) continue;
      const o = ends[j]!;
      if (o.wallId === e.wallId) continue;
      if (dist2(e.point, o.point) <= tolMm) partners += 1;
    }
    if (partners === 0) {
      open.push({
        wallId: e.wallId,
        end: e.end,
        x: e.point.x,
        y: e.point.y,
      });
    }
  }
  return open;
}

/** Openings (door/window/niche) with missing or stale wallId. */
export function findOpeningsWithoutWall(
  scene: CadScene,
): SceneObject[] {
  const wallIds = new Set(scene.walls.map((w) => w.id));
  return scene.objects.filter((o) => {
    if (!isOpeningKind(o.kind)) return false;
    if (!o.wallId) return true;
    return !wallIds.has(o.wallId);
  });
}

/** Wall-mounted install symbols missing a valid wall attachment. */
export function findOrphanInstallSymbols(
  scene: CadScene,
): InstallSymbol[] {
  const wallIds = new Set(scene.walls.map((w) => w.id));
  const list = scene.installSymbols ?? [];
  return list.filter((sym) => {
    const mount = resolveInstallMount(sym);
    if (mount !== "wall") return false;
    if (!sym.wallId) return true;
    return !wallIds.has(sym.wallId);
  });
}

/** Wall cabinets (and similar) without wallId. */
export function findCabinetsWithoutWall(
  objects: readonly SceneObject[],
): SceneObject[] {
  const wallCabs = objects.filter(
    (o) =>
      (o.kind === "cabinet" || o.kind === "island") && isWallCabinetLike(o),
  );
  return wallCabs.filter((o) => !o.wallId);
}

/** Quote lines with no / zero unit price (delegates to quoteModel). */
export function detectZeroPriceLines(
  objects: readonly SceneObject[],
  pricing: Partial<OfferPricingState> = {},
  wallFeatures: readonly WallFeature[] = [],
): SceneQuoteLine[] {
  return detectZeroPriceQuoteLines(objects, pricing, wallFeatures);
}

function reminderToFinding(rem: QuoteReminder): DesignCheckFinding | null {
  if (
    rem.kind !== "missing_worktop" &&
    rem.kind !== "missing_plinth" &&
    rem.kind !== "missing_cornice" &&
    rem.kind !== "missing_pelmet"
  ) {
    return null;
  }
  const fix: DesignCheckFixAction | undefined =
    rem.action ??
    (rem.kind === "missing_worktop"
      ? "generate_worktop"
      : rem.kind === "missing_plinth"
        ? "generate_plinth"
        : rem.kind === "missing_cornice"
          ? "generate_cornice"
          : "generate_pelmet");
  return {
    id: `rem-${rem.id}`,
    kind: rem.kind,
    severity: "warning",
    message: rem.message,
    entityIds: [...rem.objectIds],
    fixAction: fix,
  };
}

/**
 * Run the full heuristic design check against a CadScene (+ optional quote pricing).
 * Does not mutate scene — caller persists `lastDesignCheckAt` and publishes UI.
 */
export function runDesignChecks(
  scene: CadScene,
  pricing: Partial<OfferPricingState> = {},
  options?: {
    includeIgnoredClashes?: boolean;
    /** Shop/global aisle depth fallback (mm). */
    shopAisleClearanceMm?: number;
  },
): DesignCheckResult {
  const findings: DesignCheckFinding[] = [];
  const counts = emptyCounts();
  const includeIgnored = options?.includeIgnoredClashes === true;

  // 1) Clashes (reuse existing detector)
  const clashResult = detectClashes(scene, { includeIgnored });
  for (const hit of clashResult.active) {
    findings.push({
      id: `clash-${hit.key}`,
      kind: "clash",
      severity: "error",
      message: `Clash: ${hit.aLabel} ↔ ${hit.bLabel} (${Math.round(hit.overlapMm2)} mm²)`,
      entityIds: [hit.aId, hit.bId],
      fixAction: "nudge_clash",
      clashKey: hit.key,
      clashHit: hit,
    });
    counts.clash += 1;
  }

  // 2) Quote reminders (worktop / plinth / cornice / pelmet) — ignore dismissals for design check
  const reminders = detectQuoteReminders(scene.objects, {
    ...pricing,
    dismissedReminderIds: [],
  });
  for (const rem of reminders) {
    const f = reminderToFinding(rem);
    if (!f) continue;
    findings.push(f);
    counts[f.kind] += 1;
  }

  // 3) Openings without wall
  for (const o of findOpeningsWithoutWall(scene)) {
    findings.push({
      id: `opening-wall-${o.id}`,
      kind: "opening_without_wall",
      severity: "error",
      message: `Opening “${o.name || o.sku || o.id}” has no wall`,
      entityIds: [o.id],
      fixAction: "attach_opening_wall",
    });
    counts.opening_without_wall += 1;
  }

  // 4) Zero-price quote lines
  const zeroLines = detectZeroPriceLines(
    scene.objects,
    pricing,
    scene.wallFeatures ?? [],
  );
  for (const line of zeroLines) {
    findings.push({
      id: `zero-price-${line.code}`,
      kind: "zero_price",
      severity: "warning",
      message: `Zero / unknown price: ${line.code} × ${line.qty} (${line.description})`,
      entityIds: [...line.objectIds],
      fixAction: "open_quote",
    });
    counts.zero_price += 1;
  }

  // 5) Open wall loops (dangling endpoints)
  const openEnds = findOpenWallEndpoints(scene.walls);
  // Collapse to one finding per wall (prefer start end in message)
  const seenWalls = new Set<string>();
  for (const end of openEnds) {
    if (seenWalls.has(end.wallId)) continue;
    seenWalls.add(end.wallId);
    const wall = scene.walls.find((w) => w.id === end.wallId);
    const label = wall?.name || end.wallId;
    findings.push({
      id: `open-loop-${end.wallId}`,
      kind: "open_wall_loop",
      severity: "warning",
      message: `Open wall corner on “${label}” (${end.end})`,
      entityIds: [end.wallId],
      fixAction: "select_only",
    });
    counts.open_wall_loop += 1;
  }

  // 6) Orphan wall-mount install symbols
  for (const sym of findOrphanInstallSymbols(scene)) {
    findings.push({
      id: `orphan-install-${sym.id}`,
      kind: "orphan_install",
      severity: "warning",
      message: `Install “${sym.name || sym.code || sym.id}” missing wall`,
      entityIds: [sym.id],
      fixAction: "attach_install_wall",
    });
    counts.orphan_install += 1;
  }

  // 7) Missing room finishes (still at shipped defaults while furniture present)
  const hasFurniture = scene.objects.some(
    (o) =>
      o.kind === "cabinet" ||
      o.kind === "island" ||
      o.kind === "appliance" ||
      o.kind === "worktop",
  );
  if (hasFurniture) {
    const rf = scene.roomFinishes;
    const wallsDefault = finishEquals(rf?.walls, DEFAULT_WALL_FINISH);
    const floorDefault = finishEquals(rf?.floor, DEFAULT_FLOOR_FINISH);
    const ceilingDefault = finishEquals(rf?.ceiling, DEFAULT_CEILING_FINISH);
    if (wallsDefault && floorDefault && ceilingDefault) {
      findings.push({
        id: "missing-finishes-defaults",
        kind: "missing_finishes",
        severity: "info",
        message:
          "Room finishes still at shipped defaults (walls / floor / ceiling)",
        entityIds: [],
        fixAction: "open_materials",
      });
      counts.missing_finishes += 1;
    }
  }

  // 8) Wall cabinets without wallId
  for (const o of findCabinetsWithoutWall(scene.objects)) {
    findings.push({
      id: `cab-wall-${o.id}`,
      kind: "cabinet_without_wall",
      severity: "warning",
      message: `Wall cabinet “${o.sku || o.name || o.id}” has no wallId`,
      entityIds: [o.id],
      fixAction: "attach_cabinet_wall",
    });
    counts.cabinet_without_wall += 1;
  }

  // 9) Furniture aisle clearance overlaps (advisory — not footprint clash)
  const shopAisle =
    typeof options?.shopAisleClearanceMm === "number" &&
    Number.isFinite(options.shopAisleClearanceMm)
      ? options.shopAisleClearanceMm
      : DEFAULT_AISLE_CLEARANCE_MM;
  for (const hit of findClearanceOverlaps(scene.objects, (obj) =>
    resolveObjectAisleClearanceMm(obj, scene.aisleClearanceMm, shopAisle),
  )) {
    const message =
      hit.otherKind === "clearance"
        ? `Aisle clearances overlap: ${hit.hostLabel} ↔ ${hit.otherLabel} (${Math.round(hit.overlapMm2)} mm²)`
        : `Aisle clearance blocked: ${hit.hostLabel} ↔ ${hit.otherLabel} (${Math.round(hit.overlapMm2)} mm²)`;
    findings.push({
      id: `clearance-${hit.key}`,
      kind: "clearance_overlap",
      severity: "warning",
      message,
      entityIds: [hit.hostId, hit.otherId],
      fixAction: "select_only",
    });
    counts.clearance_overlap += 1;
  }

  return {
    findings,
    ranAt: Date.now(),
    counts,
  };
}

export function designCheckToastMessage(result: DesignCheckResult): string {
  const n = result.findings.length;
  if (n === 0) return "Design check: no issues";
  const errs = result.findings.filter((f) => f.severity === "error").length;
  if (errs > 0) {
    return `Design check: ${n} finding${n === 1 ? "" : "s"} (${errs} error${
      errs === 1 ? "" : "s"
    })`;
  }
  return `Design check: ${n} finding${n === 1 ? "" : "s"}`;
}

function csvEscape(s: string): string {
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Build checklist CSV text (caller downloads — avoids exportCad cycle). */
export function designCheckToCsv(result: DesignCheckResult): string {
  const header = "severity,kind,message,entityIds,fixAction";
  const rows = result.findings.map((f) =>
    [
      f.severity,
      f.kind,
      csvEscape(f.message),
      csvEscape(f.entityIds.join(";")),
      f.fixAction ?? "",
    ].join(","),
  );
  return [header, ...rows].join("\n");
}

/** Export last / given findings as a checklist CSV download. */
export function exportDesignCheckCsv(
  result: DesignCheckResult,
  projectName = "design",
): void {
  const body = designCheckToCsv(result);
  const stamp = new Date(result.ranAt).toISOString().slice(0, 10);
  const safe =
    projectName.replace(/[^\w\-]+/g, "_").replace(/^_|_$/g, "") || "design";
  const fileName = `${safe}-design-check-${stamp}.csv`;
  if (typeof document === "undefined") return;
  const blob = new Blob([body], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
