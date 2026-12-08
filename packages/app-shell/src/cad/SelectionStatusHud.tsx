/**
 * Wave 12 · Lane 3 — CadShell status-bar selection HUD.
 * Shows article code, unit-aware W×D×H, wall id, and plan position for the
 * primary selection. Lives in the drawing status strip only — not presentation
 * / clone chrome.
 */

import { useMemo } from "react";
import {
  formatLengthMm,
  localeToBcp47,
  useGlobalSettingsStore,
  type DisplayUnit,
  type QuoteLocaleCode,
} from "./globalSettingsStore.js";
import { wallLength } from "./openings.js";
import { resolvePositionNumber } from "./sections.js";
import { useCadScene } from "./sceneStore.js";
import type {
  PositionNumberSettings,
  SceneObject,
  Wall,
} from "./sceneTypes.js";

function formatBareLength(
  mm: number,
  unit: DisplayUnit,
  locale: QuoteLocaleCode,
): string {
  const bcp47 = localeToBcp47(locale);
  if (unit === "inch") {
    return new Intl.NumberFormat(bcp47, {
      maximumFractionDigits: 2,
      minimumFractionDigits: 0,
    }).format(mm / 25.4);
  }
  return new Intl.NumberFormat(bcp47, {
    maximumFractionDigits: 0,
  }).format(Math.round(mm));
}

/** Compact W×D×H with a single unit suffix (mm or in). */
export function formatDimsWxDxH(
  width: number,
  depth: number,
  height: number,
  unit: DisplayUnit = "mm",
  locale: QuoteLocaleCode = "en",
): string {
  const w = formatBareLength(width, unit, locale);
  const d = formatBareLength(depth, unit, locale);
  const h = formatBareLength(height, unit, locale);
  const suffix = unit === "inch" ? "in" : "mm";
  return `${w}×${d}×${h} ${suffix}`;
}

function formatPlanPos(
  x: number,
  y: number,
  unit: DisplayUnit,
  locale: QuoteLocaleCode,
): string {
  return `${formatLengthMm(x, unit, locale)}, ${formatLengthMm(y, unit, locale)}`;
}

type HudFields = {
  multiCount: number;
  article: string;
  dims: string;
  wallId: string;
  position: string;
  posNum: string;
  kindLabel: string;
};

function emptyHud(multiCount = 0): HudFields {
  return {
    multiCount,
    article: "—",
    dims: "—",
    wallId: "—",
    position: "—",
    posNum: "—",
    kindLabel: multiCount > 1 ? `${multiCount} selected` : "none",
  };
}

function hudFromObject(
  obj: SceneObject,
  walls: Wall[],
  positionNumbers: PositionNumberSettings | undefined,
  unit: DisplayUnit,
  locale: QuoteLocaleCode,
  multiCount: number,
): HudFields {
  const wall =
    obj.wallId != null
      ? walls.find((w) => w.id === obj.wallId) ?? null
      : null;
  const posN = resolvePositionNumber(positionNumbers, obj.id);
  return {
    multiCount,
    article: obj.sku?.trim() || obj.name || obj.id,
    dims: formatDimsWxDxH(obj.width, obj.depth, obj.height, unit, locale),
    wallId: wall?.id ?? obj.wallId ?? "—",
    position: formatPlanPos(obj.x, obj.y, unit, locale),
    posNum: posN != null ? String(posN) : "—",
    kindLabel: multiCount > 1 ? `${multiCount} selected` : obj.kind,
  };
}

function hudFromWall(
  wall: Wall,
  unit: DisplayUnit,
  locale: QuoteLocaleCode,
): HudFields {
  const len = wallLength(wall);
  const midX = (wall.start.x + wall.end.x) / 2;
  const midY = (wall.start.y + wall.end.y) / 2;
  return {
    multiCount: 1,
    article: wall.name || wall.id,
    dims: formatDimsWxDxH(len, wall.thickness, wall.height, unit, locale),
    wallId: wall.id,
    position: formatPlanPos(midX, midY, unit, locale),
    posNum: "—",
    kindLabel: "wall",
  };
}

/**
 * Thin selection readout for `#cad-project-status`.
 * Presentation / clone shells never mount this (CadShell early-return).
 */
export function SelectionStatusHud() {
  const scene = useCadScene();
  const displayUnit = useGlobalSettingsStore((s) => s.displayUnit);
  const locale = useGlobalSettingsStore((s) => s.locale);

  const hud = useMemo((): HudFields => {
    const multiCount = scene.selectedIds?.length ?? (scene.selectedId ? 1 : 0);
    const id = scene.selectedId;
    if (!id) return emptyHud(0);

    const obj = scene.objects.find((o) => o.id === id);
    if (obj) {
      return hudFromObject(
        obj,
        scene.walls,
        scene.positionNumbers,
        displayUnit,
        locale,
        multiCount > 0 ? multiCount : 1,
      );
    }

    const wall = scene.walls.find((w) => w.id === id);
    if (wall) return hudFromWall(wall, displayUnit, locale);

    const feat = (scene.wallFeatures ?? []).find((f) => f.id === id);
    if (feat) {
      return {
        multiCount: 1,
        article: feat.sku?.trim() || feat.name || feat.id,
        dims: formatDimsWxDxH(
          feat.widthMm,
          feat.depthMm,
          feat.heightMm,
          displayUnit,
          locale,
        ),
        wallId: feat.wallId || "—",
        position: `along ${formatLengthMm(feat.alongMm, displayUnit, locale)}`,
        posNum: "—",
        kindLabel: feat.kind,
      };
    }

    const tile = (scene.tileAreas ?? []).find((t) => t.id === id);
    if (tile) {
      return {
        multiCount: 1,
        article: tile.name || tile.id,
        dims: formatDimsWxDxH(
          tile.widthMm,
          tile.depthMm,
          tile.heightMm,
          displayUnit,
          locale,
        ),
        wallId: tile.wallId || "—",
        position: `along ${formatLengthMm(tile.alongMm, displayUnit, locale)}`,
        posNum: "—",
        kindLabel: tile.surface === "floor" ? "floor tile" : "tile",
      };
    }

    return {
      ...emptyHud(multiCount),
      article: id,
      kindLabel: multiCount > 1 ? `${multiCount} selected` : id,
    };
  }, [
    scene.selectedId,
    scene.selectedIds,
    scene.objects,
    scene.walls,
    scene.wallFeatures,
    scene.tileAreas,
    scene.positionNumbers,
    displayUnit,
    locale,
  ]);

  const title = [
    hud.kindLabel,
    hud.article !== "—" ? `code ${hud.article}` : null,
    hud.dims !== "—" ? hud.dims : null,
    hud.wallId !== "—" ? `wall ${hud.wallId}` : null,
    hud.position !== "—" ? `at ${hud.position}` : null,
    hud.posNum !== "—" ? `pos #${hud.posNum}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <span
      className="cad-status-selection-hud"
      id="cad-status-selection-hud"
      data-testid="cad-status-selection-hud"
      title={title}
      aria-live="polite"
    >
      <span className="cad-status-sel-label" id="cad-status-sel-label">
        Sel
      </span>
      <span
        className="cad-status-sel-kind"
        id="cad-status-sel-kind"
        data-testid="cad-status-sel-kind"
      >
        {hud.kindLabel}
      </span>
      <span className="cad-status-sel-sep" aria-hidden>
        ·
      </span>
      <span
        className="cad-status-sel-article"
        id="cad-status-sel-article"
        data-testid="cad-status-sel-article"
        data-article={hud.article}
      >
        {hud.article}
      </span>
      <span className="cad-status-sel-sep" aria-hidden>
        ·
      </span>
      <span
        className="cad-status-sel-dims"
        id="cad-status-sel-dims"
        data-testid="cad-status-sel-dims"
        data-unit={displayUnit}
      >
        {hud.dims}
      </span>
      <span className="cad-status-sel-sep" aria-hidden>
        ·
      </span>
      <span
        className="cad-status-sel-wall"
        id="cad-status-sel-wall"
        data-testid="cad-status-sel-wall"
        data-wall-id={hud.wallId}
      >
        {hud.wallId}
      </span>
      <span className="cad-status-sel-sep" aria-hidden>
        ·
      </span>
      <span
        className="cad-status-sel-pos"
        id="cad-status-sel-pos"
        data-testid="cad-status-sel-pos"
      >
        {hud.position}
      </span>
      {hud.posNum !== "—" ? (
        <>
          <span className="cad-status-sel-sep" aria-hidden>
            ·
          </span>
          <span
            className="cad-status-sel-posnum"
            id="cad-status-sel-posnum"
            data-testid="cad-status-sel-posnum"
          >
            #{hud.posNum}
          </span>
        </>
      ) : null}
    </span>
  );
}
