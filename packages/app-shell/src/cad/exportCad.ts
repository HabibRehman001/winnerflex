/**
 * CAD export helpers — BOM CSV, scene JSON, plan PNG, DXF R12 plan, CNC cut-list CSV,
 * glTF/GLB (model-io), IFC lite, room JSON, multi-page print sheets (plan + elevation + quote),
 * and Export all tech pack (furniture + install + worktop + covering + fitting + quote + hardware).
 * Nest preview / nest CSV+SVG live in cncNesting.ts (does not alter cut-list CSV shape).
 *
 * RE string names cited in headers / comments (from drawing.dll / CatalogueBrowser /
 * winprint.dll string samples — clean-room use as labels only):
 * - DrawingExporter::ExportFile: Start (exportPath: %s)
 * - DrawingExporter::ExportFile: Exporting file...
 * - DrawingExporter::ExportFile: No objects to export.
 * - DrawingExporter::ExportFile: Export completed!
 * - DrawingExporter::ExportFile: End
 * - ExportArcsInDxf
 * - AsciiExportEngine::DoExport
 * - Item.PartCodes / Item.Comment
 */

import {
  inspectStaticAsset,
  writeModelFile,
  type GltfFormat,
  type StaticAsset,
  type StaticPrimitive,
} from "@studiocad/model-io";
import {
  buildDimensionChains,
  getSceneInstallDimStyle,
} from "./dimensions.js";
import {
  applyInstallDimStyleOffset,
  installDimLineHtmlAttrs,
  installDimTerminatorsHtml,
  resolveInstallDimStylePreset,
} from "./installDimStyles.js";
import {
  formatLengthFromSettings,
  getAppPrefsSnapshot,
} from "./globalSettingsStore.js";
import {
  buildPrintScaleChromeCss,
  buildPrintScaleChromeHtml,
  buildScaleBarModel,
  formatScaleTitleField,
  preferredBarLengthFromSpanMm,
} from "./printScaleChrome.js";
import { roomBounds } from "./demoKitchen.js";
import {
  pipeLengthMm,
  referencePointLeader,
  resolveInstallMount,
  resolveInstallWorldPos,
} from "./install.js";
import {
  formatOptionCodesSuffix,
  optionCodesForObject,
} from "./articleOptions.js";
import {
  buildQuoteCsvDraftFile,
  buildQuoteHtmlDraftFile,
  buildSimpleQuoteHtml,
  type EmailDraftFile,
} from "./emailDraft.js";
import {
  buildQuoteLinesFromScene,
  buildQuotePaymentScheduleHtml,
  buildQuoteTotalsTableHtml,
  buildSalesOrderHtml,
  computeQuoteTotals,
  exportSalesOrderPack,
  formatOfferMoney,
  printAndExportSalesOrderPack,
  printSalesOrder,
  quoteTotalsToCsv,
  type OfferPricingState,
  type SalesOrderPrintInput,
  type SceneQuoteTotals,
} from "./quoteModel.js";
import { getCadScene, objectKindLayer } from "./sceneStore.js";
import type {
  Annotation,
  CadScene,
  InstallSymbol,
  PlanLayerVisibility,
  SceneObject,
  Vec2,
  Wall,
} from "./sceneTypes.js";
import {
  annotationDisplayText,
  INSTALL_KIND_LABELS,
  PIPE_MEDIA_LABELS,
  resolveAnnotationKind,
  resolveAnnotationView,
} from "./sceneTypes.js";
import {
  coveringKindLabel,
  listCoveringObjects,
} from "./covering.js";
import {
  layersForTechSheet,
  type TechSheetTemplateId,
} from "./layerPresets.js";
import {
  buildSheetFooterHtml,
  buildTitleBlockCss,
  buildTitleBlockHtml,
  defaultPresentationBranding,
  getActiveQuoteLocale,
  normalizePresentationBranding,
  quotePrintT,
  techSheetTitle,
  type PresentationBranding,
  type QuoteLocaleId,
} from "./printSheets.js";
import {
  DELIVERY_CHECK_CATEGORIES,
  DELIVERY_CHECK_CATEGORY_LABELS,
  DELIVERY_CHECKLIST_HONESTY,
  createEmptyDeliveryChecklist,
  useShellModulesStore,
  type DeliveryChecklistDoc,
} from "./shellModulesStore.js";
import {
  buildWorktopManufacturingCutouts,
  buildWorktopManufacturingJoints,
  buildWorktopManufacturingSchedule,
  cutoutPlanCue,
  dovetailMarkPolyline,
  edgeProfileCueEdges,
  edgeProfilePlanCue,
  objectPlanAabb,
  sideboardPlanFootprint,
  waterfallPlanFootprint,
  WORKTOP_MANUFACTURING_HONESTY,
  WORKTOP_OVERHANG_MM,
  worktopEdgeSegment,
} from "./worktop.js";
import {
  exportSceneIfc,
  exportSceneIfcWithOriginPrompt,
  sceneToIfcLite,
  type IfcExportOptions,
  type IfcExportSummary,
  type IfcWallOriginMode,
} from "./ifcExport.js";
import {
  roomDefinitionToJson,
  sceneToRoomDefinition,
} from "./roomJson.js";
import { buildHardwareFittingsSheetHtml } from "./hardwareFittings.js";

export type { IfcExportOptions, IfcExportSummary, IfcWallOriginMode };
export { exportSceneIfc, exportSceneIfcWithOriginPrompt, sceneToIfcLite };

export type BomRow = {
  code: string;
  description: string;
  kind: string;
  qty: number;
  /** Sum of footprint area (m²) for worktops; else 0. */
  areaM2: number;
  /** Handle / front / appliance option codes. */
  optionCodes?: string[];
};

export type InstallListRow = {
  kind: string;
  code: string;
  name: string;
  xMm: number;
  yMm: number;
  heightMm: number;
  wallId: string;
  wallOffsetMm: string;
  faceOffsetMm: string;
  note: string;
  mount?: string;
  lengthMm?: string;
  diameterMm?: string;
  media?: string;
};

export function rollupBom(scene: CadScene = getCadScene()): BomRow[] {
  const map = new Map<string, BomRow>();
  const bumpBom = (
    code: string,
    description: string,
    kind: string,
    qtyAdd: number,
    areaM2: number,
    opts: string[],
  ) => {
    const prev = map.get(code);
    if (prev) {
      prev.qty += qtyAdd;
      prev.areaM2 += areaM2;
      if (opts.length) {
        const merged = new Set([...(prev.optionCodes ?? []), ...opts]);
        prev.optionCodes = [...merged].sort();
      }
      return;
    }
    map.set(code, {
      code,
      description,
      kind,
      qty: qtyAdd,
      areaM2,
      ...(opts.length ? { optionCodes: opts } : {}),
    });
  };

  for (const o of scene.objects) {
    const code = o.sku ?? o.id;
    const areaM2 =
      o.kind === "worktop" ? (o.width * o.depth) / 1_000_000 : 0;
    const opts = optionCodesForObject(o, scene.objects);
    bumpBom(
      code,
      `${o.description ?? o.name}${formatOptionCodesSuffix(o, scene.objects)}`,
      o.kind,
      1,
      areaM2,
      opts,
    );
    for (const assoc of o.associatedProducts ?? []) {
      const assocCode = assoc.code.trim();
      if (!assocCode) continue;
      const qty = Math.max(1, Math.floor(assoc.qty) || 1);
      const desc =
        assoc.description?.trim() ||
        `${assocCode} (${assoc.role} assoc ← ${code})`;
      bumpBom(
        assocCode,
        `${desc} · assoc ${assoc.role} ← ${code}`,
        `assoc:${assoc.role}`,
        qty,
        0,
        [],
      );
    }
    // Sink/hob cut-out library codes as separate BOM lines (Wave 11).
    if (o.kind === "worktop") {
      for (const c of o.cutouts ?? []) {
        if (!c.code) continue;
        const w = Math.round(c.maxX - c.minX);
        const d = Math.round(c.maxY - c.minY);
        bumpBom(
          c.code,
          `${c.label ?? (c.purpose === "Sink" ? "Sink" : "Hob")} cut-out ${w}×${d} ← ${code}`,
          "worktop-cutout",
          1,
          0,
          [],
        );
      }
    }
  }
  for (const s of scene.installSymbols ?? []) {
    const code = s.code ?? s.id;
    const kind = `install:${s.kind}`;
    const prev = map.get(code);
    if (prev) {
      prev.qty += 1;
    } else {
      map.set(code, {
        code,
        description: s.note
          ? `${s.name} — ${s.note}`
          : s.name || INSTALL_KIND_LABELS[s.kind],
        kind,
        qty: 1,
        areaM2: 0,
      });
    }
  }
  for (const p of scene.pipeRuns ?? []) {
    const code = p.code ?? p.id;
    const lenM = pipeLengthMm(p.points) / 1000;
    const kind = `pipe:${p.media}`;
    const prev = map.get(code);
    if (prev) {
      prev.qty += 1;
      prev.areaM2 += lenM;
    } else {
      map.set(code, {
        code,
        description: `${PIPE_MEDIA_LABELS[p.media]} pipe Ø${p.diameterMm}mm · ${Math.round(pipeLengthMm(p.points))} mm${p.note ? ` — ${p.note}` : ""}`,
        kind,
        qty: 1,
        areaM2: lenM,
      });
    }
  }
  for (const f of scene.wallFeatures ?? []) {
    const code = (f.sku ?? "").trim();
    if (!code) continue;
    const kind = `finish:${f.kind}`;
    const runM =
      f.kind === "wallSkirting"
        ? Math.max(0.01, Math.round((f.widthMm / 1000) * 100) / 100)
        : 0;
    const qty = f.kind === "wallSkirting" ? runM : 1;
    const prev = map.get(code);
    if (prev) {
      prev.qty += qty;
      prev.areaM2 += runM;
    } else {
      map.set(code, {
        code,
        description:
          f.description?.trim() ||
          f.name ||
          `${f.kind} ${Math.round(f.widthMm)}×${Math.round(f.heightMm)}`,
        kind,
        qty,
        areaM2: runM,
      });
    }
  }
  return [...map.values()].sort((a, b) => a.code.localeCompare(b.code));
}

export function buildInstallList(
  scene: CadScene = getCadScene(),
): InstallListRow[] {
  const symbols = (scene.installSymbols ?? []).map((s) => {
    const pos = resolveInstallWorldPos(s, scene.walls);
    return {
      kind: s.kind,
      code: s.code ?? s.id,
      name: s.name,
      xMm: Math.round(pos.x),
      yMm: Math.round(pos.y),
      heightMm: Math.round(s.heightMm),
      wallId: s.wallId ?? "",
      wallOffsetMm:
        typeof s.wallOffsetMm === "number" ? String(Math.round(s.wallOffsetMm)) : "",
      faceOffsetMm:
        typeof s.faceOffsetMm === "number" ? String(Math.round(s.faceOffsetMm)) : "",
      note: s.note ?? "",
      mount: resolveInstallMount(s),
      lengthMm: "",
      diameterMm: "",
      media: "",
    } satisfies InstallListRow;
  });
  const pipes = (scene.pipeRuns ?? []).map((p) => {
    const start = p.points[0] ?? { x: 0, y: 0 };
    return {
      kind: `pipe:${p.media}`,
      code: p.code ?? p.id,
      name: p.name,
      xMm: Math.round(start.x),
      yMm: Math.round(start.y),
      heightMm: Math.round(p.heightMm),
      wallId: "",
      wallOffsetMm: "",
      faceOffsetMm: "",
      note: p.note ?? `${p.route} route`,
      mount: p.route,
      lengthMm: String(Math.round(pipeLengthMm(p.points))),
      diameterMm: String(Math.round(p.diameterMm)),
      media: p.media,
    } satisfies InstallListRow;
  });
  const refs = (scene.installReferencePoints ?? []).map((r) => {
    const leader = referencePointLeader(r, scene.walls, scene.objects);
    return {
      kind: "ref",
      code: r.code ?? r.name,
      name: r.name,
      xMm: Math.round(r.x),
      yMm: Math.round(r.y),
      heightMm: 0,
      wallId: r.wallId ?? leader?.wallId ?? "",
      wallOffsetMm: "",
      faceOffsetMm: leader ? leader.label : "",
      note: r.note ?? (leader ? `→${leader.target} ${leader.label}mm` : ""),
      mount: "datum",
      lengthMm: leader?.label ?? "",
      diameterMm: "",
      media: "",
    } satisfies InstallListRow;
  });
  return [...symbols, ...pipes, ...refs];
}

export function installListToCsv(
  rows: InstallListRow[],
  projectName: string,
): string {
  const lines = [
    `# StudioCAD install list — ${projectName}`,
    "Kind,Code,Name,X_mm,Y_mm,Height_mm,Mount,WallId,WallOffset_mm,FaceOffset_mm,Length_mm,Diameter_mm,Media,Note",
    ...rows.map((r) =>
      [
        csvEscape(r.kind),
        csvEscape(r.code),
        csvEscape(r.name),
        String(r.xMm),
        String(r.yMm),
        String(r.heightMm),
        csvEscape(r.mount ?? ""),
        csvEscape(r.wallId),
        r.wallOffsetMm,
        r.faceOffsetMm,
        r.lengthMm ?? "",
        r.diameterMm ?? "",
        csvEscape(r.media ?? ""),
        csvEscape(r.note),
      ].join(","),
    ),
  ];
  return `${lines.join("\n")}\n`;
}

export function exportInstallCsv(scene: CadScene = getCadScene()) {
  const rows = buildInstallList(scene);
  downloadText(
    installListToCsv(rows, scene.projectName),
    `${safeName(scene)}_INSTALL.csv`,
    "text/csv;charset=utf-8",
  );
}

/** Fitting-plan lite CSV (symbols + pipes + reference points + dim labels). */
export function fittingPlanListToCsv(
  scene: CadScene,
  projectName: string,
): string {
  const rows = buildInstallList(scene);
  const dims = scene.installDimAnnotations ?? [];
  const lines = [
    `# StudioCAD fitting-plan lite — ${projectName}`,
    "# Honesty: local CadShell sheet — not Winner MSA / EANCOM / background ERP",
    "Kind,Code,Name,X_mm,Y_mm,Height_mm,Mount,WallId,WallOffset_mm,FaceOffset_mm,Length_mm,Diameter_mm,Media,Note",
    ...rows.map((r) =>
      [
        csvEscape(r.kind),
        csvEscape(r.code),
        csvEscape(r.name),
        String(r.xMm),
        String(r.yMm),
        String(r.heightMm),
        csvEscape(r.mount ?? ""),
        csvEscape(r.wallId),
        r.wallOffsetMm,
        r.faceOffsetMm,
        r.lengthMm ?? "",
        r.diameterMm ?? "",
        csvEscape(r.media ?? ""),
        csvEscape(r.note),
      ].join(","),
    ),
    "",
    "# Fitting dims",
    "DimId,TargetKind,TargetId,X1,Y1,X2,Y2,Label,WallId",
    ...dims.map((d) =>
      [
        csvEscape(d.id),
        csvEscape(d.targetKind),
        csvEscape(d.targetId),
        String(Math.round(d.x1)),
        String(Math.round(d.y1)),
        String(Math.round(d.x2)),
        String(Math.round(d.y2)),
        csvEscape(d.label),
        csvEscape(d.wallId ?? ""),
      ].join(","),
    ),
  ];
  return `${lines.join("\n")}\n`;
}

export function exportFittingPlanCsv(scene: CadScene = getCadScene()) {
  downloadText(
    fittingPlanListToCsv(scene, scene.projectName),
    `${safeName(scene)}_FITTING_PLAN.csv`,
    "text/csv;charset=utf-8",
  );
}

/** Fitting-plan lite HTML sheet (install symbols + pipes + refs + dims). */
export function buildFittingPlanSheetHtml(
  scene: CadScene = getCadScene(),
): string {
  const layers = layersForTechSheet("install");
  const svg = buildFilteredPlanSvg(scene, layers);
  const schedule = installScheduleRows(scene);
  const dims = scene.installDimAnnotations ?? [];
  const dimStylePreset = resolveInstallDimStylePreset(
    scene.activeInstallDimStyleId,
    scene.installDimStyleLibrary,
  );
  const dimRows =
    dims.length === 0
      ? `<tr><td colspan="5">No fitting dims — run Generate fitting-plan lite</td></tr>`
      : dims
          .map(
            (d) => `<tr>
        <td>${escapeHtml(d.targetKind)}</td>
        <td>${escapeHtml(d.targetId)}</td>
        <td>${Math.round(d.x1)},${Math.round(d.y1)} → ${Math.round(d.x2)},${Math.round(d.y2)}</td>
        <td>${escapeHtml(d.label)}</td>
        <td>${escapeHtml(d.wallId ?? "—")}</td>
      </tr>`,
          )
          .join("");
  const stamp = new Date().toLocaleString();
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>${escapeHtml(scene.projectName)} — fitting-plan lite</title>
<style>${sheetChromeCss()}</style>
</head>
<body>
  <div class="title-block">
    <div>
      <h1>${escapeHtml(scene.projectName)}</h1>
      <h2>Fitting-plan lite</h2>
    </div>
    <p class="meta">StudioCAD · ${escapeHtml(stamp)}<br/>
      Room: ${escapeHtml(scene.roomName)} · Install + refs + dims<br/>
      Dim style: ${escapeHtml(dimStylePreset.name)} (${escapeHtml(dimStylePreset.id)})
    </p>
  </div>
  <div class="viewport-frame">${svg}</div>
  <h2 style="font-size:12pt;margin:0.75rem 0 0.35rem;color:#333">Install schedule</h2>
  <table>
    <thead>
      <tr><th>Kind</th><th>Code</th><th>Name</th><th>X,Y (mm)</th><th>Height</th><th>Note</th></tr>
    </thead>
    <tbody>${schedule}</tbody>
  </table>
  <h2 style="font-size:12pt;margin:0.75rem 0 0.35rem;color:#333">Fitting dimensions</h2>
  <table>
    <thead>
      <tr><th>Target</th><th>Id</th><th>From→To</th><th>Label</th><th>Wall</th></tr>
    </thead>
    <tbody>${dimRows}</tbody>
  </table>
  <p class="honesty">Fitting-plan lite — browser HTML/CSV only. Dim style “${escapeHtml(dimStylePreset.name)}” is local chrome (arrow / text size / offset) — not MSA drawing standards. Not Winner MSA, EANCOM, or background ERP jobs.</p>
</body>
</html>`;
}

export function exportFittingPlanSheet(
  scene: CadScene = getCadScene(),
): string {
  const html = buildFittingPlanSheetHtml(scene);
  const fileName = `${safeName(scene)}_fitting_plan.html`;
  downloadText(html, fileName, "text/html;charset=utf-8");
  return fileName;
}

export function printFittingPlanSheet(
  scene: CadScene = getCadScene(),
): void {
  const html = buildFittingPlanSheetHtml(scene);
  const w = window.open("", "_blank", "noopener,noreferrer");
  if (!w) {
    exportFittingPlanSheet(scene);
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  window.setTimeout(() => {
    try {
      w.print();
    } catch {
      /* ignore */
    }
  }, 250);
}

/* ─── Delivery / install checklist pack (Wave 13 · W13-F) ─── */

function resolveDeliveryChecklist(
  checklist?: DeliveryChecklistDoc | null,
): DeliveryChecklistDoc {
  if (checklist) return checklist;
  try {
    return useShellModulesStore.getState().getDeliveryChecklistSnapshot();
  } catch {
    return createEmptyDeliveryChecklist();
  }
}

/** Browser HTML pack for delivery / install checklist (tick state + notes). */
export function buildDeliveryChecklistPackHtml(
  scene: CadScene = getCadScene(),
  checklist?: DeliveryChecklistDoc | null,
): string {
  const doc = resolveDeliveryChecklist(checklist);
  const stamp = new Date().toLocaleString();
  const done = doc.items.filter((i) => i.done).length;
  const total = doc.items.length;
  const sections = DELIVERY_CHECK_CATEGORIES.map((cat) => {
    const items = doc.items.filter((i) => i.category === cat);
    if (items.length === 0) return "";
    const rows = items
      .map(
        (i) => `<tr id="dlv-print-row-${escapeHtml(i.id)}">
        <td class="tick">${i.done ? "☑" : "☐"}</td>
        <td>${escapeHtml(i.label)}</td>
        <td>${escapeHtml(i.notes.trim() || "—")}</td>
      </tr>`,
      )
      .join("");
    return `<section class="dlv-cat" id="dlv-print-cat-${cat}">
  <h2>${escapeHtml(DELIVERY_CHECK_CATEGORY_LABELS[cat])}</h2>
  <table>
    <thead><tr><th>✓</th><th>Item</th><th>Notes</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
</section>`;
  }).join("\n");

  const notesBlock = doc.notes.trim()
    ? `<section class="dlv-notes" id="dlv-print-notes">
  <h2>Pack notes</h2>
  <p>${escapeHtml(doc.notes)}</p>
</section>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>${escapeHtml(scene.projectName)} — delivery / install checklist</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 1.5rem; color: #1a1a1a; }
  h1 { font-size: 1.25rem; margin: 0 0 0.25rem; }
  h2 { font-size: 1rem; margin: 1rem 0 0.35rem; color: #333; }
  .meta { color: #555; font-size: 0.85rem; margin: 0 0 1rem; }
  table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
  th, td { border: 1px solid #ccc; padding: 0.35rem 0.5rem; text-align: left; vertical-align: top; }
  th { background: #f4f4f4; }
  td.tick { width: 2rem; text-align: center; font-size: 1.1rem; }
  .honesty { margin-top: 1.25rem; font-size: 0.8rem; color: #666; border-top: 1px solid #ddd; padding-top: 0.5rem; }
  @media print { body { margin: 0.75rem; } }
</style>
</head>
<body id="dlv-checklist-pack">
  <h1>${escapeHtml(scene.projectName)}</h1>
  <p class="meta" id="dlv-print-meta">Delivery / install checklist · ${done}/${total} done · ${escapeHtml(stamp)}<br/>
    Room: ${escapeHtml(scene.roomName)}</p>
  ${sections}
  ${notesBlock}
  <p class="honesty" id="dlv-print-honesty">${escapeHtml(DELIVERY_CHECKLIST_HONESTY)}</p>
</body>
</html>`;
}

export function exportDeliveryChecklistPack(
  scene: CadScene = getCadScene(),
  checklist?: DeliveryChecklistDoc | null,
): string {
  const html = buildDeliveryChecklistPackHtml(scene, checklist);
  const fileName = `${safeName(scene)}_DELIVERY_CHECKLIST.html`;
  downloadText(html, fileName, "text/html;charset=utf-8");
  return fileName;
}

/** Open delivery checklist pack and trigger browser print. */
export function printDeliveryChecklistPack(
  scene: CadScene = getCadScene(),
  checklist?: DeliveryChecklistDoc | null,
): void {
  const html = buildDeliveryChecklistPackHtml(scene, checklist);
  const w = window.open("", "_blank", "noopener,noreferrer");
  if (!w) {
    exportDeliveryChecklistPack(scene, checklist);
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  window.setTimeout(() => {
    try {
      w.print();
    } catch {
      /* ignore */
    }
  }, 250);
}

export function bomToCsv(rows: BomRow[], projectName: string): string {
  const lines = [
    `# StudioCAD BOM — ${projectName}`,
    "Code,Qty,Kind,Description,OptionCodes,Area_m2",
    ...rows.map((r) =>
      [
        csvEscape(r.code),
        String(r.qty),
        csvEscape(r.kind),
        csvEscape(r.description),
        csvEscape((r.optionCodes ?? []).join(" | ")),
        r.areaM2 > 0 ? r.areaM2.toFixed(4) : "",
      ].join(","),
    ),
  ];
  return `${lines.join("\n")}\n`;
}

function csvEscape(s: string): string {
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function downloadText(
  content: string,
  filename: string,
  mime = "text/plain;charset=utf-8",
) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadDataUrl(dataUrl: string, filename: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  a.click();
}

function safeName(scene: CadScene): string {
  return scene.projectName.replace(/\s+/g, "_") || "scene";
}

export function exportBomCsv(scene: CadScene = getCadScene()) {
  const rows = rollupBom(scene);
  downloadText(
    bomToCsv(rows, scene.projectName),
    `${safeName(scene)}_BOM.csv`,
    "text/csv;charset=utf-8",
  );
}

export function exportSceneJson(scene: CadScene = getCadScene()) {
  downloadText(
    JSON.stringify(scene, null, 2),
    `${safeName(scene)}.json`,
    "application/json;charset=utf-8",
  );
}

/**
 * Export StudioCAD room JSON lite (walls + openings + dims only).
 * Not a full CadScene / .scproj dump.
 */
export function exportRoomJson(scene: CadScene = getCadScene()): string {
  const def = sceneToRoomDefinition(scene);
  const fileName = `${safeName(scene)}_room.json`;
  downloadText(
    roomDefinitionToJson(def),
    fileName,
    "application/json;charset=utf-8",
  );
  return fileName;
}

/**
 * Capture plan SVG → PNG. Falls back to SVG download if canvas tainted.
 */
export function exportPlanPng(): Promise<boolean> {
  return new Promise((resolve) => {
    const svg = document.querySelector(
      "#plan-viewport svg.cad-plan-svg",
    ) as SVGSVGElement | null;
    if (!svg) {
      resolve(false);
      return;
    }
    const rect = svg.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width) || 800);
    const h = Math.max(1, Math.round(rect.height) || 600);
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("width", String(w));
    clone.setAttribute("height", String(h));
    // Inline a white background for capture.
    const bg = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    bg.setAttribute("width", "100%");
    bg.setAttribute("height", "100%");
    bg.setAttribute("fill", "#f4f5f7");
    clone.insertBefore(bg, clone.firstChild);

    const xml = new XMLSerializer().serializeToString(clone);
    const svgUrl = URL.createObjectURL(
      new Blob([xml], { type: "image/svg+xml;charset=utf-8" }),
    );
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(svgUrl);
          resolve(false);
          return;
        }
        ctx.fillStyle = "#f4f5f7";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const scene = getCadScene();
        downloadDataUrl(canvas.toDataURL("image/png"), `${safeName(scene)}_plan.png`);
        URL.revokeObjectURL(svgUrl);
        resolve(true);
      } catch {
        URL.revokeObjectURL(svgUrl);
        resolve(false);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(svgUrl);
      resolve(false);
    };
    img.src = svgUrl;
  });
}

/** Default carcass board thickness (mm) for simplistic CNC cut list. */
export const CNC_BOARD_THICKNESS_MM = 18;

export type CncPanelKind =
  | "Left"
  | "Right"
  | "Top"
  | "Bottom"
  | "Back"
  | "Shelf";

export type CncCutRow = {
  /** RE: Item.PartCodes */
  partCode: string;
  panel: CncPanelKind;
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
  qty: number;
  /** RE: Item.Comment */
  comment: string;
  cabinetId: string;
};

function fmtNum(n: number): string {
  if (!Number.isFinite(n)) return "0";
  const r = Math.round(n * 1000) / 1000;
  return Number.isInteger(r) ? String(r) : String(r);
}

function objectCorners(obj: SceneObject): Vec2[] {
  if (obj.outline && obj.outline.length >= 3) {
    return obj.outline.map((p) => ({ x: p.x, y: p.y }));
  }
  const rad = (obj.rotYDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const pts = [
    { x: 0, y: 0 },
    { x: obj.width, y: 0 },
    { x: obj.width, y: obj.depth },
    { x: 0, y: obj.depth },
  ];
  return pts.map((p) => ({
    x: obj.x + p.x * cos - p.y * sin,
    y: obj.y + p.x * sin + p.y * cos,
  }));
}

function dxfPair(code: number, value: string | number): string[] {
  return [String(code), String(value)];
}

function dxfLine(
  layer: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): string[] {
  return [
    ...dxfPair(0, "LINE"),
    ...dxfPair(8, layer),
    ...dxfPair(10, fmtNum(x1)),
    ...dxfPair(20, fmtNum(y1)),
    ...dxfPair(30, "0.0"),
    ...dxfPair(11, fmtNum(x2)),
    ...dxfPair(21, fmtNum(y2)),
    ...dxfPair(31, "0.0"),
  ];
}

/** R12 closed POLYLINE (group 66 vertices + SEQEND). */
function dxfClosedPolyline(layer: string, pts: Vec2[]): string[] {
  if (pts.length < 2) return [];
  const out: string[] = [
    ...dxfPair(0, "POLYLINE"),
    ...dxfPair(8, layer),
    ...dxfPair(66, 1),
    ...dxfPair(70, 1), // closed
    ...dxfPair(10, "0.0"),
    ...dxfPair(20, "0.0"),
    ...dxfPair(30, "0.0"),
  ];
  for (const p of pts) {
    out.push(
      ...dxfPair(0, "VERTEX"),
      ...dxfPair(8, layer),
      ...dxfPair(10, fmtNum(p.x)),
      ...dxfPair(20, fmtNum(p.y)),
      ...dxfPair(30, "0.0"),
    );
  }
  out.push(...dxfPair(0, "SEQEND"), ...dxfPair(8, layer));
  return out;
}

function dxfText(
  layer: string,
  x: number,
  y: number,
  height: number,
  text: string,
  rotDeg = 0,
): string[] {
  const safe = text.replace(/[\r\n]/g, " ").slice(0, 250);
  return [
    ...dxfPair(0, "TEXT"),
    ...dxfPair(8, layer),
    ...dxfPair(10, fmtNum(x)),
    ...dxfPair(20, fmtNum(y)),
    ...dxfPair(30, "0.0"),
    ...dxfPair(40, fmtNum(height)),
    ...dxfPair(1, safe),
    ...dxfPair(50, fmtNum(rotDeg)),
  ];
}

function dxfCircle(
  layer: string,
  cx: number,
  cy: number,
  radius: number,
): string[] {
  return [
    ...dxfPair(0, "CIRCLE"),
    ...dxfPair(8, layer),
    ...dxfPair(10, fmtNum(cx)),
    ...dxfPair(20, fmtNum(cy)),
    ...dxfPair(30, "0.0"),
    ...dxfPair(40, fmtNum(radius)),
  ];
}

function installDxfEntities(sym: InstallSymbol, walls: Wall[]): string[] {
  const pos = resolveInstallWorldPos(sym, walls);
  const mount = resolveInstallMount(sym);
  const label = `${sym.code ?? INSTALL_KIND_LABELS[sym.kind]} (${mount})`;
  return [
    ...dxfCircle("INSTALL", pos.x, pos.y, mount === "ceiling" ? 50 : 40),
    ...dxfText("INSTALL", pos.x + 50, pos.y + 20, 60, label),
  ];
}

/** Whiteboard marks → DXF LINE / POLYLINE / TEXT on ANNOTATIONS. */
function annotationDxfEntities(a: Annotation): string[] {
  const kind = resolveAnnotationKind(a);
  const label = annotationDisplayText(a);
  const out: string[] = [];
  if (kind === "pen" && a.points && a.points.length >= 2) {
    out.push(...dxfOpenPolyline("ANNOTATIONS", a.points));
  } else if (
    (kind === "arrow" || kind === "measure" || kind === "callout") &&
    a.x2 != null &&
    a.y2 != null
  ) {
    out.push(...dxfLine("ANNOTATIONS", a.x, a.y, a.x2, a.y2));
  }
  const tx =
    kind === "callout" && a.x2 != null
      ? a.x2
      : kind === "measure" || kind === "arrow"
        ? ((a.x + (a.x2 ?? a.x)) / 2)
        : a.x;
  const ty =
    kind === "callout" && a.y2 != null
      ? a.y2
      : kind === "measure" || kind === "arrow"
        ? ((a.y + (a.y2 ?? a.y)) / 2)
        : a.y;
  if (label) {
    out.push(...dxfText("ANNOTATIONS", tx, ty, 80, label));
  }
  return out;
}

function annotationSvgParts(a: Annotation): string[] {
  const kind = resolveAnnotationKind(a);
  const label = escapeHtml(annotationDisplayText(a));
  const stroke =
    a.color ?? (kind === "measure" ? "#c62828" : "#1e5aab");
  const parts: string[] = [];
  if (kind === "pen" && a.points && a.points.length >= 2) {
    const pts = a.points.map((p) => `${p.x},${p.y}`).join(" ");
    parts.push(
      `<polyline points="${pts}" fill="none" stroke="${stroke}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
  } else if (
    (kind === "arrow" || kind === "measure" || kind === "callout") &&
    a.x2 != null &&
    a.y2 != null
  ) {
    const dash = kind === "measure" ? ' stroke-dasharray="18 12"' : "";
    parts.push(
      `<line x1="${a.x}" y1="${a.y}" x2="${a.x2}" y2="${a.y2}" stroke="${stroke}" stroke-width="6"${dash}/>`,
    );
  }
  if (label) {
    const tx =
      kind === "callout" && a.x2 != null
        ? a.x2
        : kind === "measure" || kind === "arrow"
          ? (a.x + (a.x2 ?? a.x)) / 2
          : a.x;
    const ty =
      kind === "callout" && a.y2 != null
        ? a.y2
        : kind === "measure" || kind === "arrow"
          ? (a.y + (a.y2 ?? a.y)) / 2 - 20
          : a.y;
    parts.push(
      `<text x="${tx}" y="${ty}" font-family="Segoe UI,sans-serif" font-size="26" fill="${stroke}">${label}</text>`,
    );
  }
  return parts;
}

/** Open polyline (not closed) for pipe runs. */
function dxfOpenPolyline(layer: string, pts: Vec2[]): string[] {
  if (pts.length < 2) return [];
  const out: string[] = [
    ...dxfPair(0, "POLYLINE"),
    ...dxfPair(8, layer),
    ...dxfPair(66, 1),
    ...dxfPair(70, 0),
    ...dxfPair(10, "0.0"),
    ...dxfPair(20, "0.0"),
    ...dxfPair(30, "0.0"),
  ];
  for (const p of pts) {
    out.push(
      ...dxfPair(0, "VERTEX"),
      ...dxfPair(8, layer),
      ...dxfPair(10, fmtNum(p.x)),
      ...dxfPair(20, fmtNum(p.y)),
      ...dxfPair(30, "0.0"),
    );
  }
  out.push(...dxfPair(0, "SEQEND"), ...dxfPair(8, layer));
  return out;
}

function pipeDxfEntities(pipe: {
  points: Vec2[];
  code?: string;
  media: string;
  diameterMm: number;
}): string[] {
  const mid = pipe.points[Math.floor(pipe.points.length / 2)] ?? pipe.points[0]!;
  const label = `${pipe.code ?? pipe.media} Ø${pipe.diameterMm} L${Math.round(pipeLengthMm(pipe.points))}`;
  return [
    ...dxfOpenPolyline("PIPES", pipe.points),
    ...dxfText("PIPES", mid.x + 30, mid.y + 30, 50, label),
  ];
}

function wallLayer(_w: Wall): string {
  return "WALLS";
}

function objectLayer(o: SceneObject): string {
  return o.kind.toUpperCase();
}

/**
 * Build AutoCAD R12 (AC1009) DXF for the plan view.
 * Walls → LINE, objects → closed POLYLINE, dimensions/annotations → TEXT.
 * Units: mm ($INSUNITS = 4).
 */
export function sceneToDxfR12(scene: CadScene = getCadScene()): string {
  const entities: string[] = [];

  for (const w of scene.walls) {
    entities.push(
      ...dxfLine(wallLayer(w), w.start.x, w.start.y, w.end.x, w.end.y),
    );
  }

  for (const o of scene.objects) {
    if (o.kind === "annotation") continue;
    const corners = objectCorners(o);
    entities.push(...dxfClosedPolyline(objectLayer(o), corners));
    // Optional label at footprint origin
    const label = o.sku ?? o.name;
    if (label) {
      entities.push(
        ...dxfText(objectLayer(o), o.x + 20, o.y + 20, 80, label, o.rotYDeg),
      );
    }
  }

  if (scene.layers.dimensions !== false) {
    for (const dim of buildDimensionChains(scene, formatLengthFromSettings)) {
      const mx = (dim.x1 + dim.x2) / 2;
      const my = (dim.y1 + dim.y2) / 2;
      const ang =
        (Math.atan2(dim.y2 - dim.y1, dim.x2 - dim.x1) * 180) / Math.PI;
      entities.push(...dxfLine("DIMENSIONS", dim.x1, dim.y1, dim.x2, dim.y2));
      entities.push(...dxfText("DIMENSIONS", mx, my, 60, dim.label, ang));
    }
  }

  if (scene.layers.annotations !== false) {
    for (const a of scene.annotations) {
      if (resolveAnnotationView(a) !== "plan") continue;
      entities.push(...annotationDxfEntities(a));
    }
  }

  if (scene.layers.install !== false) {
    for (const sym of scene.installSymbols ?? []) {
      entities.push(...installDxfEntities(sym, scene.walls));
    }
    for (const pipe of scene.pipeRuns ?? []) {
      entities.push(...pipeDxfEntities(pipe));
    }
    for (const ref of scene.installReferencePoints ?? []) {
      entities.push(
        ...dxfCircle("INSTALL", ref.x, ref.y, 35),
        ...dxfLine("INSTALL", ref.x - 55, ref.y, ref.x + 55, ref.y),
        ...dxfLine("INSTALL", ref.x, ref.y - 55, ref.x, ref.y + 55),
        ...dxfText(
          "INSTALL",
          ref.x + 45,
          ref.y + 45,
          55,
          ref.code ?? ref.name,
        ),
      );
      const leader = referencePointLeader(ref, scene.walls, scene.objects);
      if (leader) {
        entities.push(
          ...dxfLine(
            "INSTALL",
            leader.from.x,
            leader.from.y,
            leader.to.x,
            leader.to.y,
          ),
          ...dxfText(
            "INSTALL",
            (leader.from.x + leader.to.x) / 2,
            (leader.from.y + leader.to.y) / 2,
            45,
            leader.label,
          ),
        );
      }
    }
    for (const dim of scene.installDimAnnotations ?? []) {
      entities.push(
        ...dxfLine("INSTALL", dim.x1, dim.y1, dim.x2, dim.y2),
        ...dxfText(
          "INSTALL",
          (dim.x1 + dim.x2) / 2,
          (dim.y1 + dim.y2) / 2,
          50,
          dim.label,
        ),
      );
    }
  }

  if (scene.layers.sections !== false) {
    for (const plane of scene.sectionPlanes ?? []) {
      entities.push(
        ...dxfLine("SECTIONS", plane.a.x, plane.a.y, plane.b.x, plane.b.y),
      );
      entities.push(
        ...dxfText("SECTIONS", plane.a.x, plane.a.y, 90, plane.name),
      );
      entities.push(
        ...dxfText("SECTIONS", plane.b.x, plane.b.y, 90, plane.name),
      );
    }
  }

  const posNums = scene.positionNumbers;
  if (
    scene.layers.positionNumbers !== false &&
    posNums?.visible !== false
  ) {
    for (const o of scene.objects) {
      const n = posNums?.assignments?.[o.id];
      if (typeof n !== "number" || n <= 0) continue;
      const cx = o.x + o.width / 2;
      const cy = o.y + o.depth / 2;
      entities.push(...dxfText("POSNUMBERS", cx, cy, 80, String(n)));
    }
  }

  // Pure DXF — no leading `;` comments (would break viewers).
  const lines = [
    ...dxfPair(0, "SECTION"),
    ...dxfPair(2, "HEADER"),
    ...dxfPair(9, "$ACADVER"),
    ...dxfPair(1, "AC1009"),
    ...dxfPair(9, "$INSUNITS"),
    ...dxfPair(70, 4), // millimetres
    ...dxfPair(9, "$MEASUREMENT"),
    ...dxfPair(70, 1), // metric
    ...dxfPair(0, "ENDSEC"),
    ...dxfPair(0, "SECTION"),
    ...dxfPair(2, "TABLES"),
    ...dxfPair(0, "TABLE"),
    ...dxfPair(2, "LAYER"),
    ...dxfPair(70, 20),
    ...dxfLayer("0"),
    ...dxfLayer("WALLS"),
    ...dxfLayer("CABINET"),
    ...dxfLayer("ISLAND"),
    ...dxfLayer("DOOR"),
    ...dxfLayer("APPLIANCE"),
    ...dxfLayer("HOOD"),
    ...dxfLayer("WORKTOP"),
    ...dxfLayer("MESH"),
    ...dxfLayer("PLINTH"),
    ...dxfLayer("FILLER"),
    ...dxfLayer("CORNICE"),
    ...dxfLayer("LIGHTPELMET"),
    ...dxfLayer("OTHER"),
    ...dxfLayer("DIMENSIONS"),
    ...dxfLayer("ANNOTATIONS"),
    ...dxfLayer("INSTALL"),
    ...dxfLayer("PIPES"),
    ...dxfLayer("SECTIONS"),
    ...dxfLayer("POSNUMBERS"),
    ...dxfPair(0, "ENDTAB"),
    ...dxfPair(0, "ENDSEC"),
    ...dxfPair(0, "SECTION"),
    ...dxfPair(2, "ENTITIES"),
    ...entities,
    ...dxfPair(0, "ENDSEC"),
    ...dxfPair(0, "EOF"),
    "",
  ];
  return lines.join("\n");
}

function dxfLayer(name: string): string[] {
  return [
    ...dxfPair(0, "LAYER"),
    ...dxfPair(2, name),
    ...dxfPair(70, 0),
    ...dxfPair(62, 7),
    ...dxfPair(6, "CONTINUOUS"),
  ];
}

export function exportPlanDxf(scene: CadScene = getCadScene()) {
  const pathHint = `${safeName(scene)}.dxf`;
  const content = sceneToDxfR12(scene);
  downloadText(content, pathHint, "application/dxf;charset=utf-8");
  return pathHint;
}

function isCutListCabinet(o: SceneObject): boolean {
  return o.kind === "cabinet" || o.kind === "island";
}

/** Shelf count from carcass height — simplistic spacing ~300 mm. */
function shelfCountFor(o: SceneObject): number {
  const usable = Math.max(0, o.height - 2 * CNC_BOARD_THICKNESS_MM);
  return Math.max(1, Math.floor(usable / 300));
}

/**
 * Simplistic W/H/D panel cut list for cabinets/islands:
 * Left/Right (D×H), Top/Bottom (W×D), Back (W×H), Shelf (W×D × count).
 */
export function buildCncCutList(
  scene: CadScene = getCadScene(),
  thicknessMm = CNC_BOARD_THICKNESS_MM,
): CncCutRow[] {
  const rows: CncCutRow[] = [];
  for (const o of scene.objects) {
    if (!isCutListCabinet(o)) continue;
    const partCode = o.sku ?? o.id;
    const comment = o.description ?? o.name;
    const W = Math.round(o.width);
    const D = Math.round(o.depth);
    const H = Math.round(o.height);
    const T = thicknessMm;
    const base = { partCode, thicknessMm: T, comment, cabinetId: o.id };

    rows.push({
      ...base,
      panel: "Left",
      widthMm: D,
      heightMm: H,
      qty: 1,
    });
    rows.push({
      ...base,
      panel: "Right",
      widthMm: D,
      heightMm: H,
      qty: 1,
    });
    rows.push({
      ...base,
      panel: "Top",
      widthMm: W,
      heightMm: D,
      qty: 1,
    });
    rows.push({
      ...base,
      panel: "Bottom",
      widthMm: W,
      heightMm: D,
      qty: 1,
    });
    rows.push({
      ...base,
      panel: "Back",
      widthMm: W,
      heightMm: H,
      qty: 1,
    });
    rows.push({
      ...base,
      panel: "Shelf",
      widthMm: Math.max(0, W - 2 * T),
      heightMm: Math.max(0, D - T),
      qty: shelfCountFor(o),
    });
  }
  return rows;
}

export function cncCutListToCsv(
  rows: CncCutRow[],
  scene: CadScene,
  pathHint: string,
): string {
  const entityCount = rows.length;
  // RE-labeled comment preamble (CSV `#` comments — not inside DXF).
  const preamble = [
    `# DrawingExporter::ExportFile: Start (exportPath: ${pathHint})`,
    `# DrawingExporter::ExportFile: Exporting file...`,
    entityCount === 0
      ? `# DrawingExporter::ExportFile: No objects to export.`
      : `# DrawingExporter::ExportFile: Export completed!`,
    `# DrawingExporter::ExportFile: End`,
    `# ExportArcsInDxf`,
    `# AsciiExportEngine::DoExport`,
    `# StudioCAD CNC cut list — panels from cabinet W/H/D (mm); thickness ${CNC_BOARD_THICKNESS_MM}`,
    `# Project: ${scene.projectName}`,
  ];
  // Headers use RE Item.* names where available.
  const header =
    "Item.PartCodes,Panel,Width_mm,Height_mm,Thickness_mm,Qty,CabinetId,Item.Comment";
  const body = rows.map((r) =>
    [
      csvEscape(r.partCode),
      r.panel,
      String(r.widthMm),
      String(r.heightMm),
      String(r.thicknessMm),
      String(r.qty),
      csvEscape(r.cabinetId),
      csvEscape(r.comment),
    ].join(","),
  );
  return `${preamble.join("\n")}\n${header}\n${body.join("\n")}\n`;
}

export function exportCncCsv(scene: CadScene = getCadScene()) {
  const pathHint = `${safeName(scene)}_CNC.csv`;
  const rows = buildCncCutList(scene);
  downloadText(
    cncCutListToCsv(rows, scene, pathHint),
    pathHint,
    "text/csv;charset=utf-8",
  );
  return pathHint;
}

/**
 * @deprecated Prefer `exportPlanDxf` / `exportCncCsv`. Kept for callers.
 */
export function exportCncDxfStub(format: "dxf" | "cnc" = "dxf") {
  if (format === "dxf") exportPlanDxf();
  else exportCncCsv();
}

/** Open BOM sidebar tab via custom event (RightSidebar listens). */
export function openBomPanel() {
  window.dispatchEvent(new CustomEvent("studiocad:open-bom"));
}

/* ─── glTF / GLB export (CadScene solids → model-io StaticAsset) ─── */

const MM = 0.001;

function hexToRgba(hex: string | undefined): [number, number, number, number] {
  if (!hex || typeof hex !== "string") return [0.62, 0.67, 0.64, 1];
  const m = hex.trim().match(/^#?([0-9a-f]{6})$/i);
  if (!m) return [0.62, 0.67, 0.64, 1];
  const n = Number.parseInt(m[1]!, 16);
  return [
    ((n >> 16) & 255) / 255,
    ((n >> 8) & 255) / 255,
    (n & 255) / 255,
    1,
  ];
}

/** Axis-aligned box in local metres (X width, Y height, Z depth). */
function boxPrimitive(w: number, h: number, d: number, material: number): StaticPrimitive {
  const positions = [
    0, 0, 0, w, 0, 0, w, h, 0, 0, h, 0,
    0, 0, d, w, 0, d, w, h, d, 0, h, d,
  ];
  const indices = [
    0, 1, 2, 0, 2, 3,
    4, 6, 5, 4, 7, 6,
    0, 4, 5, 0, 5, 1,
    3, 2, 6, 3, 6, 7,
    0, 3, 7, 0, 7, 4,
    1, 5, 6, 1, 6, 2,
  ];
  return { positions, indices, material };
}

function yRotationMatrix(
  rad: number,
  tx: number,
  ty: number,
  tz: number,
): number[] {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  // Column-major, Y-up (matches CadShell perspective).
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, tx, ty, tz, 1];
}

/**
 * Convert CadShell walls + solid objects into a StaticAsset for glTF/GLB.
 * Coordinates are metres (Y-up), matching perspective viewport.
 */
export function sceneToStaticAsset(scene: CadScene = getCadScene()): StaticAsset {
  const asset: StaticAsset = { roots: [], nodes: [], meshes: [], materials: [] };
  const materialIndex = new Map<string, number>();

  function ensureMaterial(name: string, color?: string): number {
    const key = `${name}:${color ?? ""}`;
    const existing = materialIndex.get(key);
    if (existing !== undefined) return existing;
    const idx = asset.materials.length;
    asset.materials.push({
      name,
      baseColor: hexToRgba(color),
      metallic: 0.05,
      roughness: 0.75,
      doubleSided: false,
    });
    materialIndex.set(key, idx);
    return idx;
  }

  function pushNode(
    name: string,
    primitive: StaticPrimitive,
    matrix?: number[],
  ) {
    const meshIndex = asset.meshes.length;
    asset.meshes.push({ name, primitives: [primitive] });
    const node: StaticAsset["nodes"][number] = {
      name,
      children: [],
      mesh: meshIndex,
    };
    if (matrix) node.matrix = matrix;
    asset.roots.push(asset.nodes.push(node) - 1);
  }

  for (const wall of scene.walls) {
    const dx = wall.end.x - wall.start.x;
    const dy = wall.end.y - wall.start.y;
    const len = Math.hypot(dx, dy) * MM;
    const thick = wall.thickness * MM;
    const height = wall.height * MM;
    if (len <= 0 || thick <= 0 || height <= 0) continue;
    const ang = -Math.atan2(dy, dx);
    const mat = ensureMaterial("wall", "#d8d4cc");
    // Local box along +X; rotate around Y then translate to start.
    pushNode(
      wall.name || wall.id,
      boxPrimitive(len, height, thick, mat),
      yRotationMatrix(
        ang,
        wall.start.x * MM,
        0,
        wall.start.y * MM,
      ),
    );
  }

  for (const obj of scene.objects) {
    if (obj.kind === "annotation") continue;
    const w = obj.width * MM;
    const h = Math.max(obj.height, 1) * MM;
    const d = obj.depth * MM;
    if (w <= 0 || h <= 0 || d <= 0) continue;
    const mat = ensureMaterial(obj.kind, obj.color);
    const rad = (-obj.rotYDeg * Math.PI) / 180;
    pushNode(
      obj.name || obj.sku || obj.id,
      boxPrimitive(w, h, d, mat),
      yRotationMatrix(rad, obj.x * MM, obj.z * MM, obj.y * MM),
    );
  }

  return asset;
}

export function exportSceneGltf(
  format: GltfFormat = "glb",
  scene: CadScene = getCadScene(),
): { fileName: string; triangles: number } {
  const asset = sceneToStaticAsset(scene);
  const stats = inspectStaticAsset(asset);
  if (stats.triangles === 0) {
    throw new Error("The scene has no solid geometry to export.");
  }
  const encoded = writeModelFile(format, asset);
  const fileName = `${safeName(scene)}.${format}`;
  const bytes = new Uint8Array(encoded.data);
  const blob = new Blob([bytes], { type: encoded.mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
  return { fileName, triangles: stats.triangles };
}

/* ─── Multi-page print / PDF-oriented HTML sheets ─── */

function cloneSvgMarkup(selector: string): string {
  const svg = document.querySelector(selector) as SVGSVGElement | null;
  if (!svg) {
    return `<p class="sheet-missing">Viewport not available (${selector})</p>`;
  }
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const rect = svg.getBoundingClientRect();
  if (!clone.getAttribute("width")) {
    clone.setAttribute("width", String(Math.max(1, Math.round(rect.width) || 800)));
  }
  if (!clone.getAttribute("height")) {
    clone.setAttribute(
      "height",
      String(Math.max(1, Math.round(rect.height) || 600)),
    );
  }
  return new XMLSerializer().serializeToString(clone);
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Active shop / presentation branding for print sheets (localStorage). */
function brandingForPrint(): PresentationBranding {
  try {
    return useShellModulesStore.getState().getBrandingSnapshot();
  } catch {
    return defaultPresentationBranding();
  }
}

/** Build a standalone SVG worktop plan (codes, dims, joints, sideboards). */
export function buildWorktopPlanSvg(scene: CadScene = getCadScene()): string {
  const worktops = scene.objects.filter((o) => o.kind === "worktop");
  if (worktops.length === 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" id="worktop-mfg-svg" data-testid="worktop-mfg-svg" viewBox="0 0 400 120" width="400" height="120">
  <text x="12" y="64" font-family="Segoe UI,sans-serif" font-size="14" fill="#666">No worktops in scene</text>
</svg>`;
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const w of worktops) {
    const a = objectPlanAabb(w);
    for (const sb of w.sideboards ?? []) {
      const fp = sideboardPlanFootprint(w, sb);
      minX = Math.min(minX, a.minX, fp.minX);
      minY = Math.min(minY, a.minY, fp.minY);
      maxX = Math.max(maxX, a.maxX, fp.maxX);
      maxY = Math.max(maxY, a.maxY, fp.maxY);
    }
    for (const wf of w.waterfalls ?? []) {
      const fp = waterfallPlanFootprint(w, wf);
      minX = Math.min(minX, a.minX, fp.minX);
      minY = Math.min(minY, a.minY, fp.minY);
      maxX = Math.max(maxX, a.maxX, fp.maxX);
      maxY = Math.max(maxY, a.maxY, fp.maxY);
    }
    minX = Math.min(minX, a.minX);
    minY = Math.min(minY, a.minY);
    maxX = Math.max(maxX, a.maxX);
    maxY = Math.max(maxY, a.maxY);
  }
  const pad = 80;
  const vbX = minX - pad;
  const vbY = minY - pad;
  const vbW = Math.max(200, maxX - minX + pad * 2);
  const vbH = Math.max(200, maxY - minY + pad * 2);
  const parts: string[] = [];
  for (const w of worktops) {
    const fill = escapeHtml(w.color ?? "#6e757c");
    const wid = escapeHtml(w.id);
    const pts =
      w.outline && w.outline.length >= 3
        ? w.outline.map((p) => `${p.x},${p.y}`).join(" ")
        : null;
    if (pts) {
      parts.push(
        `<polygon data-testid="worktop-slab-${wid}" data-worktop-id="${wid}" points="${pts}" fill="${fill}" fill-opacity="0.85" stroke="#1e2328" stroke-width="2"/>`,
      );
    } else {
      parts.push(
        `<rect data-testid="worktop-slab-${wid}" data-worktop-id="${wid}" x="${w.x}" y="${w.y}" width="${w.width}" height="${w.depth}" fill="${fill}" fill-opacity="0.85" stroke="#1e2328" stroke-width="2"/>`,
      );
    }
    for (const c of w.cutouts ?? []) {
      const cue = cutoutPlanCue(c);
      const cid = escapeHtml(c.id);
      parts.push(
        `<rect data-testid="worktop-cutout-${cid}" data-cutout-code="${escapeHtml(c.code ?? "")}" x="${c.minX}" y="${c.minY}" width="${c.maxX - c.minX}" height="${c.maxY - c.minY}" fill="#1e242a" fill-opacity="0.55" stroke="#0f1215" stroke-width="1.25"/>`,
      );
      if (cue.inset) {
        parts.push(
          `<rect x="${cue.inset.minX}" y="${cue.inset.minY}" width="${cue.inset.maxX - cue.inset.minX}" height="${cue.inset.maxY - cue.inset.minY}" fill="none" stroke="#c07838" stroke-width="1.25" stroke-dasharray="5 4"/>`,
        );
      }
      if (cue.divider) {
        parts.push(
          `<line x1="${cue.divider.a.x}" y1="${cue.divider.a.y}" x2="${cue.divider.b.x}" y2="${cue.divider.b.y}" stroke="#7ec4d8" stroke-width="2"/>`,
        );
      }
      const cutLabel = escapeHtml(
        cue.label + (c.code ? ` · ${c.code}` : ""),
      );
      parts.push(
        `<text x="${cue.cx}" y="${cue.cy}" text-anchor="middle" dominant-baseline="middle" font-family="Segoe UI,sans-serif" font-size="18" fill="#e8eef2">${cutLabel}</text>`,
      );
    }
    for (const j of w.joints ?? []) {
      const jid = escapeHtml(j.id);
      if (j.style === "dovetail") {
        const poly = dovetailMarkPolyline(j.a, j.b, j.overlapMm)
          .map((p) => `${p.x},${p.y}`)
          .join(" ");
        parts.push(
          `<polyline data-testid="worktop-joint-${jid}" data-joint-style="dovetail" points="${poly}" fill="none" stroke="#8b4513" stroke-width="2.5"/>`,
        );
      } else {
        parts.push(
          `<line data-testid="worktop-joint-${jid}" data-joint-style="butt" x1="${j.a.x}" y1="${j.a.y}" x2="${j.b.x}" y2="${j.b.y}" stroke="#1a1e22" stroke-width="2.5"/>`,
        );
      }
    }
    for (const wf of w.waterfalls ?? []) {
      const fp = waterfallPlanFootprint(w, wf);
      const wfid = escapeHtml(wf.id);
      parts.push(
        `<rect data-testid="worktop-waterfall-${wfid}" data-waterfall-edge="${escapeHtml(wf.edge)}" x="${fp.minX}" y="${fp.minY}" width="${fp.maxX - fp.minX}" height="${fp.maxY - fp.minY}" fill="#4a5158" fill-opacity="0.9" stroke="#1e2328" stroke-width="1.5"/>`,
      );
    }
    for (const sb of w.sideboards ?? []) {
      const fp = sideboardPlanFootprint(w, sb);
      const sbid = escapeHtml(sb.id);
      parts.push(
        `<rect data-testid="worktop-sideboard-${sbid}" data-sideboard-edge="${escapeHtml(sb.edge)}" x="${fp.minX}" y="${fp.minY}" width="${fp.maxX - fp.minX}" height="${fp.maxY - fp.minY}" fill="${sb.dovetail ? "#7a6a4a" : "#9aa3ab"}" fill-opacity="0.9" stroke="#3a4048" stroke-width="1.25"/>`,
      );
      if (sb.dovetail) {
        const seg = worktopEdgeSegment(w, sb.edge);
        const poly = dovetailMarkPolyline(seg.a, seg.b, sb.dovetailOverlapMm)
          .map((p) => `${p.x},${p.y}`)
          .join(" ");
        parts.push(
          `<polyline points="${poly}" fill="none" stroke="#8b4513" stroke-width="2"/>`,
        );
      }
    }
    for (const edge of edgeProfileCueEdges(w)) {
      const cue = edgeProfilePlanCue(w, edge);
      if (!cue) continue;
      const poly = cue.points.map((p) => `${p.x},${p.y}`).join(" ");
      parts.push(
        `<polyline data-testid="worktop-edge-${wid}-${escapeHtml(edge)}" data-edge-code="${escapeHtml(cue.code)}" points="${poly}" fill="none" stroke="#2a5a8c" stroke-width="2.25" stroke-dasharray="6 4"/>`,
      );
    }
    const label = escapeHtml(
      [w.sku, w.edgeProfile?.code, w.splash?.code].filter(Boolean).join(" · ") ||
        w.name,
    );
    const dim = `${Math.round(w.width)}×${Math.round(w.depth)}×${Math.round(w.height)}`;
    parts.push(
      `<text data-testid="worktop-slab-label-${wid}" x="${w.x + w.width / 2}" y="${w.y + w.depth / 2}" text-anchor="middle" font-family="Segoe UI,sans-serif" font-size="28" fill="#111">${label}</text>`,
    );
    parts.push(
      `<text x="${w.x + w.width / 2}" y="${w.y + w.depth / 2 + 36}" text-anchor="middle" font-family="Segoe UI,sans-serif" font-size="22" fill="#333">${dim}</text>`,
    );
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" id="worktop-mfg-svg" data-testid="worktop-mfg-svg" viewBox="${vbX} ${vbY} ${vbW} ${vbH}" width="100%" height="auto">
  ${parts.join("\n  ")}
</svg>`;
}

/**
 * HTML manufacturing sheet: slabs, joints, cut-out codes, edge/splash, overhang
 * + plan SVG. Also used by tech pack worktop part (Wave 4/12 path preserved).
 * Honesty: browser print sheet — not CNC post / stone CAM.
 */
export function buildWorktopPlanSheetHtml(
  scene: CadScene = getCadScene(),
  locale: QuoteLocaleId = getActiveQuoteLocale(),
): string {
  const t = (key: Parameters<typeof quotePrintT>[0]) => quotePrintT(key, locale);
  const branding = brandingForPrint();
  const stamp = new Date().toLocaleString();
  const overhangMm =
    scene.drawingDefaults?.worktopOverhangMm ?? WORKTOP_OVERHANG_MM;
  const schedule = buildWorktopManufacturingSchedule(scene.objects, {
    overhangMm,
  });
  const cutouts = buildWorktopManufacturingCutouts(scene.objects);
  const joints = buildWorktopManufacturingJoints(scene.objects);

  const slabRows =
    schedule.length === 0
      ? `<tr data-testid="worktop-mfg-empty"><td colspan="11">${escapeHtml(t("noWorktops"))}</td></tr>`
      : schedule
          .map((s) => {
            const edge =
              s.edgeCode
                ? `${s.edgeLabel ?? s.edgeCode} (${s.edgeCode})`
                : "—";
            const splash =
              s.splashCode
                ? `${s.splashLabel ?? s.splashCode} (${s.splashCode})`
                : "—";
            const cutCodes = s.cutoutCodes.join(", ") || "—";
            const oh =
              s.sideboardOverhangMm > 0
                ? `${s.overhangMm} / sb ${s.sideboardOverhangMm}`
                : String(s.overhangMm);
            return `<tr data-testid="worktop-mfg-slab-row" data-worktop-id="${escapeHtml(s.objectId)}">
              <td>${escapeHtml(s.sku)}</td>
              <td>${escapeHtml(s.name)}</td>
              <td>${s.widthMm}×${s.depthMm}×${s.thicknessMm}</td>
              <td>${escapeHtml(edge)}</td>
              <td>${escapeHtml(splash)}</td>
              <td>${escapeHtml(cutCodes)}</td>
              <td>${escapeHtml(oh)}</td>
              <td>${escapeHtml(s.jointSummaries.join("; ") || "—")}</td>
              <td>${escapeHtml(s.sideboardSummaries.join("; ") || "—")}</td>
              <td>${escapeHtml(s.waterfallSummaries.join("; ") || "—")}</td>
              <td data-testid="worktop-mfg-bom-codes">${escapeHtml(s.bomCodes.join(", ") || "—")}</td>
            </tr>`;
          })
          .join("");

  const cutoutRows =
    cutouts.length === 0
      ? `<tr><td colspan="7">—</td></tr>`
      : cutouts
          .map(
            (c) => `<tr data-testid="worktop-mfg-cutout-row" data-cutout-id="${escapeHtml(c.cutoutId)}">
              <td>${escapeHtml(c.worktopSku)}</td>
              <td>${escapeHtml(c.code || "—")}</td>
              <td>${escapeHtml(c.label)}</td>
              <td>${escapeHtml(c.purpose)}</td>
              <td>${c.widthMm}×${c.depthMm}</td>
              <td>${c.cx}, ${c.cy}</td>
              <td>${escapeHtml(c.cutoutId)}</td>
            </tr>`,
          )
          .join("");

  const jointRows =
    joints.length === 0
      ? `<tr><td colspan="6">—</td></tr>`
      : joints
          .map(
            (j) => `<tr data-testid="worktop-mfg-joint-row" data-joint-id="${escapeHtml(j.jointId)}">
              <td>${escapeHtml(j.worktopSku)}</td>
              <td>${escapeHtml(j.style)}</td>
              <td>${j.lengthMm}</td>
              <td>${j.overlapMm != null ? j.overlapMm : "—"}</td>
              <td>${escapeHtml(j.otherWorktopId ?? "—")}</td>
              <td>${escapeHtml(j.jointId)}</td>
            </tr>`,
          )
          .join("");

  const svg = buildWorktopPlanSvg(scene);
  const sheetLabel = t("worktopManufacturing");
  return `<!DOCTYPE html>
<html lang="${locale}">
<head>
<meta charset="utf-8"/>
<title>${escapeHtml(scene.projectName)} — ${escapeHtml(sheetLabel)}</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: "Segoe UI", system-ui, sans-serif; color: #111; margin: 0; padding: 0.5rem 1rem; }
  h1 { font-size: 18pt; margin: 0 0 0.2rem; }
  h2 { font-size: 12pt; margin: 0.85rem 0 0.35rem; color: #333; }
  .meta { font-size: 10pt; color: #444; margin: 0; text-align: right; }
  .viewport-frame { border: 1px solid #ccc; background: #f4f5f7; padding: 0.5rem; overflow: hidden; }
  .viewport-frame svg { max-width: 100%; height: auto; display: block; }
  table { width: 100%; border-collapse: collapse; font-size: 9.5pt; margin-top: 0.35rem; }
  th, td { border: 1px solid #ccc; padding: 0.3rem 0.4rem; text-align: left; vertical-align: top; }
  th { background: #eee; }
  .honesty { font-size: 8pt; color: #777; margin-top: 0.75rem; }
  ${buildTitleBlockCss()}
</style>
</head>
<body data-testid="worktop-mfg-sheet">
  ${buildTitleBlockHtml(branding, {
    projectName: scene.projectName,
    roomName: scene.roomName,
    sheetLabel,
    stamp,
    extraMeta: t("worktopSheetMeta"),
  })}
  <div class="viewport-frame" data-testid="worktop-mfg-viewport">${svg}</div>
  <h2 id="worktop-mfg-schedule-heading">${escapeHtml(t("manufacturingSchedule"))}</h2>
  <table id="worktop-mfg-slab-table" data-testid="worktop-mfg-slab-table">
    <thead>
      <tr>
        <th>${escapeHtml(t("code"))}</th>
        <th>${escapeHtml(t("name"))}</th>
        <th>${escapeHtml(t("dimsMm"))}</th>
        <th>${escapeHtml(t("edge"))}</th>
        <th>${escapeHtml(t("splash"))}</th>
        <th>${escapeHtml(t("cutouts"))}</th>
        <th>${escapeHtml(t("overhang"))}</th>
        <th>${escapeHtml(t("joints"))}</th>
        <th>${escapeHtml(t("sideboards"))}</th>
        <th>${escapeHtml(t("waterfalls"))}</th>
        <th>${escapeHtml(t("bomCodes"))}</th>
      </tr>
    </thead>
    <tbody>${slabRows}</tbody>
  </table>
  <h2 id="worktop-mfg-cutouts-heading">${escapeHtml(t("cutouts"))}</h2>
  <table id="worktop-mfg-cutout-table" data-testid="worktop-mfg-cutout-table">
    <thead>
      <tr>
        <th>${escapeHtml(t("code"))}</th>
        <th>${escapeHtml(t("cutouts"))}</th>
        <th>${escapeHtml(t("name"))}</th>
        <th>${escapeHtml(t("kind"))}</th>
        <th>${escapeHtml(t("dimsMm"))}</th>
        <th>${escapeHtml(t("xyMm"))}</th>
        <th>Id</th>
      </tr>
    </thead>
    <tbody>${cutoutRows}</tbody>
  </table>
  <h2 id="worktop-mfg-joints-heading">${escapeHtml(t("joints"))}</h2>
  <table id="worktop-mfg-joint-table" data-testid="worktop-mfg-joint-table">
    <thead>
      <tr>
        <th>${escapeHtml(t("code"))}</th>
        <th>${escapeHtml(t("kind"))}</th>
        <th>Len (${escapeHtml(t("unitSuffixMm"))})</th>
        <th>Overlap</th>
        <th>Other</th>
        <th>Id</th>
      </tr>
    </thead>
    <tbody>${jointRows}</tbody>
  </table>
  ${buildSheetFooterHtml(
    branding,
    `${t("honestyWorktopManufacturing")} ${WORKTOP_MANUFACTURING_HONESTY}`,
  )}
</body>
</html>`;
}

export function exportWorktopPlanSheet(
  scene: CadScene = getCadScene(),
): string {
  const html = buildWorktopPlanSheetHtml(scene);
  const fileName = `${safeName(scene)}_worktop_plan.html`;
  downloadText(html, fileName, "text/html;charset=utf-8");
  return fileName;
}

/** Alias — Design → Export manufacturing sheet (same HTML as tech pack worktop). */
export function exportWorktopManufacturingSheet(
  scene: CadScene = getCadScene(),
): string {
  return exportWorktopPlanSheet(scene);
}

/** Open worktop manufacturing sheet and trigger browser print. */
export function printWorktopPlanSheet(
  scene: CadScene = getCadScene(),
): void {
  const html = buildWorktopPlanSheetHtml(scene);
  const w = window.open("", "_blank", "noopener,noreferrer");
  if (!w) {
    exportWorktopPlanSheet(scene);
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  window.setTimeout(() => {
    try {
      w.print();
    } catch {
      /* ignore */
    }
  }, 250);
}

/** Alias for Design → Export print manufacturing sheet. */
export function printWorktopManufacturingSheet(
  scene: CadScene = getCadScene(),
): void {
  printWorktopPlanSheet(scene);
}

export function buildPrintSheetsHtml(
  scene: CadScene = getCadScene(),
  quote?: SceneQuoteTotals,
  pricing?: Partial<OfferPricingState>,
  locale: QuoteLocaleId = getActiveQuoteLocale(),
  brandingOverride?: PresentationBranding,
): string {
  const t = (key: Parameters<typeof quotePrintT>[0]) => quotePrintT(key, locale);
  const branding =
    brandingOverride != null
      ? normalizePresentationBranding(brandingOverride)
      : brandingForPrint();
  const stamp = new Date().toLocaleString();
  const footer = buildSheetFooterHtml(branding, t("honestyPrint"));
  const totals =
    quote ??
    (() => {
      const lines = buildQuoteLinesFromScene(
        scene.objects,
        pricing,
        scene.wallFeatures ?? [],
      );
      return computeQuoteTotals(
        lines,
        pricing?.taxPct ?? 21,
        pricing,
      );
    })();
  const currency = totals.currencyCode || pricing?.currencyCode || "EUR";
  const money = (n: number) => formatOfferMoney(n, currency);
  const planSvg = cloneSvgMarkup("#plan-viewport svg.cad-plan-svg");
  const elevSvg = cloneSvgMarkup(
    "#elevation-viewport svg.cad-elevation-svg",
  );
  const prefs = getAppPrefsSnapshot();
  const bounds = roomBounds(scene);
  const planSpanMm = Math.max(
    1,
    bounds.maxX - bounds.minX,
    bounds.maxY - bounds.minY,
  );
  /** Live plan zoom (px/mm) when viewport is mounted; else a print-friendly default. */
  let planPxPerMm = 0.2;
  try {
    const planSvgEl = document.querySelector(
      "#plan-viewport svg.cad-plan-svg",
    ) as SVGSVGElement | null;
    const worldG = planSvgEl?.querySelector(
      ":scope > g",
    ) as SVGGElement | null;
    const tr = worldG?.getAttribute("transform") ?? "";
    const scaleMatch = /scale\(\s*([0-9.eE+-]+)/.exec(tr);
    if (scaleMatch) {
      const s = Number(scaleMatch[1]);
      if (Number.isFinite(s) && s > 0) planPxPerMm = s;
    }
  } catch {
    /* keep default */
  }
  const elevPxPerMm = 0.14;
  const planScaleModel = buildScaleBarModel({
    preferredLengthMm: preferredBarLengthFromSpanMm(planSpanMm),
    pxPerMm: planPxPerMm,
    displayUnit: prefs.displayUnit,
    locale: prefs.locale,
  });
  const elevScaleModel = buildScaleBarModel({
    preferredLengthMm: 1000,
    pxPerMm: elevPxPerMm,
    displayUnit: prefs.displayUnit,
    locale: prefs.locale,
  });
  const planScaleChrome = buildPrintScaleChromeHtml({
    kind: "plan",
    preferredLengthMm: planScaleModel.lengthMm,
    pxPerMm: planPxPerMm,
    displayUnit: prefs.displayUnit,
    locale: prefs.locale,
    includeNorth: true,
    titleBlockAware: true,
  });
  const elevScaleChrome = buildPrintScaleChromeHtml({
    kind: "elevation",
    preferredLengthMm: elevScaleModel.lengthMm,
    pxPerMm: elevPxPerMm,
    displayUnit: prefs.displayUnit,
    locale: prefs.locale,
    includeNorth: false,
    titleBlockAware: true,
  });
  const validUntil = pricing?.validUntil
    ? `<p>${escapeHtml(t("validUntil"))}: ${escapeHtml(pricing.validUntil)}</p>`
    : "";
  const followUp = pricing?.followUpDate
    ? `<p>${escapeHtml(t("followUp"))}: ${escapeHtml(pricing.followUpDate)}${
        pricing.reminderNotes?.trim()
          ? ` — ${escapeHtml(pricing.reminderNotes.trim())}`
          : ""
      }</p>`
    : pricing?.reminderNotes?.trim()
      ? `<p>${escapeHtml(t("reminder"))}: ${escapeHtml(pricing.reminderNotes.trim())}</p>`
      : "";
  const lineRows =
    totals.lines.length === 0
      ? `<tr><td colspan="6">${escapeHtml(t("noQuoteLines"))}</td></tr>`
      : totals.lines
          .map(
            (l) => `<tr>
              <td>${escapeHtml(l.code)}</td>
              <td>${escapeHtml(l.description)}</td>
              <td>${l.qty}</td>
              <td>${l.discountPct.toFixed(1)}</td>
              <td>${l.unitPrice != null ? money(l.unitPrice) : "—"}</td>
              <td>${money(l.lineTotal)}</td>
            </tr>
            ${
              l.notes
                ? `<tr class="line-note"><td></td><td colspan="5">${escapeHtml(l.notes)}</td></tr>`
                : ""
            }`,
          )
          .join("");

  const hasWhiteboardMarks =
    (scene.annotations ?? []).some((a) => (a.view ?? "plan") === "plan") &&
    scene.layers.annotations !== false;

  return `<!DOCTYPE html>
<html lang="${locale}">
<head>
<meta charset="utf-8"/>
<title>${escapeHtml(scene.projectName)} — print sheets</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: "Segoe UI", system-ui, sans-serif; color: #111; margin: 0; }
  .sheet { page-break-after: always; padding: 0.5rem 0 1rem; }
  .sheet:last-child { page-break-after: auto; }
  h1 { font-size: 18pt; margin: 0 0 0.35rem; }
  h2 { font-size: 12pt; margin: 0 0 0.5rem; color: #333; }
  .meta { font-size: 10pt; color: #444; margin: 0 0 0.75rem; }
  .viewport-frame {
    border: 1px solid #ccc; background: #f4f5f7; padding: 0.5rem;
    overflow: hidden; max-height: 170mm;
  }
  .viewport-frame svg { max-width: 100%; height: auto; display: block; }
  table { width: 100%; border-collapse: collapse; font-size: 10pt; }
  th, td { border: 1px solid #ccc; padding: 0.35rem 0.45rem; text-align: left; }
  th { background: #eee; }
  .totals { margin-top: 0.75rem; width: 16rem; }
  .totals td { border: 0; padding: 0.2rem 0.35rem; }
  .totals td:last-child { text-align: right; font-weight: 600; }
  .line-note td { font-style: italic; color: #555; border-top: 0; }
  .sheet-missing { color: #888; font-style: italic; }
  ${buildTitleBlockCss()}
  ${buildPrintScaleChromeCss()}
  @media print {
    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
</style>
</head>
<body>
  <section class="sheet" id="sheet-plan">
    ${buildTitleBlockHtml(branding, {
      projectName: scene.projectName,
      roomName: scene.roomName,
      sheetLabel: t("plan"),
      stamp,
      scaleLabel: formatScaleTitleField(planScaleModel),
      extraMeta: hasWhiteboardMarks ? t("whiteboardMarks") : undefined,
    })}
    ${planScaleChrome}
    <div class="viewport-frame">${planSvg}</div>
    ${footer}
  </section>
  <section class="sheet" id="sheet-elevation">
    ${buildTitleBlockHtml(branding, {
      projectName: scene.projectName,
      roomName: scene.roomName,
      sheetLabel: t("elevationSection"),
      stamp,
      scaleLabel: formatScaleTitleField(elevScaleModel),
      extraMeta: (scene.sectionPlanes ?? []).length
        ? (scene.sectionPlanes ?? []).map((p) => p.name).join(", ")
        : undefined,
    })}
    ${elevScaleChrome}
    <div class="viewport-frame">${elevSvg}</div>
    ${footer}
  </section>
  <section class="sheet" id="sheet-quote">
    ${buildTitleBlockHtml(branding, {
      projectName: scene.projectName,
      roomName: scene.roomName,
      sheetLabel: `${t("quoteSummary")} (${currency})`,
      stamp,
    })}
    ${validUntil}
    ${followUp}
    <table>
      <thead>
        <tr><th>${escapeHtml(t("code"))}</th><th>${escapeHtml(t("description"))}</th><th>${escapeHtml(t("qty"))}</th><th>${escapeHtml(t("discPct"))}</th><th>${escapeHtml(t("unit"))}</th><th>${escapeHtml(t("total"))}</th></tr>
      </thead>
      <tbody>${lineRows}</tbody>
    </table>
    ${buildQuoteTotalsTableHtml(totals, t, money)}
    ${buildQuotePaymentScheduleHtml(totals.grandTotal, pricing, money, locale)}
    ${footer}
  </section>
  <section class="sheet" id="sheet-worktop">
    ${buildTitleBlockHtml(branding, {
      projectName: scene.projectName,
      roomName: scene.roomName,
      sheetLabel: t("worktopPlan"),
      stamp,
      extraMeta: t("worktopSheetMeta"),
    })}
    <div class="viewport-frame">${buildWorktopPlanSvg(scene)}</div>
    ${footer}
  </section>
</body>
</html>`;
}

/** Download multi-page print HTML (plan + elevation + quote). */
export function exportPrintSheets(
  scene: CadScene = getCadScene(),
  pricing?: Partial<OfferPricingState>,
): string {
  const html = buildPrintSheetsHtml(scene, undefined, pricing);
  const fileName = `${safeName(scene)}_sheets.html`;
  downloadText(html, fileName, "text/html;charset=utf-8");
  return fileName;
}

/** Open print sheets in a new window and trigger print (PDF via browser). */
export function printSheets(
  scene: CadScene = getCadScene(),
  pricing?: Partial<OfferPricingState>,
): void {
  const html = buildPrintSheetsHtml(scene, undefined, pricing);
  const w = window.open("", "_blank", "noopener,noreferrer");
  if (!w) {
    exportPrintSheets(scene, pricing);
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  window.setTimeout(() => {
    try {
      w.print();
    } catch {
      /* ignore */
    }
  }, 250);
}

/* ─── Named tech sheet templates (Furniture / Install / Worktop / Covering) ─── */

function layerAllowsObject(
  obj: SceneObject,
  layers: PlanLayerVisibility,
): boolean {
  const layer = objectKindLayer(obj.kind);
  if (!layer) return true;
  return layers[layer] !== false;
}

function planBoundsForObjects(
  scene: CadScene,
  objects: SceneObject[],
): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const w of scene.walls) {
    minX = Math.min(minX, w.start.x, w.end.x);
    minY = Math.min(minY, w.start.y, w.end.y);
    maxX = Math.max(maxX, w.start.x, w.end.x);
    maxY = Math.max(maxY, w.start.y, w.end.y);
  }
  for (const o of objects) {
    const a = objectPlanAabb(o);
    minX = Math.min(minX, a.minX);
    minY = Math.min(minY, a.minY);
    maxX = Math.max(maxX, a.maxX);
    maxY = Math.max(maxY, a.maxY);
  }
  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, maxX: 4000, maxY: 3000 };
  }
  return { minX, minY, maxX, maxY };
}

function objectFill(kind: string): string {
  switch (kind) {
    case "cabinet":
    case "island":
      return "#c8d0d8";
    case "appliance":
      return "#9aa8b4";
    case "hood":
      return "#b0b8c0";
    case "door":
    case "window":
    case "niche":
      return "#e8e0d0";
    case "worktop":
      return "#6e757c";
    case "plinth":
    case "skirting":
    case "filler":
    case "cornice":
    case "lightPelmet":
      return "#a8b090";
    default:
      return "#d0d4d8";
  }
}

/** Filtered plan SVG for a tech-sheet layer mask (walls + objects + optional install). */
export function buildFilteredPlanSvg(
  scene: CadScene,
  layers: PlanLayerVisibility,
): string {
  const objects = scene.objects.filter(
    (o) => o.kind !== "annotation" && layerAllowsObject(o, layers),
  );
  const bounds = planBoundsForObjects(scene, objects);
  const pad = 120;
  const vbX = bounds.minX - pad;
  const vbY = bounds.minY - pad;
  const vbW = Math.max(200, bounds.maxX - bounds.minX + pad * 2);
  const vbH = Math.max(200, bounds.maxY - bounds.minY + pad * 2);
  const parts: string[] = [];

  if (layers.walls !== false) {
    for (const w of scene.walls) {
      parts.push(
        `<line x1="${w.start.x}" y1="${w.start.y}" x2="${w.end.x}" y2="${w.end.y}" stroke="#333" stroke-width="${Math.max(8, w.thickness * 0.35)}" stroke-linecap="square"/>`,
      );
    }
  }

  for (const o of objects) {
    const fill = escapeHtml(o.color ?? objectFill(o.kind));
    const pts =
      o.outline && o.outline.length >= 3
        ? o.outline.map((p) => `${p.x},${p.y}`).join(" ")
        : null;
    if (pts) {
      parts.push(
        `<polygon points="${pts}" fill="${fill}" fill-opacity="0.88" stroke="#1e2328" stroke-width="1.5"/>`,
      );
    } else {
      const rad = (o.rotYDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const corners = [
        { x: 0, y: 0 },
        { x: o.width, y: 0 },
        { x: o.width, y: o.depth },
        { x: 0, y: o.depth },
      ].map((p) => `${o.x + p.x * cos - p.y * sin},${o.y + p.x * sin + p.y * cos}`);
      parts.push(
        `<polygon points="${corners.join(" ")}" fill="${fill}" fill-opacity="0.88" stroke="#1e2328" stroke-width="1.5"/>`,
      );
    }
    const label = escapeHtml(o.sku ?? o.name);
    if (label) {
      parts.push(
        `<text x="${o.x + o.width / 2}" y="${o.y + o.depth / 2}" text-anchor="middle" dominant-baseline="middle" font-family="Segoe UI,sans-serif" font-size="22" fill="#111">${label}</text>`,
      );
    }
  }

  if (layers.install !== false) {
    for (const run of scene.pipeRuns ?? []) {
      if (!run.points || run.points.length < 2) continue;
      const pts = run.points.map((p) => `${p.x},${p.y}`).join(" ");
      const stroke =
        run.media === "gas"
          ? "#c45c26"
          : run.media === "drain"
            ? "#5a6570"
            : "#1a7a9c";
      parts.push(
        `<polyline points="${pts}" fill="none" stroke="${stroke}" stroke-width="${Math.max(2, (run.diameterMm || 15) / 4)}" stroke-linecap="round" stroke-linejoin="round"/>`,
      );
      const mid = run.points[Math.floor(run.points.length / 2)]!;
      parts.push(
        `<text x="${mid.x + 20}" y="${mid.y - 20}" font-family="Segoe UI,sans-serif" font-size="22" fill="${stroke}">${escapeHtml(run.code ?? run.name)}</text>`,
      );
    }
    for (const sym of scene.installSymbols ?? []) {
      const pos = resolveInstallWorldPos(sym, scene.walls);
      const label = escapeHtml(sym.code ?? INSTALL_KIND_LABELS[sym.kind]);
      parts.push(
        `<circle cx="${pos.x}" cy="${pos.y}" r="40" fill="none" stroke="#2f6fed" stroke-width="3"/>`,
      );
      parts.push(
        `<text x="${pos.x + 50}" y="${pos.y + 10}" font-family="Segoe UI,sans-serif" font-size="28" fill="#1a3a7a">${label}</text>`,
      );
    }
    for (const ref of scene.installReferencePoints ?? []) {
      const label = escapeHtml(ref.code ?? ref.name);
      parts.push(
        `<circle cx="${ref.x}" cy="${ref.y}" r="32" fill="#fff" stroke="#b45309" stroke-width="3"/>`,
      );
      parts.push(
        `<line x1="${ref.x - 48}" y1="${ref.y}" x2="${ref.x + 48}" y2="${ref.y}" stroke="#b45309" stroke-width="2"/>`,
      );
      parts.push(
        `<line x1="${ref.x}" y1="${ref.y - 48}" x2="${ref.x}" y2="${ref.y + 48}" stroke="#b45309" stroke-width="2"/>`,
      );
      parts.push(
        `<text x="${ref.x + 55}" y="${ref.y - 10}" font-family="Segoe UI,sans-serif" font-size="28" fill="#92400e">${label}</text>`,
      );
      const leader = referencePointLeader(ref, scene.walls, scene.objects);
      if (leader) {
        const ids = getSceneInstallDimStyle(scene);
        const lineAttrs = installDimLineHtmlAttrs(ids);
        const geo = applyInstallDimStyleOffset(
          {
            x1: leader.from.x,
            y1: leader.from.y,
            x2: leader.to.x,
            y2: leader.to.y,
          },
          ids,
        );
        parts.push(
          `<line x1="${geo.x1}" y1="${geo.y1}" x2="${geo.x2}" y2="${geo.y2}" ${lineAttrs} fill="none"/>`,
        );
        const terms = installDimTerminatorsHtml(
          geo.x1,
          geo.y1,
          geo.x2,
          geo.y2,
          ids,
        );
        if (terms) parts.push(terms);
        const fs = Math.round(22 * ids.textSize);
        parts.push(
          `<text x="${(geo.x1 + geo.x2) / 2}" y="${(geo.y1 + geo.y2) / 2 - 8}" text-anchor="middle" font-family="Segoe UI,sans-serif" font-size="${fs}" fill="${ids.labelFill}">${escapeHtml(leader.label)}</text>`,
        );
      }
    }
    {
      const ids = getSceneInstallDimStyle(scene);
      const lineAttrs = installDimLineHtmlAttrs(ids);
      const fs = Math.round(22 * ids.textSize);
      const styleId = scene.activeInstallDimStyleId ?? "standard";
      for (const dim of scene.installDimAnnotations ?? []) {
        parts.push(
          `<g data-dim-style="${escapeHtml(styleId)}" data-arrow-style="${ids.arrowStyle}">`,
        );
        parts.push(
          `<line x1="${dim.x1}" y1="${dim.y1}" x2="${dim.x2}" y2="${dim.y2}" ${lineAttrs} fill="none"/>`,
        );
        const terms = installDimTerminatorsHtml(
          dim.x1,
          dim.y1,
          dim.x2,
          dim.y2,
          ids,
        );
        if (terms) parts.push(terms);
        parts.push(
          `<text x="${(dim.x1 + dim.x2) / 2}" y="${(dim.y1 + dim.y2) / 2 - 6}" text-anchor="middle" font-family="Segoe UI,sans-serif" font-size="${fs}" fill="${ids.labelFill}">${escapeHtml(dim.label)}</text>`,
        );
        parts.push(`</g>`);
      }
    }
  }

  if (layers.annotations !== false) {
    for (const a of scene.annotations) {
      if (resolveAnnotationView(a) !== "plan") continue;
      parts.push(...annotationSvgParts(a));
    }
  }

  if (layers.positionNumbers !== false && scene.positionNumbers?.visible !== false) {
    for (const o of objects) {
      const n = scene.positionNumbers?.assignments?.[o.id];
      if (typeof n !== "number" || n <= 0) continue;
      parts.push(
        `<circle cx="${o.x + o.width / 2}" cy="${o.y + 40}" r="28" fill="#fff" stroke="#1e5aab" stroke-width="2"/>`,
      );
      parts.push(
        `<text x="${o.x + o.width / 2}" y="${o.y + 46}" text-anchor="middle" font-family="Segoe UI,sans-serif" font-size="24" fill="#1e5aab">${n}</text>`,
      );
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vbX} ${vbY} ${vbW} ${vbH}" width="100%" height="auto">
  ${parts.join("\n  ")}
</svg>`;
}

/** Covering panel plan SVG (codes + dims). */
export function buildCoveringPlanSvg(scene: CadScene = getCadScene()): string {
  const panels = listCoveringObjects(scene.objects);
  if (panels.length === 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 120" width="400" height="120">
  <text x="12" y="64" font-family="Segoe UI,sans-serif" font-size="14" fill="#666">No covering panels in scene</text>
</svg>`;
  }
  const layers = layersForTechSheet("covering");
  return buildFilteredPlanSvg(scene, layers);
}

export function buildCoveringPlanSheetHtml(
  scene: CadScene = getCadScene(),
  locale: QuoteLocaleId = getActiveQuoteLocale(),
): string {
  const t = (key: Parameters<typeof quotePrintT>[0]) => quotePrintT(key, locale);
  const panels = listCoveringObjects(scene.objects);
  const rows =
    panels.length === 0
      ? `<tr><td colspan="5">${escapeHtml(t("noQuoteLines"))}</td></tr>`
      : panels
          .map((p) => {
            const trim =
              typeof p.trimOffsetMm === "number"
                ? String(Math.round(p.trimOffsetMm))
                : "—";
            return `<tr>
              <td>${escapeHtml(p.sku ?? "—")}</td>
              <td>${escapeHtml(coveringKindLabel(p.kind))}</td>
              <td>${escapeHtml(p.name)}</td>
              <td>${Math.round(p.width)}×${Math.round(p.depth)}×${Math.round(p.height)}</td>
              <td>${trim}</td>
            </tr>`;
          })
          .join("");
  const svg = buildCoveringPlanSvg(scene);
  return `<!DOCTYPE html>
<html lang="${locale}">
<head>
<meta charset="utf-8"/>
<title>${escapeHtml(scene.projectName)} — ${escapeHtml(t("coveringPlan"))}</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: "Segoe UI", system-ui, sans-serif; color: #111; margin: 0; padding: 0.5rem 1rem; }
  h1 { font-size: 18pt; margin: 0 0 0.35rem; }
  h2 { font-size: 12pt; margin: 0.75rem 0 0.35rem; color: #333; }
  .meta { font-size: 10pt; color: #444; margin: 0 0 0.75rem; }
  .title-block { display: flex; justify-content: space-between; gap: 1rem; border-bottom: 1px solid #ccc; padding-bottom: 0.35rem; margin-bottom: 0.5rem; }
  .title-block .sheet-type { font-size: 11pt; font-weight: 600; color: #333; }
  .viewport-frame { border: 1px solid #ccc; background: #f4f5f7; padding: 0.5rem; overflow: hidden; }
  .viewport-frame svg { max-width: 100%; height: auto; display: block; }
  table { width: 100%; border-collapse: collapse; font-size: 10pt; margin-top: 0.5rem; }
  th, td { border: 1px solid #ccc; padding: 0.35rem 0.45rem; text-align: left; }
  th { background: #eee; }
  .honesty { font-size: 8pt; color: #777; margin-top: 0.75rem; }
</style>
</head>
<body>
  <div class="title-block">
    <div>
      <h1>${escapeHtml(scene.projectName)}</h1>
      <div class="sheet-type">${escapeHtml(t("coveringPlan"))}</div>
    </div>
    <p class="meta">StudioCAD · ${escapeHtml(new Date().toLocaleString())}<br/>${escapeHtml(t("room"))}: ${escapeHtml(scene.roomName)}</p>
  </div>
  <div class="viewport-frame">${svg}</div>
  <table>
    <thead>
      <tr><th>${escapeHtml(t("code"))}</th><th>${escapeHtml(t("kind"))}</th><th>${escapeHtml(t("name"))}</th><th>${escapeHtml(t("dimsWxDxHMm"))}</th><th>${escapeHtml(t("trimMm"))}</th></tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <p class="honesty">${escapeHtml(t("honestyCovering"))}</p>
</body>
</html>`;
}

export function exportCoveringPlanSheet(
  scene: CadScene = getCadScene(),
): string {
  const html = buildCoveringPlanSheetHtml(scene);
  const fileName = `${safeName(scene)}_covering_plan.html`;
  downloadText(html, fileName, "text/html;charset=utf-8");
  return fileName;
}

function furnitureScheduleRows(
  scene: CadScene,
  locale: QuoteLocaleId = getActiveQuoteLocale(),
): string {
  const kinds = new Set([
    "cabinet",
    "island",
    "appliance",
    "hood",
    "door",
    "window",
    "niche",
  ]);
  const rows = scene.objects.filter((o) => kinds.has(o.kind));
  if (rows.length === 0) {
    return `<tr><td colspan="4">${escapeHtml(quotePrintT("noFurniture", locale))}</td></tr>`;
  }
  return rows
    .map((o) => {
      const pos = scene.positionNumbers?.assignments?.[o.id];
      return `<tr>
        <td>${pos != null ? String(pos) : "—"}</td>
        <td>${escapeHtml(o.sku ?? "—")}</td>
        <td>${escapeHtml(o.name)}</td>
        <td>${Math.round(o.width)}×${Math.round(o.depth)}×${Math.round(o.height)}</td>
      </tr>`;
    })
    .join("");
}

function installScheduleRows(
  scene: CadScene,
  locale: QuoteLocaleId = getActiveQuoteLocale(),
): string {
  const rows = buildInstallList(scene);
  if (rows.length === 0) {
    return `<tr><td colspan="6">${escapeHtml(quotePrintT("noInstall", locale))}</td></tr>`;
  }
  return rows
    .map(
      (r) => `<tr>
        <td>${escapeHtml(r.kind)}</td>
        <td>${escapeHtml(r.code)}</td>
        <td>${escapeHtml(r.name)}</td>
        <td>${r.xMm}, ${r.yMm}</td>
        <td>${r.heightMm}</td>
        <td>${escapeHtml(r.note || "—")}</td>
      </tr>`,
    )
    .join("");
}

function sheetChromeCss(): string {
  return `
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: "Segoe UI", system-ui, sans-serif; color: #111; margin: 0; padding: 0.5rem 1rem; }
  h1 { font-size: 18pt; margin: 0 0 0.2rem; }
  h2 { font-size: 12pt; margin: 0; color: #333; }
  .meta { font-size: 10pt; color: #444; margin: 0; text-align: right; }
  .title-block { display: flex; justify-content: space-between; gap: 1rem; border-bottom: 1px solid #ccc; padding-bottom: 0.35rem; margin-bottom: 0.5rem; align-items: flex-end; }
  .viewport-frame { border: 1px solid #ccc; background: #f4f5f7; padding: 0.5rem; overflow: hidden; max-height: 140mm; }
  .viewport-frame svg { max-width: 100%; height: auto; display: block; }
  table { width: 100%; border-collapse: collapse; font-size: 10pt; margin-top: 0.5rem; }
  th, td { border: 1px solid #ccc; padding: 0.35rem 0.45rem; text-align: left; }
  th { background: #eee; }
  .honesty { font-size: 8pt; color: #777; margin-top: 0.75rem; }
  ${buildTitleBlockCss()}
`;
}

/**
 * Build a named tech sheet (Furniture / Install / Worktop / Covering).
 * Filters layers for the plan graphic and uses a titled title block.
 * Honesty: browser HTML/print only — not a document vault.
 */
export function buildTechSheetHtml(
  template: TechSheetTemplateId,
  scene: CadScene = getCadScene(),
  locale: QuoteLocaleId = getActiveQuoteLocale(),
): string {
  const t = (key: Parameters<typeof quotePrintT>[0]) => quotePrintT(key, locale);
  const title = techSheetTitle(template, locale);
  const layers = layersForTechSheet(template);
  const stamp = new Date().toLocaleString();

  if (template === "worktop") {
    // Reuse dedicated worktop sheet (codes / joints / sideboards) with title block wrap.
    const inner = buildWorktopPlanSheetHtml(scene, locale);
    // Already a full document — return as-is (Wave 4 path preserved).
    return inner;
  }

  if (template === "covering") {
    return buildCoveringPlanSheetHtml(scene, locale);
  }

  const svg = buildFilteredPlanSvg(scene, layers);
  let tableHead: string;
  let tableBody: string;
  if (template === "furniture") {
    tableHead = `<tr><th>${escapeHtml(t("posNum"))}</th><th>${escapeHtml(t("code"))}</th><th>${escapeHtml(t("name"))}</th><th>${escapeHtml(t("dimsWxDxHMm"))}</th></tr>`;
    tableBody = furnitureScheduleRows(scene, locale);
  } else {
    tableHead = `<tr><th>${escapeHtml(t("kind"))}</th><th>${escapeHtml(t("code"))}</th><th>${escapeHtml(t("name"))}</th><th>${escapeHtml(t("xyMm"))}</th><th>${escapeHtml(t("height"))}</th><th>${escapeHtml(t("note"))}</th></tr>`;
    tableBody = installScheduleRows(scene, locale);
  }

  const branding = brandingForPrint();
  return `<!DOCTYPE html>
<html lang="${locale}">
<head>
<meta charset="utf-8"/>
<title>${escapeHtml(scene.projectName)} — ${escapeHtml(title)}</title>
<style>${sheetChromeCss()}</style>
</head>
<body>
  ${buildTitleBlockHtml(branding, {
    projectName: scene.projectName,
    roomName: scene.roomName,
    sheetLabel: title,
    stamp,
    extraMeta: `${t("template")}: ${template}`,
  })}
  <div class="viewport-frame">${svg}</div>
  <table>
    <thead>${tableHead}</thead>
    <tbody>${tableBody}</tbody>
  </table>
  ${buildSheetFooterHtml(
    branding,
    `${t("honestyTech")} ${t("template")}: ${template}.`,
  )}
</body>
</html>`;
}

export function exportTechSheet(
  template: TechSheetTemplateId,
  scene: CadScene = getCadScene(),
): string {
  const html = buildTechSheetHtml(template, scene);
  const fileName = `${safeName(scene)}_${template}_plan.html`;
  downloadText(html, fileName, "text/html;charset=utf-8");
  return fileName;
}

/** Open a named tech sheet and trigger browser print. */
export function printTechSheet(
  template: TechSheetTemplateId,
  scene: CadScene = getCadScene(),
): void {
  const html = buildTechSheetHtml(template, scene);
  const w = window.open("", "_blank", "noopener,noreferrer");
  if (!w) {
    exportTechSheet(template, scene);
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  window.setTimeout(() => {
    try {
      w.print();
    } catch {
      /* ignore */
    }
  }, 250);
}

/* ─── Wave 12 · Lane 5 — Export all tech pack (local HTML / print only) ─── */

export const TECH_PACK_HONESTY =
  "Local CadShell tech pack — browser HTML/print multi-file only. Not Winner MSA / document vault / Flex Cloud pack.";

/** Ordered sheets in the one-click tech pack. */
export const TECH_PACK_SHEET_IDS = [
  "furniture",
  "install",
  "worktop",
  "covering",
  "fitting",
  "quote",
  "hardware",
] as const;

export type TechPackSheetId = (typeof TECH_PACK_SHEET_IDS)[number];

export const TECH_PACK_SHEET_LABELS: Record<TechPackSheetId, string> = {
  furniture: "Furniture plan",
  install: "Install plan",
  worktop: "Worktop plan",
  covering: "Covering plan",
  fitting: "Fitting plan",
  quote: "Quote summary",
  hardware: "Hardware / fittings",
};

export type TechPackPart = {
  id: TechPackSheetId;
  label: string;
  fileName: string;
  html: string;
};

function extractHtmlBody(html: string): string {
  const m = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(html);
  return m ? m[1]!.trim() : html;
}

function extractHtmlStyles(html: string): string {
  const chunks: string[] = [];
  const re = /<style[^>]*>([\s\S]*?)<\/style>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) != null) {
    if (match[1]?.trim()) chunks.push(match[1].trim());
  }
  return chunks.join("\n");
}

/**
 * Standalone quote sheet for the tech pack (title-block + lines).
 * Reuses quoteModel rollup + shared totals/payment helpers — same honesty as print-batch quote.
 */
export function buildQuoteSheetHtml(
  scene: CadScene = getCadScene(),
  pricing?: Partial<OfferPricingState>,
  locale: QuoteLocaleId = getActiveQuoteLocale(),
): string {
  const t = (key: Parameters<typeof quotePrintT>[0]) => quotePrintT(key, locale);
  const branding = brandingForPrint();
  const stamp = new Date().toLocaleString();
  const lines = buildQuoteLinesFromScene(
    scene.objects,
    pricing,
    scene.wallFeatures ?? [],
  );
  const totals = computeQuoteTotals(lines, pricing?.taxPct ?? 21, pricing);
  const currency = totals.currencyCode || pricing?.currencyCode || "EUR";
  const money = (n: number) => formatOfferMoney(n, currency);
  const lineRows =
    totals.lines.length === 0
      ? `<tr><td colspan="6">${escapeHtml(t("noQuoteLines"))}</td></tr>`
      : totals.lines
          .map(
            (l) => `<tr>
              <td>${escapeHtml(l.code)}</td>
              <td>${escapeHtml(l.description)}</td>
              <td>${l.qty}</td>
              <td>${l.discountPct.toFixed(1)}</td>
              <td>${l.unitPrice != null ? money(l.unitPrice) : "—"}</td>
              <td>${money(l.lineTotal)}</td>
            </tr>`,
          )
          .join("");
  return `<!DOCTYPE html>
<html lang="${locale}">
<head>
<meta charset="utf-8"/>
<title>${escapeHtml(scene.projectName)} — ${escapeHtml(t("quoteSummary"))}</title>
<style>
${sheetChromeCss()}
  .totals { margin-top: 0.75rem; width: 16rem; }
  .totals td { border: 0; padding: 0.2rem 0.35rem; }
  .totals td:last-child { text-align: right; font-weight: 600; }
  .quote-payment-schedule { margin-top: 1rem; }
  .quote-payment-schedule h2 { margin: 0 0 0.35rem; }
  .quote-payment-schedule .meta { font-size: 8pt; color: #666; text-align: left; margin: 0 0 0.5rem; }
</style>
</head>
<body>
  ${buildTitleBlockHtml(branding, {
    projectName: scene.projectName,
    roomName: scene.roomName,
    sheetLabel: `${t("quoteSummary")} (${currency})`,
    stamp,
  })}
  <table>
    <thead>
      <tr><th>${escapeHtml(t("code"))}</th><th>${escapeHtml(t("description"))}</th><th>${escapeHtml(t("qty"))}</th><th>${escapeHtml(t("discPct"))}</th><th>${escapeHtml(t("unit"))}</th><th>${escapeHtml(t("total"))}</th></tr>
    </thead>
    <tbody>${lineRows}</tbody>
  </table>
  ${buildQuoteTotalsTableHtml(totals, t, money)}
  ${buildQuotePaymentScheduleHtml(totals.grandTotal, pricing, money, locale)}
  ${buildSheetFooterHtml(branding, TECH_PACK_HONESTY)}
</body>
</html>`;
}

/** Build the seven tech-pack HTML parts in print order. */
export function buildTechPackParts(
  scene: CadScene = getCadScene(),
  pricing?: Partial<OfferPricingState>,
  locale: QuoteLocaleId = getActiveQuoteLocale(),
): TechPackPart[] {
  const base = safeName(scene);
  return [
    {
      id: "furniture",
      label: TECH_PACK_SHEET_LABELS.furniture,
      fileName: `${base}_furniture_plan.html`,
      html: buildTechSheetHtml("furniture", scene, locale),
    },
    {
      id: "install",
      label: TECH_PACK_SHEET_LABELS.install,
      fileName: `${base}_install_plan.html`,
      html: buildTechSheetHtml("install", scene, locale),
    },
    {
      id: "worktop",
      label: TECH_PACK_SHEET_LABELS.worktop,
      fileName: `${base}_worktop_plan.html`,
      html: buildTechSheetHtml("worktop", scene, locale),
    },
    {
      id: "covering",
      label: TECH_PACK_SHEET_LABELS.covering,
      fileName: `${base}_covering_plan.html`,
      html: buildTechSheetHtml("covering", scene, locale),
    },
    {
      id: "fitting",
      label: TECH_PACK_SHEET_LABELS.fitting,
      fileName: `${base}_fitting_plan.html`,
      html: buildFittingPlanSheetHtml(scene),
    },
    {
      id: "quote",
      label: TECH_PACK_SHEET_LABELS.quote,
      fileName: `${base}_quote_sheet.html`,
      html: buildQuoteSheetHtml(scene, pricing, locale),
    },
    {
      id: "hardware",
      label: TECH_PACK_SHEET_LABELS.hardware,
      fileName: `${base}_hardware_fittings.html`,
      html: buildHardwareFittingsSheetHtml(scene),
    },
  ];
}

/**
 * Combined multi-page HTML for sequenced browser print
 * (furniture → install → worktop → covering → fitting → quote → hardware).
 */
export function buildAllTechPackHtml(
  scene: CadScene = getCadScene(),
  pricing?: Partial<OfferPricingState>,
): string {
  const parts = buildTechPackParts(scene, pricing);
  const styleChunks = new Set<string>();
  styleChunks.add(`
  @page { size: A4 landscape; margin: 12mm; }
  .sheet { page-break-after: always; padding: 0.5rem 0 1rem; }
  .sheet:last-child { page-break-after: auto; }
  .tech-pack-banner { font-size: 8pt; color: #777; margin: 0 0 0.5rem; }
  @media print {
    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
`);
  styleChunks.add(sheetChromeCss());
  for (const part of parts) {
    const styles = extractHtmlStyles(part.html);
    if (styles) styleChunks.add(styles);
  }
  const sections = parts
    .map(
      (part) => `<section class="sheet" id="sheet-tech-${part.id}">
  <p class="tech-pack-banner">${escapeHtml(part.label)} · ${escapeHtml(TECH_PACK_HONESTY)}</p>
  ${extractHtmlBody(part.html)}
</section>`,
    )
    .join("\n");
  return `<!DOCTYPE html>
<html lang="${getActiveQuoteLocale()}">
<head>
<meta charset="utf-8"/>
<title>${escapeHtml(scene.projectName)} — tech pack</title>
<style>
${[...styleChunks].join("\n")}
</style>
</head>
<body>
${sections}
</body>
</html>`;
}

/**
 * Staggered multi-file HTML downloads (no zip).
 * Returns file names started.
 */
export async function exportAllTechPack(
  scene: CadScene = getCadScene(),
  pricing?: Partial<OfferPricingState>,
  delayMs = 180,
): Promise<string[]> {
  const parts = buildTechPackParts(scene, pricing);
  const names: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]!;
    downloadText(part.html, part.fileName, "text/html;charset=utf-8");
    names.push(part.fileName);
    if (i < parts.length - 1) {
      await new Promise((r) => window.setTimeout(r, delayMs));
    }
  }
  return names;
}

/**
 * Open sequenced tech pack (one multi-page window) and trigger print.
 * Popup blocked → falls back to multi-file download.
 */
export function printAllTechPack(
  scene: CadScene = getCadScene(),
  pricing?: Partial<OfferPricingState>,
): void {
  const html = buildAllTechPackHtml(scene, pricing);
  const w = window.open("", "_blank", "noopener,noreferrer");
  if (!w) {
    void exportAllTechPack(scene, pricing);
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  window.setTimeout(() => {
    try {
      w.print();
    } catch {
      /* ignore */
    }
  }, 250);
}

/* —— Wave 8 · W8-F email share quote pack (local downloads / mailto only) —— */

/**
 * Build quote HTML + CSV files for email/share multi-download.
 * Honesty: local blobs only — no SMTP / Flex Cloud mail.
 */
export function buildEmailShareQuoteFiles(
  totals: SceneQuoteTotals,
  projectName: string,
  options?: {
    customerName?: string;
    notes?: string;
    includeHtml?: boolean;
    includeCsv?: boolean;
    /** Offer deposit / stages for HTML schedule only (CSV unchanged). */
    depositPct?: number;
    depositAmount?: number;
    paymentSchedule?: OfferPricingState["paymentSchedule"];
  },
): EmailDraftFile[] {
  const includeHtml = options?.includeHtml !== false;
  const includeCsv = options?.includeCsv !== false;
  const out: EmailDraftFile[] = [];
  if (includeHtml) {
    const html = buildSimpleQuoteHtml({
      projectName,
      customerName: options?.customerName,
      currencyCode: totals.currencyCode,
      lines: totals.lines,
      subtotal: totals.subtotal,
      taxAmount: totals.taxAmount,
      grandTotal: totals.grandTotal,
      taxPct: totals.taxPct,
      lineDiscountAmount: totals.lineDiscountAmount,
      globalOffsetAmount: totals.globalOffsetAmount,
      totalDiscount: totals.totalDiscount,
      marginPercent: totals.marginPercent,
      marginAmount: totals.marginAmount,
      notes: options?.notes,
      depositPct: options?.depositPct,
      depositAmount: options?.depositAmount,
      paymentSchedule: options?.paymentSchedule,
    });
    out.push(buildQuoteHtmlDraftFile(html, projectName));
  }
  if (includeCsv) {
    const { csv } = quoteTotalsToCsv(totals, projectName);
    out.push(buildQuoteCsvDraftFile(csv, projectName));
  }
  return out;
}

/** Convenience: live scene quote → email-share files. */
export function buildEmailShareQuoteFilesFromScene(
  scene: CadScene = getCadScene(),
  pricing: Partial<OfferPricingState> = {},
  options?: { customerName?: string; notes?: string },
): EmailDraftFile[] {
  const lines = buildQuoteLinesFromScene(
    scene.objects,
    pricing,
    scene.wallFeatures ?? [],
  );
  const totals = computeQuoteTotals(lines, pricing.taxPct ?? 21, pricing);
  return buildEmailShareQuoteFiles(totals, scene.projectName, {
    ...options,
    depositPct: pricing.depositPct,
    depositAmount: pricing.depositAmount,
    paymentSchedule: pricing.paymentSchedule,
  });
}

/* —— Wave 8 · W8-E sales-order print pack (local HTML/CSV; no EANCOM) —— */

/** Download sales-order HTML + CSV pack via exportCad entry point. */
export function exportSalesOrderSheet(input: SalesOrderPrintInput): string[] {
  return exportSalesOrderPack(input);
}

/** Open sales-order HTML print dialog. */
export function printSalesOrderSheet(input: SalesOrderPrintInput): void {
  printSalesOrder(input);
}

/** Print sales-order HTML and download CSV (supplier CSV remains separate). */
export function printSalesOrderSheetPack(input: SalesOrderPrintInput): string[] {
  return printAndExportSalesOrderPack(input);
}

/** Build sales-order HTML string (for callers that already have order input). */
export function buildSalesOrderSheetHtml(input: SalesOrderPrintInput): string {
  return buildSalesOrderHtml(input);
}

