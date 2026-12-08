/**
 * Plan door / appliance / cabinet swing arcs (Wave 11 / Wave 13 · W13-B).
 *
 * Honesty: local StudioCAD plan cues only — not manufacturer clearance
 * envelopes or code-checked egress arcs.
 */

import { CATALOG_ARTICLES } from "./catalogBrowserData.js";
import type { ApplianceHinge, SceneObject } from "./sceneTypes.js";

export const PLAN_SWING_ARCS_HONESTY =
  "Local plan swing cues (doors + cabinets + fridge/dishwasher) — not manufacturer clearance or egress checks.";

export type PlanSwingSide = "left" | "right";

export type PlanSwingArc = {
  /** Object-local SVG path `d` (under objectTransform). */
  d: string;
  /** Hinge point in object-local mm. */
  hinge: { x: number; y: number };
  /** Optional handle cue (opposite hinge) on the front edge. */
  handle?: { x: number; y: number; r: number };
  side: PlanSwingSide;
  kind: "door" | "appliance" | "cabinet";
  /** Arc radius used (mm). */
  depthMm: number;
};

function catalogPurpose(obj: SceneObject): string | null {
  const sku = obj.sku?.trim();
  if (!sku) return null;
  return CATALOG_ARTICLES.find((a) => a.code === sku)?.purpose ?? null;
}

function textBlob(obj: SceneObject): string {
  return `${obj.name ?? ""} ${obj.sku ?? ""} ${obj.description ?? ""}`.toLowerCase();
}

/** Fridge / dishwasher (or catalog equivalents) that get plan swing cues. */
export function isSwingAppliance(obj: SceneObject): boolean {
  if (obj.kind !== "appliance") return false;
  const purpose = catalogPurpose(obj);
  if (purpose === "Refrigerator" || purpose === "Dishwasher") return true;
  const blob = textBlob(obj);
  return (
    /\bfridge\b|\brefrigerat|\bdishwasher\b|\bdw\b/.test(blob) ||
    purpose === "Left hinge" ||
    purpose === "Right hinge"
  );
}

/** Cabinets / islands that can show a front door swing from the handle hinge. */
export function isSwingCabinet(obj: SceneObject): boolean {
  if (obj.kind !== "cabinet" && obj.kind !== "island") return false;
  if (obj.outline && obj.outline.length >= 6) return false;
  return obj.width > 0 && obj.depth > 0;
}

export function resolveApplianceSwingSide(
  obj: SceneObject,
): PlanSwingSide | null {
  if (!isSwingAppliance(obj)) return null;
  const hinge = obj.applianceConfig?.hinge as ApplianceHinge | undefined;
  if (hinge === "left" || hinge === "right") return hinge;
  // Infer from name / purpose when hinge unset or "none".
  const purpose = catalogPurpose(obj);
  if (purpose === "Right hinge") return "right";
  if (purpose === "Left hinge") return "left";
  const blob = textBlob(obj);
  if (/\bright\s*hinge\b|\bhinge\s*right\b/.test(blob)) return "right";
  if (/\bleft\s*hinge\b|\bhinge\s*left\b/.test(blob)) return "left";
  // Default kitchen fridge/dishwasher: left hinge (handle on right).
  return "left";
}

/**
 * Cabinet door hinge side: explicit `swing` override, else opposite of handle.
 * Handle on left → hinge right; handle on right → hinge left; top/bottom → left.
 */
export function resolveCabinetSwingSide(
  obj: SceneObject,
): PlanSwingSide | null {
  if (!isSwingCabinet(obj)) return null;
  if (obj.swing === "left" || obj.swing === "right") return obj.swing;
  const pos = obj.handle?.position;
  if (pos === "left") return "right";
  if (pos === "right") return "left";
  // Top / bottom / unset: default left hinge (common kitchen door).
  return "left";
}

/** Resolve appliance / cabinet swing arc radius (mm). */
export function resolveSwingDepthMm(obj: SceneObject): number {
  const fromObj = obj.swingDepthMm;
  if (
    typeof fromObj === "number" &&
    Number.isFinite(fromObj) &&
    fromObj > 0
  ) {
    return Math.max(1, Math.round(fromObj));
  }
  const fromCfg = obj.applianceConfig?.swingDepthMm;
  if (
    typeof fromCfg === "number" &&
    Number.isFinite(fromCfg) &&
    fromCfg > 0
  ) {
    return Math.max(1, Math.round(fromCfg));
  }
  return Math.max(1, Math.round(obj.width));
}

/**
 * Door opening quarter-arc (matches legacy PlanViewport path).
 * Hinge at local origin for both sides; radius = opening width.
 */
export function doorSwingArc(obj: SceneObject): PlanSwingArc | null {
  if (obj.kind !== "door") return null;
  const side: PlanSwingSide = obj.swing === "right" ? "right" : "left";
  const r = Math.max(1, obj.width);
  const d =
    side === "right"
      ? `M 0 0 A ${r} ${r} 0 0 0 0 ${r}`
      : `M 0 0 A ${r} ${r} 0 0 1 ${r} 0`;
  return {
    d,
    hinge: { x: 0, y: 0 },
    side,
    kind: "door",
    depthMm: r,
  };
}

/**
 * Front-edge quarter-circle swing (appliance / cabinet).
 * Hinge on front; handle cue on the opposite front corner.
 * Local front = y = depth (matches handleLocalCentreMm convention).
 */
function frontEdgeSwingArc(
  obj: SceneObject,
  side: PlanSwingSide,
  kind: "appliance" | "cabinet",
): PlanSwingArc {
  const w = Math.max(1, obj.width);
  const depth = Math.max(1, obj.depth);
  const r = resolveSwingDepthMm(obj);
  const frontY = depth;
  const handleR = Math.max(12, Math.min(28, w * 0.04));
  if (side === "left") {
    const hx = 0;
    const hy = frontY;
    const d = `M ${hx + r} ${hy} A ${r} ${r} 0 0 1 ${hx} ${hy + r}`;
    return {
      d,
      hinge: { x: hx, y: hy },
      handle: { x: w, y: frontY, r: handleR },
      side,
      kind,
      depthMm: r,
    };
  }
  const hx = w;
  const hy = frontY;
  const d = `M ${hx - r} ${hy} A ${r} ${r} 0 0 0 ${hx} ${hy + r}`;
  return {
    d,
    hinge: { x: hx, y: hy },
    handle: { x: 0, y: frontY, r: handleR },
    side,
    kind,
    depthMm: r,
  };
}

/**
 * Appliance swing cue: quarter-circle in front of the carcass.
 * Hinge on front edge; handle cue on the opposite front corner.
 */
export function applianceSwingArc(obj: SceneObject): PlanSwingArc | null {
  const side = resolveApplianceSwingSide(obj);
  if (!side) return null;
  return frontEdgeSwingArc(obj, side, "appliance");
}

/**
 * Cabinet / island door swing from the handle hinge (hinge opposite handle).
 */
export function cabinetSwingArc(obj: SceneObject): PlanSwingArc | null {
  const side = resolveCabinetSwingSide(obj);
  if (!side) return null;
  return frontEdgeSwingArc(obj, side, "cabinet");
}

export function planSwingArcForObject(obj: SceneObject): PlanSwingArc | null {
  if (obj.kind === "door") return doorSwingArc(obj);
  if (obj.kind === "appliance") return applianceSwingArc(obj);
  if (obj.kind === "cabinet" || obj.kind === "island") {
    return cabinetSwingArc(obj);
  }
  return null;
}
