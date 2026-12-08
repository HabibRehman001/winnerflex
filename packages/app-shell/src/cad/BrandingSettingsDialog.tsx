import { useEffect, useRef, useState, type ReactNode } from "react";
import { getAttachmentBlob } from "./attachmentIdb.js";
import {
  BRANDING_STORAGE_NOTE,
  LOCAL_BRANDING_HONESTY,
  blobToDataUrl,
  isLogoDataUrlWithinLimit,
  readFileAsDataUrl,
  resolveBrandingLogoSrc,
} from "./printSheets.js";
import { usePerspectiveStore } from "./perspectiveStore.js";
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

/**
 * Design / Settings · Presentation branding + print title block.
 * Honesty: local branding — not Flex Cloud brand kit sync.
 */
export function BrandingSettingsDialog() {
  const open = useShellModulesStore((s) => s.brandingSettingsOpen);
  const close = useShellModulesStore((s) => s.closeBrandingSettings);
  const branding = useShellModulesStore((s) => s.branding);
  const setBranding = useShellModulesStore((s) => s.setBranding);
  const resetBranding = useShellModulesStore((s) => s.resetBranding);
  const orgName = useShellModulesStore((s) => s.orgPrefs.orgName);
  const showToast = usePerspectiveStore((s) => s.showToast);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  if (!open) return null;

  const logoSrc = resolveBrandingLogoSrc(branding);

  const onLogoFile = async (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setNote("Logo must be an image file.");
      return;
    }
    setBusy(true);
    setNote(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      if (!isLogoDataUrlWithinLimit(dataUrl)) {
        setNote(
          "Logo too large for localStorage — use a smaller image or a URL.",
        );
        showToast("Logo too large for local prefs");
        return;
      }
      setBranding({
        logoUrl: dataUrl,
        logoAttachmentId: null,
      });
      showToast("Logo stored as data URL (local)");
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Logo read failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <DialogShell
      id="branding-settings-dialog"
      title="Settings · Presentation branding"
      onClose={close}
      footer={
        <>
          <button
            type="button"
            className="cad-dialog-btn ghost"
            id="branding-reset"
            onClick={() => {
              resetBranding();
              setNote(null);
              showToast("Branding cleared");
            }}
          >
            Clear branding
          </button>
          <button
            type="button"
            className="cad-dialog-btn"
            id="branding-ok"
            onClick={close}
          >
            OK
          </button>
        </>
      }
    >
      <p className="cad-entitlement-honesty" id="branding-honesty">
        {LOCAL_BRANDING_HONESTY} {BRANDING_STORAGE_NOTE}
      </p>

      <div className="shell-mod-row">
        <label className="cad-field" htmlFor="branding-shop-name">
          <span>Shop name</span>
          <input
            id="branding-shop-name"
            type="text"
            value={branding.shopName}
            placeholder={orgName.trim() || "Shop / company"}
            onChange={(e) => setBranding({ shopName: e.target.value })}
          />
        </label>
        <label className="cad-field" htmlFor="branding-project-ref">
          <span>Project / job ref</span>
          <input
            id="branding-project-ref"
            type="text"
            value={branding.projectRef}
            onChange={(e) => setBranding({ projectRef: e.target.value })}
          />
        </label>
      </div>

      <div className="shell-mod-row">
        <label className="cad-field" htmlFor="branding-client">
          <span>Client block</span>
          <input
            id="branding-client"
            type="text"
            value={branding.clientBlock}
            onChange={(e) => setBranding({ clientBlock: e.target.value })}
          />
        </label>
        <label className="cad-field" htmlFor="branding-subtitle">
          <span>Sheet subtitle</span>
          <input
            id="branding-subtitle"
            type="text"
            value={branding.sheetSubtitle}
            onChange={(e) => setBranding({ sheetSubtitle: e.target.value })}
          />
        </label>
      </div>

      <div className="shell-mod-row">
        <label className="cad-field" htmlFor="branding-drawn-by">
          <span>Drawn by</span>
          <input
            id="branding-drawn-by"
            type="text"
            value={branding.drawnBy}
            onChange={(e) => setBranding({ drawnBy: e.target.value })}
          />
        </label>
        <label className="cad-field" htmlFor="branding-checked-by">
          <span>Checked by</span>
          <input
            id="branding-checked-by"
            type="text"
            value={branding.checkedBy}
            onChange={(e) => setBranding({ checkedBy: e.target.value })}
          />
        </label>
      </div>

      <label className="cad-field" htmlFor="branding-footer">
        <span>Footer (print sheets + presentation)</span>
        <input
          id="branding-footer"
          type="text"
          value={branding.footer}
          onChange={(e) => setBranding({ footer: e.target.value })}
        />
      </label>

      <fieldset className="cad-fieldset" id="branding-logo-fieldset">
        <legend>Logo</legend>
        <label className="cad-field" htmlFor="branding-logo-url">
          <span>Logo URL or data URL</span>
          <input
            id="branding-logo-url"
            type="text"
            value={branding.logoUrl}
            placeholder="https://… or data:image/…"
            onChange={(e) =>
              setBranding({
                logoUrl: e.target.value,
                logoAttachmentId: null,
              })
            }
          />
        </label>
        <div className="shell-mod-actions">
          <button
            type="button"
            className="cad-dialog-btn"
            id="branding-logo-upload"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
          >
            Upload logo…
          </button>
          <button
            type="button"
            className="cad-dialog-btn ghost"
            id="branding-logo-clear"
            disabled={busy || (!branding.logoUrl && !branding.logoAttachmentId)}
            onClick={() =>
              setBranding({ logoUrl: "", logoAttachmentId: null })
            }
          >
            Clear logo
          </button>
          <input
            ref={fileRef}
            id="branding-logo-file"
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              e.target.value = "";
              void onLogoFile(f);
            }}
          />
        </div>
        {logoSrc ? (
          <div className="branding-logo-preview" id="branding-logo-preview">
            <img src={logoSrc} alt="Logo preview" />
          </div>
        ) : null}
        {branding.logoAttachmentId ? (
          <p className="cad-muted" id="branding-logo-att-id">
            Attachment id: {branding.logoAttachmentId}
          </p>
        ) : null}
      </fieldset>

      <label className="cad-check" htmlFor="branding-show-presentation">
        <input
          id="branding-show-presentation"
          type="checkbox"
          checked={branding.showOnPresentation}
          onChange={(e) =>
            setBranding({ showOnPresentation: e.target.checked })
          }
        />
        <span>Show branding on presentation chrome</span>
      </label>

      {note ? (
        <p className="cad-dialog-note" id="branding-note">
          {note}
        </p>
      ) : null}
    </DialogShell>
  );
}

/** Apply an IndexedDB attachment image as the branding logo (data URL snapshot). */
export async function applyAttachmentAsBrandingLogo(
  attachmentId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const row = await getAttachmentBlob(attachmentId);
  if (!row) return { ok: false, error: "Attachment blob not found" };
  if (!row.mimeType.startsWith("image/")) {
    return { ok: false, error: "Only image attachments can be logos" };
  }
  try {
    const dataUrl = await blobToDataUrl(row.blob);
    if (!isLogoDataUrlWithinLimit(dataUrl)) {
      return {
        ok: false,
        error: "Logo too large for localStorage — shrink the image",
      };
    }
    useShellModulesStore.getState().setBranding({
      logoUrl: dataUrl,
      logoAttachmentId: attachmentId,
    });
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Could not read attachment",
    };
  }
}
