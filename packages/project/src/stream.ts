/**
 * Chunked project stream — docs/specs/project-pricing.md
 * Original JSON-backed chunks (not vendor binary layout).
 */

export interface Chunk {
  name: string;
  data: unknown;
}

export interface ProjectStream {
  chunk(name: string, create: boolean, versionHint?: number): Chunk | null;
  deleteChunk(name: string): void;
  addChunk(name: string, data: unknown): void;
  locateChunk(name: string): Chunk | null;
  toJSON(): Record<string, unknown>;
}

/** Wire names include vendor typo QutationHeaders for interop; QuotationHeaders alias. */
export const PROJECT_CHUNK_NAMES = [
  "_FixedRecord",
  "NumberString",
  "Description",
  "SupplierInfo",
  "Milieus",
  "Collections",
  "QutationHeaders",
  "QuotationHeaders",
  "Catalogs",
  "Invoices",
  "Settlements",
  "VATConfig",
  "DefaultSettlement",
  "MaxQuotationRefs",
] as const;

export type ProjectChunkName = (typeof PROJECT_CHUNK_NAMES)[number];

export function createProjectStream(
  initial?: Record<string, unknown>,
): ProjectStream {
  const store = new Map<string, Chunk>();
  if (initial) {
    for (const [name, data] of Object.entries(initial)) {
      store.set(name, { name, data });
    }
  }

  return {
    chunk(name, create) {
      const existing = store.get(name);
      if (existing) return existing;
      if (!create) return null;
      const c: Chunk = { name, data: null };
      store.set(name, c);
      return c;
    },
    deleteChunk(name) {
      store.delete(name);
    },
    addChunk(name, data) {
      store.set(name, { name, data });
    },
    locateChunk(name) {
      return store.get(name) ?? null;
    },
    toJSON() {
      const out: Record<string, unknown> = {};
      for (const [k, v] of store) out[k] = v.data;
      return out;
    },
  };
}
