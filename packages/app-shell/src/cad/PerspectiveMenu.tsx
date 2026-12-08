import {
  LIGHTING_PRESET_LABELS,
  LIGHTING_PRESET_ORDER,
  usePerspectiveStore,
  type VisibilityCategory,
} from "./perspectiveStore.js";
import { MenuItem, MenuPanel, MenuSeparator } from "./CadMenuPrimitives.js";
import {
  denyUnlessFeature,
  isFeatureEnabled,
  type FeatureFlagId,
} from "./featureFlagsStore.js";
import { CAMERA_PATH_HONESTY } from "./cameraPath.js";
import { useEditStore } from "./editStore.js";
import {
  clearCameraPath,
  rebuildCameraPathFromViewpoints,
  useCadScene,
} from "./sceneStore.js";

const VIS_ITEMS: { key: VisibilityCategory; label: string }[] = [
  { key: "ceiling", label: "Ceiling" },
  { key: "walls", label: "Walls" },
  { key: "fillerStrips", label: "Filler strips" },
  { key: "decorativeItems", label: "Decorative items" },
  { key: "cabinets", label: "Cabinets" },
  { key: "appliances", label: "Appliances" },
  { key: "lights", label: "Lights" },
];

function Icon({ children }: { children: string }) {
  return <span className="cad-menu-glyph">{children}</span>;
}

export function PerspectiveMenu({ onClose }: { onClose: () => void }) {
  const lightingPreset = usePerspectiveStore((s) => s.lightingPreset);
  const setLightingPreset = usePerspectiveStore((s) => s.setLightingPreset);
  const viewpoints = usePerspectiveStore((s) => s.viewpoints);
  const activeViewpointId = usePerspectiveStore((s) => s.activeViewpointId);
  const deleteViewpoint = usePerspectiveStore((s) => s.deleteViewpoint);
  const renameViewpoint = usePerspectiveStore((s) => s.renameViewpoint);
  const goToViewpoint = usePerspectiveStore((s) => s.goToViewpoint);
  const cycleViewpoint = usePerspectiveStore((s) => s.cycleViewpoint);
  const visibility = usePerspectiveStore((s) => s.visibility);
  const toggleVisibility = usePerspectiveStore((s) => s.toggleVisibility);
  const vrMode = usePerspectiveStore((s) => s.vrMode);
  const toggleVrMode = usePerspectiveStore((s) => s.toggleVrMode);
  const preview360Enabled = usePerspectiveStore((s) => s.preview360Enabled);
  const preview360Active = usePerspectiveStore((s) => s.preview360Active);
  const togglePreview360Enabled = usePerspectiveStore(
    (s) => s.togglePreview360Enabled,
  );
  const togglePreview360Active = usePerspectiveStore(
    (s) => s.togglePreview360Active,
  );
  const showcasePlaying = usePerspectiveStore((s) => s.showcasePlaying);
  const toggleShowcasePlaying = usePerspectiveStore(
    (s) => s.toggleShowcasePlaying,
  );
  const startShowcaseFromActiveViewpoint = usePerspectiveStore(
    (s) => s.startShowcaseFromActiveViewpoint,
  );
  const cameraPathPlaying = usePerspectiveStore((s) => s.cameraPathPlaying);
  const cameraPathPlayMode = usePerspectiveStore((s) => s.cameraPathPlayMode);
  const startCameraPath = usePerspectiveStore((s) => s.startCameraPath);
  const stopCameraPath = usePerspectiveStore((s) => s.stopCameraPath);
  const presentationMode = usePerspectiveStore((s) => s.presentationMode);
  const scene = useCadScene();
  const pathPointCount = scene.cameraPath?.points.length ?? 0;
  const beginPlaceCameraPathPoint = useEditStore(
    (s) => s.beginPlaceCameraPathPoint,
  );
  const setViewFocus = useEditStore((s) => s.setViewFocus);
  const togglePresentationMode = usePerspectiveStore(
    (s) => s.togglePresentationMode,
  );
  const maximized = usePerspectiveStore((s) => s.maximized);
  const toggleMaximized = usePerspectiveStore((s) => s.toggleMaximized);
  const openDialog = usePerspectiveStore((s) => s.openDialog);
  const issueCameraCommand = usePerspectiveStore((s) => s.issueCameraCommand);
  const bumpRemount = usePerspectiveStore((s) => s.bumpRemount);
  const requestFullscreen = usePerspectiveStore((s) => s.requestFullscreen);
  const showToast = usePerspectiveStore((s) => s.showToast);
  const customProfile = usePerspectiveStore((s) => s.customProfile);
  const renderPresets = usePerspectiveStore((s) => s.renderPresets);
  const activeRenderPresetId = usePerspectiveStore(
    (s) => s.activeRenderPresetId,
  );
  const applyRenderPreset = usePerspectiveStore((s) => s.applyRenderPreset);
  const enqueueRenderJob = usePerspectiveStore((s) => s.enqueueRenderJob);
  const renderQueue = usePerspectiveStore((s) => s.renderQueue);

  const done = (fn?: () => void) => {
    fn?.();
    onClose();
  };

  const gated = (flag: FeatureFlagId, fn: () => void) => {
    const denied = denyUnlessFeature(flag);
    if (denied) {
      showToast(denied);
      onClose();
      return;
    }
    fn();
    onClose();
  };

  const openClone = (presentation = false) => {
    const url = new URL(window.location.href);
    url.searchParams.set("clone", "perspective");
    if (presentation) url.searchParams.set("presentation", "1");
    window.open(
      url.toString(),
      presentation
        ? "studiocad-perspective-presentation"
        : "studiocad-perspective-clone",
      presentation ? "width=1280,height=800" : "width=960,height=720",
    );
    showToast(
      presentation
        ? "Opened presentation window"
        : "Opened Perspective clone window",
    );
    onClose();
  };

  return (
    <MenuPanel>
      <MenuItem
        id="menu-perspective-viewpoints"
        label="Viewpoints"
        icon={<Icon>◎</Icon>}
        submenu={
          <>
            {viewpoints.length === 0 ? (
              <MenuItem label="(No viewpoints)" disabled />
            ) : (
              viewpoints.map((vp) => (
                <MenuItem
                  key={vp.id}
                  label={`${vp.name} · ${Math.round(vp.fov ?? 42)}°`}
                  checked={activeViewpointId === vp.id}
                  onClick={() => done(() => goToViewpoint(vp.id))}
                />
              ))
            )}
            <MenuSeparator />
            <MenuItem
              id="menu-perspective-vp-next"
              label="Next viewpoint"
              shortcut="→"
              disabled={viewpoints.length === 0}
              onClick={() => done(() => cycleViewpoint("next"))}
            />
            <MenuItem
              id="menu-perspective-vp-prev"
              label="Previous viewpoint"
              shortcut="←"
              disabled={viewpoints.length === 0}
              onClick={() => done(() => cycleViewpoint("prev"))}
            />
            <MenuSeparator />
            <MenuItem
              label="Save current viewpoint…"
              onClick={() => {
                const name = window.prompt("Viewpoint name", "Custom view");
                if (!name) return;
                done(() =>
                  issueCameraCommand({ type: "save-viewpoint", name }),
                );
              }}
            />
            <MenuItem
              label="Rename active viewpoint…"
              disabled={!activeViewpointId}
              onClick={() => {
                const cur = viewpoints.find((v) => v.id === activeViewpointId);
                const name = window.prompt(
                  "Rename viewpoint",
                  cur?.name ?? "View",
                );
                if (!name || !activeViewpointId) return;
                done(() => renameViewpoint(activeViewpointId, name));
              }}
            />
            <MenuItem
              label="Delete active viewpoint"
              disabled={!activeViewpointId}
              onClick={() =>
                done(() => {
                  if (activeViewpointId) deleteViewpoint(activeViewpointId);
                })
              }
            />
          </>
        }
      />
      <MenuItem
        id="menu-perspective-settings"
        label="Settings..."
        icon={<Icon>⧉</Icon>}
        onClick={() => done(() => openDialog("settings"))}
      />
      <MenuItem
        id="menu-perspective-sun"
        label="The sun's position..."
        shortcut="Ctrl+Shift+L"
        icon={<Icon>☀</Icon>}
        onClick={() => done(() => openDialog("sun"))}
      />
      <MenuSeparator />
      <MenuItem
        id="menu-perspective-lighting"
        label="Lighting"
        icon={<Icon>💡</Icon>}
        submenu={
          <>
            {LIGHTING_PRESET_ORDER.map((id) => (
              <MenuItem
                key={id}
                label={LIGHTING_PRESET_LABELS[id]}
                checked={lightingPreset === id}
                onClick={() => done(() => setLightingPreset(id))}
              />
            ))}
            {lightingPreset === "custom" ? (
              <MenuItem
                label={`${customProfile.name} (custom)`}
                checked
                onClick={() => onClose()}
              />
            ) : null}
            <MenuSeparator />
            <MenuItem
              label="Define profile..."
              shortcut="Ctrl+L"
              onClick={() => done(() => openDialog("define-profile"))}
            />
            <MenuItem
              id="menu-perspective-design-lights"
              label="Design lights…"
              onClick={() => done(() => openDialog("design-lights"))}
            />
            <MenuItem
              id="menu-perspective-lighting-profiles"
              label="Design lighting profiles…"
              onClick={() =>
                done(() => openDialog("design-lighting-profiles"))
              }
            />
          </>
        }
      />
      <MenuItem
        id="menu-perspective-export"
        label="Export"
        icon={<Icon>⇥</Icon>}
        submenu={
          <>
            <MenuItem
              label="Save view as PNG…"
              onClick={() =>
                done(() =>
                  issueCameraCommand({ type: "capture", format: "png" }),
                )
              }
            />
            <MenuItem
              label="Save view as JPG…"
              onClick={() =>
                done(() =>
                  issueCameraCommand({ type: "capture", format: "jpg" }),
                )
              }
            />
            <MenuSeparator />
            <MenuItem
              label={
                !isFeatureEnabled("preview360")
                  ? "Export 3D/VR panorama… (flag off)"
                  : !preview360Enabled
                    ? "Export 3D/VR panorama… (locked)"
                    : "Export 3D/VR panorama…"
              }
              onClick={() =>
                gated("preview360", () => {
                  if (!usePerspectiveStore.getState().preview360Enabled) {
                    showToast(
                      "Enable 360° preview flag first (Perspective or Additional modules)",
                    );
                    return;
                  }
                  issueCameraCommand({
                    type: "capture-360",
                    mode: "equirect-stub",
                  });
                })
              }
            />
            <MenuItem
              label={
                !isFeatureEnabled("preview360")
                  ? "Save cubemap faces (6 PNGs)… (flag off)"
                  : !preview360Enabled
                    ? "Save cubemap faces (6 PNGs)… (locked)"
                    : "Save cubemap faces (6 PNGs)…"
              }
              onClick={() =>
                gated("preview360", () => {
                  if (!usePerspectiveStore.getState().preview360Enabled) {
                    showToast(
                      "Enable 360° preview flag first (Perspective or Additional modules)",
                    );
                    return;
                  }
                  issueCameraCommand({ type: "capture-360", mode: "cubemap" });
                })
              }
            />
          </>
        }
      />
      <MenuItem
        id="menu-perspective-visible"
        label="Visible objects"
        submenu={
          <>
            {VIS_ITEMS.map(({ key, label }) => (
              <MenuItem
                key={key}
                label={label}
                checked={visibility[key]}
                onClick={() => toggleVisibility(key)}
              />
            ))}
          </>
        }
      />
      <MenuItem
        id="menu-perspective-zoom"
        label="Zoom"
        icon={<Icon>🔍</Icon>}
        submenu={
          <>
            <MenuItem
              label="Zoom in"
              onClick={() =>
                done(() => issueCameraCommand({ type: "zoom-in" }))
              }
            />
            <MenuItem
              label="Zoom out"
              onClick={() =>
                done(() => issueCameraCommand({ type: "zoom-out" }))
              }
            />
            <MenuItem
              label="Zoom all"
              onClick={() =>
                done(() => issueCameraCommand({ type: "zoom-all" }))
              }
            />
          </>
        }
      />
      <MenuSeparator />
      <MenuItem
        id="menu-perspective-render"
        label={
          isFeatureEnabled("photoreal")
            ? "Render view"
            : "Render view (flag off)"
        }
        shortcut="Ctrl+R"
        icon={<Icon>📷</Icon>}
        onClick={() =>
          gated("photoreal", () =>
            usePerspectiveStore.getState().startRenderJob(),
          )
        }
      />
      <MenuItem
        id="menu-perspective-render-presets"
        label={
          isFeatureEnabled("photoreal")
            ? "Render presets"
            : "Render presets (flag off)"
        }
        icon={<Icon>🎛</Icon>}
        submenu={
          isFeatureEnabled("photoreal") ? (
            <>
              {renderPresets.map((p) => (
                <MenuItem
                  key={p.id}
                  id={`menu-perspective-render-preset-${p.id}`}
                  label={`${p.name}${p.builtin ? "" : " (saved)"} · ${p.width}×${p.height}`}
                  checked={activeRenderPresetId === p.id}
                  onClick={() => done(() => applyRenderPreset(p.id))}
                />
              ))}
              <MenuSeparator />
              <MenuItem
                id="menu-perspective-render-presets-manage"
                label="Manage in settings…"
                onClick={() =>
                  done(() => openDialog("render-settings"))
                }
              />
            </>
          ) : (
            <MenuItem
              label="Enable Photoreal feature flag"
              disabled
            />
          )
        }
      />
      <MenuItem
        id="menu-perspective-render-queue"
        label={
          isFeatureEnabled("photoreal")
            ? `Render queue${
                renderQueue.some(
                  (j) => j.status === "queued" || j.status === "running",
                )
                  ? ` (${
                      renderQueue.filter(
                        (j) =>
                          j.status === "queued" || j.status === "running",
                      ).length
                    })`
                  : ""
              }`
            : "Render queue (flag off)"
        }
        icon={<Icon>☰</Icon>}
        onClick={() => gated("photoreal", () => openDialog("render-queue"))}
      />
      <MenuItem
        id="menu-perspective-render-queue-viewpoints"
        label={
          isFeatureEnabled("photoreal")
            ? "Queue all viewpoints"
            : "Queue all viewpoints (flag off)"
        }
        icon={<Icon>⧉</Icon>}
        disabled={
          isFeatureEnabled("photoreal") && viewpoints.length === 0
        }
        onClick={() =>
          gated("photoreal", () => enqueueRenderJob({ allViewpoints: true }))
        }
      />
      <MenuItem
        id="menu-perspective-render-settings"
        label={
          isFeatureEnabled("photoreal")
            ? "Render view settings"
            : "Render view settings (flag off)"
        }
        shortcut="Ctrl+Shift+R"
        icon={<Icon>⚙</Icon>}
        onClick={() => gated("photoreal", () => openDialog("render-settings"))}
      />
      <MenuItem
        id="menu-perspective-tonemapper"
        label={
          isFeatureEnabled("photoreal")
            ? "Tonemapper settings"
            : "Tonemapper settings (flag off)"
        }
        shortcut="Ctrl+T"
        icon={<Icon>▣</Icon>}
        onClick={() => gated("photoreal", () => openDialog("tonemapper"))}
      />
      <MenuSeparator />
      <MenuItem
        id="menu-perspective-vr"
        label={isFeatureEnabled("vr") ? "VRMode" : "VRMode (flag off)"}
        shortcut="Ctrl+M"
        icon={<Icon>🥽</Icon>}
        checked={vrMode}
        onClick={() => gated("vr", () => toggleVrMode())}
      />
      <MenuItem
        id="menu-perspective-showcase"
        label={
          isFeatureEnabled("showcase")
            ? "Showcase orbit path"
            : "Showcase orbit path (flag off)"
        }
        icon={<Icon>↻</Icon>}
        checked={showcasePlaying}
        onClick={() =>
          gated("showcase", () => {
            toggleShowcasePlaying();
            showToast(
              usePerspectiveStore.getState().showcasePlaying
                ? "Showcase orbit playing"
                : "Showcase stopped",
            );
          })
        }
      />
      <MenuItem
        id="menu-perspective-showcase-from-vp"
        label={
          isFeatureEnabled("showcase")
            ? "Showcase from active viewpoint"
            : "Showcase from active viewpoint (flag off)"
        }
        icon={<Icon>◎</Icon>}
        disabled={viewpoints.length === 0 && isFeatureEnabled("showcase")}
        onClick={() =>
          gated("showcase", () => {
            if (usePerspectiveStore.getState().viewpoints.length === 0) {
              showToast("No viewpoints saved");
              return;
            }
            startShowcaseFromActiveViewpoint();
            showToast("Showcase from viewpoint");
          })
        }
      />
      <MenuSeparator />
      <MenuItem
        id="menu-perspective-camera-path-place"
        label="Place camera path points on plan…"
        icon={<Icon>·</Icon>}
        onClick={() =>
          done(() => {
            beginPlaceCameraPathPoint();
            setViewFocus("plan");
            showToast(CAMERA_PATH_HONESTY);
          })
        }
      />
      <MenuItem
        id="menu-perspective-camera-path-from-vp"
        label="Build camera path from viewpoints"
        icon={<Icon>◎</Icon>}
        disabled={viewpoints.length === 0}
        onClick={() =>
          done(() => {
            const built = rebuildCameraPathFromViewpoints(
              cameraPathPlayMode === "orbit" ? "orbit" : "walk",
            );
            showToast(
              built
                ? `Path from ${built.points.length} viewpoint(s) · ${CAMERA_PATH_HONESTY}`
                : "No viewpoints to build from",
            );
          })
        }
      />
      <MenuItem
        id="menu-perspective-camera-path-walk"
        label={
          cameraPathPlaying && cameraPathPlayMode === "walk"
            ? "Stop walk path"
            : "Play walk path"
        }
        icon={<Icon>▶</Icon>}
        checked={cameraPathPlaying && cameraPathPlayMode === "walk"}
        disabled={pathPointCount === 0 && !cameraPathPlaying}
        onClick={() =>
          done(() => {
            if (cameraPathPlaying && cameraPathPlayMode === "walk") {
              stopCameraPath();
              showToast("Camera path stopped");
              return;
            }
            if (pathPointCount === 0) {
              showToast("Place path points on plan first");
              return;
            }
            setViewFocus("perspective");
            startCameraPath("walk");
            showToast(`Walk path · ${CAMERA_PATH_HONESTY}`);
          })
        }
      />
      <MenuItem
        id="menu-perspective-camera-path-orbit"
        label={
          cameraPathPlaying && cameraPathPlayMode === "orbit"
            ? "Stop orbit path"
            : "Play orbit path"
        }
        icon={<Icon>↻</Icon>}
        checked={cameraPathPlaying && cameraPathPlayMode === "orbit"}
        disabled={pathPointCount === 0 && !cameraPathPlaying}
        onClick={() =>
          done(() => {
            if (cameraPathPlaying && cameraPathPlayMode === "orbit") {
              stopCameraPath();
              showToast("Camera path stopped");
              return;
            }
            if (pathPointCount === 0) {
              showToast("Place path points on plan first");
              return;
            }
            setViewFocus("perspective");
            startCameraPath("orbit");
            showToast(`Orbit path · ${CAMERA_PATH_HONESTY}`);
          })
        }
      />
      <MenuItem
        id="menu-perspective-camera-path-clear"
        label="Clear camera path"
        icon={<Icon>×</Icon>}
        disabled={pathPointCount === 0 && !scene.cameraPath}
        onClick={() =>
          done(() => {
            stopCameraPath();
            const ok = clearCameraPath();
            showToast(ok ? "Camera path cleared" : "No camera path");
          })
        }
      />
      <MenuItem
        id="menu-perspective-presentation"
        label="Presentation mode"
        shortcut="Ctrl+Shift+P"
        icon={<Icon>▶</Icon>}
        checked={presentationMode}
        onClick={() =>
          done(() => {
            togglePresentationMode();
            const on = usePerspectiveStore.getState().presentationMode;
            showToast(on ? "Presentation mode on" : "Presentation mode off");
            if (on) {
              const first =
                usePerspectiveStore.getState().activeViewpointId ??
                usePerspectiveStore.getState().viewpoints[0]?.id;
              if (first) goToViewpoint(first);
            }
          })
        }
      />
      <MenuItem
        id="menu-perspective-presentation-window"
        label="Open presentation window…"
        icon={<Icon>⧉</Icon>}
        onClick={() => openClone(true)}
      />
      <MenuItem
        id="menu-perspective-360-flag"
        label={
          isFeatureEnabled("preview360")
            ? "Enable 360° preview flag"
            : "Enable 360° preview flag (flag off)"
        }
        icon={<Icon>✓</Icon>}
        checked={preview360Enabled}
        onClick={() =>
          gated("preview360", () => {
            togglePreview360Enabled();
            showToast(
              usePerspectiveStore.getState().preview360Enabled
                ? "360° preview unlocked"
                : "360° preview locked",
            );
          })
        }
      />
      <MenuItem
        id="menu-perspective-360"
        label={
          !isFeatureEnabled("preview360")
            ? "360° preview mode (flag off)"
            : "360° preview mode"
        }
        shortcut="Ctrl+Shift+E"
        icon={<Icon>360</Icon>}
        checked={preview360Active}
        onClick={() =>
          gated("preview360", () => {
            if (!usePerspectiveStore.getState().preview360Enabled) {
              showToast("Enable 360° preview flag first");
              return;
            }
            togglePreview360Active();
            const on = usePerspectiveStore.getState().preview360Active;
            showToast(on ? "360° preview on" : "360° preview off");
          })
        }
      />
      <MenuItem
        id="menu-perspective-fullscreen"
        label="Toggle full-screen mode"
        shortcut="Ctrl+F"
        icon={<Icon>⛶</Icon>}
        onClick={() => done(() => requestFullscreen())}
      />
      <MenuItem
        id="menu-perspective-clone"
        label="Clone mode"
        shortcut="Ctrl+Shift+O"
        icon={<Icon>❐</Icon>}
        onClick={() => openClone(false)}
      />
      <MenuSeparator />
      <MenuItem
        id="menu-perspective-refresh"
        label="Refresh"
        shortcut="F5"
        icon={<Icon>↻</Icon>}
        onClick={() => done(() => bumpRemount())}
      />
      <MenuItem
        id="menu-perspective-maximize"
        label="Maximize/Restore"
        shortcut="Ctrl+Shift+F"
        onClick={() => done(() => toggleMaximized())}
      />
      <MenuItem
        id="menu-perspective-print"
        label="Print perspective..."
        shortcut="Ctrl+P"
        icon={<Icon>🖨</Icon>}
        onClick={() =>
          done(() => issueCameraCommand({ type: "print" }))
        }
      />
      {maximized ? (
        <MenuItem
          label="(Currently maximized)"
          disabled
        />
      ) : null}
    </MenuPanel>
  );
}
