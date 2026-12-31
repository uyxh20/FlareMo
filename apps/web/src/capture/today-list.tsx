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

// The tasks due today, under the writing box (fork-owned,
// docs/fork-customizations.md "One writing box and a slim sidebar"). A round
// tick in the colour of the goal's pillar marks one done; its title opens the
// task window. With nothing due there is nothing here.

/** How long a ticked row stays, so the tick is seen before the row goes. */
const TICKED_MS = 700;

export function CaptureToday({ visible }: { visible: boolean }) {
  const strings = useCaptureStrings();
  const { today, board } = useCaptureBoard();
  const actions = usePlannerActions({ today });
  const cards = captureTodayCards(board, today);
  const [ticked, setTicked] = useState<
    ReadonlyMap<string, { card: PlannerBoardCard; index: number }>
  >(new Map());
  const timers = useRef(new Set<number>());
  useEffect(() => {
    const running = timers.current;
    return () => {
      for (const timer of running) window.clearTimeout(timer);
    };
  }, []);

  const rows = captureKeepTicked(cards, ticked);
  if (!visible || rows.length === 0) return null;

  const tick = (card: PlannerBoardCard, index: number) => {
    if (ticked.has(card.id)) return;
    setTicked((current) => new Map(current).set(card.id, { card, index }));
    actions.move(card, "done");
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      setTicked((current) => {
        const next = new Map(current);
        next.delete(card.id);
        return next;
      });
    }, TICKED_MS);
    timers.current.add(timer);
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
              key={card.id}
            >
              <button
                aria-label={strings.markDone(card.title)}
                className="group/tick flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/50 max-md:size-11 max-md:-ms-1"
                data-testid="today-tick"
                disabled={done}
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
            </li>
          );
        })}
      </ul>
    </section>
  );
}
