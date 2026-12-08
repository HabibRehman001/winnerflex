/**
 * Cloud sync stub — localStorage “cloud slot” mimics push/pull with no network.
 * Sign-in is cosmetic; status drives titlebar / toolbar cloud icon.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  parseStudioCadProjectFile,
  serializeStudioCadProjectFile,
  type StudioCadProjectFile,
} from "./projectFile.js";
import {
  exportStudioCadSnapshot,
  importStudioCadDocument,
} from "./projectStore.js";

export const CLOUD_SLOT_STORAGE_KEY = "studiocad:cloud-slot";

export type CloudSyncStatus =
  | "signed-out"
  | "idle"
  | "syncing"
  | "synced"
  | "conflict"
  | "error";

export interface CloudSlotMeta {
  pushedAt: string;
  projectName: string;
  projectId: string;
  bytes: number;
  userEmail: string;
}

export interface CloudState {
  signedIn: boolean;
  userEmail: string;
  userDisplayName: string;
  status: CloudSyncStatus;
  lastMessage: string | null;
  lastPushAt: string | null;
  lastPullAt: string | null;
  slotMeta: CloudSlotMeta | null;
  panelOpenRequest: number;
  signIn: (email?: string, displayName?: string) => void;
  signOut: () => void;
  refreshSlotMeta: () => void;
  pushProject: () => { ok: true } | { ok: false; error: string };
  pullProject: () => { ok: true } | { ok: false; error: string };
  clearCloudSlot: () => void;
  requestOpenPanel: () => void;
}

function readSlotRaw(): string | null {
  if (typeof localStorage === "undefined") return null;
  try {
    return localStorage.getItem(CLOUD_SLOT_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeSlotRaw(json: string): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(CLOUD_SLOT_STORAGE_KEY, json);
}

function clearSlotRaw(): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(CLOUD_SLOT_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

function metaFromDoc(
  doc: StudioCadProjectFile,
  bytes: number,
  userEmail: string,
): CloudSlotMeta {
  return {
    pushedAt: doc.meta.savedAt || new Date().toISOString(),
    projectName: doc.meta.name || doc.scene.projectName,
    projectId: doc.meta.id,
    bytes,
    userEmail,
  };
}

function probeSlotMeta(userEmail: string): CloudSlotMeta | null {
  const raw = readSlotRaw();
  if (!raw) return null;
  const parsed = parseStudioCadProjectFile(raw);
  if (!parsed.ok) return null;
  return metaFromDoc(parsed.value, raw.length, userEmail || "unknown");
}

export const useCloudStore = create<CloudState>()(
  persist(
    (set, get) => ({
      signedIn: false,
      userEmail: "",
      userDisplayName: "",
      status: "signed-out",
      lastMessage: null,
      lastPushAt: null,
      lastPullAt: null,
      slotMeta: null,
      panelOpenRequest: 0,

      signIn: (email, displayName) => {
        const userEmail = (email?.trim() || "designer@studiocad.local").toLowerCase();
        const userDisplayName =
          displayName?.trim() || userEmail.split("@")[0] || "Designer";
        const slotMeta = probeSlotMeta(userEmail);
        set({
          signedIn: true,
          userEmail,
          userDisplayName,
          status: "idle",
          lastMessage: `Signed in as ${userDisplayName} (local stub)`,
          slotMeta,
        });
      },

      signOut: () => {
        set({
          signedIn: false,
          userEmail: "",
          userDisplayName: "",
          status: "signed-out",
          lastMessage: "Signed out — cloud slot retained locally",
        });
      },

      refreshSlotMeta: () => {
        const { userEmail, signedIn, status } = get();
        set({
          slotMeta: probeSlotMeta(userEmail || "unknown"),
          status: signedIn
            ? status === "signed-out"
              ? "idle"
              : status
            : "signed-out",
        });
      },

      pushProject: () => {
        const { signedIn, userEmail } = get();
        if (!signedIn) {
          const error = "Sign in to push to cloud slot";
          set({ status: "error", lastMessage: error });
          return { ok: false, error };
        }
        set({ status: "syncing", lastMessage: "Pushing project JSON…" });
        try {
          const doc = exportStudioCadSnapshot();
          doc.meta.savedAt = new Date().toISOString();
          const json = serializeStudioCadProjectFile(doc);
          writeSlotRaw(json);
          const slotMeta = metaFromDoc(doc, json.length, userEmail);
          const at = slotMeta.pushedAt;
          const vpCount = doc.scene.viewpoints?.length ?? 0;
          set({
            status: "synced",
            lastPushAt: at,
            lastMessage: `Pushed “${slotMeta.projectName}” (${slotMeta.bytes} bytes, ${vpCount} viewpoints)`,
            slotMeta,
          });
          return { ok: true };
        } catch (err) {
          const error =
            err instanceof Error ? err.message : "Cloud push failed";
          set({ status: "error", lastMessage: error });
          return { ok: false, error };
        }
      },

      pullProject: () => {
        const { signedIn, userEmail } = get();
        if (!signedIn) {
          const error = "Sign in to pull from cloud slot";
          set({ status: "error", lastMessage: error });
          return { ok: false, error };
        }
        set({ status: "syncing", lastMessage: "Pulling project JSON…" });
        try {
          const raw = readSlotRaw();
          if (!raw) {
            const error = "Cloud slot empty — push a project first";
            set({ status: "error", lastMessage: error, slotMeta: null });
            return { ok: false, error };
          }
          const parsed = parseStudioCadProjectFile(raw);
          if (!parsed.ok) {
            set({ status: "error", lastMessage: parsed.error });
            return { ok: false, error: parsed.error };
          }
          importStudioCadDocument(parsed.value, "Pulled from cloud slot");
          const slotMeta = metaFromDoc(parsed.value, raw.length, userEmail);
          const at = new Date().toISOString();
          const vpCount = parsed.value.scene.viewpoints?.length ?? 0;
          set({
            status: "synced",
            lastPullAt: at,
            lastMessage: `Pulled “${slotMeta.projectName}” (${vpCount} viewpoints)`,
            slotMeta,
          });
          return { ok: true };
        } catch (err) {
          const error =
            err instanceof Error ? err.message : "Cloud pull failed";
          set({ status: "error", lastMessage: error });
          return { ok: false, error };
        }
      },

      clearCloudSlot: () => {
        clearSlotRaw();
        set({
          slotMeta: null,
          status: get().signedIn ? "idle" : "signed-out",
          lastMessage: "Cloud slot cleared",
        });
      },

      requestOpenPanel: () =>
        set({ panelOpenRequest: get().panelOpenRequest + 1 }),
    }),
    {
      name: "studiocad-cloud-v1",
      partialize: (s) => ({
        signedIn: s.signedIn,
        userEmail: s.userEmail,
        userDisplayName: s.userDisplayName,
        lastPushAt: s.lastPushAt,
        lastPullAt: s.lastPullAt,
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        const slotMeta = probeSlotMeta(state.userEmail || "unknown");
        useCloudStore.setState({
          slotMeta,
          status: state.signedIn ? "idle" : "signed-out",
        });
      },
    },
  ),
);

export function cloudStatusLabel(status: CloudSyncStatus): string {
  switch (status) {
    case "signed-out":
      return "Cloud offline";
    case "idle":
      return "Cloud ready";
    case "syncing":
      return "Syncing…";
    case "synced":
      return "Cloud synced";
    case "conflict":
      return "Cloud conflict";
    case "error":
      return "Cloud error";
    default:
      return "Cloud";
  }
}

export function cloudStatusTone(
  status: CloudSyncStatus,
): "offline" | "ready" | "busy" | "ok" | "warn" | "err" {
  switch (status) {
    case "signed-out":
      return "offline";
    case "idle":
      return "ready";
    case "syncing":
      return "busy";
    case "synced":
      return "ok";
    case "conflict":
      return "warn";
    case "error":
      return "err";
    default:
      return "offline";
  }
}
