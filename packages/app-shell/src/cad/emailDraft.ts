/**
 * Email draft + local attachment hand-share (Wave 8 · W8-F).
 *
 * Honesty: no SMTP / Flex Cloud mail gateway. Browser mailto: and downloads only.
 * No JSZip dependency — multi-file download (+ optional .eml draft). Attachments
 * must be attached manually in the user's mail client.
 */

import { getAttachmentBlobsByIds } from "./attachmentIdb.js";
import {
  getActiveQuoteLocale,
  quotePrintT,
  type QuoteLocaleId,
} from "./quoteLocalePacks.js";
import {
  buildQuotePaymentScheduleHtml,
  buildQuoteTotalsTableHtml,
  formatOfferMoney,
  type OfferPaymentStage,
  type SceneQuoteTotals,
} from "./quoteModel.js";

export const EMAIL_DRAFT_HONESTY =
  "Local mailto / downloads only — not Flex Cloud email. Attach files manually (browsers cannot attach blobs to mailto).";

export interface EmailDraftFile {
  fileName: string;
  mimeType: string;
  blob: Blob;
  /** Source label for UI (attachment / survey / quote). */
  source: "attachment" | "survey-photo" | "quote-html" | "quote-csv" | "manifest";
  /** IndexedDB / meta id when applicable. */
  id?: string;
  sizeBytes: number;
}

export interface EmailDraftMetaRef {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  blobStored: boolean;
  kind: "attachment" | "survey-photo";
}

export interface EmailDraftTemplateInput {
  projectName: string;
  toEmail?: string;
  customerName?: string;
  fileNames: string[];
  totalBytes: number;
  notes?: string;
}

export interface BuiltEmailDraft {
  to: string;
  subject: string;
  body: string;
  mailtoUrl: string;
  emlText: string;
  emlFileName: string;
}

function sanitizeBase(name: string, fallback = "studiocad-project"): string {
  return (
    name
      .replace(/[^\w.-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || fallback
  );
}

export function formatEmailDraftBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return "—";
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/** Template subject/body for mailto + .eml. */
export function buildEmailDraft(input: EmailDraftTemplateInput): BuiltEmailDraft {
  const project = input.projectName.trim() || "StudioCAD project";
  const to = (input.toEmail ?? "").trim();
  const subject = `StudioCAD — ${project}`;
  const fileList =
    input.fileNames.length > 0
      ? input.fileNames.map((n) => `  - ${n}`).join("\n")
      : "  (none selected — download files first, then attach)";
  const who = input.customerName?.trim()
    ? `Customer: ${input.customerName.trim()}\n`
    : "";
  const extra = input.notes?.trim() ? `\n${input.notes.trim()}\n` : "";
  const body = [
    `Hello,`,
    ``,
    `Please find project files for "${project}" attached.`,
    who.trimEnd(),
    `Files (${input.fileNames.length}, ${formatEmailDraftBytes(input.totalBytes)}):`,
    fileList,
    extra,
    ``,
    `—`,
    `Prepared in StudioCAD (local draft).`,
    `Note: browsers cannot attach files to mailto — attach the downloaded files manually.`,
    `Not sent via Flex Cloud.`,
  ]
    .filter((line, i, arr) => !(line === "" && arr[i - 1] === ""))
    .join("\n");

  // Prefer encodeURIComponent (not URLSearchParams) so spaces are %20 for mail clients.
  const q = `subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const mailtoUrl = to ? `mailto:${to}?${q}` : `mailto:?${q}`;

  const emlText = [
    to ? `To: ${to}` : "To: ",
    `Subject: ${subject}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "X-StudioCAD-Mail: local-draft-only",
    "",
    body,
    "",
  ].join("\r\n");

  return {
    to,
    subject,
    body,
    mailtoUrl,
    emlText,
    emlFileName: `${sanitizeBase(project)}-email-draft.eml`,
  };
}

/** Resolve IndexedDB / memory blobs for selected meta refs. */
export async function collectEmailDraftFilesFromIds(
  refs: readonly EmailDraftMetaRef[],
): Promise<{ files: EmailDraftFile[]; missing: string[] }> {
  const files: EmailDraftFile[] = [];
  const missing: string[] = [];
  const want = refs.filter((r) => r.blobStored);
  const blobs = await getAttachmentBlobsByIds(want.map((r) => r.id));
  for (const ref of refs) {
    if (!ref.blobStored) {
      missing.push(ref.fileName);
      continue;
    }
    const row = blobs.get(ref.id);
    if (!row?.blob) {
      missing.push(ref.fileName);
      continue;
    }
    files.push({
      id: ref.id,
      fileName: ref.fileName || row.fileName,
      mimeType: ref.mimeType || row.mimeType || "application/octet-stream",
      blob: row.blob,
      sizeBytes: row.sizeBytes || row.blob.size || ref.sizeBytes,
      source: ref.kind === "survey-photo" ? "survey-photo" : "attachment",
    });
  }
  return { files, missing };
}

export function buildQuoteCsvDraftFile(
  csv: string,
  projectName: string,
): EmailDraftFile {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  return {
    fileName: `${sanitizeBase(projectName)}-quote.csv`,
    mimeType: "text/csv",
    blob,
    source: "quote-csv",
    sizeBytes: blob.size,
  };
}

export function buildQuoteHtmlDraftFile(
  html: string,
  projectName: string,
): EmailDraftFile {
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  return {
    fileName: `${sanitizeBase(projectName)}-quote.html`,
    mimeType: "text/html",
    blob,
    source: "quote-html",
    sizeBytes: blob.size,
  };
}

/** Simple PDF-ish / printable quote HTML from line rows (no SMTP). */
export function buildSimpleQuoteHtml(args: {
  projectName: string;
  customerName?: string;
  currencyCode?: string;
  lines: readonly {
    code: string;
    description: string;
    qty: number;
    unitPrice?: number | null;
    lineTotal: number;
  }[];
  subtotal: number;
  taxAmount: number;
  grandTotal: number;
  taxPct?: number;
  /** Optional full rollup — when set, shared totals table matches print/tech-pack. */
  lineDiscountAmount?: number;
  globalOffsetAmount?: number;
  totalDiscount?: number;
  marginPercent?: number | null;
  marginAmount?: number | null;
  notes?: string;
  locale?: QuoteLocaleId;
  /** Offer deposit / stages — embeds localized payment schedule when present (not CSV). */
  depositPct?: number;
  depositAmount?: number;
  paymentSchedule?: readonly OfferPaymentStage[];
}): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const locale = args.locale ?? getActiveQuoteLocale();
  const t = (key: Parameters<typeof quotePrintT>[0]) => quotePrintT(key, locale);
  const cur = args.currencyCode ?? "EUR";
  const money = (n: number) => formatOfferMoney(n, cur);
  const rows =
    args.lines.length > 0
      ? args.lines
          .map(
            (l) =>
              `<tr><td>${esc(l.code)}</td><td>${esc(l.description)}</td><td>${l.qty}</td><td>${l.unitPrice != null ? money(l.unitPrice) : "—"}</td><td>${money(l.lineTotal)}</td></tr>`,
          )
          .join("")
      : `<tr><td colspan="5">${esc(t("noQuoteLines"))}</td></tr>`;
  const who = args.customerName
    ? `<p>${esc(t("customer"))}: ${esc(args.customerName)}</p>`
    : "";
  const note = args.notes ? `<p>${esc(args.notes)}</p>` : "";
  const totalsForTable: Pick<
    SceneQuoteTotals,
    | "subtotal"
    | "lineDiscountAmount"
    | "globalOffsetAmount"
    | "totalDiscount"
    | "taxPct"
    | "taxAmount"
    | "marginPercent"
    | "marginAmount"
    | "grandTotal"
  > = {
    subtotal: args.subtotal,
    lineDiscountAmount: args.lineDiscountAmount ?? 0,
    globalOffsetAmount: args.globalOffsetAmount ?? 0,
    totalDiscount: args.totalDiscount ?? 0,
    taxPct: args.taxPct ?? 0,
    taxAmount: args.taxAmount,
    marginPercent: args.marginPercent ?? null,
    marginAmount: args.marginAmount ?? null,
    grandTotal: args.grandTotal,
  };
  const hasScheduleInput =
    args.depositPct != null ||
    (args.depositAmount != null && args.depositAmount > 0) ||
    (args.paymentSchedule != null && args.paymentSchedule.length > 0);
  const scheduleHtml = hasScheduleInput
    ? buildQuotePaymentScheduleHtml(
        args.grandTotal,
        {
          depositPct: args.depositPct,
          depositAmount: args.depositAmount,
          paymentSchedule: args.paymentSchedule
            ? [...args.paymentSchedule]
            : undefined,
        },
        money,
        locale,
      )
    : "";
  return `<!DOCTYPE html>
<html lang="${locale}">
<head>
<meta charset="utf-8"/>
<title>${esc(args.projectName)} — ${esc(t("quoteSummary"))}</title>
<style>
  body{font:12px/1.4 system-ui,sans-serif;padding:1.25rem;color:#1a1a1a}
  h1{font-size:1.15rem;margin:0 0 .5rem}
  table{border-collapse:collapse;width:100%;margin:.75rem 0}
  th,td{border:1px solid #bbb;padding:.25rem .4rem;text-align:left}
  th{background:#f0f2f5}
  .totals{margin-top:.75rem;width:16rem}
  .totals td{border:0;padding:.2rem .35rem}
  .totals td:last-child{text-align:right;font-weight:600}
  .quote-payment-schedule{margin-top:1rem}
  .quote-payment-schedule h2{margin:0 0 .35rem;font-size:1rem}
  .quote-payment-schedule .meta{font-size:8pt;color:#666;text-align:left;margin:0 0 .5rem}
  .meta{color:#666;font-size:11px}
</style>
</head>
<body>
  <h1>${esc(args.projectName)} — ${esc(t("quoteSummary"))}</h1>
  ${who}
  <p class="meta">StudioCAD local quote HTML · ${esc(new Date().toLocaleString())}</p>
  <table>
    <thead><tr><th>${esc(t("code"))}</th><th>${esc(t("description"))}</th><th>${esc(t("qty"))}</th><th>${esc(t("unit"))}</th><th>${esc(t("total"))}</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  ${buildQuoteTotalsTableHtml(totalsForTable, t, money)}
  ${scheduleHtml}
  ${note}
  <p class="meta">Local file only — not Flex Cloud email / sync</p>
</body>
</html>`;
}

function buildManifestFile(
  files: readonly EmailDraftFile[],
  projectName: string,
): EmailDraftFile {
  const lines = [
    `StudioCAD share manifest — ${projectName}`,
    `Generated: ${new Date().toISOString()}`,
    `Honesty: multi-file browser download (no zip library). Attach manually to email.`,
    "",
    "Files:",
    ...files.map(
      (f) =>
        `- ${f.fileName} (${f.source}, ${formatEmailDraftBytes(f.sizeBytes)}, ${f.mimeType})`,
    ),
    "",
  ];
  const text = `${lines.join("\n")}\n`;
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  return {
    fileName: `${sanitizeBase(projectName)}-share-manifest.txt`,
    mimeType: "text/plain",
    blob,
    source: "manifest",
    sizeBytes: blob.size,
  };
}

export function downloadBlobFile(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.rel = "noopener";
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/**
 * Trigger staggered multi-file downloads (no zip).
 * Returns how many downloads were started.
 */
export async function downloadEmailDraftFiles(
  files: readonly EmailDraftFile[],
  options?: { includeManifest?: boolean; projectName?: string; delayMs?: number },
): Promise<number> {
  const projectName = options?.projectName ?? "StudioCAD";
  const delayMs = options?.delayMs ?? 180;
  const pack =
    options?.includeManifest === false
      ? [...files]
      : [...files, buildManifestFile(files, projectName)];

  let started = 0;
  for (let i = 0; i < pack.length; i++) {
    const f = pack[i]!;
    downloadBlobFile(f.fileName, f.blob);
    started += 1;
    if (i < pack.length - 1) {
      await new Promise((r) => window.setTimeout(r, delayMs));
    }
  }
  return started;
}

export function downloadEmailEmlDraft(draft: BuiltEmailDraft): void {
  downloadBlobFile(
    draft.emlFileName,
    new Blob([draft.emlText], { type: "message/rfc822" }),
  );
}

/** Open the system mail client with a templated draft (no attachments). */
export function openMailtoDraft(draft: BuiltEmailDraft): void {
  window.location.href = draft.mailtoUrl;
}

export function sumEmailDraftBytes(files: readonly { sizeBytes: number }[]): number {
  return files.reduce((acc, f) => acc + (f.sizeBytes || 0), 0);
}
