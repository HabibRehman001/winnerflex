import { useEffect, useState, type ReactNode } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { usePerspectiveStore } from "./perspectiveStore.js";

export const SOFT_EDGES_HONESTY =
  "Soft-edges /flags:S is a ModelConverter bit in @studiocad/model-io. CadShell does not spawn ModelConverter.exe / CreateProcess — import uses in-browser glTF codecs. This panel is honesty + local preference only.";

export const SOFT_EDGES_PREFS_KEY = "studiocad.soft-edges-prefs.v1";

type SoftEdgesPrefs = {
  preferSoftEdgesOnImport: boolean;
  showSpawnStubWarnings: boolean;
  dialogOpen: boolean;
  openDialog: () => void;
  closeDialog: () => void;
  setPreferSoftEdgesOnImport: (on: boolean) => void;
  setShowSpawnStubWarnings: (on: boolean) => void;
};

export const useSoftEdgesPrefs = create<SoftEdgesPrefs>()(
  persist(
    (set) => ({
      preferSoftEdgesOnImport: true,
      showSpawnStubWarnings: true,
      dialogOpen: false,
      openDialog: () => set({ dialogOpen: true }),
      closeDialog: () => set({ dialogOpen: false }),
      setPreferSoftEdgesOnImport: (on) => set({ preferSoftEdgesOnImport: on }),
      setShowSpawnStubWarnings: (on) => set({ showSpawnStubWarnings: on }),
    }),
    {
      name: SOFT_EDGES_PREFS_KEY,
      partialize: (s) => ({
        preferSoftEdgesOnImport: s.preferSoftEdgesOnImport,
        showSpawnStubWarnings: s.showSpawnStubWarnings,
      }),
    },
  ),
);

function DialogShell({
  title,
  onClose,
  children,
  footer,
  id,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  id: string;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="cad-dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className="cad-dialog cad-entitlement-dialog"
        id={id}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cad-dialog-titlebar">
          <span>{title}</span>
          <button type="button" className="cad-dialog-x" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="cad-dialog-body">{children}</div>
        {footer ? <div className="cad-dialog-footer">{footer}</div> : null}
      </div>
    </div>
  );
}

/** Help → Soft-edges / ModelConverter honesty (W9-H). */
export function SoftEdgesHonestyDialog() {
  const open = useSoftEdgesPrefs((s) => s.dialogOpen);
  const close = useSoftEdgesPrefs((s) => s.closeDialog);
  const prefer = useSoftEdgesPrefs((s) => s.preferSoftEdgesOnImport);
  const warnings = useSoftEdgesPrefs((s) => s.showSpawnStubWarnings);
  const setPrefer = useSoftEdgesPrefs((s) => s.setPreferSoftEdgesOnImport);
  const setWarnings = useSoftEdgesPrefs((s) => s.setShowSpawnStubWarnings);
  const showToast = usePerspectiveStore((s) => s.showToast);
  const [note, setNote] = useState<string | null>(null);

  if (!open) return null;

  return (
    <DialogShell
      id="soft-edges-honesty-dialog"
      title="Soft-edges / ModelConverter honesty"
      onClose={close}
      footer={
        <button
          type="button"
          className="wf-footer-add"
          id="soft-edges-close"
          onClick={() => {
            showToast("Soft-edges prefs saved (local)");
            close();
          }}
        >
          Done
        </button>
      }
    >
      <p className="cad-muted" id="soft-edges-honesty">
        {SOFT_EDGES_HONESTY}
      </p>
      <section className="cad-panel" id="soft-edges-what-runs">
        <h3>What CadShell actually runs</h3>
        <ul>
          <li>
            <strong>glTF / GLB</strong> — in-browser <code>@studiocad/model-io</code>{" "}
            codecs (no PE spawn).
          </li>
          <li>
            <strong>Soft-edges bit</strong> — library flag plumbing (
            <code>/flags:S</code>) for converters; CadShell preference below is
            advisory for import pipelines that honor it.
          </li>
          <li>
            <strong>SKP / DWG / ModelConverter.exe</strong> — stub / honesty only;
            no <code>CreateProcess</code>.
          </li>
          <li>
            <strong>Cycles / Red workers</strong> — not present; photoreal is
            Three.js capture + local queue.
          </li>
        </ul>
      </section>
      <label className="cad-field cad-field-check" htmlFor="soft-edges-prefer">
        <input
          id="soft-edges-prefer"
          type="checkbox"
          checked={prefer}
          onChange={(e) => {
            setPrefer(e.target.checked);
            setNote("Prefer soft-edges on import (local preference).");
          }}
        />
        Prefer soft-edges (<code>/flags:S</code>) when an import path supports it
      </label>
      <label className="cad-field cad-field-check" htmlFor="soft-edges-warn">
        <input
          id="soft-edges-warn"
          type="checkbox"
          checked={warnings}
          onChange={(e) => {
            setWarnings(e.target.checked);
            setNote("Spawn stub warnings toggled.");
          }}
        />
        Show spawn-stub warnings for SKP/DWG / ModelConverter menu actions
      </label>
      {note ? (
        <p className="cad-muted" id="soft-edges-note">
          {note}
        </p>
      ) : null}
    </DialogShell>
  );
}
