import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  BACKUP_VAULT_HONESTY,
  deleteProjectBackup,
  downloadProjectBackup,
  formatBackupBytes,
  listProjectBackups,
  type ProjectBackupMeta,
} from "./projectBackup.js";
import { usePerspectiveStore } from "./perspectiveStore.js";
import {
  restoreProjectBackupById,
  saveProjectBackupNow,
  useProjectStatus,
} from "./projectStore.js";
import { useShellModulesStore } from "./shellModulesStore.js";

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

/** Design → Local backup vault (W9-E). */
export function BackupVaultDialog() {
  const open = useShellModulesStore((s) => s.backupVaultOpen);
  const close = useShellModulesStore((s) => s.closeBackupVault);
  const project = useProjectStatus();
  const showToast = usePerspectiveStore((s) => s.showToast);
  const [rows, setRows] = useState<ProjectBackupMeta[]>([]);
  const [busy, setBusy] = useState(false);
  const [scopeAll, setScopeAll] = useState(false);

  const refresh = useCallback(async () => {
    const list = await listProjectBackups(
      scopeAll ? undefined : project.projectId || undefined,
    );
    setRows(list);
  }, [project.projectId, scopeAll]);

  useEffect(() => {
    if (!open) return;
    void refresh();
  }, [open, refresh]);

  if (!open) return null;

  return (
    <DialogShell
      id="backup-vault-dialog"
      title="Local backup vault"
      onClose={close}
      footer={
        <>
          <button
            type="button"
            className="wf-footer-text"
            id="backup-vault-close"
            onClick={close}
          >
            Close
          </button>
          <button
            type="button"
            className="wf-footer-add"
            id="backup-vault-save-now"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const meta = await saveProjectBackupNow({ alsoDownload: true });
                showToast(
                  meta
                    ? `Backup saved · ${meta.fileName}`
                    : "Backup failed",
                );
                await refresh();
              } finally {
                setBusy(false);
              }
            }}
          >
            Save backup now (+ download)
          </button>
        </>
      }
    >
      <p className="cad-muted" id="backup-vault-honesty">
        {BACKUP_VAULT_HONESTY}
      </p>
      <label className="cad-field cad-field-check" htmlFor="backup-vault-scope">
        <input
          id="backup-vault-scope"
          type="checkbox"
          checked={scopeAll}
          onChange={(e) => setScopeAll(e.target.checked)}
        />
        Show backups for all projects
      </label>
      {rows.length === 0 ? (
        <p className="cad-muted" id="backup-vault-empty">
          No backups yet for this scope.
        </p>
      ) : (
        <table className="cad-obj-table" id="backup-vault-table">
          <thead>
            <tr>
              <th>When</th>
              <th>Project</th>
              <th>Size</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} id={`backup-row-${row.id}`}>
                <td>{new Date(row.createdAt).toLocaleString()}</td>
                <td>
                  {row.projectName}
                  <div className="cad-muted">{row.fileName}</div>
                </td>
                <td>{formatBackupBytes(row.byteLength)}</td>
                <td>
                  <button
                    type="button"
                    className="wf-footer-text"
                    id={`backup-restore-${row.id}`}
                    disabled={busy}
                    onClick={async () => {
                      if (
                        !window.confirm(
                          `Restore backup from ${new Date(row.createdAt).toLocaleString()}?\nUnsaved changes in the open project may be replaced.`,
                        )
                      ) {
                        return;
                      }
                      setBusy(true);
                      try {
                        const ok = await restoreProjectBackupById(row.id);
                        showToast(
                          ok
                            ? `Restored backup ${row.fileName}`
                            : "Restore failed",
                        );
                        if (ok) close();
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Restore
                  </button>{" "}
                  <button
                    type="button"
                    className="wf-footer-text"
                    id={`backup-download-${row.id}`}
                    onClick={async () => {
                      const ok = await downloadProjectBackup(row.id);
                      showToast(
                        ok ? `Downloaded ${row.fileName}` : "Download failed",
                      );
                    }}
                  >
                    Download
                  </button>{" "}
                  <button
                    type="button"
                    className="wf-footer-text"
                    id={`backup-delete-${row.id}`}
                    onClick={async () => {
                      await deleteProjectBackup(row.id);
                      await refresh();
                      showToast("Backup deleted");
                    }}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </DialogShell>
  );
}
