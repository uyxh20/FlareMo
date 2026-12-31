import { describe, expect, it } from "vitest";
import {
  captureAmount,
  captureAmountLabel,
  captureCategories,
  captureCategoryPatch,
} from "./spend-model";

describe("spend mode", () => {
  it("reads amounts the way the Money page does", () => {
    expect(captureAmount("45")).toBe(4_500);
    expect(captureAmount("1.250,50 kr")).toBe(125_050);
    expect(captureAmount("1,250")).toBe(125_000);
  });

  it("logs nothing for nothing", () => {
    for (const typed of ["", "0", "abc", "-20", "12 coffee"]) {
      expect(captureAmount(typed), typed).toBeNull();
    }
  });

  it("writes amounts like the Money page", () => {
    expect(captureAmountLabel(125_000)).toBe("1,250 kr");
  });

  it("files a spend under its category and income under none", () => {
    expect(captureCategories).toEqual([
      "splurge",
      "groceries",
      "transport",
      "other",
      "income",
    ]);
    expect(captureCategoryPatch("groceries")).toEqual({
      kind: "spend",
      category: "groceries",
    });
    expect(captureCategoryPatch("income")).toEqual({
      kind: "income",
      category: null,
    });
    expect(captureCategoryPatch(null)).toEqual({
      kind: "spend",
      category: "other",
    });
  });
});
