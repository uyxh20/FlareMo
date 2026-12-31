import { expect, type Page, test } from "@playwright/test";
import { startWithCleanClientState } from "./workspace-helpers";

// The one writing box on the Notes page, its step card and the Today list
// (fork-owned, docs/fork-customizations.md "One writing box and a slim
// sidebar"). Written to be run only when the maintainer asks for it. Every title
// and amount here is invented.

const rowState = (page: Page, step: string) =>
  page.locator(`[data-testid="step-row"][data-step="${step}"]`);

async function openBox(page: Page, mode: "task" | "spend") {
  await startWithCleanClientState(page);
  await page.goto("/");
  await page.getByTestId(`capture-tab-${mode}`).click();
  await expect(page.getByTestId("capture-box")).toHaveAttribute(
    "data-mode",
    mode,
  );
  await expect(page.getByTestId("capture-input")).toBeFocused();
}

test("switching modes keeps the note being written", async ({ page }) => {
  await startWithCleanClientState(page);
  await page.goto("/");
  const note = page.locator("#flaremo-composer-input");
  await note.fill("Half a thought");
  await page.getByTestId("capture-tab-spend").click();
  await expect(note).toBeHidden();
  await page.getByTestId("capture-tab-note").click();
  await expect(note).toHaveText("Half a thought");
});

test("a task is added with the keyboard, due today, and ticked off", async ({
  page,
}) => {
  const title = `Capture task ${Date.now()}`;
  await openBox(page, "task");
  await page.keyboard.type(title);
  await page.keyboard.press("Enter");

  const card = page.getByTestId("step-card");
  await expect(card).toHaveAttribute("data-kind", "task");
  await expect(card).toContainText(title);
  await expect(page.getByTestId("capture-input")).toHaveValue("");

  await expect(rowState(page, "goal")).toHaveAttribute("data-state", "open");
  await expect(rowState(page, "notes")).toHaveAttribute("data-state", "todo");
  await page.keyboard.press("Enter"); // nothing highlighted: skipped
  await expect(rowState(page, "goal")).toHaveAttribute("data-state", "done");
  await page.keyboard.type("It is on the list");
  await page.keyboard.press("Enter");
  await expect(rowState(page, "due")).toHaveAttribute("data-state", "open");
  // Shift+Tab goes back a row with what was typed still there.
  await page.keyboard.press("Shift+Tab");
  await expect(rowState(page, "notes").getByRole("textbox")).toHaveValue(
    "It is on the list",
  );
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown"); // Today
  await page.keyboard.press("Enter");
  await expect(rowState(page, "priority")).toHaveAttribute(
    "data-state",
    "open",
  );
  await expect(page.getByTestId("step-next")).toHaveText(/^(Done|完成)$/);
  await page.keyboard.press("Enter");
  await expect(card).toHaveCount(0);
  await expect(page.getByTestId("capture-input")).toBeFocused();

  const row = page.getByTestId("today-row").filter({ hasText: title });
  await expect(row).toBeVisible();
  await row.getByText(title).click();
  await expect(
    page.getByRole("dialog").getByText("It is on the list"),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  // A tick waits a second and can be taken back.
  await row.getByTestId("today-tick").click();
  await row.getByTestId("today-undo").click();
  await expect(row).not.toHaveAttribute("data-ticked", "true");
  await expect(row).toBeVisible();
  await row.getByTestId("today-tick").click();
  await expect(row).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("capture-box")).toBeVisible();
  await expect(row).toHaveCount(0);
});

test("closing the card early keeps the task", async ({ page }) => {
  const title = `Capture early ${Date.now()}`;
  await openBox(page, "task");
  await page.getByTestId("capture-input").fill(title);
  await page.getByTestId("capture-send").click();
  await expect(page.getByTestId("step-card")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("step-card")).toHaveCount(0);
  await page.goto("/cockpit");
  await expect(page.getByText(title).first()).toBeVisible();
});

test("a spend is logged once, with what for and its category", async ({
  page,
}) => {
  const what = `Capture spend ${Date.now()}`;
  await openBox(page, "spend");
  await page.keyboard.type("64,50");
  await page.keyboard.press("Enter");
  const card = page.getByTestId("step-card");
  await expect(card).toHaveAttribute("data-kind", "spend");
  await page.keyboard.type(what);
  await page.keyboard.press("Enter");
  await card.getByRole("option", { name: "Groceries" }).click();
  await expect(card).toHaveCount(0);

  await page.goto("/money");
  await expect(page.getByText(what)).toHaveCount(1);
});

test("the calendar button filters the notes by a day", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("open-calendar").click();
  const pop = page.getByTestId("calendar-pop");
  await expect(pop).toBeVisible();
  await pop.getByText("1", { exact: true }).first().click();
  await expect(page).toHaveURL(/[?&]q=/);
  await expect(pop).toHaveCount(0);
});

test("on a phone the card is a sheet at the foot of the screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openBox(page, "task");
  await page.getByTestId("capture-input").fill(`Capture phone ${Date.now()}`);
  await page.getByTestId("capture-send").click();
  const card = page.getByTestId("step-card");
  await expect(card).toBeVisible();
  await expect
    .poll(async () => {
      const box = await card.boundingBox();
      return box && [box.x, box.width, Math.round(box.y + box.height)];
    })
    .toEqual([0, 390, 844]);
  await page.getByTestId("step-close").click();
  await expect(card).toHaveCount(0);

  await page
    .getByTestId("phone-tabs")
    .getByRole("link", { name: /^(Tasks|任务)$/ })
    .click();
  await expect(page).toHaveURL(/\/cockpit$/);
});
