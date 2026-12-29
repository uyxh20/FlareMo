import { healthAddDays, type MoneyCycle } from "@flaremo/contracts";

// Pay-cycle maths (fork-owned add-on, docs/fork-money-tracker.md). A cycle
// starts on the start day of a month (clamped to the month's last day), ends the
// day before the next start and is named after the month it ends in. With the
// 30th: 30 Dec to 29 Jan is "Jan". Pure: days in, days out.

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
export function moneyCycleOfDay(day: string, startDay: number): MoneyCycle {
  const year = Number(day.slice(0, 4));
  const month = Number(day.slice(5, 7));
  if (day >= startIn(year, month, startDay)) {
    return cycleStartingIn(year, month, startDay);
  }
  const previous = shiftMonth(year, month, -1);
  return cycleStartingIn(previous.year, previous.month, startDay);
}

/** The cycle named `month` of `year`. */
export function moneyCycleOfName(
  year: number,
  month: number,
  startDay: number,
): MoneyCycle {
  // A cycle starting on the 1st ends in its own month; any other in the next.
  const startMonth =
    startDay === 1 ? { year, month } : shiftMonth(year, month, -1);
  return cycleStartingIn(startMonth.year, startMonth.month, startDay);
}
