import {
  type MoneyCategory,
  type MoneyEntryPatch,
  moneyCategories,
} from "@flaremo/contracts";
import { moneyFormat, moneyParseAmount } from "@/money/model";

// Spend mode's amounts and categories (fork-owned, docs/fork-customizations.md
// "One writing box and a slim sidebar"), on the money tracker's own rules.

/** Øre from the typed amount; null when there is nothing to log in it. */
export function captureAmount(typed: string): number | null {
  return moneyParseAmount(typed) || null;
}

/** "1,250 kr", rounded like every figure on the Money page. */
export function captureAmountLabel(ore: number): string {
  return `${moneyFormat(ore)} kr`;
}

/** The Money page's own choices, in its order. */
export const captureCategories = [...moneyCategories, "income"] as const;
export type CaptureCategory = (typeof captureCategories)[number];

/** Until the Category question is answered, a spend is filed here. */
export const captureDefaultCategory: MoneyCategory = "other";

/** The change that files an entry under a choice; none is the default again. */
export function captureCategoryPatch(choice: string | null): MoneyEntryPatch {
  if (choice === "income") return { kind: "income", category: null };
  const category = moneyCategories.find((name) => name === choice);
  return { kind: "spend", category: category ?? captureDefaultCategory };
}
