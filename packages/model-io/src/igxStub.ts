/**
 * IGX / 3CAD session stub — NOT used for SketchUp / .skp.
 * Ref: iso_re_artifacts/BINARY_RE_INTEGRATION3CAD.md
 */

import type { IgxSessionStub } from "./types.js";

export function createIgxSessionStub(): IgxSessionStub {
  let blob: Uint8Array | null = null;
  let sessionOpen = false;

  return {
    async createNewSession() {
      sessionOpen = true;
      blob = null;
    },
    async read() {
      if (!sessionOpen) throw new Error("IgxSession: not open");
    },
    async write() {
      if (!sessionOpen) throw new Error("IgxSession: not open");
    },
    async updateCsoCatalogs() {
      /* no-op stub */
    },
    setNativeFileBlob(bytes) {
      blob = bytes.slice();
      void blob;
    },
  };
}
