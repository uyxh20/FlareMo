import { describe, expect, it } from "vitest";
import {
  moneyCycleDays,
  moneyCycleLabel,
  moneyDayLabel,
  moneyFirstColumn,
  moneyFormat,
  moneyInputValue,
  moneyParseAmount,
  moneyShort,
  moneySigned,
} from "./model";

describe("money amounts", () => {
  it.each([
    ["1250", 125_000],
    ["1.250,50", 125_050],
    ["1,250.50", 125_050],
    ["1.250", 125_000],
    ["1,250", 125_000],
    ["1.250.000", 125_000_000],
    ["50,5", 5_050],
    ["50.05", 5_005],
    ["0,5", 50],
    ["0", 0],
    [" 75 kr ", 7_500],
    ["75KR", 7_500],
    ["1 250", 125_000],
  ])("reads %s", (text, ore) => {
    expect(moneyParseAmount(text)).toBe(ore);
  });

  it.each([
    "",
    "kr",
    "abc",
    "-5",
    "12a",
    "1,2,3",
    "1.25.000",
    "1,250,5",
    "0,500",
    "5,",
    "100000000",
  ])("refuses %j", (text) => {
    expect(moneyParseAmount(text)).toBeNull();
  });

  it("shows whole kroner with thousands grouped", () => {
    expect(moneyFormat(1_234_567)).toBe("12,346");
    expect(moneyFormat(5_050)).toBe("51");
    expect(moneyFormat(-20)).toBe("0");
    expect(moneyShort(3_000_000)).toBe("30k");
    expect(moneyShort(990_000, 10_000)).toBe("9,900");
    expect(moneyShort(4_000_000, 10_000)).toBe("40k");
    expect(moneyInputValue(125_000)).toBe("1250");
    expect(moneyInputValue(5_050)).toBe("50,50");
    expect(moneyParseAmount(moneyInputValue(5_005))).toBe(5_005);
  });
});

describe("money days", () => {
  const cycle = {
    start: "2026-12-30",
    end: "2027-01-29",
    year: 2027,
    month: 1,
  };

  it("names a cycle and lists its days, Monday first", () => {
    expect(moneyCycleLabel(cycle)).toBe("Jan 2027");
    expect(moneyCycleDays(cycle)).toHaveLength(31);
    // 30 December 2026 is a Wednesday.
    expect(moneyFirstColumn(cycle)).toBe(3);
    expect(moneyDayLabel("2027-01-12")).toBe("Tue 12 Jan");
  });
});

describe("moneySigned", () => {
  it("signs a change in whole kroner, with a real minus", () => {
    expect(moneySigned(465_500)).toBe("+4,655");
    expect(moneySigned(-534_500)).toBe("\u22125,345");
    expect(moneySigned(-40)).toBe("+0");
  });
});
