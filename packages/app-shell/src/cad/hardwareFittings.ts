/**
 * Hardware / fittings BOM pack (Wave 10 · Lane 3).
 * Wave 13 · W13-A: per-object hinge/runner/leg/connector qty overrides.
 *
 * Derives hinge, runner, leg, and connector accessory lines from placed
 * cabinets / islands using local heuristic rules, with optional overrides
 * persisted on SceneObject / .scproj.
 *
 * Honesty: local CadShell rules only — not manufacturer BTR / CMC.
 * Pack is separate from priced quote / materials BOM rollups.
 */

import { resolveBrowserArticle } from "./catalogAccessStore.js";
import type { CatalogArticle, CatalogUnitType } from "./catalogBrowserData.js";
import { getCadScene } from "./sceneStore.js";
import type {
  CadScene,
  HardwareFittingsOverride,
  SceneObject,
} from "./sceneTypes.js";

export type { HardwareFittingsOverride };

export const HARDWARE_FITTINGS_HONESTY =
  "Local CadShell hardware / fittings rules — not manufacturer BTR / CMC.";

export const HARDWARE_FITTINGS_STORAGE_NOTE =
  "Heuristic accessory lines are computed live; qty overrides persist on each cabinet in .scproj. Optional quote BOM explode can merge them into offer lines.";

/** Honesty for quote / offer BOM parts explosion (Wave 13 · Lane H). */
export const QUOTE_BOM_EXPLODE_HONESTY =
  "Local BOM explode — not manufacturer price-book explosion / ERP.";

/** Hardware accessory kinds in this pack. */
export type HardwareFittingKind = "hinge" | "runner" | "leg" | "connector";

export const HARDWARE_FITTING_KIND_LABELS: Record<HardwareFittingKind, string> =
  {
    hinge: "Hinge",
    runner: "Runner",
    leg: "Leg",
    connector: "Connector",
  };

export const HARDWARE_FITTING_KINDS: readonly HardwareFittingKind[] = [
  "hinge",
  "runner",
  "leg",
  "connector",
] as const;

/** One rolled fitting part ready to merge into offer / quote lines. */
export interface ExplodedFittingQuotePart {
  code: string;
  kind: HardwareFittingKind;
  description: string;
  qty: number;
  objectIds: string[];
  note: string;
}
/** One accessory line attributed to a parent cabinet / island. */
export interface HardwareFittingLine {
  code: string;
  kind: HardwareFittingKind;
  description: string;
  qty: number;
  parentObjectId: string;
  parentSku: string;
  parentName: string;
  /** Stable local rule id (not BTR). */
  ruleId: string;
  note?: string;
}

/** Aggregated pack row (rolled by code + kind). */
export interface HardwareFittingRollupRow {
  code: string;
  kind: HardwareFittingKind;
  description: string;
  qty: number;
  parentCount: number;
  ruleIds: string[];
}

const TALL_HINGE_HEIGHT_MM = 1800;
const WIDE_LEG_WIDTH_MM = 900;

function isCabinetLike(obj: SceneObject): boolean {
  return obj.kind === "cabinet" || obj.kind === "island";
}

function catalogForObject(obj: SceneObject): CatalogArticle | null {
  const sku = (obj.sku ?? "").trim();
  if (!sku) return null;
  return resolveBrowserArticle(sku);
}

function unitTypeOf(
  obj: SceneObject,
  article: CatalogArticle | null,
): CatalogUnitType | "Island" | "Other" {
  if (obj.kind === "island") return "Island";
  return article?.unitType ?? "Other";
}

function isFloorStanding(
  obj: SceneObject,
  article: CatalogArticle | null,
): boolean {
  if (obj.kind === "island") return true;
  const ut = article?.unitType;
  return ut === "Base unit" || ut === "Tall unit" || ut === "Dresser unit";
}

function doorCount(obj: SceneObject, article: CatalogArticle | null): number {
  if (article && Number.isFinite(article.doors) && article.doors > 0) {
    return Math.floor(article.doors);
  }
  // Heuristic fallback when catalogue row missing: hinged door cabinets.
  if (article?.purpose === "Left hinge" || article?.purpose === "Right hinge") {
    return 1;
  }
  if (article?.purpose === "Roll doors") return 0;
  if ((article?.drawers ?? 0) > 0 && (article?.doors ?? 0) === 0) return 0;
  // Unknown: assume one door on wall/base cabinets without drawers.
  if (!article && (obj.kind === "cabinet" || obj.kind === "island")) {
    return obj.height >= 400 ? 1 : 0;
  }
  return Math.max(0, Math.floor(article?.doors ?? 0));
}

function drawerCount(obj: SceneObject, article: CatalogArticle | null): number {
  if (article && Number.isFinite(article.drawers) && article.drawers > 0) {
    return Math.floor(article.drawers);
  }
  if (article?.purpose === "Pan drawer") return Math.max(1, article.drawers || 1);
  return Math.max(0, Math.floor(article?.drawers ?? 0));
}

function hingeSideToken(article: CatalogArticle | null): "L" | "R" | "N" {
  if (article?.purpose === "Left hinge") return "L";
  if (article?.purpose === "Right hinge") return "R";
  return "N";
}

function hingesPerDoor(obj: SceneObject, article: CatalogArticle | null): number {
  const tall =
    unitTypeOf(obj, article) === "Tall unit" ||
    obj.height >= TALL_HINGE_HEIGHT_MM;
  return tall ? 3 : 2;
}

function runnerDepthMm(obj: SceneObject): number {
  const raw = Math.round(obj.depth);
  const stepped = Math.round(raw / 50) * 50;
  return Math.max(250, Math.min(650, stepped || 500));
}

function legCount(obj: SceneObject, article: CatalogArticle | null): number {
  if (!isFloorStanding(obj, article)) return 0;
  if (article?.unitType === "Filler") return 0;
  return obj.width >= WIDE_LEG_WIDTH_MM ? 6 : 4;
}

function connectorCount(
  obj: SceneObject,
  article: CatalogArticle | null,
  doors: number,
  drawers: number,
): number {
  const ut = unitTypeOf(obj, article);
  let base = 8;
  if (ut === "Tall unit" || obj.height >= TALL_HINGE_HEIGHT_MM) base = 12;
  else if (ut === "Wall unit") base = 6;
  else if (ut === "Island") base = 10;
  else if (ut === "Filler") base = 4;
  return Math.max(4, base + doors + drawers);
}

/** Default codes / descriptions when synthesizing an overridden kind with no heuristic line. */
const OVERRIDE_DEFAULTS: Record<
  HardwareFittingKind,
  { code: string; description: string }
> = {
  hinge: { code: "HNG-CLIP110", description: "Clip-on hinge 110° (override)" },
  runner: { code: "RUN-500", description: "Drawer runner pair (override)" },
  leg: { code: "LEG-ADJ100", description: "Adjustable cabinet leg 100 mm (override)" },
  connector: {
    code: "CONN-CAM",
    description: "Cam / dowel connector set piece (override)",
  },
};

/** Sanitize override counts (non-negative integers; drop empty). */
export function normalizeHardwareFittingsOverride(
  raw: unknown,
): HardwareFittingsOverride | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const rec = raw as Record<string, unknown>;
  const out: HardwareFittingsOverride = {};
  let any = false;
  for (const kind of HARDWARE_FITTING_KINDS) {
    const v = rec[kind];
    if (v == null || v === "") continue;
    const n = typeof v === "number" ? v : Number(v);
    if (!Number.isFinite(n)) continue;
    out[kind] = Math.max(0, Math.round(n));
    any = true;
  }
  return any ? out : undefined;
}

export function sameHardwareFittingsOverride(
  a: HardwareFittingsOverride | undefined,
  b: HardwareFittingsOverride | undefined,
): boolean {
  if (a === b) return true;
  if (!a && !b) return true;
  if (!a || !b) return false;
  for (const kind of HARDWARE_FITTING_KINDS) {
    if ((a[kind] ?? null) !== (b[kind] ?? null)) return false;
  }
  return true;
}

/** True when at least one kind has an explicit override. */
export function hasHardwareFittingsOverride(
  ov: HardwareFittingsOverride | undefined,
): boolean {
  if (!ov) return false;
  return HARDWARE_FITTING_KINDS.some((k) => ov[k] != null);
}

/**
 * Heuristic accessory lines only (ignores SceneObject.hardwareFittings).
 * Used to show “auto” counts in the properties UI.
 */
export function heuristicHardwareLinesForObject(
  obj: SceneObject,
): HardwareFittingLine[] {
  if (!isCabinetLike(obj)) return [];
  const article = catalogForObject(obj);
  const parentSku = (obj.sku ?? obj.id).trim() || obj.id;
  const parentName =
    obj.description?.trim() ||
    article?.description ||
    obj.name ||
    parentSku;
  const lines: HardwareFittingLine[] = [];
  const doors = doorCount(obj, article);
  const drawers = drawerCount(obj, article);

  if (doors > 0 && article?.purpose !== "Roll doors") {
    const perDoor = hingesPerDoor(obj, article);
    const side = hingeSideToken(article);
    const qty = doors * perDoor;
    const code =
      side === "N" ? "HNG-CLIP110" : `HNG-CLIP110-${side}`;
    lines.push({
      code,
      kind: "hinge",
      description:
        side === "N"
          ? `Clip-on hinge 110° (${perDoor}/door)`
          : `Clip-on hinge 110° ${side === "L" ? "left" : "right"} (${perDoor}/door)`,
      qty,
      parentObjectId: obj.id,
      parentSku,
      parentName,
      ruleId: "local.hinge.per-door",
      note: `${doors} door(s) × ${perDoor}`,
    });
  }

  if (article?.purpose === "Roll doors" && doors === 0) {
    // Roll / sliding: treat as one runner pair for the front track.
    const depth = runnerDepthMm(obj);
    lines.push({
      code: `RUN-ROLL-${depth}`,
      kind: "runner",
      description: `Roll-door track pair ${depth} mm`,
      qty: 1,
      parentObjectId: obj.id,
      parentSku,
      parentName,
      ruleId: "local.runner.roll-door",
    });
  }

  if (drawers > 0) {
    const depth = runnerDepthMm(obj);
    const soft = article?.purpose === "Pan drawer";
    const code = soft ? `RUN-SC-${depth}` : `RUN-${depth}`;
    lines.push({
      code,
      kind: "runner",
      description: soft
        ? `Soft-close drawer runner pair ${depth} mm`
        : `Drawer runner pair ${depth} mm`,
      qty: drawers,
      parentObjectId: obj.id,
      parentSku,
      parentName,
      ruleId: soft ? "local.runner.pan-drawer" : "local.runner.per-drawer",
      note: `${drawers} drawer(s)`,
    });
  }

  const legs = legCount(obj, article);
  if (legs > 0) {
    lines.push({
      code: "LEG-ADJ100",
      kind: "leg",
      description: "Adjustable cabinet leg 100 mm",
      qty: legs,
      parentObjectId: obj.id,
      parentSku,
      parentName,
      ruleId: "local.leg.floor-standing",
      note: obj.width >= WIDE_LEG_WIDTH_MM ? "wide unit → 6 legs" : "4 legs",
    });
  }

  const connQty = connectorCount(obj, article, doors, drawers);
  if (connQty > 0) {
    lines.push({
      code: "CONN-CAM",
      kind: "connector",
      description: "Cam / dowel connector set piece",
      qty: connQty,
      parentObjectId: obj.id,
      parentSku,
      parentName,
      ruleId: "local.connector.carcass",
    });
  }

  return lines;
}

/** Sum heuristic qtys by kind (auto baseline for UI). */
export function heuristicHardwareQtys(
  obj: SceneObject,
): Record<HardwareFittingKind, number> {
  const qtys: Record<HardwareFittingKind, number> = {
    hinge: 0,
    runner: 0,
    leg: 0,
    connector: 0,
  };
  for (const line of heuristicHardwareLinesForObject(obj)) {
    qtys[line.kind] += line.qty;
  }
  return qtys;
}

/** Effective qtys after applying overrides (missing override → heuristic). */
export function effectiveHardwareQtys(
  obj: SceneObject,
): Record<HardwareFittingKind, number> {
  const base = heuristicHardwareQtys(obj);
  const ov = normalizeHardwareFittingsOverride(obj.hardwareFittings);
  if (!ov) return base;
  const out = { ...base };
  for (const kind of HARDWARE_FITTING_KINDS) {
    if (ov[kind] != null) out[kind] = ov[kind]!;
  }
  return out;
}

function applyOverridesToLines(
  obj: SceneObject,
  heuristic: HardwareFittingLine[],
): HardwareFittingLine[] {
  const ov = normalizeHardwareFittingsOverride(obj.hardwareFittings);
  if (!ov) return heuristic;

  const parentSku = (obj.sku ?? obj.id).trim() || obj.id;
  const parentName =
    obj.description?.trim() || obj.name || parentSku;
  const byKind = new Map<HardwareFittingKind, HardwareFittingLine[]>();
  for (const line of heuristic) {
    const list = byKind.get(line.kind) ?? [];
    list.push(line);
    byKind.set(line.kind, list);
  }

  const out: HardwareFittingLine[] = [];
  for (const kind of HARDWARE_FITTING_KINDS) {
    const overrideQty = ov[kind];
    const existing = byKind.get(kind) ?? [];
    if (overrideQty == null) {
      out.push(...existing);
      continue;
    }
    if (overrideQty <= 0) {
      // Explicit zero removes that kind from the pack.
      continue;
    }
    const template = existing[0];
    const defaults = OVERRIDE_DEFAULTS[kind];
    out.push({
      code: template?.code ?? defaults.code,
      kind,
      description: template
        ? `${template.description.replace(/\s*\(override\)\s*$/i, "")} (override)`
        : defaults.description,
      qty: overrideQty,
      parentObjectId: obj.id,
      parentSku: template?.parentSku ?? parentSku,
      parentName: template?.parentName ?? parentName,
      ruleId: `local.override.${kind}`,
      note: template?.note
        ? `override · was ${existing.reduce((s, l) => s + l.qty, 0)} (${template.note})`
        : `override · was ${existing.reduce((s, l) => s + l.qty, 0)}`,
    });
  }
  return out;
}

/**
 * Derive hardware accessory lines for a single cabinet / island.
 * Applies SceneObject.hardwareFittings overrides when present.
 * Empty when object is not cabinet-like.
 */
export function hardwareLinesForObject(obj: SceneObject): HardwareFittingLine[] {
  return applyOverridesToLines(obj, heuristicHardwareLinesForObject(obj));
}

/**
 * Merge a partial override into the object's existing hardwareFittings.
 * Pass `null` for a kind to clear that override (revert to heuristic).
 * Returns undefined when no overrides remain.
 */
export function mergeHardwareFittingsOverride(
  current: HardwareFittingsOverride | undefined,
  patch: Partial<Record<HardwareFittingKind, number | null>>,
): HardwareFittingsOverride | undefined {
  const next: HardwareFittingsOverride = {
    ...(normalizeHardwareFittingsOverride(current) ?? {}),
  };
  for (const kind of HARDWARE_FITTING_KINDS) {
    if (!(kind in patch)) continue;
    const v = patch[kind];
    if (v == null) {
      delete next[kind];
    } else if (Number.isFinite(v)) {
      next[kind] = Math.max(0, Math.round(v));
    }
  }
  return hasHardwareFittingsOverride(next) ? next : undefined;
}

/** All hardware accessory lines for cabinets / islands in the scene. */
export function buildHardwareFittingLines(
  scene: CadScene = getCadScene(),
): HardwareFittingLine[] {
  const out: HardwareFittingLine[] = [];
  for (const obj of scene.objects) {
    out.push(...hardwareLinesForObject(obj));
  }
  return out;
}

/**
 * Roll hardware / fittings into quote-ready parts (by code).
 * Used by optional quote BOM explode — merge with associated products
 * without double-counting (caller skips codes already on the BOM).
 */
export function explodeHardwareFittingsForQuote(
  objects: readonly SceneObject[],
): ExplodedFittingQuotePart[] {
  const map = new Map<string, ExplodedFittingQuotePart>();
  for (const obj of objects) {
    for (const line of hardwareLinesForObject(obj)) {
      const prev = map.get(line.code);
      if (prev) {
        prev.qty += line.qty;
        if (!prev.objectIds.includes(line.parentObjectId)) {
          prev.objectIds.push(line.parentObjectId);
        }
        continue;
      }
      map.set(line.code, {
        code: line.code,
        kind: line.kind,
        description: line.description,
        qty: line.qty,
        objectIds: [line.parentObjectId],
        note: `hardware ${line.kind} explode`,
      });
    }
  }
  return [...map.values()].sort((a, b) => {
    const ki =
      HARDWARE_FITTING_KINDS.indexOf(a.kind) -
      HARDWARE_FITTING_KINDS.indexOf(b.kind);
    if (ki !== 0) return ki;
    return a.code.localeCompare(b.code);
  });
}

/** Roll up accessory lines by code (sum qty, count parents). */
export function rollupHardwareFittings(
  lines: readonly HardwareFittingLine[],
): HardwareFittingRollupRow[] {
  const map = new Map<string, HardwareFittingRollupRow>();
  const parentsByCode = new Map<string, Set<string>>();
  for (const line of lines) {
    const key = `${line.kind}:${line.code}`;
    const parentSet = parentsByCode.get(key) ?? new Set<string>();
    parentSet.add(line.parentObjectId);
    parentsByCode.set(key, parentSet);
    const prev = map.get(key);
    if (prev) {
      prev.qty += line.qty;
      prev.parentCount = parentSet.size;
      if (!prev.ruleIds.includes(line.ruleId)) prev.ruleIds.push(line.ruleId);
      continue;
    }
    map.set(key, {
      code: line.code,
      kind: line.kind,
      description: line.description,
      qty: line.qty,
      parentCount: parentSet.size,
      ruleIds: [line.ruleId],
    });
  }
  return [...map.values()].sort((a, b) => {
    const ki =
      HARDWARE_FITTING_KINDS.indexOf(a.kind) -
      HARDWARE_FITTING_KINDS.indexOf(b.kind);
    if (ki !== 0) return ki;
    return a.code.localeCompare(b.code);
  });
}

function csvEscape(s: string): string {
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function safeProjectName(scene: CadScene): string {
  return scene.projectName.replace(/\s+/g, "_") || "scene";
}

function downloadText(
  content: string,
  filename: string,
  mime = "text/plain;charset=utf-8",
) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2_000);
}

/** Detail CSV: one row per parent accessory line. */
export function hardwareFittingsDetailToCsv(
  lines: readonly HardwareFittingLine[],
  projectName: string,
): string {
  const rows = [
    `# StudioCAD hardware / fittings pack — ${projectName}`,
    `# ${HARDWARE_FITTINGS_HONESTY}`,
    "Kind,Code,Qty,Description,ParentSku,ParentName,ParentObjectId,RuleId,Note",
    ...lines.map((l) =>
      [
        csvEscape(l.kind),
        csvEscape(l.code),
        String(l.qty),
        csvEscape(l.description),
        csvEscape(l.parentSku),
        csvEscape(l.parentName),
        csvEscape(l.parentObjectId),
        csvEscape(l.ruleId),
        csvEscape(l.note ?? ""),
      ].join(","),
    ),
  ];
  return `${rows.join("\n")}\n`;
}

/** Summary CSV: rolled-up codes. */
export function hardwareFittingsRollupToCsv(
  rows: readonly HardwareFittingRollupRow[],
  projectName: string,
): string {
  const lines = [
    `# StudioCAD hardware / fittings rollup — ${projectName}`,
    `# ${HARDWARE_FITTINGS_HONESTY}`,
    "Kind,Code,Qty,ParentCount,Description,RuleIds",
    ...rows.map((r) =>
      [
        csvEscape(r.kind),
        csvEscape(r.code),
        String(r.qty),
        String(r.parentCount),
        csvEscape(r.description),
        csvEscape(r.ruleIds.join("|")),
      ].join(","),
    ),
  ];
  return `${lines.join("\n")}\n`;
}

export function exportHardwareFittingsCsv(
  scene: CadScene = getCadScene(),
): string {
  const lines = buildHardwareFittingLines(scene);
  const fileName = `${safeProjectName(scene)}_HARDWARE.csv`;
  downloadText(
    hardwareFittingsDetailToCsv(lines, scene.projectName),
    fileName,
    "text/csv;charset=utf-8",
  );
  return fileName;
}

export function exportHardwareFittingsRollupCsv(
  scene: CadScene = getCadScene(),
): string {
  const rows = rollupHardwareFittings(buildHardwareFittingLines(scene));
  const fileName = `${safeProjectName(scene)}_HARDWARE_ROLLUP.csv`;
  downloadText(
    hardwareFittingsRollupToCsv(rows, scene.projectName),
    fileName,
    "text/csv;charset=utf-8",
  );
  return fileName;
}

function hardwareSheetCss(): string {
  return `
  @page { size: A4 portrait; margin: 12mm; }
  body { font-family: "Segoe UI", system-ui, sans-serif; color: #111; margin: 0; padding: 0.5rem 1rem; }
  h1 { font-size: 18pt; margin: 0 0 0.2rem; }
  h2 { font-size: 12pt; margin: 0.85rem 0 0.35rem; color: #333; }
  .meta { font-size: 10pt; color: #444; margin: 0; text-align: right; }
  .title-block { display: flex; justify-content: space-between; gap: 1rem; border-bottom: 1px solid #ccc; padding-bottom: 0.35rem; margin-bottom: 0.5rem; align-items: flex-end; }
  table { width: 100%; border-collapse: collapse; font-size: 9.5pt; margin-top: 0.35rem; }
  th, td { border: 1px solid #ccc; padding: 0.3rem 0.4rem; text-align: left; }
  th { background: #eee; }
  .honesty { font-size: 8pt; color: #777; margin-top: 0.75rem; }
  .kind-hinge { color: #1a4d7c; }
  .kind-runner { color: #3d5a1f; }
  .kind-leg { color: #6b3f1d; }
  .kind-connector { color: #4a3a6b; }
`;
}

/** HTML print sheet for the hardware / fittings pack. */
export function buildHardwareFittingsSheetHtml(
  scene: CadScene = getCadScene(),
): string {
  const detail = buildHardwareFittingLines(scene);
  const rollup = rollupHardwareFittings(detail);
  const stamp = new Date().toLocaleString();
  const rollupBody =
    rollup.length === 0
      ? `<tr><td colspan="5">No cabinet hardware — place cabinets / islands first</td></tr>`
      : rollup
          .map(
            (r) => `<tr class="kind-${escapeHtml(r.kind)}">
        <td>${escapeHtml(HARDWARE_FITTING_KIND_LABELS[r.kind])}</td>
        <td>${escapeHtml(r.code)}</td>
        <td>${r.qty}</td>
        <td>${r.parentCount}</td>
        <td>${escapeHtml(r.description)}</td>
      </tr>`,
          )
          .join("");
  const detailBody =
    detail.length === 0
      ? `<tr><td colspan="7">No detail lines</td></tr>`
      : detail
          .map(
            (l) => `<tr>
        <td>${escapeHtml(HARDWARE_FITTING_KIND_LABELS[l.kind])}</td>
        <td>${escapeHtml(l.code)}</td>
        <td>${l.qty}</td>
        <td>${escapeHtml(l.parentSku)}</td>
        <td>${escapeHtml(l.parentName)}</td>
        <td>${escapeHtml(l.ruleId)}</td>
        <td>${escapeHtml(l.note ?? "")}</td>
      </tr>`,
          )
          .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>${escapeHtml(scene.projectName)} — hardware / fittings</title>
<style>${hardwareSheetCss()}</style>
</head>
<body>
  <div class="title-block">
    <div>
      <h1>${escapeHtml(scene.projectName)}</h1>
      <h2 style="margin:0">Hardware / fittings pack</h2>
    </div>
    <p class="meta">StudioCAD · ${escapeHtml(stamp)}<br/>
      Room: ${escapeHtml(scene.roomName)} · ${detail.length} line(s)
    </p>
  </div>
  <h2>Rollup</h2>
  <table>
    <thead>
      <tr><th>Kind</th><th>Code</th><th>Qty</th><th>Parents</th><th>Description</th></tr>
    </thead>
    <tbody>${rollupBody}</tbody>
  </table>
  <h2>Per cabinet</h2>
  <table>
    <thead>
      <tr><th>Kind</th><th>Code</th><th>Qty</th><th>Parent SKU</th><th>Parent</th><th>Rule</th><th>Note</th></tr>
    </thead>
    <tbody>${detailBody}</tbody>
  </table>
  <p class="honesty">${escapeHtml(HARDWARE_FITTINGS_HONESTY)} Separate from priced quote / materials BOM.</p>
</body>
</html>`;
}

export function exportHardwareFittingsSheet(
  scene: CadScene = getCadScene(),
): string {
  const html = buildHardwareFittingsSheetHtml(scene);
  const fileName = `${safeProjectName(scene)}_hardware_fittings.html`;
  downloadText(html, fileName, "text/html;charset=utf-8");
  return fileName;
}

export function printHardwareFittingsSheet(
  scene: CadScene = getCadScene(),
): void {
  const html = buildHardwareFittingsSheetHtml(scene);
  const w = window.open("", "_blank", "noopener,noreferrer");
  if (!w) {
    exportHardwareFittingsSheet(scene);
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  window.setTimeout(() => {
    try {
      w.print();
    } catch {
      /* ignore */
    }
  }, 250);
}

/** Open hardware pack in the right sidebar (Picklist tab listens). */
export function openHardwareFittingsPanel() {
  window.dispatchEvent(new CustomEvent("studiocad:open-hardware"));
}
