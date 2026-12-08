/**
 * Local associated / mandatory·optional product rules (clean-room).
 * Honesty: local JSON rules only — not manufacturer BTR / CMC rule engine.
 *
 * Master §12 Mandatory/optional associated products · §12 Linked product codes.
 */

import { CATALOG_ARTICLES } from "./catalogBrowserData.js";
import type { AssociatedProductLine } from "./sceneTypes.js";

export type AssociationRole = "mandatory" | "optional";

/** One child SKU linked to a parent article. */
export interface CatalogAssociationChild {
  code: string;
  role: AssociationRole;
  /** Default quantity when accepted. */
  qty: number;
  /** Optional rows default checked when true (mandatory always on). */
  defaultSelected?: boolean;
  /** Override description when catalog row missing. */
  description?: string;
}

/** Parent SKU → mandatory / optional children. */
export interface CatalogAssociationRule {
  parentCode: string;
  children: CatalogAssociationChild[];
  /** Short note shown in place dialog. */
  note?: string;
}

export const CATALOG_ASSOCIATIONS_STORAGE_KEY = "wf.catalog.associations.v1";

/**
 * Demo rules for a few catalogue articles (sink bases, oven, dishwasher, hob).
 * Linked codes exist in CATALOG_ARTICLES seed.
 */
export const DEMO_ASSOCIATION_RULES: readonly CatalogAssociationRule[] = [
  {
    parentCode: "SK600",
    note: "Sink base — bowl required; taps optional",
    children: [
      {
        code: "SNK-1B",
        role: "mandatory",
        qty: 1,
        description: "Single bowl sink",
      },
      {
        code: "TAP-CH",
        role: "optional",
        qty: 1,
        defaultSelected: true,
        description: "Chrome mixer tap",
      },
      {
        code: "TAP-BN",
        role: "optional",
        qty: 1,
        defaultSelected: false,
        description: "Brushed nickel tap",
      },
    ],
  },
  {
    parentCode: "SK900",
    note: "900 sink base — 1½ bowl required",
    children: [
      {
        code: "SNK-1_5",
        role: "mandatory",
        qty: 1,
        description: "1½ bowl sink",
      },
      {
        code: "TAP-CH",
        role: "optional",
        qty: 1,
        defaultSelected: true,
      },
      {
        code: "TAP-BL",
        role: "optional",
        qty: 1,
        defaultSelected: false,
      },
    ],
  },
  {
    parentCode: "SK1200",
    note: "Wide sink unit — bowl + optional second tap",
    children: [
      {
        code: "SNK-1_5",
        role: "mandatory",
        qty: 1,
      },
      {
        code: "TAP-CH",
        role: "optional",
        qty: 1,
        defaultSelected: true,
      },
      {
        code: "SNK-1B",
        role: "optional",
        qty: 1,
        defaultSelected: false,
        description: "Extra prep bowl",
      },
    ],
  },
  {
    parentCode: "BO14752",
    note: "Baking oven — housing kit mandatory",
    children: [
      {
        code: "HDL-BAR",
        role: "mandatory",
        qty: 1,
        description: "Oven handle bar",
      },
      {
        code: "HDL-KNOB",
        role: "optional",
        qty: 2,
        defaultSelected: false,
        description: "Control knobs",
      },
    ],
  },
  {
    parentCode: "DW600",
    note: "Dishwasher housing — plinth / filler add-ons",
    children: [
      {
        code: "PLINTH-150",
        role: "mandatory",
        qty: 1,
        description: "Plinth 150",
      },
      {
        code: "HDL-BAR",
        role: "optional",
        qty: 1,
        defaultSelected: true,
      },
    ],
  },
  {
    parentCode: "HB600",
    note: "Hob 600 — optional edge trim",
    children: [
      {
        code: "HDL-EDGE",
        role: "optional",
        qty: 1,
        defaultSelected: true,
        description: "Edge trim profile",
      },
      {
        code: "ACC-BOWL",
        role: "optional",
        qty: 1,
        defaultSelected: false,
      },
    ],
  },
];

type Listener = () => void;

const listeners = new Set<Listener>();

let rulesByParent = new Map<string, CatalogAssociationRule>();
let revision = 0;
let loaded = false;

function emit() {
  for (const l of listeners) l();
}

function storageAvailable(): boolean {
  try {
    return typeof localStorage !== "undefined";
  } catch {
    return false;
  }
}

function normalizeChild(raw: unknown): CatalogAssociationChild | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.code !== "string" || !o.code.trim()) return null;
  const role = o.role === "mandatory" || o.role === "optional" ? o.role : null;
  if (!role) return null;
  const qtyRaw = typeof o.qty === "number" ? o.qty : 1;
  const qty = Number.isFinite(qtyRaw) && qtyRaw > 0 ? Math.floor(qtyRaw) : 1;
  const child: CatalogAssociationChild = {
    code: o.code.trim(),
    role,
    qty,
  };
  if (typeof o.defaultSelected === "boolean") {
    child.defaultSelected = o.defaultSelected;
  }
  if (typeof o.description === "string" && o.description.trim()) {
    child.description = o.description.trim();
  }
  return child;
}

function normalizeRule(raw: unknown): CatalogAssociationRule | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.parentCode !== "string" || !o.parentCode.trim()) return null;
  if (!Array.isArray(o.children)) return null;
  const children = o.children
    .map(normalizeChild)
    .filter((c): c is CatalogAssociationChild => c != null);
  if (!children.length) return null;
  const rule: CatalogAssociationRule = {
    parentCode: o.parentCode.trim(),
    children,
  };
  if (typeof o.note === "string" && o.note.trim()) rule.note = o.note.trim();
  return rule;
}

function seedMap(
  rules: readonly CatalogAssociationRule[],
): Map<string, CatalogAssociationRule> {
  const map = new Map<string, CatalogAssociationRule>();
  for (const r of rules) {
    map.set(r.parentCode, {
      parentCode: r.parentCode,
      note: r.note,
      children: r.children.map((c) => ({ ...c })),
    });
  }
  return map;
}

/** Resolve display description for a child code (seed catalogue). */
export function associationChildDescription(
  child: CatalogAssociationChild,
): string {
  if (child.description?.trim()) return child.description.trim();
  const seed = CATALOG_ARTICLES.find((a) => a.code === child.code);
  return seed?.description.replace(/\.$/, "") ?? child.code;
}

function snapshotRules(): CatalogAssociationRule[] {
  return [...rulesByParent.values()].sort((a, b) =>
    a.parentCode.localeCompare(b.parentCode),
  );
}

function writeRulesToStorage(): void {
  if (!storageAvailable()) return;
  try {
    localStorage.setItem(
      CATALOG_ASSOCIATIONS_STORAGE_KEY,
      JSON.stringify(snapshotRules()),
    );
  } catch {
    /* ignore quota */
  }
}

/** Load rules from localStorage or seed DEMO_ASSOCIATION_RULES. */
export function loadAssociationRules(): CatalogAssociationRule[] {
  if (!storageAvailable()) {
    rulesByParent = seedMap(DEMO_ASSOCIATION_RULES);
    loaded = true;
    revision += 1;
    emit();
    return snapshotRules();
  }
  try {
    const raw = localStorage.getItem(CATALOG_ASSOCIATIONS_STORAGE_KEY);
    if (!raw) {
      rulesByParent = seedMap(DEMO_ASSOCIATION_RULES);
      loaded = true;
      writeRulesToStorage();
      revision += 1;
      emit();
      return snapshotRules();
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      rulesByParent = seedMap(DEMO_ASSOCIATION_RULES);
      loaded = true;
      writeRulesToStorage();
      revision += 1;
      emit();
      return snapshotRules();
    }
    const rules = parsed
      .map(normalizeRule)
      .filter((r): r is CatalogAssociationRule => r != null);
    rulesByParent = seedMap(rules.length ? rules : DEMO_ASSOCIATION_RULES);
    loaded = true;
    if (!rules.length) writeRulesToStorage();
    revision += 1;
    emit();
    return snapshotRules();
  } catch {
    rulesByParent = seedMap(DEMO_ASSOCIATION_RULES);
    loaded = true;
    revision += 1;
    emit();
    return snapshotRules();
  }
}

export function ensureAssociationRulesLoaded(): void {
  if (!loaded) loadAssociationRules();
}

export function listAssociationRules(): CatalogAssociationRule[] {
  ensureAssociationRulesLoaded();
  return snapshotRules();
}

export function getAssociationRule(
  parentCode: string,
): CatalogAssociationRule | null {
  ensureAssociationRulesLoaded();
  return rulesByParent.get(parentCode.trim()) ?? null;
}

export function hasAssociationRule(parentCode: string): boolean {
  return getAssociationRule(parentCode) != null;
}

export function persistAssociationRules(
  rules?: readonly CatalogAssociationRule[],
): void {
  ensureAssociationRulesLoaded();
  if (rules) {
    rulesByParent = seedMap(rules);
  }
  writeRulesToStorage();
  revision += 1;
  emit();
}

/** Reset to built-in demo rules and rewrite localStorage. */
export function resetAssociationRulesToDemo(): CatalogAssociationRule[] {
  rulesByParent = seedMap(DEMO_ASSOCIATION_RULES);
  persistAssociationRules();
  return listAssociationRules();
}

/** Upsert a single parent rule (ProductAccess / local edits). */
export function upsertAssociationRule(
  rule: CatalogAssociationRule,
): CatalogAssociationRule[] {
  ensureAssociationRulesLoaded();
  const normalized = normalizeRule(rule);
  if (!normalized) return listAssociationRules();
  rulesByParent.set(normalized.parentCode, normalized);
  persistAssociationRules();
  return listAssociationRules();
}

export function getAssociationRulesRevision(): number {
  ensureAssociationRulesLoaded();
  return revision;
}

export function subscribeAssociationRules(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Selection state for the place dialog (code → selected). */
export type AssociationSelection = Record<string, boolean>;

export function defaultAssociationSelection(
  rule: CatalogAssociationRule,
): AssociationSelection {
  const sel: AssociationSelection = {};
  for (const c of rule.children) {
    sel[c.code] =
      c.role === "mandatory" ? true : Boolean(c.defaultSelected ?? false);
  }
  return sel;
}

/**
 * Build SceneObject.associatedProducts from rule + checkbox selection.
 * Mandatory children are always included even if unchecked.
 */
export function buildAssociatedProductLines(
  rule: CatalogAssociationRule,
  selection: AssociationSelection,
): AssociatedProductLine[] {
  const lines: AssociatedProductLine[] = [];
  for (const c of rule.children) {
    const selected =
      c.role === "mandatory" ? true : Boolean(selection[c.code]);
    if (!selected) continue;
    lines.push({
      code: c.code,
      qty: c.qty,
      role: c.role,
      description: associationChildDescription(c),
    });
  }
  return lines;
}

/** True when every mandatory child is selected (always true after normalize). */
export function associationSelectionValid(
  rule: CatalogAssociationRule,
  selection: AssociationSelection,
): boolean {
  return rule.children
    .filter((c) => c.role === "mandatory")
    .every((c) => selection[c.code] !== false);
}

/** Expand accepted associations into flat BOM-style rows (qty already multiplied). */
export function expandAssociatedProductsForBom(
  lines: readonly AssociatedProductLine[] | undefined,
): Array<{
  code: string;
  description: string;
  qty: number;
  role: AssociationRole;
}> {
  if (!lines?.length) return [];
  return lines.map((l) => ({
    code: l.code,
    description: l.description?.trim() || l.code,
    qty: Math.max(1, Math.floor(l.qty) || 1),
    role: l.role,
  }));
}

/** Export rules as JSON text (hand-share / inspect). */
export function associationRulesToJson(
  rules: readonly CatalogAssociationRule[] = listAssociationRules(),
): string {
  return `${JSON.stringify(rules, null, 2)}\n`;
}

/** Import rules JSON (replace or merge by parentCode). */
export function importAssociationRulesJson(
  text: string,
  mode: "replace" | "merge" = "merge",
): { ok: true; count: number } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!Array.isArray(parsed)) {
      return { ok: false, error: "Expected a JSON array of association rules" };
    }
    const rules = parsed
      .map(normalizeRule)
      .filter((r): r is CatalogAssociationRule => r != null);
    if (!rules.length) {
      return { ok: false, error: "No valid association rules in JSON" };
    }
    if (mode === "replace") {
      rulesByParent = seedMap(rules);
    } else {
      ensureAssociationRulesLoaded();
      for (const r of rules) rulesByParent.set(r.parentCode, r);
    }
    persistAssociationRules();
    return { ok: true, count: rulesByParent.size };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Invalid JSON",
    };
  }
}
