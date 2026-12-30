import {
  healthAddDays,
  healthDaysBetween,
  healthIsDay,
  type MoneyCycle,
} from "@flaremo/contracts";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { moneySetCycleStartRequest } from "./api";
import { moneyShortDay } from "./model";
import { moneyStrings as s } from "./strings";
import type { MoneyWrite } from "./use-money-write";

// A cycle's dates, and setting them (fork-owned add-on,
// docs/fork-money-tracker.md). A new start moves this cycle's first day; a new
// end moves the next cycle's first day to the day after. The server keeps every
// cycle at least a day long and refuses the rest.

// A date with no box, only a line under it.
const DATE_FIELD =
  "h-11 w-full min-w-0 rounded-none border-0 border-b-2 border-input bg-transparent p-0 text-base text-foreground outline-none focus:border-foreground";

const nextName = (cycle: MoneyCycle) =>
  cycle.month === 12
    ? { year: cycle.year + 1, month: 1 }
    : { year: cycle.year, month: cycle.month + 1 };

export function MoneyCycleDates({
  cycle,
  write,
  onMoved,
}: {
  cycle: MoneyCycle;
  write: MoneyWrite;
  /** A day of this cycle after the move, so the page stays on it. */
  onMoved: (day: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [start, setStart] = useState(cycle.start);
  const [end, setEnd] = useState(cycle.end);
  const days = healthDaysBetween(cycle.start, cycle.end) + 1;

  if (!editing) {
    return (
      <button
        className="min-h-11 self-start rounded text-left text-[15px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring"
        data-testid="money-dates"
        type="button"
        onClick={() => {
          setStart(cycle.start);
          setEnd(cycle.end);
          setEditing(true);
        }}
      >
        <span className="underline decoration-muted-foreground/60 decoration-1 underline-offset-4">
          {moneyShortDay(cycle.start)} – {moneyShortDay(cycle.end)}
        </span>
        <span className="text-muted-foreground"> · {s.days(days)}</span>
      </button>
    );
  }

  const valid = healthIsDay(start) && healthIsDay(end) && start <= end;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    // The end first: it moves the next cycle, which a new start never needs.
    if (end !== cycle.end) {
      const next = nextName(cycle);
      const moved = await write(() =>
        moneySetCycleStartRequest(next.year, next.month, healthAddDays(end, 1)),
      );
      if (!moved) return;
    }
    if (start !== cycle.start) {
      const moved = await write(() =>
        moneySetCycleStartRequest(cycle.year, cycle.month, start),
      );
      if (!moved) return;
    }
    onMoved(start);
    setEditing(false);
  };

  return (
    <form
      className="grid min-w-0 grid-cols-2 items-end gap-3 @[30rem]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto]"
      data-testid="money-dates-form"
      noValidate
      onKeyDown={(event) => {
        if (event.key === "Escape") setEditing(false);
      }}
      onSubmit={submit}
    >
      <label
        className="flex min-w-0 flex-col gap-1 text-sm text-muted-foreground"
        htmlFor="money-dates-start"
      >
        {s.start}
        <input
          className={DATE_FIELD}
          id="money-dates-start"
          type="date"
          value={start}
          onChange={(event) => setStart(event.target.value)}
        />
      </label>
      <label
        className="flex min-w-0 flex-col gap-1 text-sm text-muted-foreground"
        htmlFor="money-dates-end"
      >
        {s.end}
        <input
          className={DATE_FIELD}
          id="money-dates-end"
          type="date"
          value={end}
          onChange={(event) => setEnd(event.target.value)}
        />
      </label>
      <Button className="h-11 px-5" disabled={!valid} type="submit">
        {s.save}
      </Button>
      <button
        className="h-11 rounded px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        type="button"
        onClick={() => setEditing(false)}
      >
        {s.cancel}
      </button>
    </form>
  );
}
