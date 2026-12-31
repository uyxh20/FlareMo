import type { PlannerBoardCard } from "@flaremo/contracts";
import { CheckIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { usePlannerActions } from "@/planner/use-planner-actions";
import { captureTaskWindow } from "./store";
import { useCaptureStrings } from "./strings";
import {
  captureCardPillar,
  captureKeepTicked,
  captureTodayCards,
} from "./today-model";
import { useCaptureBoard } from "./use-board";
import "@/planner/goals.css";

// The open tasks, under the writing box (fork-owned,
// docs/fork-customizations.md "One writing box and a slim sidebar"): everything
// in Doing and To Do. A round tick in the colour of the goal's pillar marks one
// done; its title opens the task window. With nothing open there is nothing
// here.

/**
 * How long a ticked row waits before the task is really moved to Done. Until
 * then the tick can be taken back, and nothing has been sent.
 */
export const CAPTURE_UNDO_MS = 1000;

type Ticked = { card: PlannerBoardCard; index: number };

export function CaptureToday({ visible }: { visible: boolean }) {
  const strings = useCaptureStrings();
  const { today, board } = useCaptureBoard();
  const actions = usePlannerActions({ today });
  const cards = captureTodayCards(board);
  const [ticked, setTicked] = useState<ReadonlyMap<string, Ticked>>(new Map());
  // The ticks still waiting: the card to move and the timer that will move it.
  const waiting = useRef(
    new Map<string, { card: PlannerBoardCard; timer: number }>(),
  );
  const move = useRef(actions.move);
  move.current = actions.move;
  // Leaving the page keeps the ticks: whatever still waits is moved at once.
  useEffect(() => {
    const pending = waiting.current;
    return () => {
      for (const { card, timer } of pending.values()) {
        window.clearTimeout(timer);
        move.current(card, "done");
      }
      pending.clear();
    };
  }, []);

  const rows = captureKeepTicked(cards, ticked);
  if (!visible || rows.length === 0) return null;

  const forget = (id: string) =>
    setTicked((current) => {
      const next = new Map(current);
      next.delete(id);
      return next;
    });
  const undo = (card: PlannerBoardCard) => {
    const entry = waiting.current.get(card.id);
    if (!entry) return;
    window.clearTimeout(entry.timer);
    waiting.current.delete(card.id);
    forget(card.id);
  };
  const tick = (card: PlannerBoardCard, index: number) => {
    if (waiting.current.has(card.id)) {
      undo(card);
      return;
    }
    setTicked((current) => new Map(current).set(card.id, { card, index }));
    const timer = window.setTimeout(() => {
      waiting.current.delete(card.id);
      move.current(card, "done");
      forget(card.id);
    }, CAPTURE_UNDO_MS);
    waiting.current.set(card.id, { card, timer });
  };

  return (
    <section aria-label={strings.today} data-testid="today-list">
      <h2 className="px-1 pt-1 pb-0.5 text-xs font-medium text-muted-foreground">
        {strings.today}
      </h2>
      <ul>
        {rows.map((card, index) => {
          const done = ticked.has(card.id);
          const pillar = captureCardPillar(board, card);
          return (
            <li
              className={cn(
                "flex min-h-9 items-center max-md:min-h-11",
                pillar && `planner-p-${pillar}`,
              )}
              data-testid="today-row"
              data-ticked={done || undefined}
              key={card.id}
            >
              <button
                aria-label={
                  done
                    ? strings.undoDone(card.title)
                    : strings.markDone(card.title)
                }
                aria-pressed={done}
                className="group/tick flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/50 max-md:size-11 max-md:-ms-1"
                data-testid="today-tick"
                type="button"
                onClick={() => tick(card, index)}
              >
                <span
                  className={cn(
                    "flex size-[18px] items-center justify-center rounded-full border-[1.75px] border-(--planner-p,var(--muted-foreground)) group-hover/tick:bg-muted",
                    done && "bg-(--planner-p,var(--muted-foreground))!",
                  )}
                >
                  {done && (
                    <CheckIcon
                      className="size-3 text-background"
                      strokeWidth={3}
                    />
                  )}
                </span>
              </button>
              <button
                className={cn(
                  "min-w-0 flex-1 cursor-pointer truncate rounded-md py-1.5 ps-1 text-start text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                  done && "text-muted-foreground line-through",
                )}
                type="button"
                onClick={() => captureTaskWindow.set(card.id)}
              >
                {card.title}
              </button>
              {done && (
                <button
                  className="shrink-0 cursor-pointer rounded-md px-2 py-1.5 text-[13px] font-medium text-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 max-md:px-3 max-md:py-2.5"
                  data-testid="today-undo"
                  type="button"
                  onClick={() => undo(card)}
                >
                  {strings.undo}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
