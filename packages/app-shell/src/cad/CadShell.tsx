import { useEffect, useLayoutEffect, useMemo } from "react";
import { WinnerNavToolbar } from "./WinnerNavToolbar.js";
import { ElevationViewport } from "./ElevationViewport.js";
import { MenuBar } from "./MenuBar.js";
import {
  PerspectiveDialogs,
  PerspectiveToast,
} from "./PerspectiveDialogs.js";
import { PerspectiveViewport } from "./PerspectiveViewport.js";
import { PlanViewport } from "./PlanViewport.js";
import {
  ensureProject,
  newProject,
  probeAutosaveRecovery,
  saveProject,
  saveProjectAs,
  startProjectAutosave,
  touchProjectFromScene,
  useProjectSession,
} from "./projectStore.js";
import { RightSidebar } from "./RightSidebar.js";
import { ArrayAlongWallDialog } from "./ArrayAlongWallDialog.js";
import { FalseWallDialog } from "./FalseWallDialog.js";
import { BulkArticleReplaceDialog } from "./BulkArticleReplaceDialog.js";
import { CncNestDialog } from "./CncNestDialog.js";
import { InstallDimStyleDialog } from "./InstallDimStyleDialog.js";
import { EntitlementDialogs } from "./FeatureFlagsDialog.js";
import {
  GlobalSettingsDialog,
  applyGlobalDefaultsToScene,
} from "./GlobalSettingsDialog.js";
import { denyUnlessFeature } from "./featureFlagsStore.js";
import { useGlobalSettingsStore } from "./globalSettingsStore.js";
import { ShellModuleHost } from "./ShellModuleHost.js";
import { useShellModulesStore } from "./shellModulesStore.js";
import { HistoryToast } from "./HistoryToast.js";
import { SelectionStatusHud } from "./SelectionStatusHud.js";
import { TitleBar } from "./TitleBar.js";
import { printWorkflowSheets, WorkflowBar, WorkflowQuotation, WorkflowSetup } from "./WorkflowPanels.js";
import { useWorkflow, workflowIndex, type WorkflowStage } from "./workflow.js";
import { goToWorkflowStage, resetWorkflow } from "./workflowNavigation.js";
import { getRoomBoundary } from "./roomBoundary.js";
import { EDIT_MODE_LABELS, isWhiteboardMode, useEditStore } from "./editStore.js";
import { usePerspectiveStore } from "./perspectiveStore.js";
import { computeSceneQuote } from "./quoteModel.js";
import {
  copySelected,
  cutSelected,
  deleteSelected,
  duplicateSelected,
  mirrorSelected,
  pasteClipboard,
  redo,
  selectAllObjects,
  undo,
  useCadScene,
} from "./sceneStore.js";
import "./cad-shell.css";
import "./workflow.css";

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    el.isContentEditable
  );
}

/**
 * Winner Flex–like multi-viewport CAD shell (StudioCAD branding).
 */
export function CadShell() {
  const scene = useCadScene();
  const { status: projectStatus } = useProjectSession();
  const maximized = usePerspectiveStore((s) => s.maximized);
  const presentationMode = usePerspectiveStore((s) => s.presentationMode);
  const editMode = useEditStore((s) => s.mode);
  const stage = useWorkflow((state) => state.stage);
  const cloneMode = useMemo(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("clone") === "perspective",
    [],
  );
  const presentationQuery = useMemo(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("presentation") === "1",
    [],
  );
  const inDrawing = stage !== "setup" && stage !== "quote";
  const quoteTotals = useMemo(
    () => computeSceneQuote(scene.objects),
    [scene.objects],
  );
  const quoteLabel = useMemo(() => {
    try {
      return new Intl.NumberFormat(undefined, {
        style: "currency",
        currency: quoteTotals.currencyCode || "USD",
        maximumFractionDigits: 2,
      }).format(quoteTotals.grandTotal);
    } catch {
      return `${quoteTotals.grandTotal.toFixed(2)} ${quoteTotals.currencyCode || ""}`.trim();
    }
  }, [quoteTotals.currencyCode, quoteTotals.grandTotal]);

  useLayoutEffect(() => {
    resetWorkflow();
  }, [projectStatus.projectId, projectStatus.activeAlternativeId, scene.activeSpaceId]);

  useEffect(() => {
    if (workflowIndex(stage) < workflowIndex("room")) return;
    if (!scene.drawingDefaults) {
      resetWorkflow();
    } else if (workflowIndex(stage) > workflowIndex("room") && getRoomBoundary(scene.walls).issue) {
      goToWorkflowStage("room");
    }
  }, [scene.drawingDefaults, scene.walls, stage]);

  useEffect(() => {
    useWorkflow.setState({ issue: null });
  }, [scene.walls, scene.objects]);

  useEffect(() => {
    const openQuote = () => goToWorkflowStage("quote");
    window.addEventListener("studiocad:open-quote", openQuote);
    return () => window.removeEventListener("studiocad:open-quote", openQuote);
  }, []);

  /* Probe autosave/backup recovery banner, then ensure @studiocad/project session. */
  useEffect(() => {
    let cancelled = false;
    let stopAutosave: (() => void) | undefined;
    void (async () => {
      const offered = await probeAutosaveRecovery();
      if (cancelled) return;
      ensureProject(scene.projectName);
      /* Keep layer prefs when a recovery snapshot may still be restored. */
      applyGlobalDefaultsToScene({ applyLayers: !offered });
      stopAutosave = startProjectAutosave();
    })();
    return () => {
      cancelled = true;
      stopAutosave?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once on mount
  }, []);

  /* Keep plan snap in sync when Global settings change outside the dialog mount path. */
  const snapEnabled = useGlobalSettingsStore((s) => s.snapEnabled);
  const snapMm = useGlobalSettingsStore((s) => s.snapMm);
  useEffect(() => {
    applyGlobalDefaultsToScene({ applyLayers: false });
  }, [snapEnabled, snapMm]);

  /* Second-screen / clone presentation entry (?presentation=1). */
  useEffect(() => {
    if (!presentationQuery && !cloneMode) return;
    if (presentationQuery) {
      usePerspectiveStore.getState().setPresentationMode(true);
      const persp = usePerspectiveStore.getState();
      const id = persp.activeViewpointId ?? persp.viewpoints[0]?.id;
      if (id) persp.goToViewpoint(id);
    }
  }, [presentationQuery, cloneMode]);

  /* Mark project dirty when structural CAD content changes (not cursor). */
  useEffect(() => {
    if (!projectStatus.hasProject) return;
    touchProjectFromScene();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional structural deps
  }, [
    scene.projectName,
    scene.roomName,
    scene.drawingDefaults,
    scene.walls,
    scene.objects,
    scene.annotations,
    scene.installSymbols,
    scene.pipeRuns,
    scene.installReferencePoints,
    scene.installDimAnnotations,
    scene.cameraPath,
    scene.sectionPlanes,
    scene.activeSectionId,
    scene.positionNumbers,
    scene.spaceOrder,
    scene.activeSpaceId,
    scene.spaces,
    projectStatus.hasProject,
  ]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;

      const ctrl = e.ctrlKey || e.metaKey;
      const shift = e.shiftKey;
      const key = e.key.toLowerCase();

      const persp = usePerspectiveStore.getState();
      const editMode = useEditStore.getState().mode;
      const activeStage = useWorkflow.getState().stage;
      const editingDrawing = activeStage !== "setup" && activeStage !== "quote";
      const showingPerspective = cloneMode || persp.presentationMode;

      let requestedStage: WorkflowStage | undefined;
      if (!showingPerspective) {
        if (!ctrl && !shift && key === "f7") requestedStage = "setup";
        else if (ctrl && !shift && key === "f2") requestedStage = "room";
        else if (ctrl && !shift && key === "f3") requestedStage = "furnishing";
        else if ((ctrl && !shift && key === "f4") || (!ctrl && shift && key === "f9")) requestedStage = "worktops";
        else if (ctrl && !shift && key === "f9") requestedStage = "panels";
        else if ((!ctrl && !shift && key === "f8") || (ctrl && !shift && key === "f5")) requestedStage = "quote";
      }
      if (requestedStage) {
        e.preventDefault();
        goToWorkflowStage(requestedStage);
        return;
      }
      if (!showingPerspective && activeStage === "setup" && !ctrl && shift && key === "f8") {
        e.preventDefault();
        useShellModulesStore.getState().open("offer");
        return;
      }

      if (ctrl && shift && key === "s") {
        e.preventDefault();
        saveProjectAs();
        return;
      }
      if (ctrl && !shift && key === "s") {
        e.preventDefault();
        saveProject();
        return;
      }
      if (ctrl && !shift && key === "n") {
        e.preventDefault();
        newProject();
        return;
      }
      if (ctrl && !shift && key === "o") {
        e.preventDefault();
        const input = document.getElementById(
          "menu-design-open-file",
        ) as HTMLInputElement | null;
        input?.click();
        return;
      }

      /* —— Edit shortcuts —— */
      if (editingDrawing && ctrl && !shift && key === "z") {
        e.preventDefault();
        undo();
        return;
      }
      if (editingDrawing && ctrl && shift && key === "z") {
        e.preventDefault();
        redo();
        return;
      }
      if (editingDrawing && ctrl && key === "y") {
        e.preventDefault();
        redo();
        return;
      }
      if (editingDrawing && ctrl && key === "x") {
        e.preventDefault();
        cutSelected();
        return;
      }
      if (editingDrawing && ctrl && key === "c") {
        e.preventDefault();
        copySelected();
        return;
      }
      if (editingDrawing && ctrl && key === "v") {
        e.preventDefault();
        pasteClipboard();
        return;
      }
      if (ctrl && key === "a") {
        if (!editingDrawing) return;
        e.preventDefault();
        selectAllObjects();
        return;
      }
      if (editingDrawing && ctrl && key === "d") {
        e.preventDefault();
        duplicateSelected();
        return;
      }
      if (editingDrawing && ctrl && shift && key === "m") {
        e.preventDefault();
        if (!mirrorSelected("x")) {
          persp.showToast("Select objects to mirror");
        }
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        if (editingDrawing && (editMode === "select" || editMode === "move")) {
          e.preventDefault();
          deleteSelected();
        }
        return;
      }

      /* —— Perspective shortcuts —— */
      if (ctrl && shift && key === "l") {
        e.preventDefault();
        persp.openDialog("sun");
        return;
      }
      if (ctrl && !shift && key === "l") {
        e.preventDefault();
        persp.openDialog("define-profile");
        return;
      }
      if (ctrl && shift && key === "r") {
        e.preventDefault();
        {
          const denied = denyUnlessFeature("photoreal");
          if (denied) persp.showToast(denied);
          else persp.openDialog("render-settings");
        }
        return;
      }
      if (ctrl && !shift && key === "r") {
        e.preventDefault();
        {
          const denied = denyUnlessFeature("photoreal");
          if (denied) persp.showToast(denied);
          else persp.startRenderJob();
        }
        return;
      }
      if (ctrl && !shift && key === "t") {
        e.preventDefault();
        {
          const denied = denyUnlessFeature("photoreal");
          if (denied) persp.showToast(denied);
          else persp.openDialog("tonemapper");
        }
        return;
      }
      if (ctrl && !shift && key === "m") {
        e.preventDefault();
        {
          const denied = denyUnlessFeature("vr");
          if (denied) persp.showToast(denied);
          else persp.toggleVrMode();
        }
        return;
      }
      if (ctrl && shift && key === "e") {
        e.preventDefault();
        {
          const denied = denyUnlessFeature("preview360");
          if (denied) persp.showToast(denied);
          else persp.togglePreview360Active();
        }
        return;
      }
      if (ctrl && !shift && key === "f") {
        e.preventDefault();
        persp.requestFullscreen();
        return;
      }
      if (ctrl && shift && key === "f") {
        e.preventDefault();
        persp.toggleMaximized();
        return;
      }
      if (ctrl && shift && key === "o") {
        e.preventDefault();
        const url = new URL(window.location.href);
        url.searchParams.set("clone", "perspective");
        window.open(
          url.toString(),
          "studiocad-perspective-clone",
          "width=960,height=720",
        );
        persp.showToast("Opened Perspective clone window");
        return;
      }
      if (ctrl && shift && key === "p") {
        e.preventDefault();
        persp.togglePresentationMode();
        const on = usePerspectiveStore.getState().presentationMode;
        persp.showToast(on ? "Presentation mode on" : "Presentation mode off");
        if (on) {
          const id =
            usePerspectiveStore.getState().activeViewpointId ??
            usePerspectiveStore.getState().viewpoints[0]?.id;
          if (id) usePerspectiveStore.getState().goToViewpoint(id);
        }
        return;
      }
      if (ctrl && !shift && key === "p") {
        e.preventDefault();
        if (showingPerspective) persp.issueCameraCommand({ type: "print" });
        else if (goToWorkflowStage("delivery")) printWorkflowSheets();
        return;
      }
      if (
        !ctrl &&
        !persp.presentationMode &&
        (e.key === "ArrowRight" || e.key === "ArrowLeft") &&
        e.altKey
      ) {
        e.preventDefault();
        persp.cycleViewpoint(e.key === "ArrowRight" ? "next" : "prev");
        return;
      }
      if (e.key === "F5") {
        e.preventDefault();
        persp.bumpRemount();
        return;
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cloneMode]);

  if (cloneMode || presentationMode) {
    return (
      <div
        className={`cad-shell cad-shell-clone${presentationMode ? " cad-shell-presentation" : ""}`}
        id="cad-shell"
      >
        <div className="cad-workspace cad-workspace-clone">
          <PerspectiveViewport />
        </div>
        {!presentationMode ? <PerspectiveDialogs /> : null}
        <PerspectiveToast />
        <HistoryToast />
      </div>
    );
  }

  const wallDist =
    scene.cursor.wallId != null ? scene.cursor.distanceMm : null;
  const nextObj = scene.objects.find((o) => o.id === scene.cursor.nextObjectId);
  const nextObjDist = nextObj
    ? Math.hypot(
        nextObj.x - scene.cursor.worldX,
        nextObj.y - scene.cursor.worldY,
      )
    : null;

  return (
    <div
      className="cad-shell cad-workflow-shell wf-winner-shell"
      id="cad-shell"
      data-workflow-stage={stage}
      tabIndex={0}
    >
      <TitleBar />
      <MenuBar />
      <WorkflowBar />
      <div className="workflow-workspace" data-drawing={inDrawing}>
        {inDrawing ? <WinnerNavToolbar /> : null}
        {stage === "setup" ? (
          <WorkflowSetup key={`${projectStatus.projectId}:${projectStatus.activeAlternativeId}`} />
        ) : stage === "quote" ? (
          <WorkflowQuotation />
        ) : (
          <div
            className={`cad-workspace${maximized ? " perspective-maximized" : ""}`}
          >
            {!maximized ? (
              <div className="cad-main-column">
                <PlanViewport />
              </div>
            ) : null}
            <div
              className={`cad-side-viewports${maximized ? " maximized" : ""}`}
            >
              <PerspectiveViewport />
              {!maximized ? <ElevationViewport /> : null}
            </div>
            {!maximized ? <RightSidebar key={stage} /> : null}
          </div>
        )}
        {inDrawing ? (
          <div className="cad-status-bar" id="cad-project-status">
            <span className="cad-status-bar-left">
              <span id="cad-status-cursor-dist">
                Cursor distance to: Wall
                {wallDist != null
                  ? `(${wallDist.toFixed(1)})`
                  : "(—)"}
                , next object
                {nextObjDist != null
                  ? `(${nextObjDist.toFixed(1)})`
                  : "(—)"}
              </span>
              <span className="cad-status-sep" aria-hidden>
                |
              </span>
              <SelectionStatusHud />
              <span className="cad-status-sep" aria-hidden>
                |
              </span>
              <span id="cad-status-edit-mode">
                Mode:{" "}
                {isWhiteboardMode(editMode)
                  ? `${EDIT_MODE_LABELS[editMode]} (local whiteboard)`
                  : EDIT_MODE_LABELS[editMode] ?? editMode}
              </span>
            </span>
            <span className="cad-status-bar-quote" id="cad-status-quote-total">
              Quotation total: {quoteLabel}
            </span>
          </div>
        ) : null}
      </div>
      <PerspectiveDialogs />
      <PerspectiveToast />
      <HistoryToast />
      <EntitlementDialogs />
      <GlobalSettingsDialog />
      <CncNestDialog />
      <BulkArticleReplaceDialog />
      <ArrayAlongWallDialog />
      <FalseWallDialog />
      <InstallDimStyleDialog />
      <ShellModuleHost />
    </div>
  );
}

export default CadShell;
