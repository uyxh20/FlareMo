import { moneyToday, plannerTodoMarker } from "@flaremo/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  type FormEvent,
  lazy,
  type ReactNode,
  type RefObject,
  Suspense,
  useEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";
import { SendButton } from "@/components/composer/send-button";
import { errorMessage } from "@/lib/error";
import { cn } from "@/lib/utils";
import { moneyCreateEntryRequest } from "@/money/api";
import { moneyQueryKeys } from "@/money/query-keys";
import { moneyStrings } from "@/money/strings";
import {
  plannerCreateTaskRequest,
  plannerErrorMessage,
  plannerUpdateTaskRequest,
} from "@/planner/api";
import { usePlannerStrings } from "@/planner/strings";
import { plannerInvalidateAll } from "@/planner/use-planner-actions";
import {
  createStepEntry,
  type StepEntry,
  stepEntryConfirm,
  stepEntryStarted,
} from "./entry";
import {
  captureAmount,
  captureAmountLabel,
  captureDefaultCategory,
} from "./spend-model";
import { captureLineId, captureMode, captureTaskWindow } from "./store";
import { useCaptureStrings } from "./strings";
import { useCaptureBoard } from "./use-board";
import { useCaptureOpenTask } from "./use-open-task";

// The one writing box on the Notes page (fork-owned, docs/fork-customizations.md
// "One writing box and a slim sidebar"). Note is upstream's composer, untouched;
// Task and Spend are one line in the same shell. Pressing Add sends it and
// opens the step card in the same tick, so nothing typed next is lost.

const loadTaskCard = () => import("./task-card");
const loadSpendCard = () => import("./spend-card");
const TaskWindow = lazy(() => import("./task-window"));

export function CaptureBox({
  visible,
  children,
}: {
  visible: boolean;
  /** Upstream's composer. It stays mounted, so drafts and the offline queue live on. */
  children: ReactNode;
}) {
  const mode = captureMode.use();
  // The window's code loads with the first task opened, then stays for its
  // slide out. Leaving the page shuts it, so coming back does not reopen it.
  const [windowUsed, setWindowUsed] = useState(false);
  const windowOpen = captureTaskWindow.use() !== null;
  if (windowOpen && !windowUsed) setWindowUsed(true);
  useEffect(() => () => captureTaskWindow.set(null), []);

  return (
    <>
      <div
        className={cn(!visible && "contents")}
        data-mode={visible ? mode : undefined}
        data-testid={visible ? "capture-box" : undefined}
      >
        <div
          className={cn(
            visible ? "flex flex-col gap-3" : "contents",
            visible && mode !== "note" && "hidden",
          )}
        >
          {children}
        </div>
        <TaskLine shown={visible && mode === "task"} />
        <SpendLine shown={visible && mode === "spend"} />
      </div>
      {windowUsed && (
        <Suspense fallback={null}>
          <TaskWindow />
        </Suspense>
      )}
    </>
  );
}

type Added<What> = { key: number; entry: StepEntry; what: What };

/** A card's code, fetched as the page opens so it is there by the first Enter. */
function useCard<Card>(load: () => Promise<{ default: Card }>): Card | null {
  const [card, setCard] = useState<{ Card: Card } | null>(null);
  useEffect(() => {
    let here = true;
    load().then(
      (module) => here && setCard({ Card: module.default }),
      () => {}, // Without it a task is still added, only nothing is asked.
    );
    return () => {
      here = false;
    };
  }, [load]);
  return card?.Card ?? null;
}

/**
 * What is typed in one line, and the entry whose card is showing. Adding empties
 * the line and shows the card in the same tick; the create request runs behind.
 */
function useLine<What>({
  hasCard,
  create,
  describe,
  failure,
  confirm,
}: {
  /** The card's code has arrived. */
  hasCard: boolean;
  /** Sends the create request; gives the new id. */
  create: (what: What) => Promise<string>;
  describe: (what: What) => string;
  failure: (error: unknown) => string;
  confirm: (entry: StepEntry, what: What) => void;
}) {
  const strings = useCaptureStrings();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [added, setAdded] = useState<Added<What> | null>(null);
  // Known before the next render: a second Enter in the same tick adds nothing.
  const typed = useRef("");
  /** The entry being asked about; null once its card starts to close. */
  const asking = useRef<StepEntry | null>(null);
  const count = useRef(0);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const write = (value: string) => {
    typed.current = value;
    setText(value);
  };
  /** Takes an entry's card away; a newer one stays. */
  const remove = (entry: StepEntry) =>
    setAdded((current) => (current?.entry === entry ? null : current));

  const start = (what: What, onFail: (error: unknown) => void) => {
    const entry = createStepEntry(create(what), onFail);
    stepEntryStarted(entry);
    return entry;
  };
  /** The box is in use, so a toast holds what failed until it is sent again. */
  const offerAgain = (what: What, error: unknown) => {
    toast.error(failure(error), {
      description: describe(what),
      duration: Number.POSITIVE_INFINITY,
      closeButton: true,
      action: {
        label: strings.retry,
        onClick: () => {
          const entry = start(what, (again) => offerAgain(what, again));
          confirm(entry, what);
        },
      },
    });
  };

  const add = (what: What) => {
    const raw = typed.current;
    const entry = start(what, (error) => {
      const inUse =
        typed.current !== "" ||
        (asking.current !== null && asking.current !== entry);
      if (!mounted.current || inUse) {
        if (mounted.current) remove(entry);
        offerAgain(what, error);
        return;
      }
      const wasOpen = asking.current === entry;
      asking.current = null;
      flushSync(() => {
        remove(entry);
        write(raw);
      });
      if (wasOpen) inputRef.current?.focus();
      toast.error(failure(error));
    });
    asking.current = entry;
    write("");
    count.current += 1;
    setAdded({ key: count.current, entry, what });
  };
  const closing = (entry: StepEntry) => {
    if (asking.current === entry) asking.current = null;
  };
  /**
   * The card's code is not here yet and the owner has moved on (Escape, or the
   * next thing typed): the card must not jump in later.
   */
  const moveOn = () => {
    if (!added || hasCard) return;
    closing(added.entry);
    remove(added.entry);
    confirm(added.entry, added.what);
  };

  return {
    added,
    typed,
    add,
    closing,
    remove,
    line: {
      inputRef,
      value: text,
      onChange: (value: string) => {
        moveOn();
        write(value);
      },
      onEscape: moveOn,
    },
  };
}

function TaskLine({ shown }: { shown: boolean }) {
  const strings = useCaptureStrings();
  const planner = usePlannerStrings();
  const openTask = useCaptureOpenTask();
  const queryClient = useQueryClient();
  const { today, board } = useCaptureBoard();
  const TaskCard = useCard(loadTaskCard);

  const create = async (title: string) => {
    const plan = plannerTodoMarker(today);
    const { task, plan_error } = await plannerCreateTaskRequest({
      title,
      today,
      column: "todo",
      plan,
    });
    if (plan_error) {
      // The task is safe, but sits in Backlog until its plan is saved.
      toast.warning(planner.toast.planNotSaved, {
        action: {
          label: planner.toast.retryPlan,
          onClick: () =>
            void plannerUpdateTaskRequest(task.id, { today, plan }).then(
              () => plannerInvalidateAll(queryClient),
              () => toast.error(planner.toast.planFailed),
            ),
        },
      });
    }
    plannerInvalidateAll(queryClient);
    return task.id;
  };
  const confirm = (entry: StepEntry) =>
    stepEntryConfirm(entry, strings.taskAdded, {
      label: strings.open,
      onClick: openTask,
    });
  const { added, typed, line, add, closing, remove } = useLine<string>({
    hasCard: TaskCard !== null,
    create,
    describe: (title) => title,
    failure: (error) =>
      plannerErrorMessage(
        error,
        planner.toast.addFailed,
        planner.toast.rateLimited,
      ),
    confirm,
  });

  return (
    <>
      {shown && (
        <LineBox
          {...line}
          label={strings.addTask}
          maxLength={2000}
          placeholder={strings.taskPlaceholder}
          onAdd={() => {
            const title = typed.current.trim();
            if (title) add(title);
          }}
        />
      )}
      {added && TaskCard && (
        <TaskCard
          entry={added.entry}
          key={added.key}
          returnFocus={line.inputRef}
          title={added.what}
          today={today}
          weekGoals={board?.week?.goals}
          onClose={() => {
            closing(added.entry);
            confirm(added.entry);
          }}
          onClosed={() => remove(added.entry)}
        />
      )}
    </>
  );
}

function SpendLine({ shown }: { shown: boolean }) {
  const strings = useCaptureStrings();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [invalid, setInvalid] = useState(false);
  const SpendCard = useCard(loadSpendCard);

  const create = async (ore: number) => {
    const { entry } = await moneyCreateEntryRequest({
      day: moneyToday(),
      kind: "spend",
      category: captureDefaultCategory,
      amount_ore: ore,
      note: "",
    });
    void queryClient.invalidateQueries({ queryKey: moneyQueryKeys.all });
    return entry.id;
  };
  const confirm = (entry: StepEntry, ore: number, income = false) => {
    const amount = captureAmountLabel(ore);
    stepEntryConfirm(
      entry,
      income ? strings.incomeAdded(amount) : strings.spendAdded(amount),
      { label: strings.open, onClick: () => void navigate({ to: "/money" }) },
    );
  };
  const { added, typed, line, add, closing, remove } = useLine<number>({
    hasCard: SpendCard !== null,
    create,
    describe: captureAmountLabel,
    failure: (error) => errorMessage(error, moneyStrings.notSaved),
    confirm,
  });

  return (
    <>
      {shown && (
        <LineBox
          {...line}
          decimal
          invalid={invalid}
          label={strings.addSpend}
          maxLength={40}
          placeholder={moneyStrings.amountPlaceholder}
          onAdd={() => {
            const ore = captureAmount(typed.current);
            if (ore === null) setInvalid(typed.current.trim() !== "");
            else add(ore);
          }}
          onChange={(value) => {
            line.onChange(value);
            setInvalid(false);
          }}
        />
      )}
      {added && SpendCard && (
        <SpendCard
          amountOre={added.what}
          entry={added.entry}
          key={added.key}
          returnFocus={line.inputRef}
          onClose={(income) => {
            closing(added.entry);
            confirm(added.entry, added.what, income);
          }}
          onClosed={() => remove(added.entry)}
        />
      )}
    </>
  );
}

// The shell of upstream's composer (memo-composer.tsx) as it stands at rest: the
// same border, corners and shadow, a 44px line and a 44px foot with the button.
function LineBox({
  value,
  placeholder,
  label,
  maxLength,
  decimal,
  invalid,
  inputRef,
  onChange,
  onEscape,
  onAdd,
}: {
  value: string;
  placeholder: string;
  label: string;
  maxLength: number;
  /** An amount: digits on a phone's keyboard. */
  decimal?: boolean;
  invalid?: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  onChange: (value: string) => void;
  onEscape: () => void;
  onAdd: () => void;
}) {
  useEffect(() => inputRef.current?.focus(), [inputRef]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onAdd();
  };

  return (
    <form
      className={cn(
        "paper flex w-full flex-col rounded-xl border border-border/80 bg-card shadow-xs motion-safe:transition-[border-color,box-shadow] motion-safe:duration-200 focus-within:border-[color-mix(in_oklch,var(--input),var(--foreground)_10%)] focus-within:shadow-md",
        invalid && "border-destructive! focus-within:border-destructive!",
      )}
      onSubmit={submit}
    >
      <input
        aria-invalid={invalid || undefined}
        aria-label={label}
        autoComplete="off"
        className="h-11 w-full min-w-0 bg-transparent px-4 pt-[7px] pb-[9px] text-base leading-7 outline-none placeholder:text-muted-foreground md:text-[15px]"
        data-testid="capture-input"
        enterKeyHint="send"
        id={captureLineId}
        inputMode={decimal ? "decimal" : undefined}
        maxLength={maxLength}
        placeholder={placeholder}
        ref={inputRef}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") onEscape();
        }}
      />
      <div className="flex h-11 items-center justify-end px-2.5">
        <SendButton
          canSubmit={value.trim() !== ""}
          label={label}
          testId="capture-send"
        />
      </div>
    </form>
  );
}
