import { expect, test } from "@playwright/test";

// The Money page end to end (fork-owned add-on, docs/fork-money-tracker.md):
// set targets, log spending and income, pay a bill, close the month, look at
// next month and the year. Every amount here is invented.

const shots = process.env.MONEY_SHOTS;
async function shot(page: import("@playwright/test").Page, name: string) {
  if (shots)
    await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
}

test("money: targets, spending, income, a bill, the close and the year", async ({
  page,
}) => {
  await page.goto("/money");
  await expect(page.getByRole("link", { name: "Money" })).toBeVisible();
  const hero = page.getByTestId("money-big");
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
  await page
    .getByTestId("money-log")
    .getByText("Transport", { exact: true })
    .click();
  await expect(page.getByRole("radio", { name: "Transport" })).toBeChecked();
  await page.getByLabel("Description").fill("Bus card");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(hero).toContainText("1,500");
  await expect(page.getByRole("radio", { name: "Splurge" })).toBeChecked();
  await expect(page.getByText("Bus card").first()).toBeVisible();
  await expect(amount).toBeFocused();
  await expect(page.getByTestId("money-spent")).toContainText("201");

  // An amount changed where it stands, and changed back.
  const inline = page.getByLabel("Bus card amount");
  await inline.fill("90");
  await inline.press("Enter");
  await expect(hero).toContainText("1,490");
  await inline.fill("80");
  await inline.press("Enter");
  await expect(hero).toContainText("1,500");

  // Income does not change what is left.
  await amount.fill("30000");
  await page
    .getByTestId("money-log")
    .getByText("Income", { exact: true })
    .click();
  await expect(page.getByRole("radio", { name: "Income" })).toBeChecked();
  await page.getByLabel("Description").fill("Pay");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByLabel("Pay amount")).toHaveValue("30,000");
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

  // Cash at close: an earlier cycle's balance gives the change since then.
  const longAgo = new Date(Date.now() - 45 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const seeded = await page.request.put("/api/app/money/bank", {
    data: { day: longAgo, amount_ore: 5_000_000 },
    headers: { origin: new URL(page.url()).origin },
  });
  expect(seeded.ok()).toBe(true);
  const bank = page.getByLabel("Cash at close");
  await bank.fill("49000");
  await bank.press("Enter");
  await expect(page.getByTestId("money-since")).toHaveText("\u22121,000");
  await shot(page, "3-bills-close");
  await amount.fill("100");
  await amount.press("Enter");
  await expect(hero).toContainText("1,400");

  // It survives a reload.
  await page.reload();
  await expect(hero).toContainText("1,400");
  await expect(page.getByText("Bus card").first()).toBeVisible();

  // Next month is the table alone. (December has none after it.)
  const next = page.getByRole("button", { name: "Next", exact: true });
  if (await next.isEnabled()) {
    await next.click();
    await expect(page.getByTestId("money-days")).toContainText("days");
    await expect(page.getByTestId("money-log")).toHaveCount(0);
    await shot(page, "4-later");
    await page.getByRole("button", { name: "Previous", exact: true }).click();
  }

  // Year.
  await page.getByRole("button", { name: "Year", exact: true }).click();
  await expect(hero).toContainText("spent");
  await shot(page, "5-year");

  // Phone width: nothing scrolls sideways.
  await page.getByRole("button", { name: "Month", exact: true }).click();
  await page.setViewportSize({ width: 320, height: 900 });
  await expect(page.getByLabel("Cash at close")).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
  await shot(page, "6-phone");
});
