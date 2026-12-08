import { useEditStore } from "./editStore.js";
import { usePerspectiveStore } from "./perspectiveStore.js";
import { getRoomBoundary } from "./roomBoundary.js";
import { getCadScene } from "./sceneStore.js";
import { findWorktopLayoutClashes } from "./worktopLayout.js";
import { useWorkflow, workflowIndex, type WorkflowStage } from "./workflow.js";

export function resetWorkflow() {
  const stage = getCadScene().drawingDefaults ? "room" : "setup";
  useWorkflow.setState({ stage, reached: workflowIndex(stage), issue: null });
  useEditStore.getState().setMode("select");
}

export function goToWorkflowStage(stage: WorkflowStage): boolean {
  const current = useWorkflow.getState();
  const scene = getCadScene();
  const step = workflowIndex(stage);
  let issue: string | null = null;
  if (stage !== "setup" && !scene.drawingDefaults) {
    issue = "Confirm the furniture and worktop defaults in Project setup first.";
  } else if (step >= workflowIndex("furnishing")) {
    issue = getRoomBoundary(scene.walls).issue;
  }
  if (!issue && (stage === "worktops" || stage === "panels")) {
    const pair = findWorktopLayoutClashes(scene.objects)[0];
    if (pair) issue = `${pair[0].name} and ${pair[1].name} overlap. Align or move the units in Furnishing, then try again.`;
  }
  if (!issue && stage === "quote" && current.stage !== "furnishing" && current.stage !== "quote") {
    issue = "Return to Furnishing (Ctrl+F3) to open Quotation.";
  }
  if (!issue && step > current.reached + 1) {
    issue = "Complete the preceding workflow stages first.";
  }
  if (issue) {
    useWorkflow.setState({ issue });
    return false;
  }
  if (stage !== current.stage) {
    useEditStore.getState().setMode("select");
    useEditStore.getState().setViewFocus("plan");
    const perspective = usePerspectiveStore.getState();
    if (perspective.maximized) perspective.toggleMaximized();
  }
  useWorkflow.setState({ stage, reached: Math.max(current.reached, step), issue: null });
  return true;
}
