import type {
  PlannerGoalDto,
  PlannerUpdateTaskInput,
  TaskPriority,
} from "@flaremo/contracts";
import { useQueryClient } from "@tanstack/react-query";
import {
  CalendarDaysIcon,
  FileTextIcon,
  FlagIcon,
  TargetIcon,
} from "lucide-react";
import { type RefObject, useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { PRIORITY_BADGE } from "@/pages/projects/constants";
import { plannerUpdateTaskRequest } from "@/planner/api";
import { plannerDayLong } from "@/planner/dates";
import { plannerPillarClass } from "@/planner/goal-cards";
import { usePlannerGoalsStrings } from "@/planner/goals-strings";
import { usePlannerStrings } from "@/planner/strings";
import {
  plannerGoalOptionLabel,
  plannerGoalOptions,
} from "@/planner/task-panel-properties";
import { plannerInvalidateAll } from "@/planner/use-planner-actions";
import { createStepSaver } from "./saver";
import { StepCard, type StepRow } from "./step-card";
import { stepDueDays } from "./step-model";
import { useCaptureStrings } from "./strings";
import { useCaptureOpenTask } from "./use-open-task";

// The step card of a task that was just added (fork-owned,
// docs/fork-customizations.md "One writing box and a slim sidebar"): goal, notes,
// due date, priority. The task exists already; every answer is an ordinary
// change through the planner's own API, so its history records each one.

const PRIORITIES = [
  "high",
  "medium",
  "low",
] as const satisfies readonly TaskPriority[];
const NOTES_MAX = 20_000;

export default function CaptureTaskCard({
  task,
  today,
  weekGoals,
  returnFocus,
  onClosed,
}: {
  task: { id: string; title: string };
  today: string;
  /** Undefined while the week is still loading. */
  weekGoals: readonly PlannerGoalDto[] | undefined;
  returnFocus: RefObject<HTMLElement | null>;
  onClosed: () => void;
}) {
  const strings = useCaptureStrings();
  const planner = usePlannerStrings();
  const goalStrings = usePlannerGoalsStrings();
  const openTask = useCaptureOpenTask();
  const queryClient = useQueryClient();
  // The day the card was opened on: midnight must not move an offered date.
  const [day] = useState(today);
  const [saver] = useState(() =>
    createStepSaver<Omit<PlannerUpdateTaskInput, "today">>(async (patch) => {
      await plannerUpdateTaskRequest(
        task.id,
        { today: day, ...patch },
        { keepalive: true },
      );
      plannerInvalidateAll(queryClient);
    }),
  );

  const rows = useMemo<StepRow[]>(() => {
    const { property } = planner.panel;
    const locale = planner.intlLocale;
    return [
      {
        key: "goal",
        kind: "choice",
        icon: <TargetIcon />,
        label: property.goal,
        options: plannerGoalOptions(weekGoals ?? []).map((goal) => ({
          value: goal.id,
          content: (
            <>
              <i
                aria-hidden="true"
                className={cn("planner-dot", plannerPillarClass(goal.pillar))}
              />
              <span className="truncate">
                {plannerGoalOptionLabel(goal, goalStrings)}
              </span>
            </>
          ),
        })),
        empty: weekGoals ? planner.panel.noGoals : undefined,
      },
      {
        key: "notes",
        kind: "text",
        icon: <FileTextIcon />,
        label: strings.notes,
        placeholder: strings.notesPlaceholder,
        maxLength: NOTES_MAX,
        multiline: true,
      },
      {
        key: "due",
        kind: "choice",
        icon: <CalendarDaysIcon />,
        label: property.due,
        options: stepDueDays(day).map((due) => ({
          value: due.day,
          content: strings[due.key],
          hint: plannerDayLong(due.day, locale),
        })),
        dayLabel: (due) => plannerDayLong(due, locale),
      },
      {
        key: "priority",
        kind: "choice",
        icon: <FlagIcon />,
        label: property.priority,
        options: PRIORITIES.map((priority) => ({
          value: priority,
          content: (
            <Badge variant={PRIORITY_BADGE[priority]}>
              <FlagIcon data-icon="inline-start" />
              {planner.priority[priority]}
            </Badge>
          ),
        })),
      },
    ];
  }, [day, goalStrings, planner, strings, weekGoals]);

  const finish = () => {
    toast.success(strings.taskAdded, {
      action: { label: strings.open, onClick: () => openTask(task.id) },
    });
    const settle = async () => {
      if (await saver.flush()) return;
      toast.error(strings.answersNotSaved, {
        action: { label: strings.retry, onClick: () => void settle() },
      });
    };
    void settle();
  };

  return (
    <StepCard
      kind="task"
      returnFocus={returnFocus}
      rows={rows}
      title={task.title}
      onAnswer={(key, value) => {
        if (key === "goal") saver.save({ goal_id: value });
        else if (key === "notes") saver.save({ notes: value ?? "" });
        else if (key === "due") saver.save({ due_at: value });
        else saver.save({ priority: (value ?? "none") as TaskPriority });
      }}
      onClose={finish}
      onClosed={onClosed}
    />
  );
}
