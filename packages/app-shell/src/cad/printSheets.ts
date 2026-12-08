/**
 * Presentation branding + print title-block helpers (Wave 8 / W8-G)
 * and multi-language quote / print string packs (Wave 8 / W8-D).
 *
 * Shop name, logo (data URL / http(s) URL / attachment id), footer, and
 * title-block fields for plan / elevation / quote / tech print sheets.
 * Honesty: local branding only — not Flex Cloud brand kit sync.
 * Locale packs: static string tables — not Flex Cloud translation.
 */

export {
  QUOTE_LOCALE_HONESTY,
  QUOTE_LOCALE_IDS,
  QUOTE_LOCALE_LABELS,
  QUOTE_LOCALE_PACKS,
  QUOTE_LOCALE_STORAGE_KEY,
  getActiveQuoteLocale,
  getQuotePrintStrings,
  isQuoteLocaleId,
  missingQuoteLocaleKeys,
  quotePrintT,
  setActiveQuoteLocale,
  techSheetTitle,
  useQuoteLocaleStore,
} from "./quoteLocalePacks.js";
export type {
  QuoteLocaleId,
  QuotePrintKey,
  QuotePrintPack,
} from "./quoteLocalePacks.js";

/** W13-E — worktop manufacturing print honesty (re-export for sheet callers). */
export { WORKTOP_MANUFACTURING_HONESTY } from "./worktop.js";

/* ─── W8-G presentation branding ─── */

export const LOCAL_BRANDING_HONESTY =
  "Local branding only — not Flex Cloud brand kit sync.";

export const BRANDING_STORAGE_NOTE =
  "Prefs persist in localStorage; optional copy rides along in .scproj / .studiocad.json meta.";

/** Soft cap so logo data URLs stay within typical localStorage quotas. */
export const MAX_LOGO_DATA_URL_CHARS = 180_000;

export interface PresentationBranding {
  /** Shop / company display name. */
  shopName: string;
  /**
   * Logo source: `data:` URL or `http(s):` URL.
   * Populated from file upload or attachment blob snapshot.
   */
  logoUrl: string;
  /** Optional IndexedDB attachment id used as the logo source. */
  logoAttachmentId: string | null;
  /** Footer line printed on every sheet / presentation chrome. */
  footer: string;
  drawnBy: string;
  checkedBy: string;
  /** Extra subtitle under the sheet label (e.g. revision). */
  sheetSubtitle: string;
  /** Client / customer block for the title block. */
  clientBlock: string;
  /** Project / job reference string. */
  projectRef: string;
  /** When true, presentation chrome shows shop logo + name + footer. */
  showOnPresentation: boolean;
}

export function defaultPresentationBranding(): PresentationBranding {
  return {
    shopName: "",
    logoUrl: "",
    logoAttachmentId: null,
    footer: "",
    drawnBy: "",
    checkedBy: "",
    sheetSubtitle: "",
    clientBlock: "",
    projectRef: "",
    showOnPresentation: true,
  };
}

export function normalizePresentationBranding(
  raw: unknown,
): PresentationBranding {
  const base = defaultPresentationBranding();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Record<string, unknown>;
  return {
    shopName: typeof r.shopName === "string" ? r.shopName : base.shopName,
    logoUrl: typeof r.logoUrl === "string" ? r.logoUrl : base.logoUrl,
    logoAttachmentId:
      typeof r.logoAttachmentId === "string" && r.logoAttachmentId.trim()
        ? r.logoAttachmentId.trim()
        : null,
    footer: typeof r.footer === "string" ? r.footer : base.footer,
    drawnBy: typeof r.drawnBy === "string" ? r.drawnBy : base.drawnBy,
    checkedBy: typeof r.checkedBy === "string" ? r.checkedBy : base.checkedBy,
    sheetSubtitle:
      typeof r.sheetSubtitle === "string" ? r.sheetSubtitle : base.sheetSubtitle,
    clientBlock:
      typeof r.clientBlock === "string" ? r.clientBlock : base.clientBlock,
    projectRef:
      typeof r.projectRef === "string" ? r.projectRef : base.projectRef,
    showOnPresentation:
      typeof r.showOnPresentation === "boolean"
        ? r.showOnPresentation
        : base.showOnPresentation,
  };
}

export function brandingHasContent(b: PresentationBranding): boolean {
  return Boolean(
    b.shopName.trim() ||
      b.logoUrl.trim() ||
      b.logoAttachmentId ||
      b.footer.trim() ||
      b.drawnBy.trim() ||
      b.checkedBy.trim() ||
      b.sheetSubtitle.trim() ||
      b.clientBlock.trim() ||
      b.projectRef.trim(),
  );
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Resolve a printable logo `src` (data URL or http(s)). */
export function resolveBrandingLogoSrc(
  branding: PresentationBranding,
): string | null {
  const url = branding.logoUrl.trim();
  if (!url) return null;
  if (
    url.startsWith("data:image/") ||
    url.startsWith("https://") ||
    url.startsWith("http://")
  ) {
    return url;
  }
  return null;
}

export type TitleBlockContext = {
  projectName: string;
  roomName?: string;
  sheetLabel: string;
  stamp?: string;
  extraMeta?: string;
  /**
   * Optional scale line for plan/elev sheets (Wave 11 scale chrome).
   * Shown in the title-block fields so branding stays scale-aware.
   */
  scaleLabel?: string;
};

/** CSS shared by print / tech sheets for branded title blocks. */
export function buildTitleBlockCss(): string {
  return `
  .sc-title-block {
    display: grid;
    grid-template-columns: auto 1fr auto;
    gap: 0.75rem 1rem;
    align-items: center;
    border: 1px solid #bbb;
    background: #fafbfc;
    padding: 0.45rem 0.65rem;
    margin: 0 0 0.65rem;
  }
  .sc-title-block-logo {
    width: 64px; height: 48px;
    display: flex; align-items: center; justify-content: center;
  }
  .sc-title-block-logo img {
    max-width: 64px; max-height: 48px; object-fit: contain;
  }
  .sc-title-block-logo.empty { display: none; }
  .sc-title-block-main h1 {
    font-size: 14pt; margin: 0 0 0.15rem; font-weight: 650;
  }
  .sc-title-block-main h2 {
    font-size: 11pt; margin: 0; color: #333; font-weight: 600;
  }
  .sc-title-block-shop {
    font-size: 10pt; color: #222; margin: 0 0 0.2rem; font-weight: 600;
  }
  .sc-title-block-sub {
    font-size: 9pt; color: #555; margin: 0.15rem 0 0;
  }
  .sc-title-block-fields {
    font-size: 8.5pt; color: #333; text-align: right;
    min-width: 11rem; line-height: 1.35;
  }
  .sc-title-block-fields div { margin: 0; }
  .sc-title-block-fields .lbl { color: #666; }
  .sc-sheet-footer {
    margin-top: 0.75rem;
    padding-top: 0.35rem;
    border-top: 1px solid #ccc;
    font-size: 8.5pt;
    color: #444;
    display: flex;
    justify-content: space-between;
    gap: 1rem;
  }
  .sc-sheet-footer .honesty { color: #888; font-size: 7.5pt; }
`;
}

/**
 * HTML fragment: branded title block for a print sheet.
 * Falls back to a simple project/sheet header when branding is empty.
 */
export function buildTitleBlockHtml(
  branding: PresentationBranding,
  ctx: TitleBlockContext,
): string {
  const stamp = ctx.stamp ?? new Date().toLocaleString();
  const logoSrc = resolveBrandingLogoSrc(branding);
  const shop = branding.shopName.trim();
  const subtitle = branding.sheetSubtitle.trim();
  const logoCell = logoSrc
    ? `<div class="sc-title-block-logo"><img src="${escapeHtml(logoSrc)}" alt="${escapeHtml(shop || "Logo")}"/></div>`
    : `<div class="sc-title-block-logo empty" aria-hidden="true"></div>`;

  const fieldRows: string[] = [];
  if (branding.clientBlock.trim()) {
    fieldRows.push(
      `<div><span class="lbl">Client</span> ${escapeHtml(branding.clientBlock.trim())}</div>`,
    );
  }
  if (branding.projectRef.trim()) {
    fieldRows.push(
      `<div><span class="lbl">Ref</span> ${escapeHtml(branding.projectRef.trim())}</div>`,
    );
  }
  if (branding.drawnBy.trim()) {
    fieldRows.push(
      `<div><span class="lbl">Drawn</span> ${escapeHtml(branding.drawnBy.trim())}</div>`,
    );
  }
  if (branding.checkedBy.trim()) {
    fieldRows.push(
      `<div><span class="lbl">Checked</span> ${escapeHtml(branding.checkedBy.trim())}</div>`,
    );
  }
  if (ctx.roomName?.trim()) {
    fieldRows.push(
      `<div><span class="lbl">Room</span> ${escapeHtml(ctx.roomName.trim())}</div>`,
    );
  }
  if (ctx.scaleLabel?.trim()) {
    fieldRows.push(
      `<div><span class="lbl">Scale</span> ${escapeHtml(ctx.scaleLabel.trim())}</div>`,
    );
  }
  fieldRows.push(
    `<div><span class="lbl">Date</span> ${escapeHtml(stamp)}</div>`,
  );
  if (ctx.extraMeta?.trim()) {
    fieldRows.push(`<div>${escapeHtml(ctx.extraMeta.trim())}</div>`);
  }

  return `<header class="sc-title-block" data-print-title-block="1">
  ${logoCell}
  <div class="sc-title-block-main">
    ${shop ? `<p class="sc-title-block-shop">${escapeHtml(shop)}</p>` : ""}
    <h1>${escapeHtml(ctx.projectName)}</h1>
    <h2>${escapeHtml(ctx.sheetLabel)}</h2>
    ${subtitle ? `<p class="sc-title-block-sub">${escapeHtml(subtitle)}</p>` : ""}
  </div>
  <div class="sc-title-block-fields">${fieldRows.join("")}</div>
</header>`;
}

/** Footer fragment for print sheets (shop footer + honesty). */
export function buildSheetFooterHtml(
  branding: PresentationBranding,
  honesty = LOCAL_BRANDING_HONESTY,
): string {
  const footer = branding.footer.trim();
  const shop = branding.shopName.trim();
  const left =
    footer ||
    (shop ? `${shop} · StudioCAD print sheet` : "StudioCAD print sheet");
  return `<footer class="sc-sheet-footer">
  <span>${escapeHtml(left)}</span>
  <span class="honesty">${escapeHtml(honesty)}</span>
</footer>`;
}

/** Read a File as a data URL (for logo upload). */
export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () =>
      reject(reader.error ?? new Error("Could not read logo file"));
    reader.readAsDataURL(file);
  });
}

/** Convert a Blob to a data URL. */
export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () =>
      reject(reader.error ?? new Error("Could not read logo blob"));
    reader.readAsDataURL(blob);
  });
}

export function isLogoDataUrlWithinLimit(dataUrl: string): boolean {
  return dataUrl.length <= MAX_LOGO_DATA_URL_CHARS;
}
