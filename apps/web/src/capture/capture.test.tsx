// @vitest-environment jsdom
import type {
  PlannerBoardCard,
  PlannerBoardResponse,
} from "@flaremo/contracts";
import { QueryClient } from "@tanstack/react-query";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { moneyCreateEntryRequest, moneyUpdateEntryRequest } from "@/money/api";
import {
  plannerCreateTaskRequest,
  plannerFetchBoard,
  plannerUpdateTaskRequest,
} from "@/planner/api";
import {
  type PlannerTestMount,
  plannerTestClick,
  plannerTestKey,
  plannerTestMount,
  plannerTestType,
} from "@/planner/test-render";
import { CaptureBox } from "./box";
import { captureMode, captureTaskWindow } from "./store";
import { CaptureSwitch } from "./switch";
import { CAPTURE_UNDO_MS, CaptureToday } from "./today-list";

// The capture box, its step card and the Today list with mocked APIs, on a fixed
// Wednesday.

const TODAY = "2026-12-30";
const GOAL = "11111111-1111-4111-8111-111111111111";

const router = vi.hoisted(() => ({
  navigate: vi.fn(),
  state: { location: { pathname: "/" } },
}));
const toasts = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
  dismiss: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => router.navigate,
  useRouter: () => router,
}));
vi.mock("sonner", () => ({ toast: toasts }));
vi.mock("@/planner/api", async (original) => ({
  ...(await original<typeof import("@/planner/api")>()),
  plannerFetchBoard: vi.fn(),
  plannerCreateTaskRequest: vi.fn(),
  plannerUpdateTaskRequest: vi.fn(),
}));
vi.mock("@/money/api", () => ({
  moneyCreateEntryRequest: vi.fn(),
  moneyUpdateEntryRequest: vi.fn(),
}));
vi.mock("./task-window", () => ({
  default: () => <div data-testid="task-window" />,
}));

const card = (over: Partial<PlannerBoardCard>) =>
  ({
    id: "tasks/a",
    title: "A task",
    status: "todo",
    priority: "none",
    due_at: TODAY,
    goal_id: null,
    dropped_at: null,
    horizon: "day",
    period_start: TODAY,
    board_rank: null,
    ...over,
  }) as PlannerBoardCard;

const board = (columns: Partial<PlannerBoardResponse["columns"]> = {}) =>
  ({
    today: TODAY,
    columns: {
      backlog: [],
      todo: [],
      doing: [],
      done: [],
      other: [],
      ...columns,
    },
    week: {
      goals: [
        {
          id: GOAL,
          title: "Ship it",
          pillar: "work",
          status: "active",
          sort_order: 1,
          lines: [],
        },
      ],
    },
  }) as unknown as PlannerBoardResponse;

const byId = (id: string) =>
  document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const allById = (id: string) =>
  Array.from(document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`));
const need = (id: string) => {
  const element = byId(id);
  if (!element) throw new Error(`no ${id}`);
  return element;
};
const input = () => need("capture-input") as HTMLInputElement;
const rowStates = () =>
  allById("step-row")
    .map((row) => `${row.dataset.step}:${row.dataset.state}`)
    .join(" ");
const settle = async () => {
  for (let turn = 0; turn < 8; turn += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
};
/** A key where the focus is, as a person presses it. */
const press = (key: string, init?: KeyboardEventInit) => {
  if (!document.activeElement) throw new Error("nothing has the focus");
  return plannerTestKey(document.activeElement, key, init);
};
const typeHere = (value: string) =>
  plannerTestType(
    document.activeElement as HTMLInputElement | HTMLTextAreaElement,
    value,
  );

/** The button on the first toast shown. */
const toastAction = (shown: typeof toasts.success) =>
  (shown.mock.calls[0] as [string, { action: { onClick: () => void } }])[1]
    .action;

let mount: PlannerTestMount;
const page = () => (
  <>
    <CaptureBox visible>
      <p data-testid="note-composer" />
    </CaptureBox>
    <CaptureToday visible />
  </>
);
const render = async () => {
  mount = plannerTestMount(page(), {
    queryClient: new QueryClient({
      defaultOptions: { queries: { retry: false } },
    }),
  });
  await settle();
};
const add = async (mode: "task" | "spend", text: string) => {
  act(() => captureMode.set(mode));
  plannerTestType(input(), text);
  await act(async () => {
    input().form?.requestSubmit();
  });
  // The card's code is loaded on demand.
  await vi.waitFor(async () => {
    await settle();
    need("step-card");
  });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T12:00:00`) });
  vi.clearAllMocks();
  router.state.location.pathname = "/";
  vi.mocked(plannerFetchBoard).mockResolvedValue(board());
  vi.mocked(plannerCreateTaskRequest).mockImplementation(async (body) => ({
    task: { id: "tasks/new", title: body.title } as never,
    plan: null,
  }));
  vi.mocked(plannerUpdateTaskRequest).mockResolvedValue({
    task: card({}),
    plan: null,
  } as never);
  vi.mocked(moneyCreateEntryRequest).mockImplementation(async (body) => ({
    entry: { id: "e1", amount_ore: body.amount_ore } as never,
  }));
  vi.mocked(moneyUpdateEntryRequest).mockResolvedValue({} as never);
});
afterEach(() => {
  mount.unmount();
  captureMode.set("note");
  captureTaskWindow.set(null);
  vi.useRealTimers();
});

describe("the capture box", () => {
  it("keeps the note composer mounted while it shows another mode", async () => {
    await render();
    const composer = byId("note-composer");
    expect(need("capture-box").dataset.mode).toBe("note");
    act(() => captureMode.set("task"));
    expect(need("capture-box").dataset.mode).toBe("task");
    expect(byId("note-composer")).toBe(composer);
    expect(composer?.parentElement?.className).toContain("hidden");
    expect(document.activeElement).toBe(input());
  });

  it("adds nothing for an empty line", async () => {
    await render();
    act(() => captureMode.set("task"));
    plannerTestType(input(), "   ");
    act(() => input().form?.requestSubmit());
    await settle();
    expect(plannerCreateTaskRequest).not.toHaveBeenCalled();
  });

  it("adds one task however often Enter lands while it is saving", async () => {
    await render();
    act(() => captureMode.set("task"));
    plannerTestType(input(), "Once");
    await act(async () => {
      input().form?.requestSubmit();
      input().form?.requestSubmit();
    });
    expect(plannerCreateTaskRequest).toHaveBeenCalledTimes(1);
  });

  it("keeps the text when the task could not be saved", async () => {
    vi.mocked(plannerCreateTaskRequest).mockRejectedValue(new Error("offline"));
    await render();
    act(() => captureMode.set("task"));
    plannerTestType(input(), "Do not lose me");
    await act(async () => {
      input().form?.requestSubmit();
    });
    expect(input().value).toBe("Do not lose me");
    expect(toasts.error).toHaveBeenCalled();
    expect(byId("step-card")).toBeNull();
  });
});

describe("the step card of a task", () => {
  it("is To Do the moment it is added, and asks with nothing chosen", async () => {
    await render();
    await add("task", "Book the physio");
    expect(plannerCreateTaskRequest).toHaveBeenCalledWith({
      title: "Book the physio",
      today: TODAY,
      column: "todo",
      plan: { horizon: "day", day: TODAY },
    });
    expect(input().value).toBe("");
    expect(need("step-card").textContent).toContain("Book the physio");
    expect(rowStates()).toBe("goal:open notes:todo due:todo priority:todo");
    expect(need("step-next").textContent).toBe("Skip");
    expect(document.querySelector('[aria-selected="true"]')).toBeNull();
    expect(document.querySelector("[data-active]")).toBeNull();
    expect(plannerUpdateTaskRequest).not.toHaveBeenCalled();
  });

  it("is answered with the keyboard alone, each answer saved", async () => {
    await render();
    await add("task", "Book the physio");
    press("ArrowDown");
    press("Enter");
    expect(rowStates()).toBe("goal:done notes:open due:todo priority:todo");
    typeHere("Slot booked");
    expect(need("step-next").textContent).toBe("Next");
    // Shift+Enter is a new line, not the next row.
    expect(press("Enter", { shiftKey: true })).toBe(true);
    press("Enter");
    press("ArrowDown");
    press("ArrowDown");
    press("Enter");
    expect(need("step-next").textContent).toBe("Done");
    press("ArrowDown");
    press("Enter");
    await settle();
    const sent = Object.assign(
      {},
      ...vi.mocked(plannerUpdateTaskRequest).mock.calls.map(([id, patch]) => {
        expect(id).toBe("tasks/new");
        return patch;
      }),
    );
    expect(sent).toEqual({
      today: TODAY,
      goal_id: GOAL,
      notes: "Slot booked",
      due_at: "2026-12-31",
      priority: "high",
    });
    expect(toasts.success).toHaveBeenCalledTimes(1);
  });

  it("skips on Enter, and goes back on Shift+Tab with the answer kept", async () => {
    await render();
    await add("task", "T");
    press("Enter");
    typeHere("Half a thought");
    press("Tab", { shiftKey: true });
    expect(rowStates()).toBe("goal:open notes:todo due:todo priority:todo");
    press("Enter");
    expect((document.activeElement as HTMLTextAreaElement).value).toBe(
      "Half a thought",
    );
    await settle();
    expect(plannerUpdateTaskRequest).toHaveBeenCalledTimes(1);
  });

  it("ignores an Enter still held down from adding", async () => {
    await render();
    await add("task", "T");
    press("Enter", { repeat: true });
    expect(rowStates()).toMatch(/^goal:open/);
  });

  it("keeps what was typed when it is closed early", async () => {
    await render();
    await add("task", "T");
    press("Enter");
    typeHere("Typed, not confirmed");
    plannerTestClick(need("step-close"));
    await settle();
    expect(vi.mocked(plannerUpdateTaskRequest).mock.calls[0]?.[1]).toEqual({
      today: TODAY,
      notes: "Typed, not confirmed",
    });
    expect(toasts.success).toHaveBeenCalledTimes(1);
  });

  it("reopens a passed row on a click, and takes a picked date", async () => {
    await render();
    await add("task", "T");
    plannerTestClick(need("step-next"));
    plannerTestClick(need("step-next"));
    plannerTestClick(allById("step-option").at(-1));
    typeHere("2027-02-10");
    expect(need("step-next").textContent).toBe("Next");
    plannerTestClick(need("step-next"));
    expect(rowStates()).toMatch(/due:done priority:open$/);
    plannerTestClick(document.querySelector('[data-step="due"] button'));
    expect((document.activeElement as HTMLInputElement).value).toBe(
      "2027-02-10",
    );
    await settle();
    expect(vi.mocked(plannerUpdateTaskRequest).mock.calls[0]?.[1]).toEqual({
      today: TODAY,
      due_at: "2027-02-10",
    });
  });

  it("opens the task from its toast: here, or on Tasks after moving on", async () => {
    await render();
    await add("task", "T");
    plannerTestClick(need("step-close"));
    const action = toastAction(toasts.success);
    act(() => action.onClick());
    await vi.waitFor(async () => {
      await settle();
      need("task-window");
    });
    router.state.location.pathname = "/money";
    act(() => action.onClick());
    expect(router.navigate).toHaveBeenCalledWith(
      expect.objectContaining({ to: "/cockpit" }),
    );
  });

  it("offers to send unsaved answers again", async () => {
    vi.mocked(plannerUpdateTaskRequest).mockRejectedValue(new Error("offline"));
    await render();
    await add("task", "T");
    press("ArrowDown");
    press("Enter");
    plannerTestClick(need("step-close"));
    await settle();
    expect(toasts.error).toHaveBeenCalledTimes(1);
    vi.mocked(plannerUpdateTaskRequest).mockResolvedValue({} as never);
    const action = toastAction(toasts.error);
    act(() => action.onClick());
    await settle();
    expect(vi.mocked(plannerUpdateTaskRequest).mock.calls.at(-1)?.[1]).toEqual({
      today: TODAY,
      goal_id: GOAL,
    });
  });
});

describe("the step card of a spend", () => {
  it("logs the amount under Other at once, then updates that one entry", async () => {
    await render();
    await add("spend", "1.250,50");
    expect(moneyCreateEntryRequest).toHaveBeenCalledWith({
      day: TODAY,
      kind: "spend",
      category: "other",
      amount_ore: 125_050,
      note: "",
    });
    expect(need("step-card").dataset.kind).toBe("spend");
    typeHere("Coffee");
    press("Enter");
    expect(rowStates()).toBe("description:done category:open");
    plannerTestClick(allById("step-option")[1]);
    await settle();
    expect(moneyCreateEntryRequest).toHaveBeenCalledTimes(1);
    expect(vi.mocked(moneyUpdateEntryRequest).mock.calls).toEqual([
      ["e1", { note: "Coffee" }],
      ["e1", { kind: "spend", category: "groceries" }],
    ]);
  });

  it("leaves a spend alone when the card is closed at once", async () => {
    await render();
    await add("spend", "45");
    plannerTestClick(need("step-close"));
    await settle();
    expect(moneyUpdateEntryRequest).not.toHaveBeenCalled();
    expect(toasts.success.mock.calls[0]?.[0]).toBe("Logged 45 kr in Money");
  });

  it("marks what is not an amount and logs nothing", async () => {
    await render();
    act(() => captureMode.set("spend"));
    plannerTestType(input(), "coffee");
    act(() => input().form?.requestSubmit());
    await settle();
    expect(moneyCreateEntryRequest).not.toHaveBeenCalled();
    expect(input().getAttribute("aria-invalid")).toBe("true");
    expect(input().value).toBe("coffee");
  });
});

describe("adding several in a row", () => {
  /** A create request that answers when the test says so. */
  type Pending = { answer: () => void; fail: () => void };
  let creates: Pending[];
  const hold = <T,>(answer: T) =>
    new Promise<T>((resolve, reject) => {
      creates.push({
        answer: () => resolve(answer),
        fail: () => reject(new Error("offline")),
      });
    });
  const titles = () =>
    vi.mocked(plannerCreateTaskRequest).mock.calls.map(([body]) => body.title);
  const enter = () => act(() => input().form?.requestSubmit());
  const start = async (mode: "task" | "spend") => {
    await Promise.all([import("./task-card"), import("./spend-card")]);
    await render();
    act(() => captureMode.set(mode));
    await settle();
  };
  const answerAll = async () => {
    for (const create of creates) create.answer();
    await settle();
  };

  beforeEach(() => {
    creates = [];
    let made = 0;
    vi.mocked(plannerCreateTaskRequest).mockImplementation((body) => {
      made += 1;
      return hold({
        task: { id: `tasks/${made}`, title: body.title } as never,
        plan: null,
      });
    });
    vi.mocked(moneyCreateEntryRequest).mockImplementation((body) => {
      made += 1;
      return hold({
        entry: { id: `e${made}`, amount_ore: body.amount_ore } as never,
      });
    });
  });

  it("opens the card, titled, in the tick Enter is pressed", async () => {
    await start("task");
    plannerTestType(input(), "Water plants");
    enter();
    expect(need("step-card").textContent).toContain("Water plants");
    expect(need("step-card").contains(document.activeElement)).toBe(true);
    expect(input().value).toBe("");
  });

  it("keeps every task of type, Enter, Escape with no pause", async () => {
    await start("task");
    for (const title of ["A", "B", "C"]) {
      // Nothing is waited for: the focus must be in the box already.
      expect(document.activeElement).toBe(input());
      typeHere(title);
      expect(document.activeElement).toBe(input());
      enter();
      press("Escape");
    }
    expect(titles()).toEqual(["A", "B", "C"]);
    expect(input().value).toBe("");
    await answerAll();
    expect(byId("step-card")).toBeNull();
    expect(plannerCreateTaskRequest).toHaveBeenCalledTimes(3);
    expect(plannerUpdateTaskRequest).not.toHaveBeenCalled();
    expect(toasts.error).not.toHaveBeenCalled();
  });

  it("keeps every spend of the same sequence", async () => {
    await start("spend");
    for (const amount of ["11", "22", "33"]) {
      expect(document.activeElement).toBe(input());
      typeHere(amount);
      enter();
      press("Escape");
    }
    await answerAll();
    expect(
      vi
        .mocked(moneyCreateEntryRequest)
        .mock.calls.map(([body]) => body.amount_ore),
    ).toEqual([1100, 2200, 3300]);
  });

  it("gives the focus back at once however the card closes", async () => {
    await start("task");
    const closers = [
      () => press("Escape"),
      () => plannerTestClick(need("step-close")),
      () => {
        for (let row = 0; row < 4; row += 1) press("Enter");
      },
    ];
    for (const close of closers) {
      typeHere("T");
      enter();
      expect(document.activeElement).not.toBe(input());
      close();
      expect(document.activeElement).toBe(input());
    }
  });

  it("does not pull the focus back to its list when it is drawn again", async () => {
    await start("task");
    typeHere("T");
    enter();
    act(() => need("step-close").focus());
    mount.rerender(page());
    expect(document.activeElement).toBe(need("step-close"));
  });

  it("holds answers until the task has an id, then saves them to it", async () => {
    await start("task");
    typeHere("First");
    enter();
    press("ArrowDown");
    press("Enter");
    typeHere("For the first");
    press("Escape");
    typeHere("Second");
    enter();
    await settle();
    expect(plannerUpdateTaskRequest).not.toHaveBeenCalled();
    expect(toasts.success).not.toHaveBeenCalled();
    await answerAll();
    const calls = vi.mocked(plannerUpdateTaskRequest).mock.calls;
    expect(calls.every(([id]) => id === "tasks/1")).toBe(true);
    expect(Object.assign({}, ...calls.map(([, patch]) => patch))).toEqual({
      today: TODAY,
      goal_id: GOAL,
      notes: "For the first",
    });
  });

  it("puts the text back and saves nothing when the create fails", async () => {
    await start("task");
    typeHere("Do not lose me");
    enter();
    press("ArrowDown");
    press("Enter");
    creates[0]?.fail();
    await settle();
    expect(byId("step-card")).toBeNull();
    expect(input().value).toBe("Do not lose me");
    expect(document.activeElement).toBe(input());
    expect(toasts.error).toHaveBeenCalledTimes(1);
    expect(toasts.success).not.toHaveBeenCalled();
    expect(plannerUpdateTaskRequest).not.toHaveBeenCalled();
  });

  it("offers a failed task again when the box is already in use", async () => {
    await start("task");
    typeHere("Failed one");
    enter();
    press("Escape");
    typeHere("Half of the ne");
    creates[0]?.fail();
    await settle();
    expect(input().value).toBe("Half of the ne");
    expect(toasts.error).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ description: "Failed one" }),
    );
    const action = toastAction(toasts.error);
    act(() => action.onClick());
    expect(titles()).toEqual(["Failed one", "Failed one"]);
    expect(input().value).toBe("Half of the ne");
  });

  it("focuses the line when its own tab is pressed again", async () => {
    await start("task");
    const header = plannerTestMount(<CaptureSwitch />);
    for (const mode of ["task", "spend"] as const) {
      act(() => captureMode.set(mode));
      act(() => input().blur());
      plannerTestClick(need(`capture-tab-${mode}`));
      expect(document.activeElement).toBe(input());
    }
    header.unmount();
  });
});

describe("the Today list", () => {
  const pause = (ms: number) =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, ms));
    });

  it("is not there with nothing in To Do or Doing", async () => {
    vi.mocked(plannerFetchBoard).mockResolvedValue(
      board({
        backlog: [card({ id: "tasks/later", status: "backlog" })],
        done: [card({ id: "tasks/over", status: "done" })],
      }),
    );
    await render();
    expect(byId("today-list")).toBeNull();
  });

  it("shows every Doing and To Do task, whatever its due date", async () => {
    vi.mocked(plannerFetchBoard).mockResolvedValue(
      board({
        backlog: [card({ id: "tasks/later", title: "Later" })],
        todo: [
          card({ id: "tasks/b", title: "B", goal_id: GOAL }),
          card({ id: "tasks/c", title: "C", due_at: null }),
          card({ id: "tasks/d", title: "D", due_at: "2027-02-01" }),
          card({ id: "tasks/e", title: "E", dropped_at: "2026-12-01" }),
        ],
        doing: [card({ id: "tasks/a", title: "A", status: "in_progress" })],
        done: [card({ id: "tasks/over", title: "Over", status: "done" })],
      }),
    );
    await render();
    const rows = allById("today-row");
    expect(rows.map((row) => row.textContent)).toEqual(["A", "B", "C", "D"]);
    expect(rows[1]?.className).toContain("planner-p-work");
  });

  it("waits a second after a tick, then marks the task done", async () => {
    vi.mocked(plannerFetchBoard).mockResolvedValue(
      board({
        todo: [card({ id: "tasks/b", title: "B" })],
        doing: [card({ id: "tasks/a", title: "A", status: "in_progress" })],
      }),
    );
    await render();
    plannerTestClick(allById("today-tick")[1]);
    await settle();
    // Nothing is sent yet: the row stays, ticked, with a way back.
    expect(plannerUpdateTaskRequest).not.toHaveBeenCalled();
    expect(allById("today-row")).toHaveLength(2);
    expect(allById("today-row")[1]?.dataset.ticked).toBe("true");
    expect(byId("today-undo")?.textContent).toBe("Undo");
    await pause(CAPTURE_UNDO_MS + 100);
    expect(plannerUpdateTaskRequest).toHaveBeenCalledTimes(1);
    expect(plannerUpdateTaskRequest).toHaveBeenCalledWith("tasks/b", {
      today: TODAY,
      column: "done",
    });
    expect(byId("today-undo")).toBeNull();
  });

  it("takes a tick back with Undo, or with a second press of the tick", async () => {
    vi.mocked(plannerFetchBoard).mockResolvedValue(
      board({
        todo: [
          card({ id: "tasks/a", title: "A" }),
          card({ id: "tasks/b", title: "B" }),
        ],
      }),
    );
    await render();
    plannerTestClick(allById("today-tick")[0]);
    plannerTestClick(need("today-undo"));
    plannerTestClick(allById("today-tick")[1]);
    plannerTestClick(allById("today-tick")[1]);
    await pause(CAPTURE_UNDO_MS + 200);
    expect(plannerUpdateTaskRequest).not.toHaveBeenCalled();
    const rows = allById("today-row");
    expect(rows.map((row) => row.textContent)).toEqual(["A", "B"]);
    expect(rows.every((row) => row.dataset.ticked === undefined)).toBe(true);
  });

  it("keeps a tick when the page is left inside the second", async () => {
    vi.mocked(plannerFetchBoard).mockResolvedValue(
      board({ todo: [card({ id: "tasks/a", title: "A" })] }),
    );
    await render();
    plannerTestClick(need("today-tick"));
    act(() => mount.unmount());
    await settle();
    expect(plannerUpdateTaskRequest).toHaveBeenCalledWith("tasks/a", {
      today: TODAY,
      column: "done",
    });
    // afterEach unmounts a page that is there.
    await render();
  });

  it("opens a task's window from its title", async () => {
    vi.mocked(plannerFetchBoard).mockResolvedValue(board({ todo: [card({})] }));
    await render();
    plannerTestClick(need("today-row").querySelectorAll("button")[1]);
    expect(captureTaskWindow.get()).toBe("tasks/a");
  });
});
