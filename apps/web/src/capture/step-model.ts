import {
  plannerAddDays,
  plannerIsValidDayKey,
  plannerWeekStartOf,
} from "@flaremo/contracts";

// Which row of the step card is open, and which are behind it (fork-owned,
// docs/fork-customizations.md "One writing box and a slim sidebar"). Pure: the
// card (step-card.tsx) draws this and holds the answers.

export type StepState = {
  /** The row being asked. */
  open: number;
  /** Rows already answered or skipped, by index. */
  passed: readonly boolean[];
};

export type StepRowState = "open" | "done" | "todo";

export function stepStart(count: number): StepState {
  return { open: 0, passed: Array.from({ length: count }, () => false) };
}

/** The first row still to be asked after the open one, wrapping round; -1 for none. */
function nextIndex({ open, passed }: StepState): number {
  const after = passed.findIndex((done, index) => index > open && !done);
  if (after !== -1) return after;
  return passed.findIndex((done, index) => index < open && !done);
}

/** Leaves the open row for the next unasked one; null when that was the last. */
export function stepNext(state: StepState): StepState | null {
  const open = nextIndex(state);
  if (open === -1) return null;
  return {
    open,
    passed: state.passed.map((done, index) => done || index === state.open),
  };
}

/** Goes back a row; the first row stays where it is. */
export function stepBack(state: StepState): StepState {
  return state.open === 0 ? state : { ...state, open: state.open - 1 };
}

/** Reopens a row that was passed; any other row stays shut. */
export function stepReopen(state: StepState, index: number): StepState {
  return state.passed[index] ? { ...state, open: index } : state;
}

export function stepRowState(state: StepState, index: number): StepRowState {
  if (index === state.open) return "open";
  return state.passed[index] ? "done" : "todo";
}

/** What the card's button says. */
export function stepButton(
  state: StepState,
  answered: boolean,
): "skip" | "next" | "done" {
  if (nextIndex(state) === -1) return "done";
  return answered ? "next" : "skip";
}

/** The highlighted option after an arrow key; -1 is none highlighted yet. */
export function stepMove(active: number, count: number, by: 1 | -1): number {
  if (count === 0) return -1;
  if (active === -1) return by === 1 ? 0 : count - 1;
  return (active + by + count) % count;
}

export type StepDueKey = "today" | "tomorrow" | "thisWeek";

/**
 * The due dates offered: today, tomorrow and the week's Sunday. Late in the week
 * two of them are the same day; the plainer name wins.
 */
export function stepDueDays(
  today: string,
): Array<{ key: StepDueKey; day: string }> {
  const days: Array<{ key: StepDueKey; day: string }> = [
    { key: "today", day: today },
    { key: "tomorrow", day: plannerAddDays(today, 1) },
    { key: "thisWeek", day: plannerAddDays(plannerWeekStartOf(today), 6) },
  ];
  return days.filter(
    ({ day }, index) => days.findIndex((other) => other.day === day) === index,
  );
}

/**
 * Whether a date field holds a whole day. A year typed by hand passes through
 * 0002 and 0202 on its way, which are days to the browser but not to anyone.
 */
export function stepIsDay(value: string): boolean {
  return plannerIsValidDayKey(value) && Number(value.slice(0, 4)) >= 1900;
}
