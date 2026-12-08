/**
 * Local attachment / survey-photo blob vault.
 *
 * Blobs live in IndexedDB (keyed by attachment id, indexed by projectId).
 * Metadata belongs in project JSON / shellModulesStore — never embed bytes there.
 * Graceful fallback: in-memory Map when IndexedDB is missing or fails.
 * Honesty: local-only — no Flex Cloud / network upload.
 */

export const ATTACHMENT_IDB_NAME = "studiocad-attachments-v1";
export const ATTACHMENT_IDB_STORE = "blobs";
export const ATTACHMENT_IDB_VERSION = 1;

export type AttachmentBlobKind = "document" | "survey-photo";

export interface AttachmentBlobRecord {
  id: string;
  projectId: string;
  blob: Blob;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  createdAt: string;
  kind: AttachmentBlobKind;
}

export type AttachmentStorageMode = "indexeddb" | "memory" | "unavailable";

type StorageProbe = {
  mode: AttachmentStorageMode;
  detail: string;
};

const memoryBlobs = new Map<string, AttachmentBlobRecord>();

let dbPromise: Promise<IDBDatabase | null> | null = null;
let probed: StorageProbe | null = null;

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
      const req = indexedDB.open(ATTACHMENT_IDB_NAME, ATTACHMENT_IDB_VERSION);
      req.onerror = () => finish(null);
      req.onblocked = () => finish(null);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(ATTACHMENT_IDB_STORE)) {
          const store = db.createObjectStore(ATTACHMENT_IDB_STORE, {
            keyPath: "id",
          });
          store.createIndex("projectId", "projectId", { unique: false });
          store.createIndex("kind", "kind", { unique: false });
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

/** Probe once; subsequent calls return cached mode. */
export async function probeAttachmentStorage(): Promise<StorageProbe> {
  if (probed) return probed;

  if (!canUseIndexedDb()) {
    probed = {
      mode: "memory",
      detail: "IndexedDB unavailable — using session memory fallback",
    };
    return probed;
  }

  const db = await openDb();
  if (!db) {
    probed = {
      mode: "memory",
      detail: "IndexedDB open failed — using session memory fallback",
    };
    return probed;
  }

  probed = {
    mode: "indexeddb",
    detail: "Blobs stored locally in IndexedDB (not uploaded to Flex Cloud)",
  };
  return probed;
}

export function getAttachmentStorageModeSync(): AttachmentStorageMode {
  return probed?.mode ?? (canUseIndexedDb() ? "indexeddb" : "memory");
}

export function attachmentStorageHonestyNote(mode?: AttachmentStorageMode): string {
  const m = mode ?? getAttachmentStorageModeSync();
  if (m === "indexeddb") {
    return "Local-only · IndexedDB · not uploaded to Flex Cloud";
  }
  if (m === "memory") {
    return "Local-only · session memory fallback · cleared on reload · not uploaded";
  }
  return "Attachment storage unavailable";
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

/** Persist a blob; falls back to memory if IDB fails. Returns whether durable IDB was used. */
export async function putAttachmentBlob(
  record: AttachmentBlobRecord,
): Promise<{ blobStored: boolean; mode: AttachmentStorageMode }> {
  const probe = await probeAttachmentStorage();
  memoryBlobs.set(record.id, record);

  if (probe.mode !== "indexeddb") {
    return { blobStored: true, mode: "memory" };
  }

  try {
    const db = await openDb();
    if (!db) {
      probed = {
        mode: "memory",
        detail: "IndexedDB lost — using session memory fallback",
      };
      return { blobStored: true, mode: "memory" };
    }
    const tx = db.transaction(ATTACHMENT_IDB_STORE, "readwrite");
    tx.objectStore(ATTACHMENT_IDB_STORE).put(record);
    await txDone(tx);
    return { blobStored: true, mode: "indexeddb" };
  } catch {
    probed = {
      mode: "memory",
      detail: "IndexedDB write failed — using session memory fallback",
    };
    return { blobStored: true, mode: "memory" };
  }
}

export async function getAttachmentBlob(
  id: string,
): Promise<AttachmentBlobRecord | null> {
  const mem = memoryBlobs.get(id);
  if (mem) return mem;

  const probe = await probeAttachmentStorage();
  if (probe.mode !== "indexeddb") return null;

  try {
    const db = await openDb();
    if (!db) return null;
    const tx = db.transaction(ATTACHMENT_IDB_STORE, "readonly");
    const row = await idbReq(
      tx.objectStore(ATTACHMENT_IDB_STORE).get(id) as IDBRequest<
        AttachmentBlobRecord | undefined
      >,
    );
    if (row) memoryBlobs.set(id, row);
    return row ?? null;
  } catch {
    return null;
  }
}

export async function deleteAttachmentBlob(id: string): Promise<void> {
  memoryBlobs.delete(id);
  const probe = await probeAttachmentStorage();
  if (probe.mode !== "indexeddb") return;

  try {
    const db = await openDb();
    if (!db) return;
    const tx = db.transaction(ATTACHMENT_IDB_STORE, "readwrite");
    tx.objectStore(ATTACHMENT_IDB_STORE).delete(id);
    await txDone(tx);
  } catch {
    /* ignore — metadata removal still proceeds */
  }
}

export async function listAttachmentBlobIdsForProject(
  projectId: string,
): Promise<string[]> {
  const fromMem = [...memoryBlobs.values()]
    .filter((r) => r.projectId === projectId)
    .map((r) => r.id);

  const probe = await probeAttachmentStorage();
  if (probe.mode !== "indexeddb") {
    return [...new Set(fromMem)];
  }

  try {
    const db = await openDb();
    if (!db) return [...new Set(fromMem)];
    const tx = db.transaction(ATTACHMENT_IDB_STORE, "readonly");
    const store = tx.objectStore(ATTACHMENT_IDB_STORE);
    const index = store.index("projectId");
    const rows = await idbReq(
      index.getAll(projectId) as IDBRequest<AttachmentBlobRecord[]>,
    );
    const ids = (rows ?? []).map((r) => r.id);
    return [...new Set([...fromMem, ...ids])];
  } catch {
    return [...new Set(fromMem)];
  }
}

/** Create an object URL for view/thumbnail; caller must revoke. */
export async function createAttachmentObjectUrl(
  id: string,
): Promise<string | null> {
  const row = await getAttachmentBlob(id);
  if (!row) return null;
  try {
    return URL.createObjectURL(row.blob);
  } catch {
    return null;
  }
}

export function revokeAttachmentObjectUrl(url: string | null | undefined): void {
  if (!url) return;
  try {
    URL.revokeObjectURL(url);
  } catch {
    /* ignore */
  }
}

export function newAttachmentId(prefix = "att"): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Batch-load blobs for email/share multi-download (Wave 8 · W8-F). */
export async function getAttachmentBlobsByIds(
  ids: readonly string[],
): Promise<Map<string, AttachmentBlobRecord>> {
  const out = new Map<string, AttachmentBlobRecord>();
  for (const id of ids) {
    const row = await getAttachmentBlob(id);
    if (row) out.set(id, row);
  }
  return out;
}

/** Sum sizeBytes for UI “before download” honesty (missing ids count as 0). */
export async function sumAttachmentBlobBytes(
  ids: readonly string[],
): Promise<number> {
  const map = await getAttachmentBlobsByIds(ids);
  let n = 0;
  for (const row of map.values()) {
    n += row.sizeBytes || row.blob.size || 0;
  }
  return n;
}
