import { useEffect, useMemo, useRef, useState } from "react";
import {
  attachmentStorageHonestyNote,
  createAttachmentObjectUrl,
  probeAttachmentStorage,
  revokeAttachmentObjectUrl,
  type AttachmentStorageMode,
} from "./attachmentIdb.js";
import {
  buildEmailDraft,
  buildQuoteCsvDraftFile,
  buildQuoteHtmlDraftFile,
  buildSimpleQuoteHtml,
  collectEmailDraftFilesFromIds,
  downloadEmailDraftFiles,
  downloadEmailEmlDraft,
  EMAIL_DRAFT_HONESTY,
  formatEmailDraftBytes,
  openMailtoDraft,
  sumEmailDraftBytes,
  type EmailDraftFile,
  type EmailDraftMetaRef,
} from "./emailDraft.js";
import {
  quoteTotalsToCsv,
  type OfferPaymentStage,
  type SceneQuoteLine,
  type SceneQuoteTotals,
} from "./quoteModel.js";
import { applyAttachmentAsBrandingLogo } from "./BrandingSettingsDialog.js";
import { usePerspectiveStore } from "./perspectiveStore.js";
import {
  useShellModulesStore,
  type ProjectAttachmentMeta,
  type SurveyPhotoStub,
} from "./shellModulesStore.js";
import { useProjectStatus } from "./projectStore.js";

export type QuoteEmailExtras = {
  projectName: string;
  customerName?: string;
  currencyCode?: string;
  lines: readonly SceneQuoteLine[];
  subtotal: number;
  taxAmount: number;
  grandTotal: number;
  taxPct?: number;
  /** Optional rollup fields — keep email HTML/CSV aligned with SceneQuoteTotals. */
  lineDiscountAmount?: number;
  globalOffsetAmount?: number;
  totalDiscount?: number;
  marginPercent?: number | null;
  marginAmount?: number | null;
  notes?: string;
  /**
   * Offer deposit / staged payments — drives email quote HTML schedule only
   * (Wave 12 · Lane 32). CSV stays totals-only.
   */
  depositPct?: number;
  depositAmount?: number;
  paymentSchedule?: readonly OfferPaymentStage[];
};

function quoteExtrasToTotals(extras: QuoteEmailExtras): SceneQuoteTotals {
  const lines = [...extras.lines];
  const lineDiscountFromLines = lines.reduce((sum, l) => {
    if (!l.priced || l.unitPrice == null) return sum;
    const gross = l.unitPrice * l.qty;
    const disc = Math.min(100, Math.max(0, l.discountPct ?? 0));
    return sum + gross * (disc / 100);
  }, 0);
  return {
    lines,
    suggestedLines: [],
    pricedCount: lines.filter((l) => l.priced).length,
    subtotal: extras.subtotal,
    lineDiscountAmount: extras.lineDiscountAmount ?? lineDiscountFromLines,
    totalDiscount: extras.totalDiscount ?? 0,
    globalOffsetAmount: extras.globalOffsetAmount ?? 0,
    taxPct: extras.taxPct ?? 0,
    taxAmount: extras.taxAmount,
    grandTotal: extras.grandTotal,
    currencyCode: extras.currencyCode ?? "EUR",
    marginPercent: extras.marginPercent ?? null,
    marginAmount: extras.marginAmount ?? null,
  };
}

function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function isImageMime(mime: string): boolean {
  return mime.startsWith("image/");
}

function AttachmentThumb({
  item,
  idPrefix,
}: {
  item: ProjectAttachmentMeta;
  idPrefix: string;
}) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    let objectUrl: string | null = null;
    if (!item.blobStored || !isImageMime(item.mimeType)) {
      setUrl(null);
      return () => undefined;
    }
    void createAttachmentObjectUrl(item.id).then((u) => {
      if (!alive) {
        revokeAttachmentObjectUrl(u);
        return;
      }
      objectUrl = u;
      setUrl(u);
    });
    return () => {
      alive = false;
      revokeAttachmentObjectUrl(objectUrl);
    };
  }, [item.id, item.blobStored, item.mimeType]);

  if (url) {
    return (
      <button
        type="button"
        className="shell-mod-att-thumb"
        id={`${idPrefix}-thumb-${item.id}`}
        title="Open preview"
        onClick={() => window.open(url, "_blank", "noopener,noreferrer")}
      >
        <img src={url} alt={item.fileName} />
      </button>
    );
  }

  const label = item.mimeType.includes("pdf")
    ? "PDF"
    : item.mimeType.startsWith("image/")
      ? "IMG"
      : "FILE";

  return (
    <span
      className="shell-mod-att-badge"
      id={`${idPrefix}-badge-${item.id}`}
      title={item.mimeType}
    >
      {label}
    </span>
  );
}

/**
 * Project file/photo attachment list — metadata in store, blobs in IndexedDB.
 * Used from CRM + Survey (+ Design menu entry). Includes email draft / multi-download share.
 */
export function ProjectAttachmentsSection({
  idPrefix = "project-att",
  heading = "Project attachments",
  showEmailShare = true,
  includeSurveyInShare = true,
  quoteExtras = null,
  defaultToEmail = "",
}: {
  idPrefix?: string;
  heading?: string;
  /** Multi-select + mailto / .eml / multi-download (W8-F). */
  showEmailShare?: boolean;
  /** Offer survey photos in the share picker. */
  includeSurveyInShare?: boolean;
  /** When set, share UI can include quote HTML + CSV. */
  quoteExtras?: QuoteEmailExtras | null;
  defaultToEmail?: string;
}) {
  const projectStatus = useProjectStatus();
  const attachments = useShellModulesStore((s) => s.attachments);
  const surveyPhotos = useShellModulesStore((s) => s.survey.photos);
  const offerCustomer = useShellModulesStore((s) => s.offer.customer);
  const addProjectAttachments = useShellModulesStore(
    (s) => s.addProjectAttachments,
  );
  const removeProjectAttachment = useShellModulesStore(
    (s) => s.removeProjectAttachment,
  );
  const showToast = usePerspectiveStore((s) => s.showToast);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [storageMode, setStorageMode] =
    useState<AttachmentStorageMode>("indexeddb");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [includeSurvey, setIncludeSurvey] = useState(true);
  const [includeQuoteHtml, setIncludeQuoteHtml] = useState(!!quoteExtras);
  const [includeQuoteCsv, setIncludeQuoteCsv] = useState(!!quoteExtras);
  const [toEmail, setToEmail] = useState(defaultToEmail);

  const projectId =
    projectStatus.projectId ?? projectStatus.header?.id ?? "local-unsaved";
  const projectName =
    projectStatus.header?.name?.trim() ||
    quoteExtras?.projectName?.trim() ||
    "StudioCAD project";

  useEffect(() => {
    void probeAttachmentStorage().then((p) => setStorageMode(p.mode));
  }, []);

  useEffect(() => {
    if (defaultToEmail) setToEmail(defaultToEmail);
  }, [defaultToEmail]);

  useEffect(() => {
    if (quoteExtras) {
      setIncludeQuoteHtml(true);
      setIncludeQuoteCsv(true);
    }
  }, [quoteExtras]);

  const selectableAttachments = attachments;
  const selectableSurvey: SurveyPhotoStub[] = includeSurveyInShare
    ? surveyPhotos
    : [];

  const selectedMetaRefs: EmailDraftMetaRef[] = useMemo(() => {
    const refs: EmailDraftMetaRef[] = [];
    for (const a of selectableAttachments) {
      if (!selectedIds.has(a.id)) continue;
      refs.push({
        id: a.id,
        fileName: a.fileName,
        mimeType: a.mimeType,
        sizeBytes: a.sizeBytes,
        blobStored: a.blobStored,
        kind: "attachment",
      });
    }
    if (includeSurvey) {
      for (const p of selectableSurvey) {
        if (!selectedIds.has(p.id)) continue;
        refs.push({
          id: p.id,
          fileName: p.fileName,
          mimeType: p.mimeType,
          sizeBytes: p.sizeBytes,
          blobStored: p.blobStored,
          kind: "survey-photo",
        });
      }
    }
    return refs;
  }, [
    selectableAttachments,
    selectableSurvey,
    selectedIds,
    includeSurvey,
  ]);

  const previewBytes = useMemo(() => {
    let n = sumEmailDraftBytes(selectedMetaRefs);
    if (quoteExtras && includeQuoteHtml) {
      const html = buildSimpleQuoteHtml({
        projectName: quoteExtras.projectName,
        customerName: quoteExtras.customerName,
        currencyCode: quoteExtras.currencyCode,
        lines: quoteExtras.lines,
        subtotal: quoteExtras.subtotal,
        taxAmount: quoteExtras.taxAmount,
        grandTotal: quoteExtras.grandTotal,
        taxPct: quoteExtras.taxPct,
        lineDiscountAmount: quoteExtras.lineDiscountAmount,
        globalOffsetAmount: quoteExtras.globalOffsetAmount,
        totalDiscount: quoteExtras.totalDiscount,
        marginPercent: quoteExtras.marginPercent,
        marginAmount: quoteExtras.marginAmount,
        notes: quoteExtras.notes,
        depositPct: quoteExtras.depositPct,
        depositAmount: quoteExtras.depositAmount,
        paymentSchedule: quoteExtras.paymentSchedule,
      });
      n += new Blob([html]).size;
    }
    if (quoteExtras && includeQuoteCsv) {
      const { csv } = quoteTotalsToCsv(
        quoteExtrasToTotals(quoteExtras),
        quoteExtras.projectName,
      );
      n += new Blob([csv]).size;
    }
    return n;
  }, [selectedMetaRefs, quoteExtras, includeQuoteHtml, includeQuoteCsv]);

  const toggleId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    const next = new Set<string>();
    for (const a of selectableAttachments) next.add(a.id);
    if (includeSurveyInShare && includeSurvey) {
      for (const p of selectableSurvey) next.add(p.id);
    }
    setSelectedIds(next);
  };

  const clearSelection = () => setSelectedIds(new Set());

  const buildQuoteFiles = (): EmailDraftFile[] => {
    if (!quoteExtras) return [];
    const out: EmailDraftFile[] = [];
    if (includeQuoteHtml) {
      const html = buildSimpleQuoteHtml({
        projectName: quoteExtras.projectName,
        customerName: quoteExtras.customerName,
        currencyCode: quoteExtras.currencyCode,
        lines: quoteExtras.lines,
        subtotal: quoteExtras.subtotal,
        taxAmount: quoteExtras.taxAmount,
        grandTotal: quoteExtras.grandTotal,
        taxPct: quoteExtras.taxPct,
        lineDiscountAmount: quoteExtras.lineDiscountAmount,
        globalOffsetAmount: quoteExtras.globalOffsetAmount,
        totalDiscount: quoteExtras.totalDiscount,
        marginPercent: quoteExtras.marginPercent,
        marginAmount: quoteExtras.marginAmount,
        notes: quoteExtras.notes,
        depositPct: quoteExtras.depositPct,
        depositAmount: quoteExtras.depositAmount,
        paymentSchedule: quoteExtras.paymentSchedule,
      });
      out.push(buildQuoteHtmlDraftFile(html, quoteExtras.projectName));
    }
    if (includeQuoteCsv) {
      const { csv } = quoteTotalsToCsv(
        quoteExtrasToTotals(quoteExtras),
        quoteExtras.projectName,
      );
      out.push(buildQuoteCsvDraftFile(csv, quoteExtras.projectName));
    }
    return out;
  };

  const assembleFiles = async (): Promise<{
    files: EmailDraftFile[];
    missing: string[];
  }> => {
    const { files, missing } =
      await collectEmailDraftFilesFromIds(selectedMetaRefs);
    return { files: [...files, ...buildQuoteFiles()], missing };
  };

  const onPick = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await addProjectAttachments(projectId, Array.from(files));
      if (!result.ok) {
        setMessage(result.error ?? "Attach failed");
      } else if (result.added.length === 0) {
        setMessage("No supported files (PDF / image).");
      } else {
        setMessage(
          `Attached ${result.added.length} file${result.added.length === 1 ? "" : "s"} · local only`,
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const onView = async (item: ProjectAttachmentMeta) => {
    if (!item.blobStored) {
      setMessage("Blob not available (storage fallback without bytes).");
      return;
    }
    const url = await createAttachmentObjectUrl(item.id);
    if (!url) {
      setMessage("Could not open attachment blob.");
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
    // Keep URL alive briefly for the new tab; revoke later.
    window.setTimeout(() => revokeAttachmentObjectUrl(url), 60_000);
  };

  const onRemove = async (id: string) => {
    setBusy(true);
    try {
      await removeProjectAttachment(id);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    } finally {
      setBusy(false);
    }
  };

  const onUseAsLogo = async (item: ProjectAttachmentMeta) => {
    if (!item.blobStored || !isImageMime(item.mimeType)) {
      setMessage("Only stored image attachments can be used as logo.");
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const result = await applyAttachmentAsBrandingLogo(item.id);
      if (!result.ok) {
        setMessage(result.error);
        showToast(result.error);
      } else {
        setMessage("Set as presentation / print logo (local branding).");
        showToast("Logo set from attachment");
      }
    } finally {
      setBusy(false);
    }
  };

  const onDownloadSelected = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const { files, missing } = await assembleFiles();
      if (files.length === 0) {
        setMessage(
          missing.length
            ? `No blobs available (${missing.length} missing).`
            : "Select attachments and/or quote files first.",
        );
        return;
      }
      const n = await downloadEmailDraftFiles(files, {
        projectName,
        includeManifest: true,
      });
      setMessage(
        `Downloaded ${n} file(s) (${formatEmailDraftBytes(sumEmailDraftBytes(files))}). Attach manually in your mail client.${
          missing.length ? ` Missing: ${missing.join(", ")}.` : ""
        } No zip library — multi-download + manifest.`,
      );
    } finally {
      setBusy(false);
    }
  };

  const onMailto = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const { files, missing } = await assembleFiles();
      const draft = buildEmailDraft({
        projectName,
        toEmail: toEmail || offerCustomer.email,
        customerName:
          quoteExtras?.customerName ||
          offerCustomer.name ||
          undefined,
        fileNames: files.map((f) => f.fileName),
        totalBytes: sumEmailDraftBytes(files),
        notes:
          "Download the selected files from StudioCAD first, then attach them here.",
      });
      openMailtoDraft(draft);
      setMessage(
        `Opened mailto draft (${files.length} file name(s) listed). ${EMAIL_DRAFT_HONESTY}${
          missing.length ? ` Missing blobs: ${missing.join(", ")}.` : ""
        }`,
      );
    } finally {
      setBusy(false);
    }
  };

  const onEml = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const { files, missing } = await assembleFiles();
      const draft = buildEmailDraft({
        projectName,
        toEmail: toEmail || offerCustomer.email,
        customerName:
          quoteExtras?.customerName ||
          offerCustomer.name ||
          undefined,
        fileNames: files.map((f) => f.fileName),
        totalBytes: sumEmailDraftBytes(files),
      });
      downloadEmailEmlDraft(draft);
      if (files.length > 0) {
        await downloadEmailDraftFiles(files, {
          projectName,
          includeManifest: true,
        });
      }
      setMessage(
        `Downloaded .eml draft${files.length ? ` + ${files.length} file(s)` : ""}. Attach files in your mail client.${
          missing.length ? ` Missing: ${missing.join(", ")}.` : ""
        }`,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      className="shell-mod-attachments"
      id={`${idPrefix}-section`}
      aria-label={heading}
    >
      <header className="shell-mod-att-head">
        <h4>{heading}</h4>
        <p id={`${idPrefix}-honesty`}>
          {attachmentStorageHonestyNote(storageMode)}
        </p>
      </header>

      <div className="shell-mod-actions">
        <button
          type="button"
          id={`${idPrefix}-btn-attach`}
          className="cad-dialog-btn"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
        >
          Attach PDF / image…
        </button>
        <input
          ref={fileRef}
          id={`${idPrefix}-file`}
          type="file"
          accept="image/*,application/pdf,.pdf"
          multiple
          hidden
          onChange={(e) => {
            const list = e.target.files;
            e.target.value = "";
            void onPick(list);
          }}
        />
      </div>

      {message ? (
        <p className="cad-dialog-note" id={`${idPrefix}-msg`}>
          {message}
        </p>
      ) : null}

      <ul className="shell-mod-att-list" id={`${idPrefix}-list`}>
        {attachments.length === 0 ? (
          <li className="cad-muted">No files attached to this project.</li>
        ) : (
          attachments.map((item) => (
            <li key={item.id} id={`${idPrefix}-row-${item.id}`}>
              {showEmailShare ? (
                <label
                  className="shell-mod-att-check"
                  htmlFor={`${idPrefix}-sel-${item.id}`}
                  title="Include in email / download"
                >
                  <input
                    type="checkbox"
                    id={`${idPrefix}-sel-${item.id}`}
                    checked={selectedIds.has(item.id)}
                    onChange={() => toggleId(item.id)}
                    disabled={!item.blobStored || busy}
                  />
                </label>
              ) : null}
              <AttachmentThumb item={item} idPrefix={idPrefix} />
              <div className="shell-mod-att-meta">
                <strong title={item.fileName}>{item.fileName}</strong>
                <span>
                  {item.mimeType || "unknown"} · {formatBytes(item.sizeBytes)} ·{" "}
                  {new Date(item.createdAt).toLocaleString()}
                  {item.blobStored ? "" : " · metadata only"}
                </span>
              </div>
              <div className="shell-mod-att-row-actions">
                <button
                  type="button"
                  id={`${idPrefix}-view-${item.id}`}
                  className="shell-mod-link-btn"
                  disabled={!item.blobStored || busy}
                  onClick={() => void onView(item)}
                >
                  View
                </button>
                {isImageMime(item.mimeType) ? (
                  <button
                    type="button"
                    id={`${idPrefix}-logo-${item.id}`}
                    className="shell-mod-link-btn"
                    disabled={!item.blobStored || busy}
                    title="Use as print / presentation logo"
                    onClick={() => void onUseAsLogo(item)}
                  >
                    Use as logo
                  </button>
                ) : null}
                <button
                  type="button"
                  id={`${idPrefix}-remove-${item.id}`}
                  className="shell-mod-link-btn"
                  disabled={busy}
                  onClick={() => void onRemove(item.id)}
                >
                  Delete
                </button>
              </div>
            </li>
          ))
        )}
      </ul>

      {showEmailShare ? (
        <div
          className="shell-mod-email-share"
          id={`${idPrefix}-email-share`}
        >
          <header className="shell-mod-att-head">
            <h4>Email draft / share</h4>
            <p id={`${idPrefix}-email-honesty`}>{EMAIL_DRAFT_HONESTY}</p>
          </header>

          {includeSurveyInShare && selectableSurvey.length > 0 ? (
            <div className="shell-mod-email-survey" id={`${idPrefix}-survey-pick`}>
              <label
                className="shell-mod-email-opt"
                htmlFor={`${idPrefix}-include-survey`}
              >
                <input
                  type="checkbox"
                  id={`${idPrefix}-include-survey`}
                  checked={includeSurvey}
                  onChange={(e) => setIncludeSurvey(e.target.checked)}
                />
                <span>Include survey photos in picker</span>
              </label>
              {includeSurvey ? (
                <ul
                  className="shell-mod-att-list shell-mod-email-survey-list"
                  id={`${idPrefix}-survey-list`}
                >
                  {selectableSurvey.map((p) => (
                    <li key={p.id} id={`${idPrefix}-survey-row-${p.id}`}>
                      <label
                        className="shell-mod-att-check"
                        htmlFor={`${idPrefix}-sel-${p.id}`}
                      >
                        <input
                          type="checkbox"
                          id={`${idPrefix}-sel-${p.id}`}
                          checked={selectedIds.has(p.id)}
                          onChange={() => toggleId(p.id)}
                          disabled={!p.blobStored || busy}
                        />
                      </label>
                      <span className="shell-mod-att-badge" title={p.mimeType}>
                        SUR
                      </span>
                      <div className="shell-mod-att-meta">
                        <strong title={p.fileName}>{p.fileName}</strong>
                        <span>
                          {formatBytes(p.sizeBytes)}
                          {p.blobStored ? "" : " · metadata only"}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          {quoteExtras ? (
            <div className="shell-mod-email-quote-opts" id={`${idPrefix}-quote-opts`}>
              <label
                className="shell-mod-email-opt"
                htmlFor={`${idPrefix}-include-quote-html`}
              >
                <input
                  type="checkbox"
                  id={`${idPrefix}-include-quote-html`}
                  checked={includeQuoteHtml}
                  onChange={(e) => setIncludeQuoteHtml(e.target.checked)}
                />
                <span>Include quote HTML (PDF-ish print file)</span>
              </label>
              <label
                className="shell-mod-email-opt"
                htmlFor={`${idPrefix}-include-quote-csv`}
              >
                <input
                  type="checkbox"
                  id={`${idPrefix}-include-quote-csv`}
                  checked={includeQuoteCsv}
                  onChange={(e) => setIncludeQuoteCsv(e.target.checked)}
                />
                <span>Include quote CSV</span>
              </label>
            </div>
          ) : null}

          <label className="cad-field" htmlFor={`${idPrefix}-mailto-to`}>
            <span>To (optional)</span>
            <input
              id={`${idPrefix}-mailto-to`}
              type="email"
              value={toEmail}
              placeholder={offerCustomer.email || "customer@example.com"}
              onChange={(e) => setToEmail(e.target.value)}
            />
          </label>

          <p className="cad-dialog-note" id={`${idPrefix}-share-size`}>
            Selected ≈ {formatEmailDraftBytes(previewBytes)}
            {selectedMetaRefs.length
              ? ` · ${selectedMetaRefs.length} IndexedDB file(s)`
              : " · no IndexedDB files"}
            {quoteExtras && (includeQuoteHtml || includeQuoteCsv)
              ? " · quote extras"
              : ""}
            {" · "}no zip (multi-download)
          </p>

          <div className="shell-mod-actions shell-mod-email-actions">
            <button
              type="button"
              id={`${idPrefix}-btn-select-all`}
              className="cad-dialog-btn ghost"
              disabled={busy}
              onClick={selectAllVisible}
            >
              Select all
            </button>
            <button
              type="button"
              id={`${idPrefix}-btn-clear-sel`}
              className="cad-dialog-btn ghost"
              disabled={busy || selectedIds.size === 0}
              onClick={clearSelection}
            >
              Clear
            </button>
            <button
              type="button"
              id={`${idPrefix}-btn-download-pack`}
              className="cad-dialog-btn"
              disabled={busy}
              onClick={() => void onDownloadSelected()}
            >
              Download files…
            </button>
            <button
              type="button"
              id={`${idPrefix}-btn-mailto`}
              className="cad-dialog-btn"
              disabled={busy}
              onClick={() => void onMailto()}
            >
              Open mailto…
            </button>
            <button
              type="button"
              id={`${idPrefix}-btn-eml`}
              className="cad-dialog-btn ghost"
              disabled={busy}
              onClick={() => void onEml()}
            >
              Download .eml + files…
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
