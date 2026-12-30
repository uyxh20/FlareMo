import { healthAddDays, type MoneyCycle } from "@flaremo/contracts";

// Pay-cycle maths (fork-owned add-on, docs/fork-money-tracker.md). A cycle
// starts on the start day of a month (clamped to the month's last day), ends the
// day before the next start and is named after the month it ends in. With the
// 30th: 30 Dec to 29 Jan is "Jan". A cycle's first day can also be set by hand
// (`starts`, keyed by the cycle's name `YYYY-MM`); the cycle before then ends
// the day before. Pure: days in, days out.

/** First days set by hand, by cycle name (`YYYY-MM`). */
export type MoneyCycleStarts = ReadonlyMap<string, string>;

/** A cycle's name, `YYYY-MM`: the month it ends in. */
export function moneyCycleName(year: number, month: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function dayKey(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Month `month + by`, with the year carried. */
function shiftMonth(year: number, month: number, by: number) {
  const index = year * 12 + (month - 1) + by;
  return {
    year: Math.floor(index / 12),
    month: (((index % 12) + 12) % 12) + 1,
  };
}

/** The day the cycle that starts in this calendar month begins. */
function startIn(year: number, month: number, startDay: number): string {
  return dayKey(year, month, Math.min(startDay, daysInMonth(year, month)));
}

function cycleStartingIn(
  year: number,
  month: number,
  startDay: number,
): MoneyCycle {
  const start = startIn(year, month, startDay);
  const next = shiftMonth(year, month, 1);
  const end = healthAddDays(startIn(next.year, next.month, startDay), -1);
  return {
    start,
    end,
    year: Number(end.slice(0, 4)),
    month: Number(end.slice(5, 7)),
  };
}

/** The cycle `day` falls in. */
function defaultCycleOfDay(day: string, startDay: number): MoneyCycle {
  const year = Number(day.slice(0, 4));
  const month = Number(day.slice(5, 7));
  if (day >= startIn(year, month, startDay)) {
    return cycleStartingIn(year, month, startDay);
  }
  const previous = shiftMonth(year, month, -1);
  return cycleStartingIn(previous.year, previous.month, startDay);
}

/** Where the start day alone puts the cycle named `month` of `year`. */
export function moneyDefaultCycleOfName(
  year: number,
  month: number,
  startDay: number,
): MoneyCycle {
  // A cycle starting on the 1st ends in its own month; any other in the next.
  const startMonth =
    startDay === 1 ? { year, month } : shiftMonth(year, month, -1);
  return cycleStartingIn(startMonth.year, startMonth.month, startDay);
}

function startOf(
  year: number,
  month: number,
  startDay: number,
  starts: MoneyCycleStarts | undefined,
): string {
  return (
    starts?.get(moneyCycleName(year, month)) ??
    moneyDefaultCycleOfName(year, month, startDay).start
  );
}

/** The cycle named `month` of `year`. */
export function moneyCycleOfName(
  year: number,
  month: number,
  startDay: number,
  starts?: MoneyCycleStarts,
): MoneyCycle {
  if (!starts?.size) return moneyDefaultCycleOfName(year, month, startDay);
  const next = shiftMonth(year, month, 1);
  return {
    start: startOf(year, month, startDay, starts),
    end: healthAddDays(startOf(next.year, next.month, startDay, starts), -1),
    year,
    month,
  };
}

/** The cycle named `by` months after `cycle`. */
export function moneyCycleAfter(
  cycle: MoneyCycle,
  by: number,
  startDay: number,
  starts?: MoneyCycleStarts,
): MoneyCycle {
  const named = shiftMonth(cycle.year, cycle.month, by);
  return moneyCycleOfName(named.year, named.month, startDay, starts);
}

/**
 * The cycle `day` falls in. A first day set by hand stays within
 * MONEY_CYCLE_SHIFT_MAX_DAYS of the default one, so the day is in the default
 * cycle or one of its neighbours.
 */
export function moneyCycleOfDay(
  day: string,
  startDay: number,
  starts?: MoneyCycleStarts,
): MoneyCycle {
  const base = defaultCycleOfDay(day, startDay);
  if (!starts?.size) return base;
  for (const by of [0, -1, 1]) {
    const cycle = moneyCycleAfter(base, by, startDay, starts);
    if (cycle.start <= day && day <= cycle.end) return cycle;
  }
  return moneyCycleOfName(base.year, base.month, startDay, starts);
}
