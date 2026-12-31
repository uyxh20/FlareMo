// @vitest-environment jsdom
import type { PlannerGoalDto } from "@flaremo/contracts";
import { afterEach, describe, expect, it } from "vitest";
import { plannerGoalsStringsFor } from "./goals-strings";
import { plannerTestMount } from "./test-render";
import { MapUnit } from "./year-map";

// Goals page cards (fork change, 2026-12-31): every goal shows each of its
// points as a list item, at every level. Quarter and month goals used to
// hide their points behind a five-position progress bar until their column
// was lit, so their cards looked empty.

const strings = plannerGoalsStringsFor("en");

const goal: PlannerGoalDto = {
  id: "goal-q",
  level: "quarter",
  period_start: "2027-01-01",
  pillar: "work",
  title: "Calls, method, metrics (sample)",
  lines: [
    { text: "Sales calls", struck: true },
    { text: "Impact method" },
    { text: "Metrics" },
    { text: "Fourth point" },
    { text: "Fifth point" },
    { text: "Sixth point" },
  ],
  status: "active",
  note: null,
  result: null,
  sort_order: 0,
  created_at: "2026-12-01T08:00:00.000Z",
  updated_at: "2026-12-01T08:00:00.000Z",
} as PlannerGoalDto;

describe("goal card points", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("shows every point of a quarter goal as a list item, struck ones marked", () => {
    const view = plannerTestMount(
      <MapUnit
        goal={goal}
        mark={null}
        progress
        strings={strings}
        onClick={() => {}}
      />,
    );
    const items = Array.from(view.container.querySelectorAll(".planner-point"));
    expect(items.map((item) => item.textContent)).toEqual([
      "Sales calls",
      "Impact method",
      "Metrics",
      "Fourth point",
      "Fifth point",
      "Sixth point",
    ]);
    expect(items[0]?.hasAttribute("data-struck")).toBe(true);
    expect(items[1]?.hasAttribute("data-struck")).toBe(false);
    // The count of done points is still read out.
    expect(
      view.container.querySelector("button")?.getAttribute("aria-label"),
    ).toContain("1 of 6 points done");
    view.unmount();
  });
});
