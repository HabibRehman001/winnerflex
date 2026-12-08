/**
 * Sloping ceilings + floor/ceiling room objects (Master §1).
 * Clean-room helpers for pitch geometry, elevation clips, and builders.
 */

import type {
  CadScene,
  CeilingHeightZone,
  CeilingPitchMode,
  FloorCeilingSubtype,
  SceneObject,
  SceneObjectKind,
  SlopingCeiling,
  SurfaceSide,
  Vec2,
  Wall,
} from "./sceneTypes.js";

function scenePlanBounds(scene: CadScene): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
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
  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, maxX: 4000, maxY: 3000 };
  }
  return { minX, minY, maxX, maxY };
}

export const DEFAULT_PITCH_ANGLE_DEG = 15;
export const DEFAULT_PITCH_RUN_MM = 1000;

export const DEFAULT_BEAM_WIDTH_MM = 2400;
export const DEFAULT_BEAM_DEPTH_MM = 150;
export const DEFAULT_BEAM_HEIGHT_MM = 200;

export const DEFAULT_SOFFIT_WIDTH_MM = 1200;
export const DEFAULT_SOFFIT_DEPTH_MM = 600;
export const DEFAULT_SOFFIT_HEIGHT_MM = 300;

export const DEFAULT_HATCH_SIZE_MM = 800;
export const DEFAULT_HATCH_THICKNESS_MM = 20;

export const FLOOR_CEILING_KINDS: readonly SceneObjectKind[] = [
  "floorObject",
  "ceilingObject",
] as const;

export function createDefaultSlopingCeiling(
  highWallId: string | null = null,
): SlopingCeiling {
  return {
    mode: "flat",
    angleDeg: DEFAULT_PITCH_ANGLE_DEG,
    riseMm: Math.round(
      DEFAULT_PITCH_RUN_MM * Math.tan((DEFAULT_PITCH_ANGLE_DEG * Math.PI) / 180),
    ),
    runMm: DEFAULT_PITCH_RUN_MM,
    highWallId,
  };
}

export function normalizeSlopingCeiling(raw: unknown): SlopingCeiling {
  const defaults = createDefaultSlopingCeiling();
  if (!raw || typeof raw !== "object") return defaults;
  const rec = raw as Record<string, unknown>;
  const modeRaw = rec.mode;
  const mode: CeilingPitchMode =
    modeRaw === "single" || modeRaw === "dual" || modeRaw === "flat"
      ? modeRaw
      : "flat";
  const angleDeg = Number(rec.angleDeg);
  const riseMm = Number(rec.riseMm);
  const runMm = Number(rec.runMm);
  const highHeightMm = Number(rec.highHeightMm);
  const lowHeightMm = Number(rec.lowHeightMm);
  return {
    mode,
    angleDeg: Number.isFinite(angleDeg)
      ? Math.max(0, Math.min(60, angleDeg))
      : defaults.angleDeg,
    riseMm: Number.isFinite(riseMm) ? Math.max(0, riseMm) : defaults.riseMm,
    runMm: Number.isFinite(runMm) && runMm > 0 ? runMm : defaults.runMm,
    highWallId:
      typeof rec.highWallId === "string"
        ? rec.highWallId
        : rec.highWallId === null
          ? null
          : defaults.highWallId,
    highWallIdB:
      typeof rec.highWallIdB === "string"
        ? rec.highWallIdB
        : rec.highWallIdB === null
          ? null
          : undefined,
    highHeightMm:
      Number.isFinite(highHeightMm) && highHeightMm > 0
        ? highHeightMm
        : undefined,
    lowHeightMm:
      Number.isFinite(lowHeightMm) && lowHeightMm > 0 ? lowHeightMm : undefined,
  };
}

export function isFloorCeilingKind(kind: SceneObjectKind): boolean {
  return kind === "floorObject" || kind === "ceilingObject";
}

export function pitchAngleDeg(sc: SlopingCeiling): number {
  if (sc.runMm > 0 && sc.riseMm > 0) {
    return (Math.atan(sc.riseMm / sc.runMm) * 180) / Math.PI;
  }
  return Math.max(0, sc.angleDeg);
}

export function pitchTan(sc: SlopingCeiling): number {
  return Math.tan((pitchAngleDeg(sc) * Math.PI) / 180);
}

export function pitchRiseRunLabel(sc: SlopingCeiling): string {
  const ang = pitchAngleDeg(sc);
  if (sc.runMm > 0 && sc.riseMm > 0) {
    return `${Math.round(sc.riseMm)}:${Math.round(sc.runMm)} (${ang.toFixed(1)}°)`;
  }
  return `${ang.toFixed(1)}°`;
}

function wallLen(wall: Wall): number {
  return Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
}

/** Unit along wall + inward normal (perp rotated CW so +points into typical CCW room). */
export function wallAxes(wall: Wall): {
  ux: number;
  uy: number;
  nx: number;
  ny: number;
  len: number;
} {
  const len = wallLen(wall);
  if (len < 1e-6) return { ux: 1, uy: 0, nx: 0, ny: 1, len: 0 };
  const ux = (wall.end.x - wall.start.x) / len;
  const uy = (wall.end.y - wall.start.y) / len;
  // Left-hand normal (inward for CCW wall rings used by CadShell rooms).
  const nx = -uy;
  const ny = ux;
  return { ux, uy, nx, ny, len };
}

/** Signed distance from wall line along inward normal (mm). */
export function signedDistFromWall(wall: Wall, p: Vec2): number {
  const { nx, ny } = wallAxes(wall);
  return (p.x - wall.start.x) * nx + (p.y - wall.start.y) * ny;
}

function resolveHighWall(
  scene: CadScene,
  sc: SlopingCeiling,
): Wall | null {
  if (sc.highWallId) {
    const w = scene.walls.find((x) => x.id === sc.highWallId);
    if (w) return w;
  }
  return scene.walls[0] ?? null;
}

function oppositeWall(scene: CadScene, high: Wall): Wall | null {
  const { nx, ny } = wallAxes(high);
  const mid = {
    x: (high.start.x + high.end.x) / 2,
    y: (high.start.y + high.end.y) / 2,
  };
  let best: Wall | null = null;
  let bestDot = -Infinity;
  for (const w of scene.walls) {
    if (w.id === high.id) continue;
    const ax = wallAxes(w);
    // Prefer wall facing the high wall (normals roughly opposite).
    const facing = -(ax.nx * nx + ax.ny * ny);
    const dist = signedDistFromWall(high, {
      x: (w.start.x + w.end.x) / 2,
      y: (w.start.y + w.end.y) / 2,
    });
    const score = facing * 2 + dist * 0.001;
    if (score > bestDot) {
      bestDot = score;
      best = w;
    }
  }
  // Fallback: farthest wall center along high inward normal.
  if (!best) {
    for (const w of scene.walls) {
      if (w.id === high.id) continue;
      const d = signedDistFromWall(high, {
        x: (w.start.x + w.end.x) / 2,
        y: (w.start.y + w.end.y) / 2,
      });
      if (d > bestDot) {
        bestDot = d;
        best = w;
      }
    }
  }
  void mid;
  return best;
}

export function slopingHighHeight(scene: CadScene, sc?: SlopingCeiling): number {
  const s = sc ?? scene.slopingCeiling;
  if (!s || s.mode === "flat") return scene.roomHeightMm;
  return s.highHeightMm && s.highHeightMm > 0
    ? s.highHeightMm
    : scene.roomHeightMm;
}

export function slopingLowHeight(scene: CadScene, sc?: SlopingCeiling): number {
  const s = sc ?? scene.slopingCeiling;
  if (!s || s.mode === "flat") return scene.roomHeightMm;
  if (s.lowHeightMm && s.lowHeightMm > 0) return s.lowHeightMm;
  const high = slopingHighHeight(scene, s);
  const highWall = resolveHighWall(scene, s);
  if (!highWall) return Math.max(1800, high - 600);
  const opp = oppositeWall(scene, highWall);
  const span = opp
    ? Math.abs(
        signedDistFromWall(highWall, {
          x: (opp.start.x + opp.end.x) / 2,
          y: (opp.start.y + opp.end.y) / 2,
        }),
      )
    : (() => {
        const b = scenePlanBounds(scene);
        return Math.max(b.maxX - b.minX, b.maxY - b.minY);
      })();
  const drop =
    s.mode === "dual" ? pitchTan(s) * (span / 2) : pitchTan(s) * span;
  return Math.max(1800, Math.round(high - drop));
}

/** Normalize a persisted ceiling height zone (flat plan region). */
export function normalizeCeilingHeightZone(
  raw: unknown,
): CeilingHeightZone | null {
  if (!raw || typeof raw !== "object") return null;
  const rec = raw as Record<string, unknown>;
  const id = typeof rec.id === "string" && rec.id ? rec.id : null;
  const minX = Number(rec.minX);
  const minY = Number(rec.minY);
  const maxX = Number(rec.maxX);
  const maxY = Number(rec.maxY);
  const heightMm = Number(rec.heightMm);
  if (
    !id ||
    !Number.isFinite(minX) ||
    !Number.isFinite(minY) ||
    !Number.isFinite(maxX) ||
    !Number.isFinite(maxY) ||
    !Number.isFinite(heightMm)
  ) {
    return null;
  }
  const a = Math.min(minX, maxX);
  const b = Math.max(minX, maxX);
  const c = Math.min(minY, maxY);
  const d = Math.max(minY, maxY);
  if (b - a < 1 || d - c < 1) return null;
  const zone: CeilingHeightZone = {
    id,
    minX: a,
    minY: c,
    maxX: b,
    maxY: d,
    heightMm: Math.max(1800, Math.min(6000, Math.round(heightMm))),
  };
  if (typeof rec.label === "string" && rec.label.trim()) {
    zone.label = rec.label.trim();
  }
  return zone;
}

export function normalizeCeilingHeightZones(
  raw: unknown,
): CeilingHeightZone[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(normalizeCeilingHeightZone)
    .filter((z): z is CeilingHeightZone => z != null);
}

/** Topmost flat zone containing the plan point (later list entries win). */
export function ceilingHeightZoneAt(
  scene: CadScene,
  x: number,
  y: number,
): CeilingHeightZone | null {
  const zones = scene.ceilingHeightZones ?? [];
  for (let i = zones.length - 1; i >= 0; i--) {
    const z = zones[i]!;
    if (x >= z.minX && x <= z.maxX && y >= z.minY && y <= z.maxY) {
      return z;
    }
  }
  return null;
}

/** Plan cue for a flat ceiling height zone (label + rect center). */
export function ceilingZonePlanCue(zone: CeilingHeightZone): {
  label: string;
  cx: number;
  cy: number;
  heightMm: number;
  kind: "flat";
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  const cx = (zone.minX + zone.maxX) / 2;
  const cy = (zone.minY + zone.maxY) / 2;
  const heightMm = Math.round(zone.heightMm);
  const label = zone.label?.trim() || `${heightMm} mm`;
  return {
    label,
    cx,
    cy,
    heightMm,
    kind: "flat",
    minX: zone.minX,
    minY: zone.minY,
    maxX: zone.maxX,
    maxY: zone.maxY,
  };
}

/**
 * Elevation cues for flat ceiling height zones near a wall.
 * Projects each zone AABB onto the wall axis; returns along-wall span + height.
 * Does not alter slopingCeiling pitch geometry — overlay-only visual cue.
 */
export function elevationCeilingZoneCues(
  scene: CadScene,
  wall: Wall,
  opts?: { maxPerpMm?: number },
): {
  zoneId: string;
  heightMm: number;
  label: string;
  t0: number;
  t1: number;
  selected: boolean;
}[] {
  const zones = scene.ceilingHeightZones ?? [];
  if (zones.length === 0) return [];
  const { ux, uy, nx, ny, len } = wallAxes(wall);
  if (len < 1e-6) return [];
  const maxPerp = opts?.maxPerpMm ?? 1400;
  const selectedId = scene.selectedId;
  const out: {
    zoneId: string;
    heightMm: number;
    label: string;
    t0: number;
    t1: number;
    selected: boolean;
  }[] = [];

  for (const zone of zones) {
    const corners: Vec2[] = [
      { x: zone.minX, y: zone.minY },
      { x: zone.maxX, y: zone.minY },
      { x: zone.maxX, y: zone.maxY },
      { x: zone.minX, y: zone.maxY },
    ];
    let tMin = Infinity;
    let tMax = -Infinity;
    let pMin = Infinity;
    let pMax = -Infinity;
    for (const p of corners) {
      const dx = p.x - wall.start.x;
      const dy = p.y - wall.start.y;
      const t = dx * ux + dy * uy;
      const perp = dx * nx + dy * ny;
      tMin = Math.min(tMin, t);
      tMax = Math.max(tMax, t);
      pMin = Math.min(pMin, perp);
      pMax = Math.max(pMax, perp);
    }
    // Zone must sit on the inward side / near the wall face.
    if (pMax < -80 || pMin > maxPerp) continue;
    const t0 = Math.max(0, Math.min(len, tMin));
    const t1 = Math.max(0, Math.min(len, tMax));
    if (t1 - t0 < 40) continue;
    const heightMm = Math.round(zone.heightMm);
    const cue = ceilingZonePlanCue(zone);
    out.push({
      zoneId: zone.id,
      heightMm,
      label: cue.label,
      t0,
      t1,
      selected: selectedId === zone.id,
    });
  }
  return out;
}

/** Build a flat height zone from two plan corners. */
export function buildCeilingHeightZoneFromRect(
  a: Vec2,
  b: Vec2,
  heightMm: number,
  opts?: { id?: string; label?: string },
): CeilingHeightZone | null {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);
  if (maxX - minX < 50 || maxY - minY < 50) return null;
  const zone: CeilingHeightZone = {
    id: opts?.id ?? stampId("ceil-zone"),
    minX,
    minY,
    maxX,
    maxY,
    heightMm: Math.max(1800, Math.min(6000, Math.round(heightMm))),
  };
  if (opts?.label?.trim()) zone.label = opts.label.trim();
  return zone;
}

/** Ceiling underside height (mm from floor) at a plan point. */
export function ceilingHeightAt(
  scene: CadScene,
  x: number,
  y: number,
): number {
  const zone = ceilingHeightZoneAt(scene, x, y);
  if (zone) return zone.heightMm;

  const sc = scene.slopingCeiling;
  if (!sc || sc.mode === "flat") return scene.roomHeightMm;

  const highH = slopingHighHeight(scene, sc);
  const lowH = slopingLowHeight(scene, sc);
  const highWall = resolveHighWall(scene, sc);
  if (!highWall) return highH;

  const tanA = pitchTan(sc);
  const p = { x, y };

  if (sc.mode === "single") {
    const d = Math.max(0, signedDistFromWall(highWall, p));
    const h = highH - d * tanA;
    return Math.min(highH, Math.max(lowH, h));
  }

  // Dual: ridge midway to opposite wall; drop with distance from ridge.
  const opp =
    (sc.highWallIdB
      ? scene.walls.find((w) => w.id === sc.highWallIdB)
      : null) ?? oppositeWall(scene, highWall);
  if (!opp) {
    const d = Math.max(0, signedDistFromWall(highWall, p));
    return Math.min(highH, Math.max(lowH, highH - d * tanA));
  }
  const span = Math.abs(
    signedDistFromWall(highWall, {
      x: (opp.start.x + opp.end.x) / 2,
      y: (opp.start.y + opp.end.y) / 2,
    }),
  );
  const ridgeDist = span / 2;
  const dHigh = signedDistFromWall(highWall, p);
  const fromRidge = Math.abs(dHigh - ridgeDist);
  const h = highH - fromRidge * tanA;
  return Math.min(highH, Math.max(lowH, h));
}

/** Sample ceiling polyline along a wall for elevation clip (t, heightMm). */
export function elevationCeilingClip(
  scene: CadScene,
  wall: Wall,
  samples = 24,
): { t: number; heightMm: number }[] {
  const { ux, uy, len } = wallAxes(wall);
  if (len < 1e-6) return [{ t: 0, heightMm: scene.roomHeightMm }];
  const pts: { t: number; heightMm: number }[] = [];
  const n = Math.max(2, samples);
  for (let i = 0; i < n; i++) {
    const t = (len * i) / (n - 1);
    // Sample slightly into the room so single-pitch drop is visible.
    const inset = 40;
    const { nx, ny } = wallAxes(wall);
    const x = wall.start.x + t * ux + nx * inset;
    const y = wall.start.y + t * uy + ny * inset;
    pts.push({ t, heightMm: ceilingHeightAt(scene, x, y) });
  }
  return pts;
}

/** Four room-corner ceiling heights for perspective mesh. */
export function ceilingCornerHeights(scene: CadScene): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  h00: number;
  h10: number;
  h11: number;
  h01: number;
} {
  const b = scenePlanBounds(scene);
  return {
    ...b,
    h00: ceilingHeightAt(scene, b.minX, b.minY),
    h10: ceilingHeightAt(scene, b.maxX, b.minY),
    h11: ceilingHeightAt(scene, b.maxX, b.maxY),
    h01: ceilingHeightAt(scene, b.minX, b.maxY),
  };
}

/**
 * Honesty: CadShell local height zones (plan rect + mm underside).
 * Not IFC storeys / multi-level BIM / Flex building mapper.
 */
export const CEILING_HEIGHT_ZONES_HONESTY =
  "Local height zones — not full BIM storeys.";

/** True when perspective should tessellate (zones and/or pitched ceiling). */
export function ceilingUsesHeightfield(scene: CadScene): boolean {
  if ((scene.ceilingHeightZones ?? []).length > 0) return true;
  const sc = scene.slopingCeiling;
  return !!(sc && sc.mode !== "flat");
}

function uniqueSortedMm(values: Iterable<number>, min: number, max: number): number[] {
  const out: number[] = [];
  const seen = new Set<number>();
  for (const raw of values) {
    if (!Number.isFinite(raw)) continue;
    const v = Math.min(max, Math.max(min, raw));
    const key = Math.round(v * 100) / 100;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(v);
  }
  out.sort((a, b) => a - b);
  return out;
}

/**
 * Tessellated ceiling underside (mm, Y-up) that respects flat height zones
 * and slopingCeiling via ceilingHeightAt. Zone boundaries are injected so
 * steps stay sharp instead of only sampling room corners.
 */
export function buildCeilingHeightfield(
  scene: CadScene,
  divisions = 16,
): { positions: Float32Array; indices: number[] } {
  const b = scenePlanBounds(scene);
  const spanX = Math.max(1, b.maxX - b.minX);
  const spanY = Math.max(1, b.maxY - b.minY);
  const n = Math.max(2, Math.min(48, Math.round(divisions)));

  const xsRaw: number[] = [];
  const ysRaw: number[] = [];
  for (let i = 0; i <= n; i++) {
    xsRaw.push(b.minX + (spanX * i) / n);
    ysRaw.push(b.minY + (spanY * i) / n);
  }

  // Inject zone edges ±eps so flat regions produce visible steps in 3D.
  const EPS = 1;
  for (const z of scene.ceilingHeightZones ?? []) {
    xsRaw.push(z.minX - EPS, z.minX + EPS, z.maxX - EPS, z.maxX + EPS);
    ysRaw.push(z.minY - EPS, z.minY + EPS, z.maxY - EPS, z.maxY + EPS);
  }

  const xs = uniqueSortedMm(xsRaw, b.minX, b.maxX);
  const ys = uniqueSortedMm(ysRaw, b.minY, b.maxY);
  if (xs.length < 2 || ys.length < 2) {
    const c = ceilingCornerHeights(scene);
    return {
      positions: new Float32Array([
        c.minX, c.h00, c.minY,
        c.maxX, c.h10, c.minY,
        c.maxX, c.h11, c.maxY,
        c.minX, c.h01, c.maxY,
      ]),
      indices: [0, 1, 2, 0, 2, 3],
    };
  }

  const cols = xs.length;
  const rows = ys.length;
  const positions = new Float32Array(cols * rows * 3);
  let pi = 0;
  for (let j = 0; j < rows; j++) {
    const y = ys[j]!;
    for (let i = 0; i < cols; i++) {
      const x = xs[i]!;
      const h = ceilingHeightAt(scene, x, y);
      positions[pi++] = x;
      positions[pi++] = h;
      positions[pi++] = y;
    }
  }

  const indices: number[] = [];
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < cols - 1; i++) {
      const a = j * cols + i;
      const b0 = a + 1;
      const c0 = a + cols;
      const d0 = c0 + 1;
      indices.push(a, b0, d0, a, d0, c0);
    }
  }
  return { positions, indices };
}

/** Plan pitch annotation: arrow from high toward low + label. */
export function planPitchAnnotation(scene: CadScene): {
  from: Vec2;
  to: Vec2;
  label: string;
  mid: Vec2;
} | null {
  const sc = scene.slopingCeiling;
  if (!sc || sc.mode === "flat") return null;
  const highWall = resolveHighWall(scene, sc);
  if (!highWall) return null;
  const b = scenePlanBounds(scene);
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  const { nx, ny } = wallAxes(highWall);
  const span = Math.max(b.maxX - b.minX, b.maxY - b.minY) * 0.35;
  if (sc.mode === "dual") {
    const a = { x: cx - nx * span, y: cy - ny * span };
    const c = { x: cx + nx * span, y: cy + ny * span };
    return {
      from: a,
      to: c,
      label: `Dual ${pitchRiseRunLabel(sc)}`,
      mid: { x: cx, y: cy },
    };
  }
  const from = {
    x: cx - nx * span * 0.15,
    y: cy - ny * span * 0.15,
  };
  // Nudge from toward high wall
  const highMid = {
    x: (highWall.start.x + highWall.end.x) / 2,
    y: (highWall.start.y + highWall.end.y) / 2,
  };
  const to = {
    x: cx + nx * span,
    y: cy + ny * span,
  };
  return {
    from: highMid,
    to,
    label: `Pitch ${pitchRiseRunLabel(sc)}`,
    mid: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 },
  };
}

function stampId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function floorCeilingSubtypeLabel(
  subtype: FloorCeilingSubtype,
): string {
  switch (subtype) {
    case "beam":
      return "Beam";
    case "soffit":
      return "Soffit";
    case "hatch":
      return "Floor hatch";
    default:
      return "Object";
  }
}

export function buildFloorCeilingObject(opts: {
  surface: SurfaceSide;
  subtype: FloorCeilingSubtype;
  x: number;
  y: number;
  roomHeightMm: number;
  ceilingZMm?: number;
  id?: string;
  width?: number;
  depth?: number;
  height?: number;
  rotYDeg?: number;
  wallId?: string | null;
  color?: string;
}): SceneObject {
  const subtype = opts.subtype;
  const surface = opts.surface;
  const kind: SceneObjectKind =
    surface === "ceiling" ? "ceilingObject" : "floorObject";

  let width = opts.width;
  let depth = opts.depth;
  let height = opts.height;
  let color = opts.color;
  let name = floorCeilingSubtypeLabel(subtype);
  let sku = "RO-GEN";
  let description = `${surface} object`;

  if (subtype === "beam") {
    width = width ?? DEFAULT_BEAM_WIDTH_MM;
    depth = depth ?? DEFAULT_BEAM_DEPTH_MM;
    height = height ?? DEFAULT_BEAM_HEIGHT_MM;
    color = color ?? (surface === "ceiling" ? "#c4b8a8" : "#8a8070");
    name = surface === "ceiling" ? "Ceiling beam" : "Floor beam";
    sku = surface === "ceiling" ? "CB-BEAM" : "FB-BEAM";
    description = `${name} (${width}×${depth}×${height})`;
  } else if (subtype === "soffit") {
    width = width ?? DEFAULT_SOFFIT_WIDTH_MM;
    depth = depth ?? DEFAULT_SOFFIT_DEPTH_MM;
    height = height ?? DEFAULT_SOFFIT_HEIGHT_MM;
    color = color ?? "#e8e4dc";
    name = "Soffit";
    sku = "CL-SOFFIT";
    description = "Ceiling soffit / bulkhead";
  } else if (subtype === "hatch") {
    width = width ?? DEFAULT_HATCH_SIZE_MM;
    depth = depth ?? DEFAULT_HATCH_SIZE_MM;
    height = height ?? DEFAULT_HATCH_THICKNESS_MM;
    color = color ?? "#5a6570";
    name = "Floor hatch";
    sku = "FL-HATCH";
    description = "Floor access hatch";
  } else {
    width = width ?? 600;
    depth = depth ?? 600;
    height = height ?? 100;
    color = color ?? "#b0b8c0";
    name = surface === "ceiling" ? "Ceiling object" : "Floor object";
    sku = surface === "ceiling" ? "CL-OBJ" : "FL-OBJ";
  }

  const h = Math.max(1, height!);
  const w = Math.max(1, width!);
  const d = Math.max(1, depth!);
  let z = 0;
  if (surface === "ceiling") {
    const ceilZ = opts.ceilingZMm ?? opts.roomHeightMm;
    z = Math.max(0, ceilZ - h);
  } else if (subtype === "hatch") {
    z = 0;
  } else {
    z = 0;
  }

  return {
    id: opts.id ?? stampId(surface === "ceiling" ? "ceil-obj" : "floor-obj"),
    kind,
    name,
    sku,
    description,
    wallId: opts.wallId ?? null,
    x: opts.x - w / 2,
    y: opts.y - d / 2,
    z,
    width: w,
    depth: d,
    height: h,
    rotYDeg: opts.rotYDeg ?? 0,
    color,
    surfaceObjectSubtype: subtype,
  };
}

/** Sync ceiling-object Z when room pitch / height changes. */
export function reseatCeilingObjects(
  objects: SceneObject[],
  scene: CadScene,
): SceneObject[] {
  return objects.map((o) => {
    if (o.kind !== "ceilingObject") return o;
    const cx = o.x + o.width / 2;
    const cy = o.y + o.depth / 2;
    const ceilZ = ceilingHeightAt(scene, cx, cy);
    const z = Math.max(0, ceilZ - o.height);
    if (Math.abs(z - o.z) < 0.5) return o;
    return { ...o, z };
  });
}
