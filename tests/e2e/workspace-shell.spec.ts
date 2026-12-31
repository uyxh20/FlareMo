import { expect, test } from "@playwright/test";

// The workspace frame: [gutter | sidebar | resize handle | gap | page] with one
// left edge for every page (fork: apps/web/src/fork/frame.ts); ⌘\ hides the
// sidebar (a menu button in the page header shows it again); the handle resizes
// it between 216px (the fork's default) and 312px; below 768px a tab bar takes
// its place.

test.use({ viewport: { width: 1120, height: 725 } });

const showName = /expand sidebar|展开侧栏/i;

async function openTimeline(page: import("@playwright/test").Page) {
  await page.addInitScript(() => {
    // Start each case expanded at the default width, once per test (reloads
    // inside a case must observe the persisted choice).
    if (!sessionStorage.getItem("shell-e2e-init")) {
      sessionStorage.setItem("shell-e2e-init", "1");
      localStorage.setItem("flaremo.sidebar.collapsed", "0");
      localStorage.removeItem("flaremo.sidebar.slim-width");
    }
  });
  await page.goto("/");
  await expect(page.locator("#flaremo-composer-input")).toBeVisible();
}

const box = (page: import("@playwright/test").Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return { x: Math.round(rect.x), width: Math.round(rect.width) };
    });

test("starts every page at the same left edge, a small gap after the sidebar", async ({
  page,
}) => {
  await openTimeline(page);
  // Gutter 10, sidebar 216, handle 8, gap 36.
  expect(await box(page, "aside")).toEqual({ x: 10, width: 216 });
  expect(await box(page, "main")).toEqual({ x: 270, width: 640 });

  const sidebar = page.getByTestId("fork-sidebar");
  await sidebar.evaluate((element) => {
    (window as unknown as { shellSidebar: Element }).shellSidebar = element;
  });
  await page
    .getByTestId("side-nav")
    .getByRole("link", { name: /^(Tasks|任务)$/ })
    .click();
  await expect(page).toHaveURL(/\/cockpit/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { shellSidebar: Element }).shellSidebar ===
        document.querySelector('[data-testid="fork-sidebar"]'),
    ),
  ).toBe(true);
  // The wide board grows to the right from the same left edge.
  expect(await box(page, "aside")).toEqual({ x: 10, width: 216 });
  expect((await box(page, "main")).x).toBe(270);

  const centers = await page.evaluate(() => {
    const center = (element: Element | null | undefined) => {
      const rect = element?.getBoundingClientRect();
      return rect ? rect.y + rect.height / 2 : Number.NaN;
    };
    const sidebarHeader = document.querySelector(
      '[data-testid="fork-sidebar"] > header',
    );
    const pageHeader = [...document.querySelectorAll("header")].find(
      (header) => !header.closest("aside"),
    );
    return {
      account: center(sidebarHeader?.firstElementChild),
      title: center(pageHeader?.querySelector("h1")),
    };
  });
  expect(Math.abs(centers.account - centers.title)).toBeLessThanOrEqual(1);
});

test("hides with the shortcut, shows again from the toggle, and eases both ways", async ({
  page,
}) => {
  await openTimeline(page);
  await page.locator("#flaremo-composer-input").blur();
  await page.keyboard.press("ControlOrMeta+Backslash");
  const show = page.getByRole("button", { name: showName });
  await expect(show).toBeVisible();
  // Hidden: the page keeps one left edge of its own.
  await expect.poll(() => box(page, "main")).toEqual({ x: 150, width: 640 });
  await page.reload();
  await expect(page.getByRole("button", { name: showName })).toBeVisible();

  const frames = await page.evaluate(async () => {
    const aside = document.querySelector("aside") as HTMLElement;
    const widths: number[] = [];
    (
      document.querySelector('[data-testid="sidebar-toggle"]') as HTMLElement
    ).click();
    const start = performance.now();
    await new Promise<void>((resolve) => {
      const tick = () => {
        widths.push(Math.round(aside.getBoundingClientRect().width));
        if (performance.now() - start < 500) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    return widths;
  });
  // Grows through intermediate widths (an animation, not a jump) to 216.
  expect(frames.some((width) => width > 20 && width < 200)).toBe(true);
  expect(frames.at(-1)).toBe(216);
  for (let index = 1; index < frames.length; index += 1) {
    expect(frames[index]).toBeGreaterThanOrEqual(frames[index - 1] ?? 0);
  }
  await expect(
    page.getByRole("button", { name: /collapse sidebar|收起侧栏/i }),
  ).toBeVisible();
});

test("slides one toggle with the sidebar edge and reverses mid-animation", async ({
  page,
}) => {
  await openTimeline(page);
  const toggle = page.getByTestId("sidebar-toggle");
  const start = await toggle.boundingBox();
  const path = await page.evaluate(async () => {
    const button = () =>
      document.querySelector('[data-testid="sidebar-toggle"]') as HTMLElement;
    const xs: number[] = [];
    button().click();
    const begin = performance.now();
    let reversed = false;
    await new Promise<void>((resolve) => {
      const tick = () => {
        const elapsed = performance.now() - begin;
        if (!reversed && elapsed > 150) {
          reversed = true;
          button().click();
        }
        xs.push(Math.round(button().getBoundingClientRect().x));
        if (elapsed < 650) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    return xs;
  });
  // Continuous travel: no frame-to-frame jump larger than a normal step.
  for (let index = 1; index < path.length; index += 1) {
    expect(Math.abs((path[index] ?? 0) - (path[index - 1] ?? 0))).toBeLessThan(
      40,
    );
  }
  // Reversed mid-way, so it ends back where it started, expanded.
  expect(path.at(-1)).toBe(Math.round(start?.x ?? Number.NaN));
  await expect(
    page.getByRole("button", { name: /collapse sidebar|收起侧栏/i }),
  ).toBeVisible();
});

test("resizes the sidebar between 216 and 312 px and remembers the width", async ({
  page,
}) => {
  await openTimeline(page);
  const handle = await page.getByTestId("sidebar-resizer").boundingBox();
  if (!handle) throw new Error("resize handle not rendered");
  const x = handle.x + handle.width / 2;
  await page.mouse.move(x, 300);
  await page.mouse.down();
  await page.mouse.move(x + 56, 300);
  expect((await box(page, "aside")).width).toBe(272);
  await page.mouse.move(x + 200, 300);
  expect((await box(page, "aside")).width).toBe(312);
  await page.mouse.move(x - 60, 300);
  expect((await box(page, "aside")).width).toBe(216);
  await page.mouse.move(x + 56, 300);
  await page.mouse.up();
  await page.reload();
  await expect(page.locator("#flaremo-composer-input")).toBeVisible();
  expect((await box(page, "aside")).width).toBe(272);
});

test("has a tab bar instead of the sidebar below 768px", async ({ page }) => {
  await openTimeline(page);
  await expect(page.getByTestId("phone-tabs")).toHaveCount(0);
  await page.setViewportSize({ width: 767, height: 725 });
  await expect(page.getByTestId("sidebar-resizer")).toBeHidden();
  await expect(page.getByTestId("fork-sidebar")).toBeHidden();
  await expect(page.getByTestId("phone-tabs").getByRole("link")).toHaveCount(6);
});

test("gives way to a narrowing window instantly: the gap first, then the column", async ({
  page,
}) => {
  await openTimeline(page);
  const layout = async () => ({
    left: (await box(page, "main")).x,
    main: (await box(page, "main")).width,
  });
  // No transition on window resize: the new geometry must land within a
  // frame or two. A 300ms ceiling distinguishes that from the 400ms
  // show/hide transition without depending on React's commit timing.
  const expectLayout = (expected: { left: number; main: number }) =>
    expect.poll(layout, { timeout: 300 }).toEqual(expected);
  await page.setViewportSize({ width: 900, height: 725 });
  await expectLayout({ left: 260, main: 640 });
  await page.setViewportSize({ width: 800, height: 725 });
  await expectLayout({ left: 256, main: 544 });
  await page.setViewportSize({ width: 1120, height: 725 });
  await expectLayout({ left: 270, main: 640 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
