import {
  healthAddDays,
  healthDaysBetween,
  healthIsDay,
  type MoneyCycle,
} from "@flaremo/contracts";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { moneySetCycleStartRequest } from "./api";
import { moneyShortDay } from "./model";
import { moneyStrings as s } from "./strings";
import type { MoneyWrite } from "./use-money-write";

// A cycle's dates, and setting them (fork-owned add-on,
// docs/fork-money-tracker.md). A new start moves this cycle's first day; a new
// end moves the next cycle's first day to the day after. The server keeps every
// cycle at least a day long and refuses the rest.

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
      <Button
        className="h-10 self-start px-3.5 text-[15px]"
        data-testid="money-dates"
        type="button"
        variant="outline"
        onClick={() => {
          setStart(cycle.start);
          setEnd(cycle.end);
          setEditing(true);
        }}
      >
        {moneyShortDay(cycle.start)} – {moneyShortDay(cycle.end)}
        <span className="text-muted-foreground">· {s.days(days)}</span>
      </Button>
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
      className="grid grid-cols-2 items-end gap-2 @[30rem]:grid-cols-[1fr_1fr_auto_auto]"
      data-testid="money-dates-form"
      noValidate
      onKeyDown={(event) => {
        if (event.key === "Escape") setEditing(false);
      }}
      onSubmit={submit}
    >
      <label
        className="flex flex-col gap-1 text-sm text-muted-foreground"
        htmlFor="money-dates-start"
      >
        {s.start}
        <Input
          className="h-11 text-foreground"
          id="money-dates-start"
          type="date"
          value={start}
          onChange={(event) => setStart(event.target.value)}
        />
      </label>
      <label
        className="flex flex-col gap-1 text-sm text-muted-foreground"
        htmlFor="money-dates-end"
      >
        {s.end}
        <Input
          className="h-11 text-foreground"
          id="money-dates-end"
          type="date"
          value={end}
          onChange={(event) => setEnd(event.target.value)}
        />
      </label>
      <Button className="h-11 px-5" disabled={!valid} type="submit">
        {s.save}
      </Button>
      <Button
        className="h-11 px-5"
        type="button"
        variant="outline"
        onClick={() => setEditing(false)}
      >
        {s.cancel}
      </Button>
    </form>
  );
}
