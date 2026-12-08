import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  CameraPathPlayMode,
  SavedCameraViewpoint,
} from "./sceneTypes.js";

export type LightingPresetId =
  | "day-interior-on"
  | "twilight-cloudy"
  | "sunrise-sunset"
  | "noon-interior-off-cloudy"
  | "noon-interior-off"
  | "night"
  | "custom";

export const LIGHTING_PRESET_LABELS: Record<LightingPresetId, string> = {
  "day-interior-on": "Day (interior lights on)",
  "twilight-cloudy": "Twilight (cloudy)",
  "sunrise-sunset": "Sunrise, Sunset",
  "noon-interior-off-cloudy": "Noon (interior lights off, cloudy)",
  "noon-interior-off": "Noon (interior lights off)",
  night: "Night",
  custom: "Custom profile",
};

export const LIGHTING_PRESET_ORDER: LightingPresetId[] = [
  "day-interior-on",
  "twilight-cloudy",
  "sunrise-sunset",
  "noon-interior-off-cloudy",
  "noon-interior-off",
  "night",
];

export type VisibilityCategory =
  | "ceiling"
  | "walls"
  | "fillerStrips"
  | "decorativeItems"
  | "cabinets"
  | "appliances"
  | "lights";

export interface VisibilityFlags {
  ceiling: boolean;
  walls: boolean;
  fillerStrips: boolean;
  decorativeItems: boolean;
  cabinets: boolean;
  appliances: boolean;
  lights: boolean;
}

/** Default PerspectiveCamera FOV (degrees) for orbit framing. */
export const DEFAULT_VIEWPOINT_FOV = 42;

/** Alias — viewpoints are also stored on CadScene for .scproj round-trip. */
export type Viewpoint = SavedCameraViewpoint;

export function normalizeViewpoint(raw: unknown): Viewpoint | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || typeof r.name !== "string") return null;
  if (!Array.isArray(r.position) || r.position.length < 3) return null;
  if (!Array.isArray(r.target) || r.target.length < 3) return null;
  const position: [number, number, number] = [
    Number(r.position[0]) || 0,
    Number(r.position[1]) || 0,
    Number(r.position[2]) || 0,
  ];
  const target: [number, number, number] = [
    Number(r.target[0]) || 0,
    Number(r.target[1]) || 0,
    Number(r.target[2]) || 0,
  ];
  const fovRaw = typeof r.fov === "number" ? r.fov : DEFAULT_VIEWPOINT_FOV;
  const fov = Math.min(120, Math.max(15, fovRaw || DEFAULT_VIEWPOINT_FOV));
  return { id: r.id, name: r.name, position, target, fov };
}

export function normalizeViewpointList(raw: unknown): Viewpoint[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(normalizeViewpoint)
    .filter((v): v is Viewpoint => v != null);
}

export interface QualitySettings {
  mode: "automatic" | "full";
  antiAliasing: 0 | 2 | 4 | 8;
}

export interface SunSettings {
  azimuth: number;
  elevation: number;
}

export interface LightingProfile {
  name: string;
  brightness: number;
  colorTemperature: number;
}

export interface TonemapperSettings {
  exposure: number;
  brightness: number;
  contrast: number;
  whiteBalance: number;
}

export interface RenderSettings {
  width: number;
  height: number;
  quality: "draft" | "medium" | "high";
  /** Progressive passes stub (draft=1, medium=4, high=16 when quality changes). */
  samples: number;
  format: "png" | "jpg";
  denoise: boolean;
  softShadows: boolean;
  ssao: boolean;
}

/**
 * Named photoreal-lite preset: quality / shadows / exposure.
 * Applied to renderSettings + tonemapper.exposure — WebGL only, not Cycles.
 */
export interface NamedRenderPreset {
  id: string;
  name: string;
  /** Built-ins cannot be deleted. */
  builtin?: boolean;
  quality: RenderSettings["quality"];
  samples: number;
  softShadows: boolean;
  ssao: boolean;
  denoise: boolean;
  width: number;
  height: number;
  format: RenderSettings["format"];
  /** Drives tonemapper.exposure when applied. */
  exposure: number;
}

export const RENDER_ENGINE_HONESTY =
  "WebGL canvas snapshot (Three.js) — not Cycles / Red path tracing";

export const BUILTIN_RENDER_PRESETS: NamedRenderPreset[] = [
  {
    id: "preset-draft",
    name: "Draft",
    builtin: true,
    quality: "draft",
    samples: 1,
    softShadows: false,
    ssao: false,
    denoise: false,
    width: 1280,
    height: 720,
    format: "png",
    exposure: 1,
  },
  {
    id: "preset-preview",
    name: "Preview",
    builtin: true,
    quality: "medium",
    samples: 4,
    softShadows: true,
    ssao: true,
    denoise: false,
    width: 1920,
    height: 1080,
    format: "png",
    exposure: 1,
  },
  {
    id: "preset-presentation",
    name: "Presentation",
    builtin: true,
    quality: "high",
    samples: 8,
    softShadows: true,
    ssao: true,
    denoise: true,
    width: 2560,
    height: 1440,
    format: "png",
    exposure: 1.05,
  },
  {
    id: "preset-hires",
    name: "Hi-res soft",
    builtin: true,
    quality: "high",
    samples: 16,
    softShadows: true,
    ssao: true,
    denoise: true,
    width: 3840,
    height: 2160,
    format: "png",
    exposure: 1.1,
  },
];

export type LocalRenderQueueStatus =
  | "queued"
  | "running"
  | "done"
  | "failed"
  | "cancelled";

/** Local sequential PNG capture job — honesty: not a Cycles worker. */
export interface LocalRenderQueueJob {
  id: string;
  label: string;
  status: LocalRenderQueueStatus;
  createdAt: number;
  completedAt?: number;
  settings: RenderSettings;
  exposure: number;
  viewpointId: string | null;
  viewpointName?: string;
  presetId?: string | null;
  presetName?: string;
  resultDataUrl?: string | null;
  filename?: string;
  error?: string | null;
}

export interface RenderJobState {
  active: boolean;
  progress: number;
  phase: string;
  /** Set by viewport when the offscreen capture finishes. */
  resultDataUrl: string | null;
  error: string | null;
  /** Queue job id currently driving the capture controller. */
  queueJobId: string | null;
}

/** Map quality preset → suggested sample count (stub for progressive passes). */
export function samplesForQuality(
  quality: RenderSettings["quality"],
): number {
  if (quality === "high") return 16;
  if (quality === "medium") return 4;
  return 1;
}

export function settingsFromRenderPreset(
  preset: NamedRenderPreset,
): RenderSettings {
  return {
    width: preset.width,
    height: preset.height,
    quality: preset.quality,
    samples: preset.samples,
    format: preset.format,
    denoise: preset.denoise,
    softShadows: preset.softShadows,
    ssao: preset.ssao,
  };
}

function mergeRenderPresets(
  custom: NamedRenderPreset[] | undefined,
): NamedRenderPreset[] {
  const builtins = BUILTIN_RENDER_PRESETS.map((p) => ({ ...p }));
  const customSafe = (custom ?? []).filter(
    (p) =>
      p &&
      typeof p.id === "string" &&
      typeof p.name === "string" &&
      !builtins.some((b) => b.id === p.id),
  );
  return [...builtins, ...customSafe.map((p) => ({ ...p, builtin: false }))];
}

let queueJobSeq = 1;

export type PerspectiveDialog =
  | "settings"
  | "sun"
  | "define-profile"
  | "design-lights"
  | "design-lighting-profiles"
  | "render-settings"
  | "tonemapper"
  | "render-progress"
  | "render-queue"
  | null;

export type CameraCommandInput =
  | { type: "viewpoint"; viewpointId: string }
  | { type: "cycle-viewpoint"; direction: "next" | "prev" }
  | { type: "zoom-in" }
  | { type: "zoom-out" }
  | { type: "zoom-all" }
  | { type: "save-viewpoint"; name: string }
  | { type: "capture"; format: "png" | "jpg" }
  | { type: "print" }
  | { type: "render-capture"; format?: "png" | "jpg" }
  | { type: "capture-360"; mode: "equirect-stub" | "cubemap" };

export type CameraCommand = CameraCommandInput & { nonce: number };

/** First-person eye height in VR walkthrough (Winner Flex ≈ 1600 mm). */
export const VR_EYE_HEIGHT_MM = 1600;

/** Soft wall padding for walkthrough collision (mm). */
export const VR_SOFT_COLLISION_PAD_MM = 280;

/** Saved orbit framing restored when leaving VRMode. */
export interface OrbitSnapshot {
  position: [number, number, number];
  target: [number, number, number];
}

export interface PerspectiveState {
  lightingPreset: LightingPresetId;
  sun: SunSettings;
  quality: QualitySettings;
  visibility: VisibilityFlags;
  viewpoints: Viewpoint[];
  activeViewpointId: string | null;
  vrMode: boolean;
  /** Orbit camera framing captured on VR enter; restored on exit. */
  orbitSnapshot: OrbitSnapshot | null;
  /** Feature flag — unlocks Perspective → 360° preview mode (grayed when false). */
  preview360Enabled: boolean;
  /** Active 360° look-around mode (requires preview360Enabled). */
  preview360Active: boolean;
  /** Showcase slide/orbit auto camera path through the kitchen. */
  showcasePlaying: boolean;
  /**
   * Local authored walkthrough / camera path playback (CadScene.cameraPath).
   * Mutual-exclusive with VR / Showcase / 360 / presentation.
   * Honesty: WebGL path — not Flex Cloud tour.
   */
  cameraPathPlaying: boolean;
  /** Active play style for the current camera-path run. */
  cameraPathPlayMode: CameraPathPlayMode;
  /**
   * Customer-facing presentation: chrome-light fullscreen-ish view that
   * cycles saved viewpoints (also used by ?presentation=1 clone window).
   */
  presentationMode: boolean;
  /**
   * When true, presentation chrome shows shop logo / name / footer from
   * branding prefs (localStorage — clone windows inherit automatically).
   */
  presentationShowBranding: boolean;
  maximized: boolean;
  tonemapper: TonemapperSettings;
  renderSettings: RenderSettings;
  /** Active named render preset (builtin or user-saved). */
  activeRenderPresetId: string | null;
  renderPresets: NamedRenderPreset[];
  /** Sequential local WebGL PNG capture queue. */
  renderQueue: LocalRenderQueueJob[];
  renderJob: RenderJobState;
  customProfile: LightingProfile;
  sceneRemountKey: number;
  cameraCommand: CameraCommand | null;
  dialog: PerspectiveDialog;
  toast: string | null;
  fullscreenRequest: number;
  setLightingPreset: (id: LightingPresetId) => void;
  setSun: (partial: Partial<SunSettings>) => void;
  setQuality: (partial: Partial<QualitySettings>) => void;
  toggleVisibility: (key: VisibilityCategory) => void;
  setVisibility: (key: VisibilityCategory, value: boolean) => void;
  setViewpoints: (viewpoints: Viewpoint[]) => void;
  addViewpoint: (vp: Viewpoint) => void;
  deleteViewpoint: (id: string) => void;
  renameViewpoint: (id: string, name: string) => void;
  setActiveViewpointId: (id: string | null) => void;
  /** Restore a viewpoint (sets active id + issues camera command). */
  goToViewpoint: (id: string) => void;
  cycleViewpoint: (direction: "next" | "prev") => void;
  /** Hydrate from CadScene / project JSON (does not re-emit camera). */
  hydrateViewpointsFromScene: (
    viewpoints: Viewpoint[],
    activeViewpointId?: string | null,
  ) => void;
  setVrMode: (on: boolean) => void;
  toggleVrMode: () => void;
  saveOrbitSnapshot: (snap: OrbitSnapshot) => void;
  clearOrbitSnapshot: () => void;
  setPreview360Enabled: (on: boolean) => void;
  togglePreview360Enabled: () => void;
  setPreview360Active: (on: boolean) => void;
  togglePreview360Active: () => void;
  setShowcasePlaying: (on: boolean) => void;
  toggleShowcasePlaying: () => void;
  /** Start showcase orbit seeded from the active (or first) viewpoint. */
  startShowcaseFromActiveViewpoint: () => void;
  setCameraPathPlaying: (on: boolean, mode?: CameraPathPlayMode) => void;
  toggleCameraPathPlaying: (mode?: CameraPathPlayMode) => void;
  startCameraPath: (mode?: CameraPathPlayMode) => void;
  stopCameraPath: () => void;
  setPresentationMode: (on: boolean) => void;
  togglePresentationMode: () => void;
  setPresentationShowBranding: (on: boolean) => void;
  setMaximized: (on: boolean) => void;
  toggleMaximized: () => void;
  setTonemapper: (partial: Partial<TonemapperSettings>) => void;
  setRenderSettings: (partial: Partial<RenderSettings>) => void;
  applyRenderPreset: (id: string) => void;
  saveNamedRenderPreset: (name: string) => string | null;
  deleteNamedRenderPreset: (id: string) => void;
  setCustomProfile: (partial: Partial<LightingProfile>) => void;
  applyCustomProfile: () => void;
  bumpRemount: () => void;
  issueCameraCommand: (cmd: CameraCommandInput) => void;
  clearCameraCommand: () => void;
  openDialog: (dialog: PerspectiveDialog) => void;
  closeDialog: () => void;
  showToast: (msg: string) => void;
  clearToast: () => void;
  requestFullscreen: () => void;
  /** Enqueue current view (or viewpoint) and kick sequential capture. */
  startRenderJob: () => void;
  enqueueRenderJob: (opts?: {
    label?: string;
    viewpointId?: string | null;
    /** When true, enqueue one job per saved viewpoint (current settings). */
    allViewpoints?: boolean;
  }) => string[];
  cancelRenderQueueJob: (id: string) => void;
  clearFinishedRenderQueue: () => void;
  clearRenderQueue: () => void;
  /** Start next queued job if capture is idle. */
  beginNextQueuedRender: () => void;
  completeActiveQueueJob: (partial: {
    resultDataUrl: string;
    filename: string;
  }) => void;
  failActiveQueueJob: (error: string) => void;
  updateRenderJob: (partial: Partial<RenderJobState>) => void;
  clearRenderJob: () => void;
}

/** Seeded for 4200×3600 mm demo kitchen (meters). Pulled back for white canvas. */
export const SEED_VIEWPOINTS: Viewpoint[] = [
  {
    id: "vp-corner",
    name: "Corner view",
    position: [0.55, 2.45, -2.85],
    target: [2.1, 0.75, 1.85],
    fov: DEFAULT_VIEWPOINT_FOV,
  },
  {
    id: "vp-island",
    name: "Island view",
    position: [2.1, 2.55, -2.15],
    target: [2.1, 0.7, 1.65],
    fov: DEFAULT_VIEWPOINT_FOV,
  },
  {
    id: "vp-sink",
    name: "Sink wall",
    position: [2.35, 2.05, -0.35],
    target: [2.1, 0.9, 3.05],
    fov: 48,
  },
  {
    id: "vp-overview",
    name: "Overview",
    position: [2.0, 3.9, -3.4],
    target: [2.1, 0.55, 1.85],
    fov: 48,
  },
];

function cycleIndex(
  list: Viewpoint[],
  activeId: string | null,
  direction: "next" | "prev",
): number {
  if (list.length === 0) return -1;
  const cur = activeId ? list.findIndex((v) => v.id === activeId) : -1;
  if (direction === "next") {
    return cur < 0 ? 0 : (cur + 1) % list.length;
  }
  return cur < 0 ? list.length - 1 : (cur - 1 + list.length) % list.length;
}

const DEFAULT_VISIBILITY: VisibilityFlags = {
  ceiling: true,
  walls: true,
  fillerStrips: true,
  decorativeItems: true,
  cabinets: true,
  appliances: true,
  lights: true,
};

let cmdNonce = 1;

export const usePerspectiveStore = create<PerspectiveState>()(
  persist(
    (set, get) => ({
      lightingPreset: "day-interior-on",
      sun: { azimuth: 215, elevation: 42 },
      quality: { mode: "automatic", antiAliasing: 4 },
      visibility: { ...DEFAULT_VISIBILITY },
      viewpoints: SEED_VIEWPOINTS.map((v) => ({ ...v })),
      activeViewpointId: "vp-corner",
      vrMode: false,
      orbitSnapshot: null,
      preview360Enabled: false,
      preview360Active: false,
      showcasePlaying: false,
      cameraPathPlaying: false,
      cameraPathPlayMode: "walk",
      presentationMode: false,
      presentationShowBranding: true,
      maximized: false,
      tonemapper: {
        exposure: 1,
        brightness: 1,
        contrast: 1,
        whiteBalance: 5500,
      },
      renderSettings: {
        width: 1920,
        height: 1080,
        quality: "draft",
        samples: 1,
        format: "png",
        denoise: false,
        softShadows: true,
        ssao: true,
      },
      activeRenderPresetId: "preset-draft",
      renderPresets: BUILTIN_RENDER_PRESETS.map((p) => ({ ...p })),
      renderQueue: [],
      renderJob: {
        active: false,
        progress: 0,
        phase: "",
        resultDataUrl: null,
        error: null,
        queueJobId: null,
      },
      customProfile: {
        name: "My profile",
        brightness: 1,
        colorTemperature: 4500,
      },
      sceneRemountKey: 0,
      cameraCommand: null,
      dialog: null,
      toast: null,
      fullscreenRequest: 0,

      setLightingPreset: (id) => set({ lightingPreset: id }),
      setSun: (partial) => set({ sun: { ...get().sun, ...partial } }),
      setQuality: (partial) =>
        set({ quality: { ...get().quality, ...partial } }),
      toggleVisibility: (key) =>
        set({
          visibility: {
            ...get().visibility,
            [key]: !get().visibility[key],
          },
        }),
      setVisibility: (key, value) =>
        set({
          visibility: { ...get().visibility, [key]: value },
        }),
      setViewpoints: (viewpoints) =>
        set({
          viewpoints: normalizeViewpointList(viewpoints).map((v) => ({
            ...v,
            fov: v.fov ?? DEFAULT_VIEWPOINT_FOV,
          })),
        }),
      addViewpoint: (vp) => {
        const normalized =
          normalizeViewpoint({
            ...vp,
            fov: vp.fov ?? DEFAULT_VIEWPOINT_FOV,
          }) ?? {
            ...vp,
            fov: vp.fov ?? DEFAULT_VIEWPOINT_FOV,
          };
        set({
          viewpoints: [...get().viewpoints, normalized],
          activeViewpointId: normalized.id,
        });
      },
      deleteViewpoint: (id) =>
        set({
          viewpoints: get().viewpoints.filter((v) => v.id !== id),
          activeViewpointId:
            get().activeViewpointId === id ? null : get().activeViewpointId,
        }),
      renameViewpoint: (id, name) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        set({
          viewpoints: get().viewpoints.map((v) =>
            v.id === id ? { ...v, name: trimmed } : v,
          ),
        });
      },
      setActiveViewpointId: (id) => set({ activeViewpointId: id }),
      goToViewpoint: (id) => {
        const vp = get().viewpoints.find((v) => v.id === id);
        if (!vp) return;
        /* Orbit restore exits walk/showcase/360/path so controls stay coherent. */
        set({
          activeViewpointId: id,
          showcasePlaying: false,
          cameraPathPlaying: false,
          preview360Active: false,
          vrMode: false,
          cameraCommand: {
            type: "viewpoint",
            viewpointId: id,
            nonce: cmdNonce++,
          },
        });
      },
      cycleViewpoint: (direction) => {
        const list = get().viewpoints;
        const idx = cycleIndex(list, get().activeViewpointId, direction);
        if (idx < 0) return;
        const vp = list[idx]!;
        get().goToViewpoint(vp.id);
      },
      hydrateViewpointsFromScene: (viewpoints, activeViewpointId) => {
        /* Preserve empty arrays from New project; only normalize entries. */
        const list = normalizeViewpointList(viewpoints ?? []);
        const active =
          activeViewpointId && list.some((v) => v.id === activeViewpointId)
            ? activeViewpointId
            : (list[0]?.id ?? null);
        set({ viewpoints: list, activeViewpointId: active });
      },
      setVrMode: (on) =>
        set({
          vrMode: on,
          showcasePlaying: on ? false : get().showcasePlaying,
          cameraPathPlaying: on ? false : get().cameraPathPlaying,
          preview360Active: on ? false : get().preview360Active,
          presentationMode: on ? false : get().presentationMode,
        }),
      toggleVrMode: () => {
        const next = !get().vrMode;
        set({
          vrMode: next,
          showcasePlaying: next ? false : get().showcasePlaying,
          cameraPathPlaying: next ? false : get().cameraPathPlaying,
          preview360Active: next ? false : get().preview360Active,
          presentationMode: next ? false : get().presentationMode,
        });
      },
      saveOrbitSnapshot: (snap) => set({ orbitSnapshot: snap }),
      clearOrbitSnapshot: () => set({ orbitSnapshot: null }),
      setPreview360Enabled: (on) =>
        set({
          preview360Enabled: on,
          preview360Active: on ? get().preview360Active : false,
        }),
      togglePreview360Enabled: () => {
        const next = !get().preview360Enabled;
        set({
          preview360Enabled: next,
          preview360Active: next ? get().preview360Active : false,
        });
      },
      setPreview360Active: (on) => {
        if (on && !get().preview360Enabled) {
          set({ toast: "Enable 360° preview flag first (Showcase / Additional modules)" });
          return;
        }
        set({
          preview360Active: on,
          showcasePlaying: on ? false : get().showcasePlaying,
          cameraPathPlaying: on ? false : get().cameraPathPlaying,
          vrMode: on ? false : get().vrMode,
          presentationMode: on ? false : get().presentationMode,
        });
      },
      togglePreview360Active: () => {
        const next = !get().preview360Active;
        if (next && !get().preview360Enabled) {
          set({ toast: "Enable 360° preview flag first (Showcase / Additional modules)" });
          return;
        }
        set({
          preview360Active: next,
          showcasePlaying: next ? false : get().showcasePlaying,
          cameraPathPlaying: next ? false : get().cameraPathPlaying,
          vrMode: next ? false : get().vrMode,
          presentationMode: next ? false : get().presentationMode,
        });
      },
      setShowcasePlaying: (on) =>
        set({
          showcasePlaying: on,
          cameraPathPlaying: on ? false : get().cameraPathPlaying,
          preview360Active: on ? false : get().preview360Active,
          vrMode: on ? false : get().vrMode,
          presentationMode: on ? false : get().presentationMode,
        }),
      toggleShowcasePlaying: () => {
        const next = !get().showcasePlaying;
        set({
          showcasePlaying: next,
          cameraPathPlaying: next ? false : get().cameraPathPlaying,
          preview360Active: next ? false : get().preview360Active,
          vrMode: next ? false : get().vrMode,
          presentationMode: next ? false : get().presentationMode,
        });
      },
      startShowcaseFromActiveViewpoint: () => {
        const list = get().viewpoints;
        const active =
          list.find((v) => v.id === get().activeViewpointId) ?? list[0];
        if (active) {
          set({
            activeViewpointId: active.id,
            cameraCommand: {
              type: "viewpoint",
              viewpointId: active.id,
              nonce: cmdNonce++,
            },
          });
        }
        set({
          showcasePlaying: true,
          cameraPathPlaying: false,
          preview360Active: false,
          vrMode: false,
          presentationMode: false,
        });
      },
      setCameraPathPlaying: (on, mode) =>
        set({
          cameraPathPlaying: on,
          cameraPathPlayMode: mode ?? get().cameraPathPlayMode,
          showcasePlaying: on ? false : get().showcasePlaying,
          preview360Active: on ? false : get().preview360Active,
          vrMode: on ? false : get().vrMode,
          presentationMode: on ? false : get().presentationMode,
        }),
      toggleCameraPathPlaying: (mode) => {
        const next = !get().cameraPathPlaying;
        set({
          cameraPathPlaying: next,
          cameraPathPlayMode: mode ?? get().cameraPathPlayMode,
          showcasePlaying: next ? false : get().showcasePlaying,
          preview360Active: next ? false : get().preview360Active,
          vrMode: next ? false : get().vrMode,
          presentationMode: next ? false : get().presentationMode,
        });
      },
      startCameraPath: (mode) =>
        set({
          cameraPathPlaying: true,
          cameraPathPlayMode: mode ?? get().cameraPathPlayMode,
          showcasePlaying: false,
          preview360Active: false,
          vrMode: false,
          presentationMode: false,
        }),
      stopCameraPath: () => set({ cameraPathPlaying: false }),
      setPresentationMode: (on) =>
        set({
          presentationMode: on,
          maximized: on ? true : get().maximized,
          showcasePlaying: on ? false : get().showcasePlaying,
          cameraPathPlaying: on ? false : get().cameraPathPlaying,
          vrMode: on ? false : get().vrMode,
          preview360Active: on ? false : get().preview360Active,
        }),
      togglePresentationMode: () => {
        const next = !get().presentationMode;
        set({
          presentationMode: next,
          maximized: next ? true : get().maximized,
          showcasePlaying: next ? false : get().showcasePlaying,
          cameraPathPlaying: next ? false : get().cameraPathPlaying,
          vrMode: next ? false : get().vrMode,
          preview360Active: next ? false : get().preview360Active,
        });
      },
      setPresentationShowBranding: (on) =>
        set({ presentationShowBranding: on }),
      setMaximized: (on) => set({ maximized: on }),
      toggleMaximized: () => set({ maximized: !get().maximized }),
      setTonemapper: (partial) =>
        set({ tonemapper: { ...get().tonemapper, ...partial } }),
      setRenderSettings: (partial) => {
        const next = { ...get().renderSettings, ...partial };
        if (partial.quality != null && partial.samples === undefined) {
          next.samples = samplesForQuality(partial.quality);
        }
        set({ renderSettings: next, activeRenderPresetId: null });
      },
      applyRenderPreset: (id) => {
        const preset = get().renderPresets.find((p) => p.id === id);
        if (!preset) {
          set({ toast: `Unknown render preset: ${id}` });
          return;
        }
        set({
          activeRenderPresetId: preset.id,
          renderSettings: settingsFromRenderPreset(preset),
          tonemapper: {
            ...get().tonemapper,
            exposure: preset.exposure,
          },
          toast: `Render preset: ${preset.name}`,
        });
      },
      saveNamedRenderPreset: (name) => {
        const trimmed = name.trim();
        if (!trimmed) {
          set({ toast: "Name a render preset first" });
          return null;
        }
        const rs = get().renderSettings;
        const id = `preset-user-${Date.now().toString(36)}`;
        const preset: NamedRenderPreset = {
          id,
          name: trimmed,
          builtin: false,
          quality: rs.quality,
          samples: rs.samples,
          softShadows: rs.softShadows,
          ssao: rs.ssao,
          denoise: rs.denoise,
          width: rs.width,
          height: rs.height,
          format: rs.format,
          exposure: get().tonemapper.exposure,
        };
        set({
          renderPresets: [...get().renderPresets, preset],
          activeRenderPresetId: id,
          toast: `Saved preset “${trimmed}”`,
        });
        return id;
      },
      deleteNamedRenderPreset: (id) => {
        const preset = get().renderPresets.find((p) => p.id === id);
        if (!preset || preset.builtin) {
          set({ toast: "Built-in presets cannot be deleted" });
          return;
        }
        set({
          renderPresets: get().renderPresets.filter((p) => p.id !== id),
          activeRenderPresetId:
            get().activeRenderPresetId === id
              ? "preset-draft"
              : get().activeRenderPresetId,
        });
      },
      setCustomProfile: (partial) =>
        set({ customProfile: { ...get().customProfile, ...partial } }),
      applyCustomProfile: () => set({ lightingPreset: "custom" }),
      bumpRemount: () => set({ sceneRemountKey: get().sceneRemountKey + 1 }),
      issueCameraCommand: (cmd) =>
        set({ cameraCommand: { ...cmd, nonce: cmdNonce++ } }),
      clearCameraCommand: () => set({ cameraCommand: null }),
      openDialog: (dialog) => set({ dialog }),
      closeDialog: () => set({ dialog: null }),
      showToast: (msg) => set({ toast: msg }),
      clearToast: () => set({ toast: null }),
      requestFullscreen: () =>
        set({ fullscreenRequest: get().fullscreenRequest + 1 }),
      enqueueRenderJob: (opts) => {
        const state = get();
        if (state.vrMode) {
          set({
            toast:
              "Exit VRMode before queuing WebGL renders (presentation/viewpoints stay intact)",
          });
          return [];
        }
        const rs = { ...state.renderSettings };
        const exposure = state.tonemapper.exposure;
        const presetId = state.activeRenderPresetId;
        const presetName =
          state.renderPresets.find((p) => p.id === presetId)?.name ?? undefined;
        const created: LocalRenderQueueJob[] = [];
        const pushOne = (
          viewpointId: string | null,
          viewpointName: string | undefined,
          label: string,
        ) => {
          const job: LocalRenderQueueJob = {
            id: `rq-${Date.now().toString(36)}-${queueJobSeq++}`,
            label,
            status: "queued",
            createdAt: Date.now(),
            settings: { ...rs },
            exposure,
            viewpointId,
            viewpointName,
            presetId: presetId ?? null,
            presetName,
          };
          created.push(job);
        };

        if (opts?.allViewpoints) {
          const list = state.viewpoints;
          if (list.length === 0) {
            set({ toast: "No viewpoints to queue" });
            return [];
          }
          for (const vp of list) {
            pushOne(vp.id, vp.name, opts.label ?? `Render · ${vp.name}`);
          }
        } else {
          const vpId =
            opts?.viewpointId !== undefined
              ? opts.viewpointId
              : state.activeViewpointId;
          const vp =
            vpId != null
              ? state.viewpoints.find((v) => v.id === vpId)
              : undefined;
          pushOne(
            vp?.id ?? null,
            vp?.name,
            opts?.label ??
              (vp ? `Render · ${vp.name}` : "Render · current view"),
          );
        }

        set({
          renderQueue: [...get().renderQueue, ...created],
          toast:
            created.length === 1
              ? `Queued: ${created[0]!.label} (${RENDER_ENGINE_HONESTY})`
              : `Queued ${created.length} WebGL snapshot jobs`,
        });
        queueMicrotask(() => get().beginNextQueuedRender());
        return created.map((j) => j.id);
      },
      cancelRenderQueueJob: (id) => {
        const job = get().renderQueue.find((j) => j.id === id);
        if (!job) return;
        if (job.status === "running") {
          set({
            renderQueue: get().renderQueue.map((j) =>
              j.id === id
                ? {
                    ...j,
                    status: "cancelled",
                    completedAt: Date.now(),
                    error: "Cancelled",
                  }
                : j,
            ),
            renderJob: {
              active: false,
              progress: 0,
              phase: "Cancelled",
              resultDataUrl: null,
              error: "Cancelled",
              queueJobId: null,
            },
          });
          queueMicrotask(() => get().beginNextQueuedRender());
          return;
        }
        if (job.status !== "queued") return;
        set({
          renderQueue: get().renderQueue.map((j) =>
            j.id === id
              ? {
                  ...j,
                  status: "cancelled",
                  completedAt: Date.now(),
                  error: "Cancelled",
                }
              : j,
          ),
        });
      },
      clearFinishedRenderQueue: () =>
        set({
          renderQueue: get().renderQueue.filter(
            (j) => j.status === "queued" || j.status === "running",
          ),
        }),
      clearRenderQueue: () => {
        if (get().renderJob.active) {
          set({ toast: "Stop / finish the active capture before clearing" });
          return;
        }
        set({ renderQueue: [] });
      },
      beginNextQueuedRender: () => {
        if (get().renderJob.active) return;
        if (get().vrMode) {
          set({
            toast: "Exit VRMode to run the local render queue",
          });
          return;
        }
        const next = get().renderQueue.find((j) => j.status === "queued");
        if (!next) return;
        /* Apply job snapshot without clearing presentationMode / viewpoints list. */
        set({
          renderQueue: get().renderQueue.map((j) =>
            j.id === next.id ? { ...j, status: "running" } : j,
          ),
          renderSettings: { ...next.settings },
          tonemapper: {
            ...get().tonemapper,
            exposure: next.exposure,
          },
          dialog: "render-progress",
          renderJob: {
            active: true,
            progress: 0,
            phase: `Preparing… ${next.label}`,
            resultDataUrl: null,
            error: null,
            queueJobId: next.id,
          },
        });
        if (next.viewpointId) {
          /* Camera framing only — does not toggle presentation/VR flags here. */
          set({
            activeViewpointId: next.viewpointId,
            cameraCommand: {
              type: "viewpoint",
              viewpointId: next.viewpointId,
              nonce: cmdNonce++,
            },
          });
        }
      },
      completeActiveQueueJob: ({ resultDataUrl, filename }) => {
        const qid = get().renderJob.queueJobId;
        set({
          renderJob: {
            ...get().renderJob,
            active: false,
            progress: 100,
            phase: "Done",
            resultDataUrl,
            error: null,
            queueJobId: null,
          },
          renderQueue: get().renderQueue.map((j) =>
            j.id === qid
              ? {
                  ...j,
                  status: "done",
                  completedAt: Date.now(),
                  resultDataUrl,
                  filename,
                  error: null,
                }
              : j,
          ),
        });
        const remaining = get().renderQueue.some((j) => j.status === "queued");
        if (remaining) {
          queueMicrotask(() => get().beginNextQueuedRender());
        } else {
          window.setTimeout(() => {
            if (!get().renderJob.active) {
              const d = get().dialog;
              if (d === "render-progress") get().closeDialog();
            }
          }, 450);
        }
      },
      failActiveQueueJob: (error) => {
        const qid = get().renderJob.queueJobId;
        set({
          renderJob: {
            ...get().renderJob,
            active: false,
            progress: 100,
            phase: "Failed",
            error,
            queueJobId: null,
          },
          renderQueue: get().renderQueue.map((j) =>
            j.id === qid
              ? {
                  ...j,
                  status: "failed",
                  completedAt: Date.now(),
                  error,
                }
              : j,
          ),
          toast: error,
        });
        queueMicrotask(() => get().beginNextQueuedRender());
      },
      startRenderJob: () => {
        get().enqueueRenderJob();
      },
      updateRenderJob: (partial) =>
        set({ renderJob: { ...get().renderJob, ...partial } }),
      clearRenderJob: () =>
        set({
          renderJob: {
            active: false,
            progress: 0,
            phase: "",
            resultDataUrl: null,
            error: null,
            queueJobId: null,
          },
        }),
    }),
    {
      name: "studiocad-perspective-v4",
      partialize: (s) => ({
        lightingPreset: s.lightingPreset,
        sun: s.sun,
        quality: s.quality,
        visibility: s.visibility,
        viewpoints: s.viewpoints,
        activeViewpointId: s.activeViewpointId,
        tonemapper: s.tonemapper,
        renderSettings: s.renderSettings,
        activeRenderPresetId: s.activeRenderPresetId,
        renderPresets: s.renderPresets.filter((p) => !p.builtin),
        customProfile: s.customProfile,
        preview360Enabled: s.preview360Enabled,
        presentationShowBranding: s.presentationShowBranding,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<PerspectiveState>;
        const rs = {
          ...current.renderSettings,
          ...(p.renderSettings ?? {}),
        };
        if (rs.samples == null) rs.samples = samplesForQuality(rs.quality);
        if (rs.format == null) rs.format = "png";
        if (rs.softShadows == null) rs.softShadows = true;
        if (rs.ssao == null) rs.ssao = true;
        const visibility = {
          ...DEFAULT_VISIBILITY,
          ...(p.visibility ?? {}),
        };
        const viewpoints = normalizeViewpointList(
          p.viewpoints ?? current.viewpoints,
        );
        const renderPresets = mergeRenderPresets(
          p.renderPresets as NamedRenderPreset[] | undefined,
        );
        const activeRenderPresetId =
          typeof p.activeRenderPresetId === "string" &&
          renderPresets.some((x) => x.id === p.activeRenderPresetId)
            ? p.activeRenderPresetId
            : current.activeRenderPresetId;
        return {
          ...current,
          ...p,
          visibility,
          viewpoints:
            viewpoints.length > 0
              ? viewpoints
              : SEED_VIEWPOINTS.map((v) => ({ ...v })),
          renderSettings: rs,
          renderPresets,
          activeRenderPresetId,
          renderQueue: [],
          renderJob: current.renderJob,
          orbitSnapshot: null,
          presentationMode: false,
          presentationShowBranding:
            typeof p.presentationShowBranding === "boolean"
              ? p.presentationShowBranding
              : current.presentationShowBranding,
        };
      },
    },
  ),
);

/** Lighting recipe for R3F — intensities/colors per Winner Flex–style preset. */
export interface LightingRecipe {
  bg: string;
  fog: string;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sunIntensity: number;
  sunColor: string;
  fillIntensity: number;
  fillColor: string;
  interiorIntensity: number;
  interiorColor: string;
  cabinetIntensity: number;
  fogNear: number;
  fogFar: number;
  /** Room surface tint multipliers for Day/Night PBR meshes. */
  wallColor: string;
  floorColor: string;
  ceilingColor: string;
  /** Ambient env-map intensity proxy on meshStandardMaterial. */
  envIntensity: number;
  /** Soft contact-shadow darkness under cabinets. */
  contactOpacity: number;
}

/** Mood bucket for deepening Day vs Night PBR responses. */
export type LightingMood = "day" | "dusk" | "night";

export function lightingMood(preset: LightingPresetId): LightingMood {
  if (preset === "night") return "night";
  if (preset === "twilight-cloudy" || preset === "sunrise-sunset") return "dusk";
  return "day";
}

export function getLightingRecipe(
  preset: LightingPresetId,
  profile: LightingProfile,
): LightingRecipe {
  const b = profile.brightness;
  const recipes: Record<Exclude<LightingPresetId, "custom">, LightingRecipe> = {
    "day-interior-on": {
      bg: "#cfdcea",
      fog: "#cfdcea",
      hemiSky: "#f2f6fb",
      hemiGround: "#d2c4b0",
      hemiIntensity: 0.78 * b,
      sunIntensity: 1.45 * b,
      sunColor: "#fff6e6",
      fillIntensity: 0.32 * b,
      fillColor: "#d7e4f2",
      interiorIntensity: 0.5 * b,
      interiorColor: "#fff2df",
      cabinetIntensity: 0.28 * b,
      fogNear: 16,
      fogFar: 36,
      wallColor: "#f4f1ea",
      floorColor: "#ddd6c8",
      ceilingColor: "#faf8f4",
      envIntensity: 0.85,
      contactOpacity: 0.45,
    },
    "twilight-cloudy": {
      bg: "#8e9aab",
      fog: "#8e9aab",
      hemiSky: "#8a97aa",
      hemiGround: "#5a524a",
      hemiIntensity: 0.38 * b,
      sunIntensity: 0.28 * b,
      sunColor: "#c4b8a8",
      fillIntensity: 0.22 * b,
      fillColor: "#7a8ba0",
      interiorIntensity: 0.65 * b,
      interiorColor: "#ffe0a8",
      cabinetIntensity: 0.38 * b,
      fogNear: 9,
      fogFar: 24,
      wallColor: "#e4e0d8",
      floorColor: "#b8b0a4",
      ceilingColor: "#ece8e0",
      envIntensity: 0.45,
      contactOpacity: 0.55,
    },
    "sunrise-sunset": {
      bg: "#e2b890",
      fog: "#e2b890",
      hemiSky: "#f0c090",
      hemiGround: "#7a5038",
      hemiIntensity: 0.52 * b,
      sunIntensity: 1.05 * b,
      sunColor: "#ff9a58",
      fillIntensity: 0.4 * b,
      fillColor: "#ff8050",
      interiorIntensity: 0.28 * b,
      interiorColor: "#fff0d8",
      cabinetIntensity: 0.18 * b,
      fogNear: 11,
      fogFar: 28,
      wallColor: "#f2e6d6",
      floorColor: "#c9b49a",
      ceilingColor: "#f6eee4",
      envIntensity: 0.7,
      contactOpacity: 0.5,
    },
    "noon-interior-off-cloudy": {
      bg: "#c0c8d2",
      fog: "#c0c8d2",
      hemiSky: "#d4dce4",
      hemiGround: "#b0a898",
      hemiIntensity: 0.82 * b,
      sunIntensity: 0.62 * b,
      sunColor: "#e8ecef",
      fillIntensity: 0.45 * b,
      fillColor: "#c0c8d0",
      interiorIntensity: 0,
      interiorColor: "#fff2df",
      cabinetIntensity: 0,
      fogNear: 14,
      fogFar: 32,
      wallColor: "#f0ede6",
      floorColor: "#d8d2c6",
      ceilingColor: "#f7f5f0",
      envIntensity: 0.75,
      contactOpacity: 0.4,
    },
    "noon-interior-off": {
      bg: "#b8cce4",
      fog: "#b8cce4",
      hemiSky: "#f4f8ff",
      hemiGround: "#c9bba8",
      hemiIntensity: 0.88 * b,
      sunIntensity: 1.85 * b,
      sunColor: "#ffffff",
      fillIntensity: 0.22 * b,
      fillColor: "#d0e0f0",
      interiorIntensity: 0,
      interiorColor: "#fff2df",
      cabinetIntensity: 0,
      fogNear: 18,
      fogFar: 40,
      wallColor: "#f7f5f0",
      floorColor: "#e0d9cc",
      ceilingColor: "#fcfbf8",
      envIntensity: 1.05,
      contactOpacity: 0.38,
    },
    night: {
      bg: "#0e1420",
      fog: "#0e1420",
      hemiSky: "#151c2a",
      hemiGround: "#06080c",
      hemiIntensity: 0.1 * b,
      sunIntensity: 0.02 * b,
      sunColor: "#6a7a98",
      fillIntensity: 0.06 * b,
      fillColor: "#304060",
      interiorIntensity: 1.05 * b,
      interiorColor: "#ffc878",
      cabinetIntensity: 0.55 * b,
      fogNear: 6,
      fogFar: 18,
      wallColor: "#2a3038",
      floorColor: "#1a1e24",
      ceilingColor: "#222830",
      envIntensity: 0.25,
      contactOpacity: 0.7,
    },
  };

  if (preset === "custom") {
    const base = recipes["day-interior-on"];
    const t = profile.colorTemperature;
    const warm = t < 4500;
    const sunColor = warm ? "#ffd0a0" : t > 6500 ? "#d0e4ff" : "#fff7ea";
    return {
      ...base,
      sunIntensity: 1.0 * b,
      sunColor,
      interiorIntensity: 0.5 * b,
      hemiIntensity: 0.55 * b,
      envIntensity: 0.7 * b,
    };
  }
  return recipes[preset];
}

/** PBR material recipe deepened for Day / Dusk / Night moods. */
export interface PbrMaterialRecipe {
  color: string;
  roughness: number;
  metalness: number;
  envMapIntensity: number;
  emissive: string;
  emissiveIntensity: number;
}

export function pbrForKind(
  kind: string,
  mood: LightingMood,
  color?: string,
  envIntensity = 0.8,
): PbrMaterialRecipe {
  const night = mood === "night";
  const dusk = mood === "dusk";
  const base: Record<string, Omit<PbrMaterialRecipe, "envMapIntensity">> = {
    island: {
      color: color ?? (night ? "#a88858" : "#c4a574"),
      roughness: night ? 0.42 : 0.5,
      metalness: night ? 0.08 : 0.05,
      emissive: night ? "#3a2810" : "#000000",
      emissiveIntensity: night ? 0.08 : 0,
    },
    door: {
      color: color ?? (night ? "#5a3820" : "#7a4a28"),
      roughness: 0.68,
      metalness: 0.02,
      emissive: "#000000",
      emissiveIntensity: 0,
    },
    window: {
      color: color ?? (night ? "#5a7a8a" : "#8ecae6"),
      roughness: 0.35,
      metalness: 0.12,
      emissive: "#000000",
      emissiveIntensity: 0,
    },
    niche: {
      color: color ?? (night ? "#7a6a48" : "#b8a070"),
      roughness: 0.82,
      metalness: 0.02,
      emissive: "#000000",
      emissiveIntensity: 0,
    },
    appliance: {
      color: color ?? (night ? "#b0b4b8" : "#d8dce0"),
      roughness: night ? 0.22 : 0.28,
      metalness: night ? 0.72 : 0.58,
      emissive: night ? "#1a2030" : "#000000",
      emissiveIntensity: night ? 0.04 : 0,
    },
    hood: {
      color: color ?? (night ? "#6a727a" : "#8b939c"),
      roughness: 0.35,
      metalness: 0.7,
      emissive: night ? "#2a2010" : "#000000",
      emissiveIntensity: night ? 0.12 : 0,
    },
    worktop: {
      color: color ?? (night ? "#4a5058" : "#6e757c"),
      roughness: night ? 0.28 : 0.3,
      metalness: 0.22,
      emissive: "#000000",
      emissiveIntensity: 0,
    },
    cabinet: {
      color: color ?? (night ? "#c8ccd0" : "#e8eaed"),
      roughness: night ? 0.48 : 0.55,
      metalness: 0.04,
      emissive: night ? "#2a220e" : dusk ? "#1a1208" : "#000000",
      emissiveIntensity: night ? 0.14 : dusk ? 0.04 : 0,
    },
    plinth: {
      color: color ?? (night ? "#1a1e24" : "#2c3036"),
      roughness: 0.78,
      metalness: 0.08,
      emissive: "#000000",
      emissiveIntensity: 0,
    },
    skirting: {
      color: color ?? (night ? "#242830" : "#3a3f46"),
      roughness: 0.72,
      metalness: 0.1,
      emissive: "#000000",
      emissiveIntensity: 0,
    },
    filler: {
      color: color ?? (night ? "#9aa0a8" : "#c8ced6"),
      roughness: 0.58,
      metalness: 0.04,
      emissive: "#000000",
      emissiveIntensity: 0,
    },
    cornice: {
      color: color ?? (night ? "#a8aeb6" : "#d6dbe2"),
      roughness: 0.52,
      metalness: 0.05,
      emissive: "#000000",
      emissiveIntensity: 0,
    },
    lightPelmet: {
      color: color ?? (night ? "#2e333a" : "#3a3f46"),
      roughness: 0.65,
      metalness: 0.12,
      emissive: night ? "#ffd090" : dusk ? "#ffe0b0" : "#000000",
      emissiveIntensity: night ? 0.55 : dusk ? 0.15 : 0,
    },
    ceilingLight: {
      color: color ?? (night ? "#fff0d0" : "#f5f0e6"),
      roughness: 0.35,
      metalness: 0.35,
      emissive: night ? "#ffd090" : dusk ? "#ffe8c0" : "#fff6e8",
      emissiveIntensity: night ? 1.2 : dusk ? 0.55 : 0.35,
    },
    spotLight: {
      color: color ?? (night ? "#e8e0d0" : "#f0ece4"),
      roughness: 0.4,
      metalness: 0.45,
      emissive: night ? "#ffc878" : dusk ? "#ffe0a8" : "#fff2df",
      emissiveIntensity: night ? 1.0 : dusk ? 0.4 : 0.25,
    },
    underCabinetLight: {
      color: color ?? (night ? "#2a2e34" : "#3a3f46"),
      roughness: 0.55,
      metalness: 0.2,
      emissive: night ? "#ffd090" : dusk ? "#ffe0b0" : "#fff2df",
      emissiveIntensity: night ? 0.9 : dusk ? 0.35 : 0.2,
    },
    plinthLight: {
      color: color ?? (night ? "#1e2228" : "#2c3036"),
      roughness: 0.6,
      metalness: 0.15,
      emissive: night ? "#ffc878" : dusk ? "#ffe0a8" : "#fff0d8",
      emissiveIntensity: night ? 0.75 : dusk ? 0.28 : 0.15,
    },
    handleLed: {
      color: color ?? (night ? "#2a2e34" : "#3a3f46"),
      roughness: 0.5,
      metalness: 0.25,
      emissive: night ? "#ffe0a0" : dusk ? "#fff0c8" : "#fff6e0",
      emissiveIntensity: night ? 1.05 : dusk ? 0.4 : 0.22,
    },
    vitrineLight: {
      color: color ?? (night ? "#fff0d0" : "#f5f0e6"),
      roughness: 0.35,
      metalness: 0.4,
      emissive: night ? "#ffd090" : dusk ? "#ffe8c0" : "#fff6e8",
      emissiveIntensity: night ? 1.15 : dusk ? 0.5 : 0.3,
    },
    underShelfLight: {
      color: color ?? (night ? "#2a2e34" : "#3a3f46"),
      roughness: 0.55,
      metalness: 0.18,
      emissive: night ? "#ffd090" : dusk ? "#ffe0b0" : "#fff2df",
      emissiveIntensity: night ? 0.85 : dusk ? 0.32 : 0.18,
    },
    floorObject: {
      color: color ?? (night ? "#6a6258" : "#8a8070"),
      roughness: 0.7,
      metalness: 0.08,
      emissive: "#000000",
      emissiveIntensity: 0,
    },
    ceilingObject: {
      color: color ?? (night ? "#a89e90" : "#c4b8a8"),
      roughness: 0.65,
      metalness: 0.05,
      emissive: "#000000",
      emissiveIntensity: 0,
    },
    decor: {
      color: color ?? (night ? "#4a7c59" : "#5a8a6a"),
      roughness: 0.72,
      metalness: 0.04,
      emissive: "#000000",
      emissiveIntensity: 0,
    },
  };
  const key = kind in base ? kind : "cabinet";
  return {
    ...base[key],
    envMapIntensity: envIntensity * (night ? 0.55 : dusk ? 0.7 : 1),
  };
}

export function kelvinToHex(kelvin: number): string {
  const t = Math.max(1000, Math.min(12000, kelvin)) / 100;
  let r: number;
  let g: number;
  let b: number;
  if (t <= 66) {
    r = 255;
    g = Math.min(255, Math.max(0, 99.4705 * Math.log(t) - 161.1196));
    b =
      t <= 19
        ? 0
        : Math.min(255, Math.max(0, 138.5177 * Math.log(t - 10) - 305.0448));
  } else {
    r = Math.min(255, Math.max(0, 329.6987 * (t - 60) ** -0.1332));
    g = Math.min(255, Math.max(0, 288.1222 * (t - 60) ** -0.0755));
    b = 255;
  }
  const h = (n: number) =>
    Math.round(n).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}
