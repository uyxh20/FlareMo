import { PlannerTaskPanel } from "@/planner/task-panel";
import { usePlannerActions } from "@/planner/use-planner-actions";
import { captureTaskWindow } from "./store";
import { useCaptureBoard } from "./use-board";

/**
 * The Tasks page's task window, over the Notes page (fork-owned): the Today
 * list's titles and the "Open" of a toast lead here.
 */
export default function CaptureTaskWindow() {
  const { today, board } = useCaptureBoard();
  const actions = usePlannerActions({ today });
  const taskId = captureTaskWindow.use();
  return (
    <PlannerTaskPanel
      actions={actions}
      open={taskId !== null}
      taskId={taskId}
      today={today}
      weekGoals={board?.week?.goals ?? []}
      onOpenChange={(open) => {
        if (!open) captureTaskWindow.set(null);
      }}
    />
  );
}
