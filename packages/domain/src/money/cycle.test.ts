import { healthAddDays } from "@flaremo/contracts";
import { describe, expect, it } from "vitest";
import { moneyCycleOfDay, moneyCycleOfName } from "./cycle";

describe("pay cycles", () => {
  it("names a cycle after the month it ends in", () => {
    const jan = {
      start: "2026-12-30",
      end: "2027-01-29",
      year: 2027,
      month: 1,
    };
    expect(moneyCycleOfDay("2026-12-30", 30)).toEqual(jan);
    expect(moneyCycleOfDay("2027-01-29", 30)).toEqual(jan);
    expect(moneyCycleOfName(2027, 1, 30)).toEqual(jan);
    expect(moneyCycleOfDay("2026-12-29", 30).month).toBe(12);
    expect(moneyCycleOfDay("2027-01-30", 30).month).toBe(2);
  });

  it("clamps the start day to short months", () => {
    expect(moneyCycleOfName(2027, 2, 30)).toMatchObject({
      start: "2027-01-30",
      end: "2027-02-27",
    });
    expect(moneyCycleOfName(2027, 3, 30)).toMatchObject({
      start: "2027-02-28",
      end: "2027-03-29",
    });
    expect(moneyCycleOfDay("2027-02-28", 30).month).toBe(3);
    // A leap year.
    expect(moneyCycleOfName(2028, 3, 30).start).toBe("2028-02-29");
    expect(moneyCycleOfDay("2028-02-28", 30).month).toBe(2);
    expect(moneyCycleOfName(2027, 5, 31)).toMatchObject({
      start: "2027-04-30",
      end: "2027-05-30",
    });
  });

  it("is the calendar month when it starts on the 1st", () => {
    expect(moneyCycleOfName(2027, 2, 1)).toEqual({
      start: "2027-02-01",
      end: "2027-02-28",
      year: 2027,
      month: 2,
    });
  });

  it("covers every day once, whatever the start day", () => {
    for (const startDay of [1, 15, 28, 29, 30, 31]) {
      let cycle = moneyCycleOfDay("2027-01-01", startDay);
      for (let count = 0; count < 30; count += 1) {
        const next = moneyCycleOfDay(healthAddDays(cycle.end, 1), startDay);
        expect(next.start).toBe(healthAddDays(cycle.end, 1));
        expect(next.year * 12 + next.month).toBe(
          cycle.year * 12 + cycle.month + 1,
        );
        expect(moneyCycleOfName(next.year, next.month, startDay)).toEqual(next);
        cycle = next;
      }
    }
  });
});
