/**
 * My Macros / reusable product sets (clean-room).
 * RE: MACRODEF.BTR / drawing.dll “My Macros” — keep distinct from picklist BOM.
 *
 * A macro is a one-click place set (e.g. sink base + sink + tap).
 * Wave 7 deepen: spatial save-from-selection, place-as-group, library list,
 * localStorage (user) + project-file (project) persistence. Does not touch
 * ProductAccess article loading.
 */

import { resolveBrowserArticle } from "./catalogAccessStore.js";
import type { CatalogArticle } from "./catalogBrowserData.js";
import type { SceneObject } from "./sceneTypes.js";

export type CatalogMacroScope = "builtin" | "user" | "project";

export type CatalogMacroItem = {
  code: string;
  /** Offset from macro origin in mm (plan X). */
  offsetX?: number;
  /** Offset from macro origin in mm (plan Y / depth). */
  offsetY?: number;
  /** Absolute Z override in mm when set. */
  offsetZ?: number;
};

export type CatalogMacro = {
  id: string;
  name: string;
  items: CatalogMacroItem[];
  /** Where the macro lives; omitted → inferred from id prefix. */
  scope?: CatalogMacroScope;
  /** ISO timestamp when last saved (user/project). */
  savedAt?: string;
};

export const CATALOG_MACROS_STORAGE_KEY = "wf.catalog.macros.v1";

/** Built-in sink place-set: sink base + bowl + mixer tap. */
export const BUILTIN_SINK_MACRO: CatalogMacro = {
  id: "macro-sink-set",
  name: "Sink set",
  scope: "builtin",
  items: [
    { code: "SK600", offsetX: 0, offsetY: 0, offsetZ: 0 },
    { code: "SNK-1B", offsetX: 50, offsetY: 55, offsetZ: 720 },
    { code: "TAP-CH", offsetX: 275, offsetY: 120, offsetZ: 920 },
  ],
};

export const BUILTIN_MACROS: readonly CatalogMacro[] = [BUILTIN_SINK_MACRO];

const MACRO_HONESTY =
  "My Macros: local named place-sets (not MACRODEF.BTR / manufacturer packs).";

export const CATALOG_MACRO_HONESTY_NOTE = MACRO_HONESTY;

type Listener = () => void;
const listeners = new Set<Listener>();

/** In-memory project-scoped macros (hydrated from .studiocad.json). */
let projectMacros: CatalogMacro[] = [];

function emit(): void {
  for (const l of listeners) {
    try {
      l();
    } catch {
      /* ignore subscriber errors */
    }
  }
}

export function subscribeCatalogMacros(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function storageAvailable(): boolean {
  try {
    return typeof localStorage !== "undefined";
  } catch {
    return false;
  }
}

function newMacroId(scope: "user" | "project"): string {
  const prefix = scope === "project" ? "macro-proj" : "macro-user";
  const stamp =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  return `${prefix}-${stamp}`;
}

export function inferMacroScope(macro: CatalogMacro): CatalogMacroScope {
  if (macro.scope === "builtin" || macro.scope === "user" || macro.scope === "project") {
    return macro.scope;
  }
  if (BUILTIN_MACROS.some((b) => b.id === macro.id)) return "builtin";
  if (macro.id.startsWith("macro-proj")) return "project";
  return "user";
}

export function isBuiltinMacroId(id: string): boolean {
  return BUILTIN_MACROS.some((b) => b.id === id);
}

export function isUserMacroId(id: string): boolean {
  return !isBuiltinMacroId(id) && !id.startsWith("macro-proj");
}

export function isProjectMacroId(id: string): boolean {
  return id.startsWith("macro-proj");
}

export function parseMacro(raw: unknown): CatalogMacro | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== "string" || !o.id.trim()) return null;
  if (typeof o.name !== "string" || !o.name.trim()) return null;
  if (!Array.isArray(o.items) || o.items.length === 0) return null;
  const items: CatalogMacroItem[] = [];
  for (const it of o.items) {
    if (!it || typeof it !== "object") continue;
    const row = it as Record<string, unknown>;
    if (typeof row.code !== "string" || !row.code.trim()) continue;
    const item: CatalogMacroItem = { code: row.code.trim() };
    if (typeof row.offsetX === "number" && Number.isFinite(row.offsetX)) {
      item.offsetX = row.offsetX;
    }
    if (typeof row.offsetY === "number" && Number.isFinite(row.offsetY)) {
      item.offsetY = row.offsetY;
    }
    if (typeof row.offsetZ === "number" && Number.isFinite(row.offsetZ)) {
      item.offsetZ = row.offsetZ;
    }
    items.push(item);
  }
  if (!items.length) return null;
  const scopeRaw = o.scope;
  const scope: CatalogMacroScope | undefined =
    scopeRaw === "builtin" || scopeRaw === "user" || scopeRaw === "project"
      ? scopeRaw
      : undefined;
  const savedAt =
    typeof o.savedAt === "string" && o.savedAt.trim()
      ? o.savedAt.trim()
      : undefined;
  return {
    id: o.id.trim(),
    name: o.name.trim(),
    items,
    ...(scope ? { scope } : {}),
    ...(savedAt ? { savedAt } : {}),
  };
}

export function parseMacrosList(raw: unknown): CatalogMacro[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(parseMacro)
    .filter((m): m is CatalogMacro => m != null)
    .filter((m) => !isBuiltinMacroId(m.id));
}

function readStoredUserMacros(): string | null {
  if (!storageAvailable()) return null;
  try {
    return localStorage.getItem(CATALOG_MACROS_STORAGE_KEY);
  } catch {
    return null;
  }
}

function parseStoredUserMacros(raw: string | null): CatalogMacro[] {
  if (!raw) return [];
  try {
    return parseMacrosList(JSON.parse(raw) as unknown).map((m) => ({
      ...m,
      scope: "user" as const,
      id: m.id.startsWith("macro-user") ? m.id : `macro-user-${m.id}`,
    }));
  } catch {
    return [];
  }
}

export function loadUserMacros(): CatalogMacro[] {
  return parseStoredUserMacros(readStoredUserMacros());
}

export function saveUserMacros(macros: readonly CatalogMacro[]): void {
  if (!storageAvailable()) return;
  try {
    const users = macros
      .filter((m) => inferMacroScope(m) === "user" && !isBuiltinMacroId(m.id))
      .map((m) => ({
        id: m.id,
        name: m.name,
        items: m.items,
        scope: "user" as const,
        ...(m.savedAt ? { savedAt: m.savedAt } : {}),
      }));
    localStorage.setItem(CATALOG_MACROS_STORAGE_KEY, JSON.stringify(users));
  } catch {
    /* ignore quota / private mode */
  }
}

export function getProjectMacros(): CatalogMacro[] {
  return projectMacros.map((m) => ({ ...m, scope: "project" as const }));
}

/** Replace project-scoped macros (project open / clear). */
export function setProjectMacros(macros: readonly CatalogMacro[]): CatalogMacro[] {
  projectMacros = parseMacrosList(macros).map((m) => ({
    ...m,
    scope: "project" as const,
    id: m.id.startsWith("macro-proj") ? m.id : `macro-proj-${m.id}`,
  }));
  emit();
  return listCatalogMacros();
}

export function clearProjectMacros(): CatalogMacro[] {
  projectMacros = [];
  emit();
  return listCatalogMacros();
}

function mergeCatalogMacros(users: CatalogMacro[]): CatalogMacro[] {
  const seen = new Set<string>();
  const out: CatalogMacro[] = [];
  for (const m of [...BUILTIN_MACROS, ...users, ...projectMacros]) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    out.push({ ...m, scope: inferMacroScope(m) });
  }
  return out;
}

export function listCatalogMacros(): CatalogMacro[] {
  return mergeCatalogMacros(loadUserMacros());
}

let catalogMacrosSnapshot: {
  storedUsers: string | null;
  projects: CatalogMacro[];
  macros: readonly CatalogMacro[];
} | undefined;

/** Keep the same snapshot reference until a macro source changes. */
export function getCatalogMacrosSnapshot(): readonly CatalogMacro[] {
  const storedUsers = readStoredUserMacros();
  if (
    catalogMacrosSnapshot?.storedUsers === storedUsers &&
    catalogMacrosSnapshot.projects === projectMacros
  ) {
    return catalogMacrosSnapshot.macros;
  }
  const macros = mergeCatalogMacros(parseStoredUserMacros(storedUsers));
  catalogMacrosSnapshot = { storedUsers, projects: projectMacros, macros };
  return macros;
}

export function upsertUserMacro(macro: CatalogMacro): CatalogMacro[] {
  const next: CatalogMacro = {
    ...macro,
    scope: "user",
    id:
      macro.id && isUserMacroId(macro.id) && !isBuiltinMacroId(macro.id)
        ? macro.id
        : newMacroId("user"),
    savedAt: new Date().toISOString(),
  };
  const users = loadUserMacros().filter((m) => m.id !== next.id);
  users.push(next);
  saveUserMacros(users);
  emit();
  return listCatalogMacros();
}

export function upsertProjectMacro(macro: CatalogMacro): CatalogMacro[] {
  const next: CatalogMacro = {
    ...macro,
    scope: "project",
    id:
      macro.id && isProjectMacroId(macro.id)
        ? macro.id
        : newMacroId("project"),
    savedAt: new Date().toISOString(),
  };
  projectMacros = [
    ...projectMacros.filter((m) => m.id !== next.id),
    next,
  ];
  emit();
  return listCatalogMacros();
}

export function deleteUserMacro(id: string): CatalogMacro[] {
  if (isBuiltinMacroId(id)) return listCatalogMacros();
  if (isProjectMacroId(id)) {
    projectMacros = projectMacros.filter((m) => m.id !== id);
    emit();
    return listCatalogMacros();
  }
  saveUserMacros(loadUserMacros().filter((m) => m.id !== id));
  emit();
  return listCatalogMacros();
}

/** Delete any non-builtin macro (user or project). */
export function deleteMacro(id: string): CatalogMacro[] {
  return deleteUserMacro(id);
}

export function renameMacro(id: string, name: string): CatalogMacro[] {
  const trimmed = name.trim();
  if (!trimmed || isBuiltinMacroId(id)) return listCatalogMacros();
  if (isProjectMacroId(id)) {
    projectMacros = projectMacros.map((m) =>
      m.id === id
        ? { ...m, name: trimmed, savedAt: new Date().toISOString() }
        : m,
    );
    emit();
    return listCatalogMacros();
  }
  const users = loadUserMacros().map((m) =>
    m.id === id
      ? { ...m, name: trimmed, savedAt: new Date().toISOString() }
      : m,
  );
  saveUserMacros(users);
  emit();
  return listCatalogMacros();
}

/** Resolve macro items to Browser articles (skips unknown codes). */
export function resolveMacroArticles(
  macro: CatalogMacro,
): Array<{ article: CatalogArticle; item: CatalogMacroItem }> {
  const out: Array<{ article: CatalogArticle; item: CatalogMacroItem }> = [];
  for (const item of macro.items) {
    const article = resolveBrowserArticle(item.code);
    if (article) out.push({ article, item });
  }
  return out;
}

/** Build a macro from selected scene SKUs (sequential X offsets by width). */
export function macroFromArticles(
  name: string,
  articles: readonly CatalogArticle[],
): CatalogMacro | null {
  if (!articles.length) return null;
  let x = 0;
  const items: CatalogMacroItem[] = articles.map((a) => {
    const item: CatalogMacroItem = {
      code: a.code,
      offsetX: x,
      offsetY: 0,
      offsetZ: a.kind === "hood" || a.unitType === "Wall unit" ? 1400 : 0,
    };
    x += a.width + 40;
    return item;
  });
  return {
    id: newMacroId("user"),
    name: name.trim() || "My macro",
    scope: "user",
    items,
    savedAt: new Date().toISOString(),
  };
}

/**
 * Build a macro from scene selection using relative plan offsets
 * (origin = AABB min X/Y of selected objects with SKUs).
 */
export function macroFromSceneObjects(
  name: string,
  objects: readonly SceneObject[],
  scope: "user" | "project" = "user",
): CatalogMacro | null {
  const withSku = objects.filter(
    (o) => typeof o.sku === "string" && o.sku.trim().length > 0,
  );
  if (!withSku.length) return null;
  const originX = Math.min(...withSku.map((o) => o.x));
  const originY = Math.min(...withSku.map((o) => o.y));
  const items: CatalogMacroItem[] = withSku.map((o) => ({
    code: o.sku!.trim(),
    offsetX: Math.round(o.x - originX),
    offsetY: Math.round(o.y - originY),
    offsetZ: Math.round(o.z),
  }));
  return {
    id: newMacroId(scope),
    name: name.trim() || "My macro",
    scope,
    items,
    savedAt: new Date().toISOString(),
  };
}

export function macroItemCodesPreview(
  macro: CatalogMacro,
  max = 4,
): string {
  const codes = macro.items.map((i) => i.code);
  if (codes.length <= max) return codes.join(", ");
  return `${codes.slice(0, max).join(", ")} +${codes.length - max}`;
}

export function macrosToJson(macros: readonly CatalogMacro[]): string {
  return `${JSON.stringify(
    macros
      .filter((m) => inferMacroScope(m) !== "builtin")
      .map((m) => ({
        id: m.id,
        name: m.name,
        items: m.items,
        scope: inferMacroScope(m),
        ...(m.savedAt ? { savedAt: m.savedAt } : {}),
      })),
    null,
    2,
  )}\n`;
}

export function importMacrosJson(
  text: string,
  target: "user" | "project" = "user",
): { ok: true; count: number } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: "Invalid JSON" };
  }
  const list = parseMacrosList(parsed);
  if (!list.length) return { ok: false, error: "No macros in file" };
  if (target === "project") {
    for (const m of list) {
      upsertProjectMacro({ ...m, scope: "project" });
    }
  } else {
    for (const m of list) {
      upsertUserMacro({ ...m, scope: "user", id: newMacroId("user") });
    }
  }
  return { ok: true, count: list.length };
}
