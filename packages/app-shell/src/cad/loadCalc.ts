/**
 * Water / electric load calculation lite sheets (Wave 10 · Lane 6).
 *
 * Sums appliance counts, heuristic amp estimates, and water points from the
 * live CadScene (appliances + install symbols + light fixtures).
 *
 * Honesty: heuristic local rules for kitchen design sketches —
 * NOT certified electrical / plumbing engineering, panel schedules, or
 * building-code compliance.
 */

import { getCadScene } from "./sceneStore.js";
import type {
  ApplianceFuel,
  CadScene,
  InstallSymbolKind,
  SceneObject,
} from "./sceneTypes.js";
import { INSTALL_KIND_LABELS } from "./sceneTypes.js";
import { isLightFixtureKind } from "./lighting.js";
import { resolveCutoutPurpose } from "./worktop.js";

export const LOAD_CALC_HONESTY =
  "Heuristic local CadShell load sheet — not certified electrical/plumbing engineering, panel design, or code compliance.";

/** Appliance class used for amp heuristics + rollups. */
export type LoadApplianceClass =
  | "fridge"
  | "freezer"
  | "dishwasher"
  | "washer"
  | "dryer"
  | "oven"
  | "hob_induction"
  | "hob_electric"
  | "hob_gas"
  | "microwave"
  | "hood"
  | "coffee"
  | "sink"
  | "other_electric"
  | "other_gas"
  | "other";

export type LoadLineKind =
  | "appliance"
  | "install"
  | "light"
  | "summary";

export type LoadCalcLine = {
  id: string;
  kind: LoadLineKind;
  /** Appliance class, install kind, or light kind. */
  category: string;
  code: string;
  name: string;
  qty: number;
  /** Heuristic continuous / nameplate amp estimate (A). */
  ampsEach: number;
  ampsTotal: number;
  /** Count toward water supply points. */
  waterPoints: number;
  /** Count toward waste / drain points. */
  wastePoints: number;
  note: string;
  fuel?: ApplianceFuel | "";
};

export type LoadCalcSummary = {
  applianceCount: number;
  electricApplianceCount: number;
  gasApplianceCount: number;
  inductionApplianceCount: number;
  /** Sum of heuristic appliance (+ light) amps before diversity. */
  totalAmpsRaw: number;
  /**
   * Applied diversity factor (local rule of thumb).
   * Not a code-compliant demand factor.
   */
  diversityFactor: number;
  /** totalAmpsRaw × diversityFactor (rounded). */
  totalAmpsDiversified: number;
  socketCount: number;
  switchCount: number;
  outletCount: number;
  waterPointCount: number;
  wastePointCount: number;
  extractCount: number;
  lightFixtureCount: number;
  lightAmps: number;
};

export type LoadCalcResult = {
  projectName: string;
  roomName: string;
  lines: LoadCalcLine[];
  summary: LoadCalcSummary;
  honesty: string;
  ranAt: number;
};

/** Diversity applied to raw amp sum — sketch only. */
export const LOAD_CALC_DIVERSITY_FACTOR = 0.7;

/**
 * Heuristic nameplate amp defaults (single-phase sketch values).
 * Tuned for demo kitchen articles — replace with manufacturer data in a real pack.
 */
export const HEURISTIC_AMPS: Record<LoadApplianceClass, number> = {
  fridge: 2,
  freezer: 2,
  dishwasher: 10,
  washer: 10,
  dryer: 13,
  oven: 16,
  hob_induction: 32,
  hob_electric: 25,
  hob_gas: 0.5,
  microwave: 10,
  hood: 1.5,
  coffee: 10,
  sink: 0,
  other_electric: 5,
  other_gas: 0.5,
  other: 0,
};

/** Small continuous amp sketch for design-time light fixtures. */
export const HEURISTIC_LIGHT_AMPS = 0.4;

const WATER_INSTALL_KINDS: ReadonlySet<InstallSymbolKind> = new Set([
  "water",
  "floorSupply",
]);

const WASTE_INSTALL_KINDS: ReadonlySet<InstallSymbolKind> = new Set([
  "drain",
  "floorDrain",
]);

const ELECTRIC_OUTLET_KINDS: ReadonlySet<InstallSymbolKind> = new Set([
  "socket",
  "ceilingOutlet",
]);

function blobOf(obj: SceneObject): string {
  return `${obj.name} ${obj.description ?? ""} ${obj.sku ?? ""}`.toLowerCase();
}

function fuelOf(obj: SceneObject): ApplianceFuel | undefined {
  return obj.applianceConfig?.fuel;
}

/**
 * Classify an appliance / hood / sink-like object for amp heuristics.
 */
export function classifyLoadAppliance(obj: SceneObject): LoadApplianceClass {
  if (obj.kind === "hood") return "hood";

  const purpose = resolveCutoutPurpose(obj);
  if (purpose === "Sink") return "sink";
  if (purpose === "Cooktops") {
    const fuel = fuelOf(obj);
    if (fuel === "induction") return "hob_induction";
    if (fuel === "gas") return "hob_gas";
    if (fuel === "electric") return "hob_electric";
    const blob = blobOf(obj);
    if (/\binduction\b/.test(blob)) return "hob_induction";
    if (/\bgas\b/.test(blob)) return "hob_gas";
    return "hob_electric";
  }

  const blob = blobOf(obj);
  if (/\b(fridge|refrigerator|kühlschrank|koelkast)\b/.test(blob)) return "fridge";
  if (/\b(freezer|gefrier)\b/.test(blob)) return "freezer";
  if (/\b(dishwasher|vaatwasser|spülmaschine)\b/.test(blob)) return "dishwasher";
  if (/\b(washer|washing.?machine|waschmaschine|wasmachine)\b/.test(blob)) {
    return "washer";
  }
  if (/\b(dryer|trockner|droger)\b/.test(blob)) return "dryer";
  if (/\b(microwave|mikro)\b/.test(blob)) return "microwave";
  if (/\b(coffee|espresso|kaffee)\b/.test(blob)) return "coffee";
  if (/\b(oven|backofen|oven)\b/.test(blob)) return "oven";
  if (/\b(hood|extractor|afzuig|dunst)\b/.test(blob)) return "hood";
  if (/\b(sink|bowl|basin|spüle)\b/.test(blob)) return "sink";
  if (/\b(hob|cooktop|kochfeld)\b/.test(blob)) {
    const fuel = fuelOf(obj);
    if (fuel === "induction" || /\binduction\b/.test(blob)) return "hob_induction";
    if (fuel === "gas" || /\bgas\b/.test(blob)) return "hob_gas";
    return "hob_electric";
  }

  const fuel = fuelOf(obj);
  if (fuel === "gas") return "other_gas";
  if (fuel === "induction") return "other_electric";
  if (fuel === "electric") return "other_electric";
  if (obj.kind === "appliance") return "other_electric";
  return "other";
}

export function heuristicAmpsForClass(cls: LoadApplianceClass): number {
  return HEURISTIC_AMPS[cls] ?? 0;
}

function isLoadApplianceObject(obj: SceneObject): boolean {
  return obj.kind === "appliance" || obj.kind === "hood";
}

function applianceNote(cls: LoadApplianceClass, fuel?: ApplianceFuel): string {
  const amp = heuristicAmpsForClass(cls);
  const fuelBit = fuel ? ` · fuel ${fuel}` : "";
  return `Heuristic ${amp} A${fuelBit}`;
}

function installLineNote(kind: InstallSymbolKind): string {
  if (WATER_INSTALL_KINDS.has(kind)) return "Water supply point (count)";
  if (WASTE_INSTALL_KINDS.has(kind)) return "Waste / drain point (count)";
  if (kind === "socket" || kind === "ceilingOutlet") {
    return "Outlet count — amps from appliances, not sockets";
  }
  if (kind === "switch") return "Switch count (control)";
  if (kind === "extract" || kind === "ceilingVent") {
    return "Extract / vent count";
  }
  if (kind === "gas") return "Gas point (count)";
  return INSTALL_KIND_LABELS[kind] ?? kind;
}

function downloadBlob(content: string, fileName: string, mime: string): void {
  if (typeof document === "undefined") return;
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function csvEscape(s: string): string {
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function safeFileStem(name: string): string {
  return name.replace(/\s+/g, "_").replace(/[^\w\-]+/g, "") || "scene";
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Build water/electric load lines + summary from a CadScene.
 */
export function buildLoadCalc(
  scene: CadScene = getCadScene(),
): LoadCalcResult {
  const lines: LoadCalcLine[] = [];

  let applianceCount = 0;
  let electricApplianceCount = 0;
  let gasApplianceCount = 0;
  let inductionApplianceCount = 0;
  let applianceAmps = 0;
  let waterFromAppliances = 0;
  let wasteFromAppliances = 0;

  for (const obj of scene.objects ?? []) {
    if (!isLoadApplianceObject(obj)) continue;
    const cls = classifyLoadAppliance(obj);
    const fuel = fuelOf(obj);
    const ampsEach = heuristicAmpsForClass(cls);
    const waterPoints = cls === "sink" ? 1 : 0;
    const wastePoints = cls === "sink" ? 1 : 0;
    applianceCount += 1;
    applianceAmps += ampsEach;
    waterFromAppliances += waterPoints;
    wasteFromAppliances += wastePoints;
    if (cls === "hob_induction" || fuel === "induction") {
      inductionApplianceCount += 1;
    } else if (
      cls === "hob_gas" ||
      cls === "other_gas" ||
      fuel === "gas"
    ) {
      gasApplianceCount += 1;
    } else if (ampsEach > 0 || fuel === "electric") {
      electricApplianceCount += 1;
    }

    lines.push({
      id: obj.id,
      kind: "appliance",
      category: cls,
      code: obj.sku ?? obj.id,
      name: obj.name,
      qty: 1,
      ampsEach,
      ampsTotal: ampsEach,
      waterPoints,
      wastePoints,
      note: applianceNote(cls, fuel),
      fuel: fuel ?? "",
    });
  }

  let socketCount = 0;
  let switchCount = 0;
  let outletCount = 0;
  let waterFromInstall = 0;
  let wasteFromInstall = 0;
  let extractCount = 0;

  for (const sym of scene.installSymbols ?? []) {
    const kind = sym.kind;
    let ampsEach = 0;
    let waterPoints = 0;
    let wastePoints = 0;

    if (WATER_INSTALL_KINDS.has(kind)) {
      waterPoints = 1;
      waterFromInstall += 1;
    }
    if (WASTE_INSTALL_KINDS.has(kind)) {
      wastePoints = 1;
      wasteFromInstall += 1;
    }
    if (ELECTRIC_OUTLET_KINDS.has(kind)) {
      outletCount += 1;
      if (kind === "socket") socketCount += 1;
    }
    if (kind === "switch") switchCount += 1;
    if (kind === "extract" || kind === "ceilingVent") extractCount += 1;

    lines.push({
      id: sym.id,
      kind: "install",
      category: kind,
      code: sym.code ?? INSTALL_KIND_LABELS[kind] ?? kind,
      name: sym.name || INSTALL_KIND_LABELS[kind] || kind,
      qty: 1,
      ampsEach,
      ampsTotal: 0,
      waterPoints,
      wastePoints,
      note: installLineNote(kind),
      fuel: "",
    });
  }

  let lightFixtureCount = 0;
  let lightAmps = 0;
  for (const obj of scene.objects ?? []) {
    if (!isLightFixtureKind(obj.kind)) continue;
    lightFixtureCount += 1;
    const ampsEach = HEURISTIC_LIGHT_AMPS;
    lightAmps += ampsEach;
    lines.push({
      id: obj.id,
      kind: "light",
      category: obj.kind,
      code: obj.sku ?? obj.id,
      name: obj.name,
      qty: 1,
      ampsEach,
      ampsTotal: ampsEach,
      waterPoints: 0,
      wastePoints: 0,
      note: `Heuristic fixture ${ampsEach} A`,
      fuel: "electric",
    });
  }

  const totalAmpsRaw = round1(applianceAmps + lightAmps);
  const diversityFactor = LOAD_CALC_DIVERSITY_FACTOR;
  const totalAmpsDiversified = round1(totalAmpsRaw * diversityFactor);

  const summary: LoadCalcSummary = {
    applianceCount,
    electricApplianceCount,
    gasApplianceCount,
    inductionApplianceCount,
    totalAmpsRaw,
    diversityFactor,
    totalAmpsDiversified,
    socketCount,
    switchCount,
    outletCount,
    waterPointCount: waterFromAppliances + waterFromInstall,
    wastePointCount: wasteFromAppliances + wasteFromInstall,
    extractCount,
    lightFixtureCount,
    lightAmps: round1(lightAmps),
  };

  lines.sort((a, b) => {
    const order = { appliance: 0, light: 1, install: 2, summary: 3 } as const;
    const d = order[a.kind] - order[b.kind];
    if (d !== 0) return d;
    return a.name.localeCompare(b.name);
  });

  return {
    projectName: scene.projectName,
    roomName: scene.roomName,
    lines,
    summary,
    honesty: LOAD_CALC_HONESTY,
    ranAt: Date.now(),
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** CSV text for load calc lite. */
export function loadCalcToCsv(result: LoadCalcResult): string {
  const s = result.summary;
  const lines = [
    `# StudioCAD water/electric load calc lite — ${result.projectName}`,
    `# Room: ${result.roomName}`,
    `# ${LOAD_CALC_HONESTY}`,
    `# Diversity factor (heuristic): ${s.diversityFactor}`,
    "",
    "# Summary",
    "Metric,Value",
    `Appliance_count,${s.applianceCount}`,
    `Electric_appliance_count,${s.electricApplianceCount}`,
    `Gas_appliance_count,${s.gasApplianceCount}`,
    `Induction_appliance_count,${s.inductionApplianceCount}`,
    `Total_amps_raw,${s.totalAmpsRaw}`,
    `Diversity_factor,${s.diversityFactor}`,
    `Total_amps_diversified,${s.totalAmpsDiversified}`,
    `Socket_count,${s.socketCount}`,
    `Switch_count,${s.switchCount}`,
    `Outlet_count,${s.outletCount}`,
    `Water_point_count,${s.waterPointCount}`,
    `Waste_point_count,${s.wastePointCount}`,
    `Extract_count,${s.extractCount}`,
    `Light_fixture_count,${s.lightFixtureCount}`,
    `Light_amps,${s.lightAmps}`,
    "",
    "# Detail",
    "Kind,Category,Code,Name,Qty,AmpsEach,AmpsTotal,WaterPoints,WastePoints,Fuel,Note",
    ...result.lines.map((r) =>
      [
        csvEscape(r.kind),
        csvEscape(r.category),
        csvEscape(r.code),
        csvEscape(r.name),
        String(r.qty),
        String(r.ampsEach),
        String(r.ampsTotal),
        String(r.waterPoints),
        String(r.wastePoints),
        csvEscape(r.fuel ?? ""),
        csvEscape(r.note),
      ].join(","),
    ),
  ];
  return `${lines.join("\n")}\n`;
}

/** HTML sheet for load calc lite. */
export function buildLoadCalcSheetHtml(
  result: LoadCalcResult = buildLoadCalc(),
): string {
  const s = result.summary;
  const stamp = new Date(result.ranAt).toLocaleString();
  const detailRows =
    result.lines.length === 0
      ? `<tr><td colspan="9">No appliances, lights, or install symbols in scene</td></tr>`
      : result.lines
          .map(
            (r) => `<tr>
        <td>${escapeHtml(r.kind)}</td>
        <td>${escapeHtml(r.category)}</td>
        <td>${escapeHtml(r.code)}</td>
        <td>${escapeHtml(r.name)}</td>
        <td>${r.qty}</td>
        <td>${r.ampsEach}</td>
        <td>${r.ampsTotal}</td>
        <td>${r.waterPoints || "—"}</td>
        <td>${escapeHtml(r.note)}</td>
      </tr>`,
          )
          .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>${escapeHtml(result.projectName)} — load calc lite</title>
<style>
  @page { size: A4 portrait; margin: 12mm; }
  body { font-family: "Segoe UI", system-ui, sans-serif; color: #111; margin: 0; padding: 0.75rem 1rem; }
  h1 { font-size: 18pt; margin: 0 0 0.15rem; }
  h2 { font-size: 12pt; margin: 0.85rem 0 0.35rem; color: #333; }
  .meta { font-size: 10pt; color: #444; margin: 0; text-align: right; }
  .title-block { display: flex; justify-content: space-between; gap: 1rem; border-bottom: 1px solid #ccc; padding-bottom: 0.35rem; margin-bottom: 0.5rem; align-items: flex-end; }
  .banner { background: #fff8e6; border: 1px solid #e0c56a; color: #5a4a10; padding: 0.45rem 0.6rem; font-size: 9pt; margin: 0.5rem 0 0.75rem; }
  .summary { display: grid; grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr)); gap: 0.4rem; margin: 0.5rem 0 0.75rem; }
  .summary .cell { border: 1px solid #ddd; padding: 0.4rem 0.5rem; background: #f7f8fa; }
  .summary .label { font-size: 8pt; color: #666; text-transform: uppercase; letter-spacing: 0.03em; }
  .summary .value { font-size: 14pt; font-weight: 600; margin-top: 0.1rem; }
  table { width: 100%; border-collapse: collapse; font-size: 9.5pt; margin-top: 0.25rem; }
  th, td { border: 1px solid #ccc; padding: 0.3rem 0.4rem; text-align: left; }
  th { background: #eee; }
  .honesty { font-size: 8pt; color: #777; margin-top: 0.85rem; }
</style>
</head>
<body>
  <div class="title-block">
    <div>
      <h1>${escapeHtml(result.projectName)}</h1>
      <h2 style="margin:0">Water / electric load calc lite</h2>
    </div>
    <p class="meta">StudioCAD · ${escapeHtml(stamp)}<br/>
      Room: ${escapeHtml(result.roomName)}
    </p>
  </div>
  <div class="banner" role="note">${escapeHtml(LOAD_CALC_HONESTY)}</div>
  <h2>Summary</h2>
  <div class="summary">
    <div class="cell"><div class="label">Appliances</div><div class="value">${s.applianceCount}</div></div>
    <div class="cell"><div class="label">Amps (raw)</div><div class="value">${s.totalAmpsRaw} A</div></div>
    <div class="cell"><div class="label">Amps × ${s.diversityFactor} diversity</div><div class="value">${s.totalAmpsDiversified} A</div></div>
    <div class="cell"><div class="label">Water points</div><div class="value">${s.waterPointCount}</div></div>
    <div class="cell"><div class="label">Waste points</div><div class="value">${s.wastePointCount}</div></div>
    <div class="cell"><div class="label">Sockets / outlets</div><div class="value">${s.socketCount} / ${s.outletCount}</div></div>
    <div class="cell"><div class="label">Switches</div><div class="value">${s.switchCount}</div></div>
    <div class="cell"><div class="label">Lights (amps)</div><div class="value">${s.lightFixtureCount} (${s.lightAmps} A)</div></div>
  </div>
  <h2>Detail</h2>
  <table>
    <thead>
      <tr>
        <th>Kind</th><th>Category</th><th>Code</th><th>Name</th>
        <th>Qty</th><th>A each</th><th>A tot</th><th>Water</th><th>Note</th>
      </tr>
    </thead>
    <tbody>${detailRows}</tbody>
  </table>
  <p class="honesty">${escapeHtml(result.honesty)} Diversity factor ${s.diversityFactor} is a local sketch rule only.</p>
</body>
</html>`;
}

export function exportLoadCalcCsv(
  scene: CadScene = getCadScene(),
): string {
  const result = buildLoadCalc(scene);
  const fileName = `${safeFileStem(result.projectName)}_LOAD_CALC.csv`;
  downloadBlob(loadCalcToCsv(result), fileName, "text/csv;charset=utf-8");
  return fileName;
}

export function exportLoadCalcSheet(
  scene: CadScene = getCadScene(),
): string {
  const result = buildLoadCalc(scene);
  const html = buildLoadCalcSheetHtml(result);
  const fileName = `${safeFileStem(result.projectName)}_load_calc.html`;
  downloadBlob(html, fileName, "text/html;charset=utf-8");
  return fileName;
}

export function printLoadCalcSheet(
  scene: CadScene = getCadScene(),
): void {
  const result = buildLoadCalc(scene);
  const html = buildLoadCalcSheetHtml(result);
  const w = window.open("", "_blank", "noopener,noreferrer");
  if (!w) {
    exportLoadCalcSheet(scene);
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

/** Short toast after export. */
export function loadCalcToastMessage(result: LoadCalcResult): string {
  const s = result.summary;
  return `Load calc: ${s.applianceCount} appliances · ${s.totalAmpsDiversified} A (×${s.diversityFactor}) · ${s.waterPointCount} water pts — heuristic`;
}
