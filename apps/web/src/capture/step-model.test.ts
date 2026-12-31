import { describe, expect, it } from "vitest";
import {
  type StepState,
  stepBack,
  stepButton,
  stepDueDays,
  stepIsDay,
  stepMove,
  stepNext,
  stepReopen,
  stepRowState,
  stepStart,
} from "./step-model";

const states = (state: StepState) =>
  state.passed.map((_, index) => stepRowState(state, index)).join(" ");
const next = (state: StepState) => {
  const after = stepNext(state);
  if (!after) throw new Error("the card ended");
  return after;
};

describe("the step card's rows", () => {
  it("asks one row at a time, then ends", () => {
    let state = stepStart(3);
    expect(states(state)).toBe("open todo todo");
    state = next(state);
    expect(states(state)).toBe("done open todo");
    state = next(state);
    expect(states(state)).toBe("done done open");
    expect(stepNext(state)).toBeNull();
  });

  it("goes back a row and stays on the first", () => {
    const state = stepBack(next(stepStart(3)));
    expect(states(state)).toBe("open todo todo");
    expect(stepBack(state)).toEqual(state);
  });

  it("reopens a passed row and returns to the one that was being asked", () => {
    const asked = next(next(stepStart(4)));
    const reopened = stepReopen(asked, 0);
    expect(states(reopened)).toBe("open done todo todo");
    expect(states(next(reopened))).toBe("done done open todo");
  });

  it("keeps a row not reached yet shut", () => {
    const state = stepStart(3);
    expect(stepReopen(state, 2)).toBe(state);
  });

  it("names its button after what pressing it does", () => {
    const first = stepStart(2);
    expect(stepButton(first, false)).toBe("skip");
    expect(stepButton(first, true)).toBe("next");
    expect(stepButton(next(first), false)).toBe("done");
    // Everything else is behind: a reopened row ends the card too.
    const reopened = stepReopen({ open: 1, passed: [true, true] }, 0);
    expect(stepButton(reopened, true)).toBe("done");
  });
});

describe("stepMove", () => {
  it("starts with nothing highlighted and goes round", () => {
    expect(stepMove(-1, 3, 1)).toBe(0);
    expect(stepMove(-1, 3, -1)).toBe(2);
    expect(stepMove(2, 3, 1)).toBe(0);
    expect(stepMove(0, 3, -1)).toBe(2);
    expect(stepMove(-1, 0, 1)).toBe(-1);
  });
});

describe("the due dates offered", () => {
  it("are today, tomorrow and the week's Sunday", () => {
    // A Wednesday.
    expect(stepDueDays("2026-12-30")).toEqual([
      { key: "today", day: "2026-12-30" },
      { key: "tomorrow", day: "2026-12-31" },
      { key: "thisWeek", day: "2027-01-03" },
    ]);
  });

  it("never offer the same day twice", () => {
    expect(stepDueDays("2027-01-02").map((due) => due.key)).toEqual([
      "today",
      "tomorrow",
    ]);
    expect(stepDueDays("2027-01-03").map((due) => due.day)).toEqual([
      "2027-01-03",
      "2027-01-04",
    ]);
  });

  it("take a typed day only once its year is whole", () => {
    expect(stepIsDay("2027-02-10")).toBe(true);
    expect(stepIsDay("0202-02-10")).toBe(false);
    expect(stepIsDay("2027-02-30")).toBe(false);
    expect(stepIsDay("")).toBe(false);
  });
});
