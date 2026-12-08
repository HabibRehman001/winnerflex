/**
 * Local dated project backup vault (Wave 9 · W9-E).
 * Honesty: IndexedDB / memory only — not Flex Cloud backup.
 */

import {
  downloadTextFile,
  makeStudioCadDownloadName,
  parseStudioCadProjectFile,
  serializeStudioCadProjectFile,
  type StudioCadProjectFile,
} from "./projectFile.js";

export const BACKUP_VAULT_HONESTY =
  "Local backup vault only — IndexedDB / session memory — not Flex Cloud backup.";

export const BACKUP_IDB_NAME = "studiocad-backups-v1";
export const BACKUP_IDB_STORE = "snapshots";
export const BACKUP_IDB_VERSION = 1;
export const MAX_BACKUPS_PER_PROJECT = 12;
export const MAX_BACKUPS_TOTAL = 40;

export type ProjectBackupMeta = {
  id: string;
  projectId: string;
  projectName: string;
  fileName: string;
  createdAt: string;
  byteLength: number;
  note?: string;
};

export type ProjectBackupRecord = ProjectBackupMeta & {
  jsonText: string;
};

const memoryBackups = new Map<string, ProjectBackupRecord>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

function canUseIndexedDb(): boolean {
  return (
    typeof indexedDB !== "undefined" &&
    typeof IDBKeyRange !== "undefined" &&
    typeof window !== "undefined"
  );
}

function openDb(): Promise<IDBDatabase | null> {
  if (!canUseIndexedDb()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    let settled = false;
    const finish = (db: IDBDatabase | null) => {
      if (settled) return;
      settled = true;
      resolve(db);
    };
    try {
      const req = indexedDB.open(BACKUP_IDB_NAME, BACKUP_IDB_VERSION);
      req.onerror = () => finish(null);
      req.onblocked = () => finish(null);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(BACKUP_IDB_STORE)) {
          const store = db.createObjectStore(BACKUP_IDB_STORE, {
            keyPath: "id",
          });
          store.createIndex("projectId", "projectId", { unique: false });
          store.createIndex("createdAt", "createdAt", { unique: false });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        finish(db);
      };
    } catch {
      finish(null);
    }
  });
  return dbPromise;
}

function idbReq<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error("IndexedDB request failed"));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB tx failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB tx aborted"));
  });
}

function stampId(): string {
  return `bak-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function metaOf(r: ProjectBackupRecord): ProjectBackupMeta {
  return {
    id: r.id,
    projectId: r.projectId,
    projectName: r.projectName,
    fileName: r.fileName,
    createdAt: r.createdAt,
    byteLength: r.byteLength,
    ...(r.note ? { note: r.note } : {}),
  };
}

async function putRecord(record: ProjectBackupRecord): Promise<void> {
  memoryBackups.set(record.id, record);
  try {
    const db = await openDb();
    if (!db) return;
    const tx = db.transaction(BACKUP_IDB_STORE, "readwrite");
    tx.objectStore(BACKUP_IDB_STORE).put(record);
    await txDone(tx);
  } catch {
    /* memory fallback already set */
  }
}

async function deleteRecord(id: string): Promise<void> {
  memoryBackups.delete(id);
  try {
    const db = await openDb();
    if (!db) return;
    const tx = db.transaction(BACKUP_IDB_STORE, "readwrite");
    tx.objectStore(BACKUP_IDB_STORE).delete(id);
    await txDone(tx);
  } catch {
    /* ignore */
  }
}

async function loadAll(): Promise<ProjectBackupRecord[]> {
  const byId = new Map<string, ProjectBackupRecord>(memoryBackups);
  try {
    const db = await openDb();
    if (db) {
      const tx = db.transaction(BACKUP_IDB_STORE, "readonly");
      const rows = await idbReq(
        tx.objectStore(BACKUP_IDB_STORE).getAll() as IDBRequest<
          ProjectBackupRecord[]
        >,
      );
      for (const row of rows ?? []) {
        if (row?.id && typeof row.jsonText === "string") {
          byId.set(row.id, row);
          memoryBackups.set(row.id, row);
        }
      }
    }
  } catch {
    /* memory only */
  }
  return [...byId.values()].sort((a, b) =>
    a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0,
  );
}

async function prune(records: ProjectBackupRecord[], projectId: string) {
  const forProject = records.filter((r) => r.projectId === projectId);
  const overflowProject = forProject.slice(MAX_BACKUPS_PER_PROJECT);
  const overflowTotal = records.slice(MAX_BACKUPS_TOTAL);
  const drop = new Set(
    [...overflowProject, ...overflowTotal].map((r) => r.id),
  );
  for (const id of drop) await deleteRecord(id);
}

/** Persist a dated snapshot of a StudioCAD project document. */
export async function storeProjectBackup(
  doc: StudioCadProjectFile,
  opts?: { note?: string; alsoDownload?: boolean },
): Promise<ProjectBackupMeta> {
  const jsonText = serializeStudioCadProjectFile(doc);
  const createdAt = new Date().toISOString();
  const baseName = makeStudioCadDownloadName(
    doc.meta.name || doc.scene.projectName || "project",
  ).replace(/\.studiocad\.json$/i, "");
  const stamp = createdAt.replace(/[:.]/g, "-");
  const fileName = `${baseName}.backup-${stamp}.studiocad.json`;
  const record: ProjectBackupRecord = {
    id: stampId(),
    projectId: doc.meta.id || "unknown",
    projectName: doc.meta.name || doc.scene.projectName || "Untitled",
    fileName,
    createdAt,
    byteLength: jsonText.length,
    jsonText,
    ...(opts?.note ? { note: opts.note } : {}),
  };
  await putRecord(record);
  const all = await loadAll();
  await prune(all, record.projectId);
  if (opts?.alsoDownload) {
    downloadTextFile(jsonText, fileName);
  }
  return metaOf(record);
}

export async function listProjectBackups(
  projectId?: string,
): Promise<ProjectBackupMeta[]> {
  const all = await loadAll();
  return all
    .filter((r) => (projectId ? r.projectId === projectId : true))
    .map(metaOf);
}

/** Newest vault backup (optional project filter). Sorted newest-first. */
export async function getLatestProjectBackup(
  projectId?: string,
): Promise<ProjectBackupMeta | null> {
  const list = await listProjectBackups(projectId);
  return list[0] ?? null;
}

export async function getProjectBackup(
  id: string,
): Promise<ProjectBackupRecord | null> {
  const mem = memoryBackups.get(id);
  if (mem) return mem;
  const all = await loadAll();
  return all.find((r) => r.id === id) ?? null;
}

export async function deleteProjectBackup(id: string): Promise<void> {
  await deleteRecord(id);
}

export async function downloadProjectBackup(id: string): Promise<boolean> {
  const row = await getProjectBackup(id);
  if (!row) return false;
  downloadTextFile(row.jsonText, row.fileName);
  return true;
}

export function parseBackupJson(
  jsonText: string,
): { ok: true; value: StudioCadProjectFile } | { ok: false; error: string } {
  const parsed = parseStudioCadProjectFile(jsonText);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  return { ok: true, value: parsed.value };
}

export function formatBackupBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}
