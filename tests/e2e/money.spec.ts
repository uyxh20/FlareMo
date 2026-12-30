import { expect, test } from "@playwright/test";

// The Money page end to end (fork-owned add-on, docs/fork-money-tracker.md):
// set targets, log spending and income, pay a bill, check the bank, look at
// the year. Every amount here is invented.

const shots = process.env.MONEY_SHOTS;
async function shot(page: import("@playwright/test").Page, name: string) {
  if (shots)
    await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
}

test("money: targets, spending, income, a bill, the bank and the year", async ({
  page,
}) => {
  await page.goto("/money");
  await expect(page.getByRole("link", { name: "Money" })).toBeVisible();
  const hero = page.getByRole("status").first();
  await expect(hero).toContainText("left");
  await shot(page, "1-empty");

  // Targets.
  for (const [name, value] of [
    ["Splurge expected", "1000"],
    ["Groceries expected", "500"],
    ["Transport expected", "200"],
  ] as const) {
    const input = page.getByLabel(name);
    await input.fill(value);
    await input.press("Enter");
  }
  await expect(hero).toContainText("1,700");

  // A spend with Enter, one with the button and a category.
  const amount = page.getByLabel("Amount", { exact: true }).first();
  await amount.fill("120,50");
  await amount.press("Enter");
  await expect(hero).toContainText("1,580");
  await amount.fill("80");
  await page.getByRole("radio", { name: "Transport" }).check({ force: true });
  await page.getByLabel("Description").fill("Bus card");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(hero).toContainText("1,500");
  await expect(page.getByRole("radio", { name: "Splurge" })).toBeChecked();
  await expect(page.getByText("Bus card").first()).toBeVisible();

  // Income does not change what is left.
  await amount.fill("30000");
  await page.getByRole("radio", { name: "Income" }).check({ force: true });
  await page.getByLabel("Description").fill("Pay");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("+30,000").first()).toBeVisible();
  await expect(hero).toContainText("1,500");
  await shot(page, "2-logged");

  // Remove and undo.
  await page.getByRole("button", { name: "Remove Bus card" }).click();
  await expect(hero).toContainText("1,580");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(hero).toContainText("1,500");

  // A bill, paid.
  await page
    .getByRole("button", { name: "Bills" })
    .click()
    .catch(() => {});
  if (!(await page.getByRole("button", { name: "Add bill" }).isVisible()))
    await page.getByRole("button", { name: "Bills" }).click();
  await page.getByRole("button", { name: "Add bill" }).click();
  await page.getByLabel("Name").fill("Example bill");
  await page.getByLabel("Amount", { exact: true }).last().fill("400");
  await page.getByLabel("Amount", { exact: true }).last().press("Enter");
  const paid = page.getByRole("checkbox", { name: /Example bill/ });
  await paid.check();
  await expect(paid).toBeChecked();
  await expect(hero).toContainText("1,500");
  await expect(page.getByText("Saved so far")).toBeVisible();

  // Bank: an earlier day's balance is the baseline; today's shows what is missing.
  const yesterday = new Date(Date.now() - 36 * 3600 * 1000)
    .toISOString()
    .slice(0, 10);
  const seeded = await page.request.put("/api/app/money/bank", {
    data: { day: yesterday, amount_ore: 5_000_000 },
    headers: { origin: new URL(page.url()).origin },
  });
  expect(seeded.ok()).toBe(true);
  // Predicted today: 50,000 + 30,000 income - 200.50 spent - 400 bill = 79,399.50.
  const bank = page.getByLabel("In the bank");
  await bank.fill("79000");
  await bank.press("Enter");
  await expect(page.getByText("Not logged")).toBeVisible();
  await shot(page, "3-bills-bank");
  await amount.fill("100");
  await amount.press("Enter");
  await expect(hero).toContainText("1,400");

  // It survives a reload.
  await page.reload();
  await expect(page.getByRole("status").first()).toContainText("1,400");
  await expect(page.getByText("Bus card").first()).toBeVisible();

  // Year.
  await page.getByRole("button", { name: "Year", exact: true }).click();
  await expect(page.getByRole("status").first()).toContainText("spent");
  await shot(page, "5-year");

  // Phone width: nothing scrolls sideways.
  await page.getByRole("button", { name: "Month", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 900 });
  await expect(page.getByLabel("In the bank")).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
  await shot(page, "6-phone");
});
