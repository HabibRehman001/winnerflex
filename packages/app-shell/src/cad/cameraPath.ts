/**
 * Local WebGL walkthrough / camera path helpers for CadShell.
 * Honesty: plan-authored path played in Perspective — not Flex Cloud tour / Showcase360.
 */
import type {
  CameraPath,
  CameraPathPlayMode,
  CameraPathPoint,
  SavedCameraViewpoint,
} from "./sceneTypes.js";

/** Millimetres → meters (matches PerspectiveViewport). */
export const CAMERA_PATH_MM = 0.001;

/** Default first-person eye height (mm) — matches VR_EYE_HEIGHT_MM. */
export const CAMERA_PATH_EYE_HEIGHT_MM = 1600;

/** Default seconds to travel between consecutive path points. */
export const DEFAULT_CAMERA_PATH_SEGMENT_SEC = 2.4;

/** Default dwell at each point (seconds). */
export const DEFAULT_CAMERA_PATH_DWELL_SEC = 0.35;

export const CAMERA_PATH_HONESTY =
  "Local WebGL camera path — not Flex Cloud tour / Showcase360";

export function createEmptyCameraPath(name = "Walkthrough path"): CameraPath {
  return {
    id: `cpath-${Date.now().toString(36)}`,
    name,
    mode: "walk",
    points: [],
    segmentSec: DEFAULT_CAMERA_PATH_SEGMENT_SEC,
    dwellSec: DEFAULT_CAMERA_PATH_DWELL_SEC,
    loop: false,
  };
}

export function normalizeCameraPathPoint(
  raw: unknown,
  index = 0,
): CameraPathPoint | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const x = typeof r.x === "number" ? r.x : Number(r.x);
  const y = typeof r.y === "number" ? r.y : Number(r.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const id =
    typeof r.id === "string" && r.id.trim()
      ? r.id
      : `cpath-pt-${index}-${Date.now().toString(36)}`;
  const eyeRaw =
    typeof r.eyeHeightMm === "number" ? r.eyeHeightMm : CAMERA_PATH_EYE_HEIGHT_MM;
  const eyeHeightMm = Math.min(
    2800,
    Math.max(900, Number.isFinite(eyeRaw) ? eyeRaw : CAMERA_PATH_EYE_HEIGHT_MM),
  );
  const dwellRaw =
    typeof r.dwellSec === "number" && Number.isFinite(r.dwellSec)
      ? r.dwellSec
      : undefined;
  const viewpointId =
    typeof r.viewpointId === "string" && r.viewpointId.trim()
      ? r.viewpointId
      : r.viewpointId === null
        ? null
        : undefined;
  const name =
    typeof r.name === "string" && r.name.trim()
      ? r.name.trim()
      : `P${index + 1}`;
  return {
    id,
    x,
    y,
    eyeHeightMm,
    name,
    ...(dwellRaw !== undefined
      ? { dwellSec: Math.max(0, Math.min(30, dwellRaw)) }
      : {}),
    ...(viewpointId !== undefined ? { viewpointId } : {}),
  };
}

export function normalizeCameraPath(raw: unknown): CameraPath | null {
  if (raw == null) return null;
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const pointsRaw = Array.isArray(r.points) ? r.points : [];
  const points = pointsRaw
    .map((p, i) => normalizeCameraPathPoint(p, i))
    .filter((p): p is CameraPathPoint => p != null);
  const mode: CameraPathPlayMode =
    r.mode === "orbit" || r.mode === "walk" ? r.mode : "walk";
  const segmentSec =
    typeof r.segmentSec === "number" && Number.isFinite(r.segmentSec)
      ? Math.max(0.4, Math.min(30, r.segmentSec))
      : DEFAULT_CAMERA_PATH_SEGMENT_SEC;
  const dwellSec =
    typeof r.dwellSec === "number" && Number.isFinite(r.dwellSec)
      ? Math.max(0, Math.min(30, r.dwellSec))
      : DEFAULT_CAMERA_PATH_DWELL_SEC;
  const id =
    typeof r.id === "string" && r.id.trim()
      ? r.id
      : `cpath-${Date.now().toString(36)}`;
  const name =
    typeof r.name === "string" && r.name.trim()
      ? r.name.trim()
      : "Walkthrough path";
  return {
    id,
    name,
    mode,
    points,
    segmentSec,
    dwellSec,
    loop: r.loop === true,
  };
}

/** Plan mm → Perspective meters (Y-up; plan Y → world Z). */
export function planMmToWorldMeters(
  xMm: number,
  yMm: number,
  eyeHeightMm = CAMERA_PATH_EYE_HEIGHT_MM,
): [number, number, number] {
  return [xMm * CAMERA_PATH_MM, eyeHeightMm * CAMERA_PATH_MM, yMm * CAMERA_PATH_MM];
}

/** Viewpoint eye → plan mm (ignores height). */
export function viewpointToPlanMm(
  vp: SavedCameraViewpoint,
): { x: number; y: number; eyeHeightMm: number } {
  return {
    x: vp.position[0] / CAMERA_PATH_MM,
    y: vp.position[2] / CAMERA_PATH_MM,
    eyeHeightMm: Math.round(vp.position[1] / CAMERA_PATH_MM),
  };
}

/**
 * Build a path from saved viewpoints (order preserved).
 * Links each point to its viewpoint for look-at / FOV during play.
 */
export function cameraPathFromViewpoints(
  viewpoints: SavedCameraViewpoint[],
  opts?: { name?: string; mode?: CameraPathPlayMode; loop?: boolean },
): CameraPath {
  const base = createEmptyCameraPath(opts?.name ?? "From viewpoints");
  return {
    ...base,
    mode: opts?.mode ?? "walk",
    loop: opts?.loop === true,
    points: viewpoints.map((vp, i) => {
      const plan = viewpointToPlanMm(vp);
      return {
        id: `cpath-pt-vp-${vp.id}`,
        x: plan.x,
        y: plan.y,
        eyeHeightMm: plan.eyeHeightMm,
        name: vp.name || `P${i + 1}`,
        viewpointId: vp.id,
      };
    }),
  };
}

/** Nearest viewpoint within maxDistMm, or null. */
export function nearestViewpointForPlanPoint(
  viewpoints: SavedCameraViewpoint[],
  xMm: number,
  yMm: number,
  maxDistMm = 450,
): SavedCameraViewpoint | null {
  let best: SavedCameraViewpoint | null = null;
  let bestD = maxDistMm;
  for (const vp of viewpoints) {
    const plan = viewpointToPlanMm(vp);
    const d = Math.hypot(plan.x - xMm, plan.y - yMm);
    if (d <= bestD) {
      bestD = d;
      best = vp;
    }
  }
  return best;
}

export type CameraPathSample = {
  position: [number, number, number];
  target: [number, number, number];
  fov: number | null;
  pointIndex: number;
};

/**
 * Sample camera pose along the path at time t (seconds from start).
 * Returns null when finished (and loop is false).
 */
export function sampleCameraPath(
  path: CameraPath,
  viewpoints: SavedCameraViewpoint[],
  t: number,
  roomCenter: [number, number, number],
  playMode?: CameraPathPlayMode,
): CameraPathSample | null {
  const points = path.points;
  if (points.length === 0) return null;
  const mode = playMode ?? path.mode;
  const seg = Math.max(0.4, path.segmentSec ?? DEFAULT_CAMERA_PATH_SEGMENT_SEC);
  const defaultDwell = Math.max(
    0,
    path.dwellSec ?? DEFAULT_CAMERA_PATH_DWELL_SEC,
  );

  if (points.length === 1) {
    const p0 = points[0]!;
    return poseAtPoint(p0, p0, viewpoints, roomCenter, mode, 1);
  }

  type Phase = { kind: "dwell" | "move"; from: number; to: number; dur: number };
  const phases: Phase[] = [];
  for (let i = 0; i < points.length; i++) {
    const dwell = Math.max(0, points[i]!.dwellSec ?? defaultDwell);
    if (dwell > 0) phases.push({ kind: "dwell", from: i, to: i, dur: dwell });
    if (i < points.length - 1) {
      phases.push({ kind: "move", from: i, to: i + 1, dur: seg });
    } else if (path.loop) {
      phases.push({ kind: "move", from: i, to: 0, dur: seg });
    }
  }
  const cycle = phases.reduce((s, p) => s + p.dur, 0);
  if (cycle <= 0) {
    const last = points[points.length - 1]!;
    return poseAtPoint(last, last, viewpoints, roomCenter, mode, 1);
  }

  let local = t;
  if (path.loop) {
    local = ((t % cycle) + cycle) % cycle;
  } else if (t >= cycle) {
    return null;
  }

  let acc = 0;
  for (const phase of phases) {
    if (local <= acc + phase.dur) {
      const u =
        phase.dur <= 1e-6 ? 1 : Math.min(1, Math.max(0, (local - acc) / phase.dur));
      const smooth = u * u * (3 - 2 * u);
      const a = points[phase.from]!;
      const b = points[phase.to]!;
      if (phase.kind === "dwell") {
        return poseAtPoint(a, a, viewpoints, roomCenter, mode, 1);
      }
      return poseAtPoint(a, b, viewpoints, roomCenter, mode, smooth);
    }
    acc += phase.dur;
  }

  const last = points[points.length - 1]!;
  return poseAtPoint(last, last, viewpoints, roomCenter, mode, 1);
}

function lerp3(
  a: [number, number, number],
  b: [number, number, number],
  u: number,
): [number, number, number] {
  return [
    a[0] + (b[0] - a[0]) * u,
    a[1] + (b[1] - a[1]) * u,
    a[2] + (b[2] - a[2]) * u,
  ];
}

function poseAtPoint(
  from: CameraPathPoint,
  to: CameraPathPoint,
  viewpoints: SavedCameraViewpoint[],
  roomCenter: [number, number, number],
  mode: CameraPathPlayMode,
  u: number,
): CameraPathSample {
  const eyeA = from.eyeHeightMm ?? CAMERA_PATH_EYE_HEIGHT_MM;
  const eyeB = to.eyeHeightMm ?? CAMERA_PATH_EYE_HEIGHT_MM;
  const x = from.x + (to.x - from.x) * u;
  const y = from.y + (to.y - from.y) * u;
  const eye = eyeA + (eyeB - eyeA) * u;

  const vpFrom = from.viewpointId
    ? viewpoints.find((v) => v.id === from.viewpointId)
    : undefined;
  const vpTo = to.viewpointId
    ? viewpoints.find((v) => v.id === to.viewpointId)
    : undefined;

  let position: [number, number, number];
  let target: [number, number, number];
  let fov: number | null = null;

  if (vpFrom && vpTo) {
    position = lerp3(vpFrom.position, vpTo.position, u);
    target = lerp3(vpFrom.target, vpTo.target, u);
    fov = vpFrom.fov + (vpTo.fov - vpFrom.fov) * u;
    if (mode === "orbit") {
      position = [position[0], position[1] + 0.35, position[2]];
    }
  } else if (mode === "orbit") {
    const lift = Math.max(eye * CAMERA_PATH_MM * 0.35, 0.45);
    const base = planMmToWorldMeters(x, y, eye);
    position = [base[0], base[1] + lift, base[2]];
    if (vpTo) {
      target = [...vpTo.target];
      fov = vpTo.fov;
    } else if (vpFrom) {
      target = [...vpFrom.target];
      fov = vpFrom.fov;
    } else {
      target = [roomCenter[0], roomCenter[1], roomCenter[2]];
    }
  } else {
    /* Walk: eye-height along path; prefer linked VP eyes when present. */
    if (vpFrom && !vpTo) {
      position = lerp3(vpFrom.position, planMmToWorldMeters(to.x, to.y, eyeB), u);
      fov = vpFrom.fov;
    } else if (vpTo && !vpFrom) {
      position = lerp3(planMmToWorldMeters(from.x, from.y, eyeA), vpTo.position, u);
      fov = vpTo.fov;
    } else {
      position = planMmToWorldMeters(x, y, eye);
    }
    if (vpTo && u > 0.55) {
      target = [...vpTo.target];
      fov = vpTo.fov;
    } else if (vpFrom && u < 0.45) {
      target = [...vpFrom.target];
      fov = fov ?? vpFrom.fov;
    } else {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const len = Math.hypot(dx, dy);
      if (len > 1) {
        target = planMmToWorldMeters(
          x + (dx / len) * 800,
          y + (dy / len) * 800,
          eye,
        );
      } else {
        target = [roomCenter[0], eye * CAMERA_PATH_MM, roomCenter[2]];
      }
    }
  }

  return {
    position,
    target,
    fov,
    pointIndex: u < 0.5 ? 0 : 1,
  };
}

/** Total duration of one playthrough (non-loop). */
export function cameraPathDurationSec(path: CameraPath): number {
  const n = path.points.length;
  if (n === 0) return 0;
  if (n === 1) return Math.max(0, path.points[0]!.dwellSec ?? path.dwellSec ?? 0);
  const seg = Math.max(0.4, path.segmentSec ?? DEFAULT_CAMERA_PATH_SEGMENT_SEC);
  const defaultDwell = Math.max(
    0,
    path.dwellSec ?? DEFAULT_CAMERA_PATH_DWELL_SEC,
  );
  let total = 0;
  for (let i = 0; i < n; i++) {
    total += Math.max(0, path.points[i]!.dwellSec ?? defaultDwell);
    if (i < n - 1) total += seg;
    else if (path.loop) total += seg;
  }
  return total;
}
