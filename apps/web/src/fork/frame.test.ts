import { describe, expect, it } from "vitest";
import { FORK_SIDEBAR_WIDTH, forkBareHeader, forkFrame } from "./frame";

const chrome = 10 + FORK_SIDEBAR_WIDTH + 8;
const at = (viewport: number) =>
  forkFrame({ viewport, chrome, collapsed: false });

describe("forkFrame", () => {
  it("keeps the gap from the sidebar to the text between 40 and 90 px", () => {
    for (const viewport of [800, 1024, 1280, 1440, 1728, 2560]) {
      // The handle (8px) and the column's own padding (10px) are part of it.
      const gap = 8 + at(viewport).gap + 10;
      expect(gap, `${viewport}`).toBeGreaterThanOrEqual(40);
      expect(gap, `${viewport}`).toBeLessThanOrEqual(90);
    }
  });

  it("leaves the Tasks board its four columns from 1200 px up", () => {
    for (const viewport of [1200, 1280, 1440, 1728]) {
      const { gap, offset } = at(viewport);
      expect(
        viewport - offset - chrome - gap,
        `${viewport}`,
      ).toBeGreaterThanOrEqual(924);
    }
  });

  it("never starts off screen", () => {
    expect(at(768)).toEqual({ gap: 22, offset: 0 });
  });

  it("drops the gap with the sidebar", () => {
    expect(forkFrame({ viewport: 1440, chrome, collapsed: true })).toEqual({
      gap: 0,
      offset: 310,
    });
  });
});

describe("forkBareHeader", () => {
  it("gives a page with only a title no header row", () => {
    expect(forkBareHeader({})).toBe(true);
    expect(forkBareHeader({ actions: false })).toBe(true);
    expect(forkBareHeader({ actions: null })).toBe(true);
  });

  it("keeps the row for the Notes switch and for a page's own buttons", () => {
    expect(forkBareHeader({ lead: "switch" })).toBe(false);
    expect(forkBareHeader({ lead: null })).toBe(false);
    expect(forkBareHeader({ actions: "Start over" })).toBe(false);
  });
});
