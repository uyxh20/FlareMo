import { useNavigate, useRouter } from "@tanstack/react-router";
import { useCallback } from "react";
import { plannerTaskParamFromId } from "@/planner/panel-model";
import { captureTaskWindow } from "./store";

/**
 * Opens a task's normal window (fork-owned): over the Notes page while it is
 * showing, on the Tasks page when the owner has moved on since (a toast's "Open").
 */
export function useCaptureOpenTask(): (taskId: string) => void {
  const navigate = useNavigate();
  const router = useRouter();
  return useCallback(
    (taskId) => {
      if (router.state.location.pathname === "/") {
        captureTaskWindow.set(taskId);
        return;
      }
      void navigate({
        to: "/cockpit",
        search: { task: plannerTaskParamFromId(taskId) },
      });
    },
    [navigate, router],
  );
}
