import { create } from "zustand";

export const WORKFLOW_STAGES = [
  { id: "setup", label: "Project setup", shortcut: "F7" },
  { id: "room", label: "Room definition", shortcut: "Ctrl+F2" },
  { id: "furnishing", label: "Furnishing", shortcut: "Ctrl+F3" },
  { id: "worktops", label: "Worktops", shortcut: "Ctrl+F4" },
  { id: "panels", label: "Covering panels", shortcut: "Ctrl+F9" },
  { id: "quote", label: "Quotation", shortcut: "F8" },
  { id: "delivery", label: "Presentation & delivery", shortcut: "" },
] as const;

export type WorkflowStage = (typeof WORKFLOW_STAGES)[number]["id"];
export const workflowIndex = (stage: WorkflowStage) =>
  WORKFLOW_STAGES.findIndex((entry) => entry.id === stage);

export const useWorkflow = create<{
  stage: WorkflowStage;
  reached: number;
  issue: string | null;
}>(() => ({ stage: "setup", reached: 0, issue: null }));

const TOOL_STAGES: Partial<Record<WorkflowStage, readonly string[]>> = {
  room: [
    "add-wall", "add-false-wall", "place-false-wall", "add-room",
    "edit-wall-length", "split-wall", "join-walls",
    "delete-wall", "add-door", "add-window", "add-niche", "add-dado",
    "add-picture-rail", "add-feature-panel", "add-wall-skirting",
    "add-wall-skirting-all", "sloping-ceiling", "ceiling-height-zone",
    "place-floor-beam", "place-soffit", "place-floor-hatch", "add-floor-beam-center",
    "add-soffit-center", "add-floor-hatch-center", "draw-pipe", "pipe-media-cycle",
    "pipe-route-cycle", "place-reference-point", "place-camera-path-point",
    "draw-section", "flip-section",
    "tile-draw-rect", "tile-draw-poly", "install-layer",
  ],
  furnishing: [
    "rotate", "nudge-calc", "place-corner-cabinet", "place-island-run",
    "island-align", "island-distribute", "island-fillers", "island-worktop",
    "filler-between", "filler-auto-run",
    "filler-wall-left", "align-flush-front", "align-wall-face", "align-wall-face-rotate",
    "align-face-and-flush", "distribute-equal-gaps", "check-design",
    "check-clashes", "draw-section", "flip-section", "measure", "install-layer",
  ],
  worktops: [
    "worktop-span", "worktop-draw", "worktop-cutout", "worktop-auto-run",
    "worktop-auto-sideboard", "island-worktop", "tile-auto-bands", "tile-draw-rect", "tile-draw-poly",
    "measure", "check-clashes",
  ],
  panels: [
    "plinths", "plinths-deepen", "skirtings", "skirtings-deepen", "skirtings-sync",
    "cornice-runs", "pelmet-runs", "covering-auto",
    "add-feature-panel", "measure",
  ],
  delivery: [
    "place-decor", "ceiling-light", "spot-light", "under-cab-lights", "plinth-lights",
    "handle-leds", "vitrine-lights", "under-shelf-lights", "auto-lights", "print",
    "fitting-plan-lite", "install-layer", "place-camera-path-point", "draw-section",
    "flip-section",
    "pos-numbers", "renumber", "annotate-pen", "annotate-arrow", "text", "comment",
    "measure", "ann-layer", "ann-clear", "check-design",
  ],
};
const STAGED_TOOLS = new Set(Object.values(TOOL_STAGES).flat());

export function workflowShowsTool(stage: WorkflowStage, id: string): boolean {
  /* Critical CadShell tools always visible once past setup (Wave features). */
  if (
    id === "check-design" ||
    id === "check-clashes" ||
    id === "print" ||
    id === "measure" ||
    id === "select" ||
    id === "move" ||
    id === "rotate" ||
    id === "history"
  ) {
    return stage !== "setup" && stage !== "quote";
  }
  if (id.startsWith("install-") && id !== "install-layer") {
    return stage === "room" || stage === "delivery" || stage === "furnishing";
  }
  if (id.startsWith("layer-preset-")) {
    return stage === "delivery" || stage === "furnishing" || stage === "panels";
  }
  /* Stage emphasis: show staged tools on their stage OR always after reached that stage. */
  if (!STAGED_TOOLS.has(id)) return true;
  if (TOOL_STAGES[stage]?.includes(id) === true) return true;
  /* Keep previously unlocked tools available (do not hide Wave CAD chrome). */
  const idx = workflowIndex(stage);
  for (const [st, tools] of Object.entries(TOOL_STAGES)) {
    if (tools?.includes(id) && workflowIndex(st as WorkflowStage) <= idx) {
      return true;
    }
  }
  return false;
}

/**
 * Soft stage hints for Tools/Room menus only.
 * Core Design / Wave 8–9 product menus (export, branding, offer, check,
 * backup, email, ordering, …) always remain available — workflow must not
 * hide CadShell features that already shipped.
 */
export function workflowShowsMenuItem(stage: WorkflowStage, id?: string): boolean {
  if (!id) return true;
  /* Always-on CadShell product surface (do not gate by stage). */
  if (
    /^menu-design-(new|open|save|rename|copy|backup|branding|global-settings|alternatives|recent|export|offer|quotation|bom|install|check|clash|section|layer|pos-numbers|renumber|whiteboard|email|ordering|import-gltf|catalog|import-room|import-dxf|import-plan-underlay|plan-underlay|survey|wall-features|worktop-edge-splash|worktop-cutout-library|hardware|align-wall-face|align-face-and-flush|wall-face-rotate|bulk-replace|array-along-wall)/.test(
      id,
    )
  ) {
    return true;
  }
  if (id.startsWith("menu-help-") || id.startsWith("menu-window-")) return true;
  /* Optional Tools/Room emphasis by stage — hide only when clearly off-stage. */
  if (id.startsWith("menu-tools-worktop-")) return stage === "worktops" || stage === "furnishing";
  if (/^menu-tools-(plinths|skirtings|cornice|light-pelmet|covering-auto)/.test(id)) {
    return stage === "panels" || stage === "furnishing" || stage === "delivery";
  }
  if (/^menu-tools-(filler|align-flush|align-wall-face|align-face-and-flush|wall-face-rotate|distribute-gaps|place-corner|place-island|island-|catalog)/.test(id)) {
    return stage === "furnishing" || stage === "worktops";
  }
  if (/^menu-room-(place-island|island-|align-wall-face|align-face-and-flush|wall-face-rotate|align-flush|distribute-gaps)/.test(id)) {
    return stage === "furnishing" || stage === "worktops";
  }
  if (id.startsWith("menu-tools-import-room") || id.startsWith("menu-tools-export-room")) {
    return stage === "room" || stage === "setup";
  }
  if (id === "menu-room-lights" || id === "menu-room-decor-library") {
    return stage === "delivery" || stage === "furnishing";
  }
  if (id === "menu-room-cabinet-run" || id === "menu-room-veneer-finish") {
    return stage === "furnishing" || stage === "worktops";
  }
  if (
    id === "menu-room-coverings" ||
    id === "menu-room-plinth-height-default" ||
    id === "menu-room-plinth-height-shop" ||
    id === "menu-room-plinth-height-apply"
  ) {
    return stage === "panels" || stage === "delivery" || stage === "furnishing";
  }
  if (id === "menu-room-auto-tiles" || id === "menu-room-worktop-splash") {
    return stage === "worktops" || stage === "panels" || stage === "furnishing";
  }
  return true;
}
