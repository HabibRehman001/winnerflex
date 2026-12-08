/**
 * Compact Winner Flex navigation toolbar — one row, cropped reference icons,
 * reference grouping/order. Extra StudioCAD tools stay available via menus /
 * DrawingToolbar extras (hidden in winner shell).
 */
import type { ReactNode } from "react";
import {
  cloudStatusLabel,
  cloudStatusTone,
  useCloudStore,
} from "./cloudStore.js";
import { useEditStore, type ViewFocus } from "./editStore.js";
import {
  denyUnlessFeature,
  useFeatureFlagsStore,
} from "./featureFlagsStore.js";
import { useGlobalSettingsStore } from "./globalSettingsStore.js";
import { usePerspectiveStore } from "./perspectiveStore.js";
import { printWorkflowSheets } from "./WorkflowPanels.js";
import { saveProject } from "./projectStore.js";
import {
  alignSelectedCabinetsToWallFace,
  cutSelected,
  copySelected,
  pasteClipboard,
  nudgeSelectedByCalculator,
  redo,
  toggleAnnotationsLayer,
  toggleLayerVisible,
  undo,
  updateObjectProps,
  useCadScene,
  useHistoryFlags,
} from "./sceneStore.js";
import { wfIconSrc } from "./wfIcons.js";

type ToolDef = {
  id: string;
  title: string;
};

function Sep() {
  return <span className="cad-tool-sep" aria-hidden />;
}

function Group({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  return (
    <div className="cad-tool-group" id={id}>
      {children}
    </div>
  );
}

function WfBtn({
  t,
  active,
  disabled,
  notify,
  onClick,
}: {
  t: ToolDef;
  active?: boolean;
  disabled?: boolean;
  notify?: boolean;
  onClick?: () => void;
}) {
  const src = wfIconSrc(t.id);
  return (
    <button
      type="button"
      title={t.title}
      id={`tool-${t.id}`}
      className={`cad-tool${active ? " active" : ""}${disabled ? " is-disabled" : ""}`}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="cad-tool-glyph" aria-hidden>
        {src ? (
          <img className="cad-tool-img" src={src} alt="" draggable={false} />
        ) : (
          "·"
        )}
      </span>
      {notify ? <span className="cad-notify-dot" aria-hidden /> : null}
    </button>
  );
}

export function WinnerNavToolbar() {
  const mode = useEditStore((s) => s.mode);
  const setMode = useEditStore((s) => s.setMode);
  const viewFocus = useEditStore((s) => s.viewFocus);
  const setViewFocus = useEditStore((s) => s.setViewFocus);
  const gridVisible = useGlobalSettingsStore((s) => s.gridVisible);
  const setGridVisible = useGlobalSettingsStore((s) => s.setGridVisible);
  const maximized = usePerspectiveStore((s) => s.maximized);
  const toggleMaximized = usePerspectiveStore((s) => s.toggleMaximized);
  const issueCameraCommand = usePerspectiveStore((s) => s.issueCameraCommand);
  const showToast = usePerspectiveStore((s) => s.showToast);
  const preview360Active = usePerspectiveStore((s) => s.preview360Active);
  const setPreview360Enabled = usePerspectiveStore((s) => s.setPreview360Enabled);
  const setPreview360Active = usePerspectiveStore((s) => s.setPreview360Active);
  const cloudStatus = useCloudStore((s) => s.status);
  const cloudSignedIn = useCloudStore((s) => s.signedIn);
  const cloudUserName = useCloudStore((s) => s.userDisplayName);
  const requestOpenCloudPanel = useCloudStore((s) => s.requestOpenPanel);
  const cloudTone = cloudStatusTone(cloudStatus);
  const { canUndo, canRedo, undoLabel, redoLabel } = useHistoryFlags();
  const scene = useCadScene();
  const selectedObject = scene.objects.find((obj) => obj.id === scene.selectedId);
  const dimsVisible = scene.layers.dimensions !== false;

  const focusView = (focus: ViewFocus) => {
    setViewFocus(focus);
    if (focus === "perspective") {
      if (!maximized) toggleMaximized();
      return;
    }
    if (maximized) toggleMaximized();
    if (focus === "plan") {
      window.dispatchEvent(new Event("studiocad:plan-zoom-all"));
    }
  };

  const zoomPlan = (kind: "in" | "out" | "fit" | "selection" | "prev") => {
    if (kind === "fit") {
      window.dispatchEvent(new Event("studiocad:plan-zoom-all"));
      issueCameraCommand({ type: "zoom-all" });
      return;
    }
    if (kind === "selection") {
      window.dispatchEvent(new Event("studiocad:plan-zoom-selection"));
      return;
    }
    if (kind === "prev") {
      window.dispatchEvent(new Event("studiocad:plan-zoom-prev"));
      return;
    }
    window.dispatchEvent(
      new Event(
        kind === "in" ? "studiocad:plan-zoom-in" : "studiocad:plan-zoom-out",
      ),
    );
    issueCameraCommand({ type: kind === "in" ? "zoom-in" : "zoom-out" });
  };

  return (
    <div
      className="cad-iconbar cad-winner-nav"
      id="drawing-toolbar"
      role="toolbar"
      aria-label="Navigation toolbar"
    >
      <div className="cad-iconbar-main">
        <Group id="tool-group-back">
          <WfBtn
            t={{ id: "back", title: "Back" }}
            onClick={() => {
              if (maximized) toggleMaximized();
              setViewFocus("plan");
              setMode("select");
            }}
          />
        </Group>
        <Sep />

        <Group id="tool-group-views">
          <WfBtn
            t={{ id: "view-plan", title: "Plan (top-down)" }}
            active={viewFocus === "plan" && !maximized}
            onClick={() => focusView("plan")}
          />
          <WfBtn
            t={{ id: "view-elev-front", title: "Front elevation" }}
            active={viewFocus === "elevation" && !maximized}
            onClick={() => focusView("elevation")}
          />
          <WfBtn
            t={{ id: "view-elev-side", title: "Side elevation" }}
            active={viewFocus === "elevation-side" && !maximized}
            onClick={() => focusView("elevation-side")}
          />
          <WfBtn
            t={{ id: "view-perspective", title: "Perspective" }}
            active={viewFocus === "perspective" || maximized}
            onClick={() => focusView("perspective")}
          />
        </Group>
        <Sep />

        <Group id="tool-group-file">
          <WfBtn
            t={{ id: "save", title: "Save project" }}
            onClick={() => saveProject()}
          />
          <WfBtn
            t={{ id: "print", title: "Print" }}
            onClick={printWorkflowSheets}
          />
        </Group>
        <Sep />

        <Group id="tool-group-360">
          <WfBtn
            t={{ id: "render-360", title: "360° panorama view" }}
            active={preview360Active}
            onClick={() => {
              const next = !preview360Active;
              if (next) {
                setPreview360Enabled(true);
                setPreview360Active(true);
                focusView("perspective");
                showToast("360° panorama on");
              } else {
                setPreview360Active(false);
                showToast("360° panorama off");
              }
            }}
          />
        </Group>
        <Sep />

        <Group id="tool-group-history">
          <WfBtn
            t={{
              id: "undo",
              title: canUndo && undoLabel ? `Undo · ${undoLabel}` : "Undo",
            }}
            disabled={!canUndo}
            onClick={() => undo()}
          />
          <WfBtn
            t={{
              id: "redo",
              title: canRedo && redoLabel ? `Redo · ${redoLabel}` : "Redo",
            }}
            disabled={!canRedo}
            onClick={() => redo()}
          />
        </Group>
        <Sep />

        <Group id="tool-group-clipboard">
          <WfBtn
            t={{ id: "cut", title: "Cut selection" }}
            onClick={() => cutSelected()}
          />
          <WfBtn
            t={{ id: "copy", title: "Copy selection" }}
            onClick={() => copySelected()}
          />
          <WfBtn
            t={{ id: "paste", title: "Paste" }}
            onClick={() => pasteClipboard()}
          />
        </Group>
        <Sep />

        <Group id="tool-group-zoom">
          <WfBtn
            t={{ id: "zoom-in", title: "Zoom in" }}
            onClick={() => zoomPlan("in")}
          />
          <WfBtn
            t={{ id: "zoom-out", title: "Zoom out" }}
            onClick={() => zoomPlan("out")}
          />
          <WfBtn
            t={{ id: "zoom-selection", title: "Zoom to selection" }}
            onClick={() => zoomPlan("selection")}
          />
          <WfBtn
            t={{ id: "zoom-fit", title: "Zoom fit / all" }}
            onClick={() => zoomPlan("fit")}
          />
          <WfBtn
            t={{ id: "zoom-prev", title: "Previous zoom" }}
            onClick={() => zoomPlan("prev")}
          />
        </Group>
        <Sep />

        <Group id="tool-group-annotate">
          <WfBtn
            t={{ id: "doc", title: "Notes / document annotations" }}
            active={scene.layers.annotations !== false}
            onClick={() => toggleAnnotationsLayer()}
          />
          <WfBtn
            t={{ id: "comment", title: "Comment / callout" }}
            notify
            active={mode === "annotate-callout"}
            onClick={() => {
              setViewFocus("plan");
              setMode(
                mode === "annotate-callout" ? "select" : "annotate-callout",
              );
            }}
          />
          <WfBtn
            t={{ id: "text", title: "Text annotation" }}
            active={mode === "annotate-text"}
            onClick={() =>
              setMode(mode === "annotate-text" ? "select" : "annotate-text")
            }
          />
          <WfBtn
            t={{ id: "palette", title: "Materials / colours" }}
            onClick={() => {
              window.dispatchEvent(new Event("studiocad:open-materials"));
              showToast("Materials — use Object properties / Surfaces");
            }}
          />
        </Group>
        <Sep />

        <Group id="tool-group-calc">
          <WfBtn
            t={{
              id: "rotate",
              title:
                viewFocus === "plan"
                  ? "Rotate selected object 90°"
                  : "Focus Plan to rotate",
            }}
            disabled={viewFocus !== "plan" || !selectedObject}
            onClick={() => {
              if (selectedObject) {
                updateObjectProps(selectedObject.id, {
                  rotYDeg: (selectedObject.rotYDeg + 90) % 360,
                });
              }
            }}
          />
          <WfBtn
            t={{ id: "nudge-calc", title: "Calculator nudge (e.g. =600+20)" }}
            onClick={() => {
              const ok = nudgeSelectedByCalculator();
              showToast(ok ? "Nudged selection" : "Select an object first");
            }}
          />
        </Group>
        <Sep />

        <Group id="tool-group-select">
          <WfBtn
            t={{ id: "select", title: "Select" }}
            active={mode === "select"}
            onClick={() => setMode("select")}
          />
          <WfBtn
            t={{ id: "snap-ext", title: "Snap to exterior corner" }}
            onClick={() =>
              showToast("Exterior corner snap — use plan snap points")
            }
          />
          <WfBtn
            t={{ id: "snap-int", title: "Snap to interior corner" }}
            onClick={() =>
              showToast("Interior corner snap — use plan snap points")
            }
          />
          <WfBtn
            t={{ id: "snap-parallel", title: "Parallel / wall-face align" }}
            onClick={() => {
              const { moved, reason } = alignSelectedCabinetsToWallFace();
              showToast(
                moved > 0
                  ? `Aligned ${moved} cabinet${moved === 1 ? "" : "s"}`
                  : reason || "Select cabinets to align",
              );
            }}
          />
          <WfBtn
            t={{
              id: "plan-grid",
              title: gridVisible ? "Hide plan grid" : "Show plan grid",
            }}
            active={gridVisible}
            onClick={() => setGridVisible(!gridVisible)}
          />
          <WfBtn
            t={{
              id: "dims",
              title: dimsVisible ? "Hide dimensions" : "Show dimensions",
            }}
            active={dimsVisible}
            onClick={() => toggleLayerVisible("dimensions")}
          />
          <WfBtn
            t={{ id: "align", title: "Align to wall face" }}
            onClick={() => {
              const { moved, reason } = alignSelectedCabinetsToWallFace();
              showToast(
                moved > 0
                  ? `Aligned ${moved}`
                  : reason || "Select cabinets to align",
              );
            }}
          />
          <WfBtn
            t={{ id: "measure", title: "Measure (two clicks)" }}
            active={mode === "measure"}
            onClick={() => setMode(mode === "measure" ? "select" : "measure")}
          />
        </Group>
      </div>

      <div className="cad-iconbar-right">
        <span className="cad-iconbar-user" title="Signed-in user">
          {cloudSignedIn ? cloudUserName || "Designer" : "Designer"}
        </span>
        <button
          type="button"
          className="cad-tool cad-help-chip"
          id="tool-help"
          title="Help / feature coverage"
          onClick={() => useFeatureFlagsStore.getState().openHelpCoverage()}
        >
          ?
        </button>
        <button
          type="button"
          className={`cad-tool cad-notify cloud-tone-${cloudTone}`}
          id="tool-cloud"
          title={`${cloudStatusLabel(cloudStatus)} — open Cloud`}
          aria-label={cloudStatusLabel(cloudStatus)}
          onClick={() => {
            const denied = denyUnlessFeature("cloud");
            if (denied) {
              showToast(denied);
              return;
            }
            requestOpenCloudPanel();
          }}
        >
          <span
            className={`cad-notify-dot cloud-dot-${cloudTone}`}
            aria-hidden
          />
        </button>
      </div>
    </div>
  );
}
