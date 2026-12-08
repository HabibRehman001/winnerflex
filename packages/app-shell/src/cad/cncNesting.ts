/**
 * Simple 2D rectangle nesting for CNC cut-list panels.
 *
 * Honesty: shelf / first-fit decreasing pack on stock boards — not full CAM,
 * toolpaths, machine post, grain-aware nesting, or CNC controller output.
 */

import {
  buildCncCutList,
  downloadText,
  type CncCutRow,
  type CncPanelKind,
} from "./exportCad.js";
import { getCadScene } from "./sceneStore.js";
import type { CadScene } from "./sceneTypes.js";

/** Common EU particleboard blank (mm). Editable in the nest dialog. */
export const DEFAULT_NEST_SHEET_WIDTH_MM = 2800;
export const DEFAULT_NEST_SHEET_HEIGHT_MM = 2070;
/** Default saw kerf / gap between panels (mm). */
export const DEFAULT_NEST_KERF_MM = 4;

export const CNC_NEST_HONESTY =
  "Simple 2D rectangle nest preview on stock boards — not full CAM, toolpaths, or machine post.";

export type NestPiece = {
  id: string;
  partCode: string;
  panel: CncPanelKind;
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
  cabinetId: string;
  comment: string;
  sourceRowIndex: number;
  pieceIndex: number;
};

export type NestPlacement = NestPiece & {
  sheetIndex: number;
  xMm: number;
  yMm: number;
  placedW: number;
  placedH: number;
  rotated: boolean;
};

export type NestSheet = {
  index: number;
  widthMm: number;
  heightMm: number;
  placements: NestPlacement[];
  usedAreaMm2: number;
};

export type NestOptions = {
  sheetWidthMm?: number;
  sheetHeightMm?: number;
  kerfMm?: number;
  allowRotate?: boolean;
};

export type NestResult = {
  sheets: NestSheet[];
  sheetWidthMm: number;
  sheetHeightMm: number;
  kerfMm: number;
  allowRotate: boolean;
  pieceCount: number;
  unplaced: NestPiece[];
  totalPanelAreaMm2: number;
  totalSheetAreaMm2: number;
};

type Shelf = {
  y: number;
  height: number;
  x: number;
};

type Orient = { w: number; h: number; rotated: boolean };

function csvEscape(s: string): string {
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function safeName(scene: CadScene): string {
  return scene.projectName.replace(/\s+/g, "_") || "scene";
}

function clampPositive(n: number, fallback: number): number {
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** Expand cut-list qty into individual nest rectangles. */
export function expandCutListToPieces(rows: CncCutRow[]): NestPiece[] {
  const pieces: NestPiece[] = [];
  rows.forEach((row, sourceRowIndex) => {
    const qty = Math.max(0, Math.floor(row.qty));
    for (let pieceIndex = 0; pieceIndex < qty; pieceIndex++) {
      pieces.push({
        id: `${row.cabinetId}:${row.panel}:${sourceRowIndex}:${pieceIndex}`,
        partCode: row.partCode,
        panel: row.panel,
        widthMm: Math.max(0, row.widthMm),
        heightMm: Math.max(0, row.heightMm),
        thicknessMm: row.thicknessMm,
        cabinetId: row.cabinetId,
        comment: row.comment,
        sourceRowIndex,
        pieceIndex,
      });
    }
  });
  return pieces;
}

function orientations(
  piece: NestPiece,
  sheetW: number,
  sheetH: number,
  allowRotate: boolean,
): Orient[] {
  const base: Orient[] = [
    { w: piece.widthMm, h: piece.heightMm, rotated: false },
  ];
  if (allowRotate && piece.widthMm !== piece.heightMm) {
    base.push({ w: piece.heightMm, h: piece.widthMm, rotated: true });
  }
  return base.filter((o) => o.w <= sheetW && o.h <= sheetH);
}

/**
 * Shelf / first-fit decreasing packer.
 * Pieces sorted by max(side) desc; try existing shelves then open a new shelf.
 */
export function nestRectangles(
  pieces: NestPiece[],
  options: NestOptions = {},
): NestResult {
  const sheetWidthMm = clampPositive(
    options.sheetWidthMm ?? DEFAULT_NEST_SHEET_WIDTH_MM,
    DEFAULT_NEST_SHEET_WIDTH_MM,
  );
  const sheetHeightMm = clampPositive(
    options.sheetHeightMm ?? DEFAULT_NEST_SHEET_HEIGHT_MM,
    DEFAULT_NEST_SHEET_HEIGHT_MM,
  );
  const kerfMm = Math.max(0, options.kerfMm ?? DEFAULT_NEST_KERF_MM);
  const allowRotate = options.allowRotate !== false;

  const sorted = [...pieces].sort((a, b) => {
    const am = Math.max(a.widthMm, a.heightMm);
    const bm = Math.max(b.widthMm, b.heightMm);
    if (bm !== am) return bm - am;
    return b.widthMm * b.heightMm - a.widthMm * a.heightMm;
  });

  type SheetState = NestSheet & { shelves: Shelf[] };
  const sheets: SheetState[] = [];
  const unplaced: NestPiece[] = [];

  type Slot = {
    xMm: number;
    yMm: number;
    placedW: number;
    placedH: number;
    rotated: boolean;
  };

  const tryPlaceOnSheet = (
    sheet: SheetState,
    orient: Orient,
  ): Slot | null => {
    const needW = orient.w;
    const needH = orient.h;
    for (const shelf of sheet.shelves) {
      if (needH > shelf.height + 1e-6) continue;
      if (shelf.x + needW > sheet.widthMm + 1e-6) continue;
      const slot: Slot = {
        xMm: shelf.x,
        yMm: shelf.y,
        placedW: needW,
        placedH: needH,
        rotated: orient.rotated,
      };
      shelf.x += needW + kerfMm;
      return slot;
    }
    const last = sheet.shelves[sheet.shelves.length - 1];
    const nextY = last ? last.y + last.height + kerfMm : 0;
    if (nextY + needH > sheet.heightMm + 1e-6) return null;
    if (needW > sheet.widthMm + 1e-6) return null;
    const shelf: Shelf = { y: nextY, height: needH, x: 0 };
    sheet.shelves.push(shelf);
    shelf.x = needW + kerfMm;
    return {
      xMm: 0,
      yMm: nextY,
      placedW: needW,
      placedH: needH,
      rotated: orient.rotated,
    };
  };

  const toPlacement = (
    piece: NestPiece,
    sheetIndex: number,
    slot: Slot,
  ): NestPlacement => ({
    ...piece,
    sheetIndex,
    xMm: slot.xMm,
    yMm: slot.yMm,
    placedW: slot.placedW,
    placedH: slot.placedH,
    rotated: slot.rotated,
  });

  for (const piece of sorted) {
    if (piece.widthMm <= 0 || piece.heightMm <= 0) {
      unplaced.push(piece);
      continue;
    }
    const orients = orientations(piece, sheetWidthMm, sheetHeightMm, allowRotate);
    if (orients.length === 0) {
      unplaced.push(piece);
      continue;
    }
    // Prefer taller-first on a sheet (better shelf reuse).
    orients.sort((a, b) => b.h - a.h || b.w - a.w);

    let placed: NestPlacement | null = null;
    for (const sheet of sheets) {
      for (const orient of orients) {
        const slot = tryPlaceOnSheet(sheet, orient);
        if (slot) {
          placed = toPlacement(piece, sheet.index, slot);
          sheet.placements.push(placed);
          sheet.usedAreaMm2 += orient.w * orient.h;
          break;
        }
      }
      if (placed) break;
    }

    if (!placed) {
      const sheet: SheetState = {
        index: sheets.length,
        widthMm: sheetWidthMm,
        heightMm: sheetHeightMm,
        placements: [],
        usedAreaMm2: 0,
        shelves: [],
      };
      // Prefer first viable orient on a fresh board.
      let slot: Slot | null = null;
      let usedOrient = orients[0]!;
      for (const orient of orients) {
        slot = tryPlaceOnSheet(sheet, orient);
        if (slot) {
          usedOrient = orient;
          break;
        }
      }
      if (!slot) {
        unplaced.push(piece);
        continue;
      }
      placed = toPlacement(piece, sheet.index, slot);
      sheet.placements.push(placed);
      sheet.usedAreaMm2 += usedOrient.w * usedOrient.h;
      sheets.push(sheet);
    }
  }

  const placedAreaMm2 = sheets.reduce((sum, s) => sum + s.usedAreaMm2, 0);
  const totalSheetAreaMm2 = sheets.length * sheetWidthMm * sheetHeightMm;

  return {
    sheets: sheets.map(({ shelves: _s, ...rest }) => rest),
    sheetWidthMm,
    sheetHeightMm,
    kerfMm,
    allowRotate,
    pieceCount: pieces.length,
    unplaced,
    totalPanelAreaMm2: placedAreaMm2,
    totalSheetAreaMm2,
  };
}

/** Build nest from current (or given) scene cut list. */
export function nestSceneCutList(
  scene: CadScene = getCadScene(),
  options: NestOptions = {},
): NestResult {
  const rows = buildCncCutList(scene);
  return nestRectangles(expandCutListToPieces(rows), options);
}

export function nestUtilizationPct(result: NestResult): number {
  if (result.totalSheetAreaMm2 <= 0) return 0;
  return Math.round(
    (1000 * result.totalPanelAreaMm2) / result.totalSheetAreaMm2,
  ) / 10;
}

/** Nest layout CSV — separate from the classic cut-list CNC CSV. */
export function nestResultToCsv(
  result: NestResult,
  scene: CadScene,
  pathHint: string,
): string {
  const preamble = [
    `# StudioCAD CNC nest layout — ${CNC_NEST_HONESTY}`,
    `# Project: ${scene.projectName}`,
    `# Export: ${pathHint}`,
    `# Sheet: ${result.sheetWidthMm}×${result.sheetHeightMm} mm · kerf ${result.kerfMm} mm · rotate ${result.allowRotate ? "yes" : "no"}`,
    `# Sheets: ${result.sheets.length} · pieces: ${result.pieceCount} · unplaced: ${result.unplaced.length} · util ~${nestUtilizationPct(result)}%`,
  ];
  const header =
    "Sheet,X_mm,Y_mm,Width_mm,Height_mm,Rotated,Item.PartCodes,Panel,Thickness_mm,CabinetId,PieceId,Item.Comment";
  const body: string[] = [];
  for (const sheet of result.sheets) {
    for (const p of sheet.placements) {
      body.push(
        [
          String(p.sheetIndex + 1),
          String(Math.round(p.xMm)),
          String(Math.round(p.yMm)),
          String(Math.round(p.placedW)),
          String(Math.round(p.placedH)),
          p.rotated ? "1" : "0",
          csvEscape(p.partCode),
          p.panel,
          String(p.thicknessMm),
          csvEscape(p.cabinetId),
          csvEscape(p.id),
          csvEscape(p.comment),
        ].join(","),
      );
    }
  }
  for (const u of result.unplaced) {
    body.push(
      [
        "UNPLACED",
        "",
        "",
        String(Math.round(u.widthMm)),
        String(Math.round(u.heightMm)),
        "0",
        csvEscape(u.partCode),
        u.panel,
        String(u.thicknessMm),
        csvEscape(u.cabinetId),
        csvEscape(u.id),
        csvEscape(u.comment),
      ].join(","),
    );
  }
  return `${preamble.join("\n")}\n${header}\n${body.join("\n")}\n`;
}

export function exportCncNestCsv(
  scene: CadScene = getCadScene(),
  options: NestOptions = {},
): string {
  const pathHint = `${safeName(scene)}_CNC_nest.csv`;
  const result = nestSceneCutList(scene, options);
  downloadText(
    nestResultToCsv(result, scene, pathHint),
    pathHint,
    "text/csv;charset=utf-8",
  );
  return pathHint;
}

const PANEL_FILL: Record<CncPanelKind, string> = {
  Left: "#c8d6e5",
  Right: "#b8e1dd",
  Top: "#f7d794",
  Bottom: "#e8c4a2",
  Back: "#d5d8dc",
  Shelf: "#a8e6cf",
};

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** SVG preview for one stock board (mm units). */
export function nestSheetToSvg(
  sheet: NestSheet,
  opts?: { title?: string; honesty?: string },
): string {
  const pad = 40;
  const w = sheet.widthMm;
  const h = sheet.heightMm;
  const vbW = w + pad * 2;
  const vbH = h + pad * 2 + 36;
  const title = opts?.title ?? `Sheet ${sheet.index + 1}`;
  const honesty = opts?.honesty ?? CNC_NEST_HONESTY;
  const rects = sheet.placements
    .map((p) => {
      const label = `${escapeXml(p.panel)} ${Math.round(p.placedW)}×${Math.round(p.placedH)}`;
      const fill = PANEL_FILL[p.panel] ?? "#dde1e6";
      const tx = p.xMm + pad + 4;
      const ty = p.yMm + pad + 14;
      return [
        `<rect x="${p.xMm + pad}" y="${p.yMm + pad}" width="${p.placedW}" height="${p.placedH}" fill="${fill}" stroke="#4a5560" stroke-width="1.5"/>`,
        `<text x="${tx}" y="${ty}" font-size="14" font-family="Segoe UI, sans-serif" fill="#2d3740">${label}</text>`,
        p.rotated
          ? `<text x="${tx}" y="${ty + 16}" font-size="11" font-family="Segoe UI, sans-serif" fill="#666">rot 90°</text>`
          : "",
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${vbW}" height="${vbH}" viewBox="0 0 ${vbW} ${vbH}">
  <title>${escapeXml(title)}</title>
  <rect x="0" y="0" width="${vbW}" height="${vbH}" fill="#f4f5f7"/>
  <text x="${pad}" y="22" font-size="16" font-weight="600" font-family="Segoe UI, sans-serif" fill="#2d3740">${escapeXml(title)} — ${w}×${h} mm</text>
  <rect x="${pad}" y="${pad}" width="${w}" height="${h}" fill="#fff" stroke="#5a6570" stroke-width="2"/>
  ${rects}
  <text x="${pad}" y="${h + pad + 28}" font-size="11" font-family="Segoe UI, sans-serif" fill="#666">${escapeXml(honesty)}</text>
</svg>
`;
}

export function nestResultToSvgBundle(result: NestResult): string {
  if (result.sheets.length === 0) {
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="480" height="120" viewBox="0 0 480 120">
  <rect width="480" height="120" fill="#f4f5f7"/>
  <text x="24" y="56" font-size="14" font-family="Segoe UI, sans-serif" fill="#2d3740">No panels to nest (empty cut list).</text>
  <text x="24" y="80" font-size="11" font-family="Segoe UI, sans-serif" fill="#666">${escapeXml(CNC_NEST_HONESTY)}</text>
</svg>
`;
  }
  // Multi-sheet: stack vertically with gaps.
  const gap = 48;
  const pad = 40;
  const sheetSvgInner = result.sheets.map((sheet) => {
    const yOff =
      sheet.index *
      (sheet.heightMm + pad * 2 + 36 + gap);
    const inner = nestSheetToSvg(sheet)
      .replace(/^<\?xml[^>]*>\s*/u, "")
      .replace(/^<svg[^>]*>/u, "")
      .replace(/<\/svg>\s*$/u, "");
    return `<g transform="translate(0, ${yOff})">${inner}</g>`;
  });
  const maxW =
    result.sheetWidthMm + pad * 2;
  const totalH =
    result.sheets.length * (result.sheetHeightMm + pad * 2 + 36) +
    Math.max(0, result.sheets.length - 1) * gap;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${maxW}" height="${totalH}" viewBox="0 0 ${maxW} ${totalH}">
  <title>CNC nest preview</title>
  ${sheetSvgInner.join("\n")}
</svg>
`;
}

export function exportCncNestSvg(
  scene: CadScene = getCadScene(),
  options: NestOptions = {},
): string {
  const pathHint = `${safeName(scene)}_CNC_nest.svg`;
  const result = nestSceneCutList(scene, options);
  downloadText(
    nestResultToSvgBundle(result),
    pathHint,
    "image/svg+xml;charset=utf-8",
  );
  return pathHint;
}
