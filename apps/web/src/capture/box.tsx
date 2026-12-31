import { moneyToday, plannerTodoMarker } from "@flaremo/contracts";
import { useQueryClient } from "@tanstack/react-query";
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
import { captureAmount, captureDefaultCategory } from "./spend-model";
import { captureMode, captureTaskWindow } from "./store";
import { useCaptureStrings } from "./strings";
import { useCaptureBoard } from "./use-board";

// The one writing box on the Notes page (fork-owned, docs/fork-customizations.md
// "One writing box and a slim sidebar"). Note is upstream's composer, untouched;
// Task and Spend are one line in the same shell. Pressing Add saves at once, then
// the step card asks the rest.

const loadTaskCard = () => import("./task-card");
const loadSpendCard = () => import("./spend-card");
const TaskCard = lazy(loadTaskCard);
const SpendCard = lazy(loadSpendCard);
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

function TaskLine({ shown }: { shown: boolean }) {
  const strings = useCaptureStrings();
  const planner = usePlannerStrings();
  const queryClient = useQueryClient();
  const { today, board } = useCaptureBoard();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [added, setAdded] = useState<{ id: string; title: string } | null>(
    null,
  );
  useEffect(() => {
    if (shown) void loadTaskCard();
  }, [shown]);

  const add = async () => {
    const title = text.trim();
    if (!title) return;
    const plan = plannerTodoMarker(today);
    try {
      const { task, plan_error } = await plannerCreateTaskRequest({
        title,
        today,
        column: "todo",
        plan,
      });
      toast.dismiss(); // an older one would sit on the card on a phone
      setText("");
      setAdded({ id: task.id, title: task.title });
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
    } catch (error) {
      toast.error(
        plannerErrorMessage(
          error,
          planner.toast.addFailed,
          planner.toast.rateLimited,
        ),
      );
    }
  };

  return (
    <>
      {shown && (
        <LineBox
          canSend={text.trim() !== ""}
          inputRef={inputRef}
          label={strings.addTask}
          maxLength={2000}
          placeholder={strings.taskPlaceholder}
          value={text}
          onAdd={add}
          onChange={setText}
        />
      )}
      {added && (
        <Suspense fallback={null}>
          <TaskCard
            key={added.id}
            returnFocus={inputRef}
            task={added}
            today={today}
            weekGoals={board?.week?.goals}
            onClosed={() => setAdded(null)}
          />
        </Suspense>
      )}
    </>
  );
}

function SpendLine({ shown }: { shown: boolean }) {
  const strings = useCaptureStrings();
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [added, setAdded] = useState<{ id: string; amountOre: number } | null>(
    null,
  );
  useEffect(() => {
    if (shown) void loadSpendCard();
  }, [shown]);

  const add = async () => {
    const ore = captureAmount(text);
    if (ore === null) {
      setInvalid(text.trim() !== "");
      return;
    }
    try {
      const { entry } = await moneyCreateEntryRequest({
        day: moneyToday(),
        kind: "spend",
        category: captureDefaultCategory,
        amount_ore: ore,
        note: "",
      });
      toast.dismiss(); // an older one would sit on the card on a phone
      setText("");
      setAdded({ id: entry.id, amountOre: entry.amount_ore });
      void queryClient.invalidateQueries({ queryKey: moneyQueryKeys.all });
    } catch (error) {
      // The amount stays in the box.
      toast.error(errorMessage(error, moneyStrings.notSaved));
    }
  };

  return (
    <>
      {shown && (
        <LineBox
          canSend={text.trim() !== ""}
          decimal
          inputRef={inputRef}
          invalid={invalid}
          label={strings.addSpend}
          maxLength={40}
          placeholder={moneyStrings.amountPlaceholder}
          value={text}
          onAdd={add}
          onChange={(value) => {
            setText(value);
            setInvalid(false);
          }}
        />
      )}
      {added && (
        <Suspense fallback={null}>
          <SpendCard
            entry={added}
            key={added.id}
            returnFocus={inputRef}
            onClosed={() => setAdded(null)}
          />
        </Suspense>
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
  canSend,
  decimal,
  invalid,
  inputRef,
  onChange,
  onAdd,
}: {
  value: string;
  placeholder: string;
  label: string;
  maxLength: number;
  canSend: boolean;
  /** An amount: digits on a phone's keyboard. */
  decimal?: boolean;
  invalid?: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  onChange: (value: string) => void;
  onAdd: () => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  useEffect(() => inputRef.current?.focus(), [inputRef]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    // One press, one entry, however fast Enter repeats.
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    await onAdd();
    busy.current = false;
    setPending(false);
  };

  return (
    <form
      className={cn(
        "paper flex w-full flex-col rounded-xl border border-border/80 bg-card shadow-xs motion-safe:transition-[border-color,box-shadow] motion-safe:duration-200 focus-within:border-[color-mix(in_oklch,var(--input),var(--foreground)_10%)] focus-within:shadow-md",
        invalid && "border-destructive! focus-within:border-destructive!",
      )}
      onSubmit={(event) => void submit(event)}
    >
      <input
        aria-invalid={invalid || undefined}
        aria-label={label}
        autoComplete="off"
        className="h-11 w-full min-w-0 bg-transparent px-4 pt-2 pb-1 text-base leading-7 outline-none placeholder:text-muted-foreground md:text-[15px]"
        data-testid="capture-input"
        enterKeyHint="send"
        inputMode={decimal ? "decimal" : undefined}
        maxLength={maxLength}
        placeholder={placeholder}
        readOnly={pending}
        ref={inputRef}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <div className="flex h-11 items-center justify-end px-2.5">
        <SendButton
          canSubmit={canSend}
          isPending={pending}
          label={label}
          testId="capture-send"
        />
      </div>
    </form>
  );
}
