/**
 * Catalog favourites — user list + named shared shop favourites.
 * Persist localStorage; export/import JSON for hand-share (not cloud sync).
 * Honesty: no CMC / BTR / automatic catalogue updates.
 */

/** Legacy / user favourites key (CadShell Browser star). */
export const CATALOG_USER_FAVOURITES_STORAGE_KEY = "wf.catalog.favorites.v1";

/** Named shared shop favourites list. */
export const CATALOG_SHARED_FAVOURITES_STORAGE_KEY =
  "wf.catalog.sharedFavourites.v1";

export const DEFAULT_SHARED_FAVOURITES_NAME = "Shared shop favourites";

export const FAVOURITES_HONESTY =
  "Local favourites only — hand-share JSON export/import; no cloud / CMC sync.";

export interface SharedFavouritesList {
  name: string;
  codes: string[];
}

export interface FavouritesDocument {
  version: 1;
  user: string[];
  shared: SharedFavouritesList;
  exportedAt?: string;
  honesty?: string;
}

function storageAvailable(): boolean {
  try {
    return typeof localStorage !== "undefined";
  } catch {
    return false;
  }
}

function uniqueCodes(codes: Iterable<string>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const c of codes) {
    if (typeof c !== "string") continue;
    const t = c.trim();
    if (!t || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}

export function loadUserFavourites(
  key = CATALOG_USER_FAVOURITES_STORAGE_KEY,
): Set<string> {
  if (!storageAvailable()) return new Set();
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(uniqueCodes(parsed.filter((x): x is string => typeof x === "string")));
  } catch {
    return new Set();
  }
}

export function saveUserFavourites(
  codes: Iterable<string>,
  key = CATALOG_USER_FAVOURITES_STORAGE_KEY,
): void {
  if (!storageAvailable()) return;
  try {
    localStorage.setItem(key, JSON.stringify(uniqueCodes(codes)));
  } catch {
    /* ignore quota / private mode */
  }
}

export function loadSharedFavourites(
  key = CATALOG_SHARED_FAVOURITES_STORAGE_KEY,
): SharedFavouritesList {
  if (!storageAvailable()) {
    return { name: DEFAULT_SHARED_FAVOURITES_NAME, codes: [] };
  }
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      return { name: DEFAULT_SHARED_FAVOURITES_NAME, codes: [] };
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") {
      return { name: DEFAULT_SHARED_FAVOURITES_NAME, codes: [] };
    }
    const obj = parsed as Record<string, unknown>;
    const name =
      typeof obj.name === "string" && obj.name.trim()
        ? obj.name.trim()
        : DEFAULT_SHARED_FAVOURITES_NAME;
    const codes = Array.isArray(obj.codes)
      ? uniqueCodes(obj.codes.filter((x): x is string => typeof x === "string"))
      : [];
    return { name, codes };
  } catch {
    return { name: DEFAULT_SHARED_FAVOURITES_NAME, codes: [] };
  }
}

export function saveSharedFavourites(
  list: SharedFavouritesList,
  key = CATALOG_SHARED_FAVOURITES_STORAGE_KEY,
): void {
  if (!storageAvailable()) return;
  try {
    localStorage.setItem(
      key,
      JSON.stringify({
        name: list.name.trim() || DEFAULT_SHARED_FAVOURITES_NAME,
        codes: uniqueCodes(list.codes),
      }),
    );
  } catch {
    /* ignore */
  }
}

export function toggleCodeInList(
  codes: Iterable<string>,
  code: string,
): string[] {
  const set = new Set(uniqueCodes(codes));
  const t = code.trim();
  if (!t) return [...set];
  if (set.has(t)) set.delete(t);
  else set.add(t);
  return [...set];
}

export function buildFavouritesDocument(
  user: Iterable<string>,
  shared: SharedFavouritesList,
): FavouritesDocument {
  return {
    version: 1,
    user: uniqueCodes(user),
    shared: {
      name: shared.name.trim() || DEFAULT_SHARED_FAVOURITES_NAME,
      codes: uniqueCodes(shared.codes),
    },
    exportedAt: new Date().toISOString(),
    honesty: FAVOURITES_HONESTY,
  };
}

export function parseFavouritesDocument(
  raw: unknown,
): FavouritesDocument | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const user = Array.isArray(obj.user)
    ? uniqueCodes(obj.user.filter((x): x is string => typeof x === "string"))
    : [];
  let shared: SharedFavouritesList = {
    name: DEFAULT_SHARED_FAVOURITES_NAME,
    codes: [],
  };
  if (obj.shared && typeof obj.shared === "object") {
    const s = obj.shared as Record<string, unknown>;
    shared = {
      name:
        typeof s.name === "string" && s.name.trim()
          ? s.name.trim()
          : DEFAULT_SHARED_FAVOURITES_NAME,
      codes: Array.isArray(s.codes)
        ? uniqueCodes(s.codes.filter((x): x is string => typeof x === "string"))
        : [],
    };
  } else if (Array.isArray(obj.sharedCodes)) {
    // Soft compat: { user, sharedCodes }
    shared = {
      name: DEFAULT_SHARED_FAVOURITES_NAME,
      codes: uniqueCodes(
        obj.sharedCodes.filter((x): x is string => typeof x === "string"),
      ),
    };
  }
  return {
    version: 1,
    user,
    shared,
    exportedAt:
      typeof obj.exportedAt === "string" ? obj.exportedAt : undefined,
    honesty: FAVOURITES_HONESTY,
  };
}

export function stringifyFavouritesDocument(
  doc: FavouritesDocument,
  pretty = true,
): string {
  return JSON.stringify(
    {
      version: 1 as const,
      user: doc.user,
      shared: doc.shared,
      exportedAt: doc.exportedAt ?? new Date().toISOString(),
      honesty: FAVOURITES_HONESTY,
    },
    null,
    pretty ? 2 : undefined,
  );
}

/** Apply imported document into localStorage (replace both lists). */
export function applyFavouritesDocument(doc: FavouritesDocument): void {
  saveUserFavourites(doc.user);
  saveSharedFavourites(doc.shared);
}

export function downloadFavouritesJson(
  doc: FavouritesDocument,
  fileName = "studiocad-catalog-favourites.json",
): boolean {
  if (typeof document === "undefined") return false;
  try {
    const blob = new Blob([stringifyFavouritesDocument(doc, true)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

export function exportAndDownloadFavourites(
  user: Iterable<string>,
  shared: SharedFavouritesList,
  fileName?: string,
): boolean {
  return downloadFavouritesJson(
    buildFavouritesDocument(user, shared),
    fileName,
  );
}
