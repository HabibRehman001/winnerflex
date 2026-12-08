/**
 * Plan / elevation print + viewport scale bar and north arrow (Wave 11).
 *
 * Honesty: local StudioCAD sheet chrome only — not survey-grade compass /
 * Flex Cloud title-block templates. Plan +Y is treated as north (demo
 * wall-north); SVG Y grows downward so north points toward the bottom of
 * an unflipped plan view.
 */

import {
  formatLengthMm,
  type DisplayUnit,
  type QuoteLocaleCode,
} from "./globalSettingsStore.js";

export const PRINT_SCALE_CHROME_HONESTY =
  "Local plan/elev print chrome (scale bar + north) — not survey-grade compass or Flex Cloud sheet templates.";

/** Nice bar lengths (mm) for architectural scale bars. */
const NICE_LENGTHS_MM = [
  100, 200, 250, 500, 1000, 1500, 2000, 2500, 5000, 10000,
] as const;

export type ScaleChromeKind = "plan" | "elevation";

export type ScaleBarModel = {
  /** World / model length represented by the bar (mm). */
  lengthMm: number;
  /** Human label for that length (units-aware). */
  lengthLabel: string;
  /** Approximate representative ratio denominator (1:N). */
  ratioN: number;
  /** Short ratio text e.g. `1:50`. */
  ratioLabel: string;
};

export type PrintScaleChromeOptions = {
  kind: ScaleChromeKind;
  /** Preferred bar length before snapping to a nice value. */
  preferredLengthMm?: number;
  /**
   * Pixels (or SVG user units) per model millimetre.
   * Plan: live view.scale; elevation: elev SVG scale (~0.14).
   */
  pxPerMm?: number;
  displayUnit?: DisplayUnit;
  locale?: QuoteLocaleCode;
  /** Include north arrow (plan only by default). */
  includeNorth?: boolean;
  /** Optional scale text already shown in the title block. */
  titleBlockAware?: boolean;
};

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Snap a preferred length to a readable scale-bar length. */
export function pickNiceLengthMm(preferredMm: number): number {
  const target =
    Number.isFinite(preferredMm) && preferredMm > 0 ? preferredMm : 1000;
  let best: number = NICE_LENGTHS_MM[4]!;
  let bestScore = Infinity;
  for (const n of NICE_LENGTHS_MM) {
    const score = Math.abs(Math.log(n / target));
    if (score < bestScore) {
      best = n;
      bestScore = score;
    }
  }
  return best;
}

/**
 * Approximate print/screen ratio denominator from px-per-mm.
 * Uses ~96 CSS px/inch (0.264583 mm/px) so 1:N ≈ paper mm per model mm.
 */
export function estimateRatioN(pxPerMm: number): number {
  if (!Number.isFinite(pxPerMm) || pxPerMm <= 0) return 50;
  const mmPerCssPx = 25.4 / 96;
  const paperMmPerModelMm = pxPerMm * mmPerCssPx;
  const n = 1 / paperMmPerModelMm;
  if (!Number.isFinite(n) || n < 1) return 1;
  // Round to a friendly architectural step.
  const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000];
  let best = Math.round(n);
  let bestScore = Infinity;
  for (const s of steps) {
    const score = Math.abs(Math.log(s / n));
    if (score < bestScore) {
      best = s;
      bestScore = score;
    }
  }
  // Also allow nearby round values for mid ratios.
  if (n > 10 && bestScore > 0.15) {
    best = Math.max(1, Math.round(n / 5) * 5);
  }
  return Math.max(1, best);
}

export function buildScaleBarModel(
  opts: {
    preferredLengthMm?: number;
    pxPerMm?: number;
    displayUnit?: DisplayUnit;
    locale?: QuoteLocaleCode;
  } = {},
): ScaleBarModel {
  const lengthMm = pickNiceLengthMm(opts.preferredLengthMm ?? 1000);
  const ratioN = estimateRatioN(opts.pxPerMm ?? 0.2);
  return {
    lengthMm,
    lengthLabel: formatLengthMm(
      lengthMm,
      opts.displayUnit ?? "mm",
      opts.locale ?? "en",
    ),
    ratioN,
    ratioLabel: `1:${ratioN}`,
  };
}

/** Compact title-block scale field (branding-aware). */
export function formatScaleTitleField(model: ScaleBarModel): string {
  return `Scale ${model.ratioLabel} · bar ${model.lengthLabel}`;
}

/** CSS for print-sheet scale / north chrome (pairs with title block). */
export function buildPrintScaleChromeCss(): string {
  return `
  .sc-sheet-chrome {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1rem;
    margin: 0.35rem 0 0.5rem;
    padding: 0.35rem 0.45rem;
    border: 1px solid #ccc;
    background: #f7f8fa;
  }
  .sc-sheet-chrome.title-block-aware {
    margin-top: 0;
    border-top: 0;
    border-color: #bbb;
  }
  .sc-scale-bar {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    min-width: 8rem;
  }
  .sc-scale-bar-track {
    display: flex;
    height: 8px;
    width: 50mm;
    max-width: 100%;
    border: 1px solid #222;
    background: repeating-linear-gradient(
      90deg,
      #222 0,
      #222 50%,
      #fff 50%,
      #fff 100%
    );
    background-size: 25% 100%;
  }
  .sc-scale-bar-meta {
    font-size: 8.5pt;
    color: #333;
    display: flex;
    justify-content: space-between;
    gap: 0.75rem;
  }
  .sc-scale-bar-meta .ratio { font-weight: 650; }
  .sc-north-arrow {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.1rem;
    min-width: 2.5rem;
  }
  .sc-north-arrow svg { display: block; }
  .sc-north-arrow .lbl {
    font-size: 8pt;
    font-weight: 700;
    letter-spacing: 0.04em;
    color: #222;
  }
  .sc-sheet-chrome .honesty-mini {
    font-size: 7pt;
    color: #888;
    max-width: 14rem;
    text-align: right;
    line-height: 1.25;
  }
`;
}

/**
 * Inline SVG north arrow.
 * Tip points down (+Y) to match CadShell plan world (wall-north at higher Y;
 * SVG Y grows downward so plan north is toward the bottom of an unflipped view).
 */
export function buildNorthArrowSvgMarkup(size = 36): string {
  const s = Math.max(24, Math.round(size));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 40 40" aria-hidden="true">
  <circle cx="20" cy="20" r="18" fill="#fff" stroke="#222" stroke-width="1.4"/>
  <path d="M20 34 L26 12 L20 16 L14 12 Z" fill="#1a1f24"/>
  <text x="20" y="28" text-anchor="middle" font-size="9" font-weight="700" fill="#fff" font-family="Segoe UI, system-ui, sans-serif">N</text>
</svg>`;
}

/**
 * HTML fragment: scale bar (+ optional north) for plan/elev print sheets.
 * Designed to sit directly under the branded title block.
 */
export function buildPrintScaleChromeHtml(
  opts: PrintScaleChromeOptions,
): string {
  const model = buildScaleBarModel({
    preferredLengthMm: opts.preferredLengthMm,
    pxPerMm: opts.pxPerMm,
    displayUnit: opts.displayUnit,
    locale: opts.locale,
  });
  const includeNorth =
    opts.includeNorth ?? opts.kind === "plan";
  const awareClass = opts.titleBlockAware ? " title-block-aware" : "";
  const north = includeNorth
    ? `<div class="sc-north-arrow" title="Plan +Y = north (local)">
        ${buildNorthArrowSvgMarkup(34)}
        <span class="lbl">N</span>
      </div>`
    : `<div class="sc-north-arrow" aria-hidden="true"></div>`;

  return `<div class="sc-sheet-chrome${awareClass}" data-print-scale-chrome="${escapeHtml(opts.kind)}">
  ${north}
  <div class="sc-scale-bar">
    <div class="sc-scale-bar-track" role="img" aria-label="Scale bar ${escapeHtml(model.lengthLabel)}"></div>
    <div class="sc-scale-bar-meta">
      <span>0</span>
      <span class="ratio">${escapeHtml(model.ratioLabel)}</span>
      <span>${escapeHtml(model.lengthLabel)}</span>
    </div>
  </div>
  <div class="honesty-mini">${escapeHtml(PRINT_SCALE_CHROME_HONESTY)}</div>
</div>`;
}

/** Preferred bar length from room / wall span (¼ of span, clamped). */
export function preferredBarLengthFromSpanMm(spanMm: number): number {
  if (!Number.isFinite(spanMm) || spanMm <= 0) return 1000;
  return Math.max(100, Math.min(5000, spanMm * 0.25));
}
