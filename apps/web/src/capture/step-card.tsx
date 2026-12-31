import { XIcon } from "lucide-react";
import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useForkPhone } from "@/fork/use-phone";
import { cn } from "@/lib/utils";
import {
  type StepRowState,
  type StepState,
  stepBack,
  stepButton,
  stepIsDay,
  stepMove,
  stepNext,
  stepReopen,
  stepRowState,
  stepStart,
} from "./step-model";
import { useCaptureStrings } from "./strings";

// The step card (fork-owned, docs/fork-customizations.md "One writing box and a
// slim sidebar"): after something is added, one question at a time about it. What
// was added is already being saved, so every question can be skipped and the card can
// be closed at any point. It knows nothing about tasks or money: it draws `rows`
// and reports each answer.
//
// Keys: Up and Down move through the options, Enter chooses (or skips when none
// is highlighted), Shift+Tab goes back a row, Escape closes. In a text field Enter
// moves on; Shift+Enter is a new line where there can be one.

export type StepOption = {
  value: string;
  content: ReactNode;
  /** Small text at the end of the row: a date. */
  hint?: string;
};

export type StepRow = { key: string; icon?: ReactNode; label: string } & (
  | {
      kind: "choice";
      options: readonly StepOption[];
      /** Shown when there is nothing to choose from. */
      empty?: string;
      /** Adds "Pick a date…", and names a day picked that way. */
      dayLabel?: (day: string) => string;
    }
  | {
      kind: "text";
      placeholder: string;
      maxLength: number;
      multiline?: boolean;
    }
);

const ROW_HEAD =
  "grid min-h-10 w-full grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-x-3 text-start sm:grid-cols-[7.5rem_minmax(0,1fr)]";
const OPTION =
  "flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-start text-[15px] hover:bg-muted/60 data-active:bg-muted max-md:min-h-11";

/** How much of the window's foot the phone's keyboard covers, in px. */
function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      const hidden = window.innerHeight - viewport.height - viewport.offsetTop;
      // Browser bars account for a few px; a keyboard for far more.
      setInset(viewport.scale === 1 && hidden > 80 ? Math.round(hidden) : 0);
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);
  return inset;
}

/** Focuses a row's control when the row opens, with the caret after its text. */
function focusControl(element: HTMLElement | null) {
  if (!element) return;
  element.focus();
  if (element instanceof HTMLTextAreaElement) {
    element.setSelectionRange(element.value.length, element.value.length);
  }
}

/** The date field opens its calendar as it appears. */
function focusDate(element: HTMLInputElement | null) {
  if (!element) return;
  element.focus();
  try {
    element.showPicker?.();
  } catch {
    // No picker here, or no tap behind it: the field still takes typing.
  }
}

export function StepCard({
  kind,
  title,
  rows,
  returnFocus,
  onAnswer,
  onClose,
  onClosed,
}: {
  kind: "task" | "spend";
  title: string;
  rows: readonly StepRow[];
  /** Where the focus goes when the card closes. */
  returnFocus: RefObject<HTMLElement | null>;
  /** A row's answer changed; null when it was emptied. */
  onAnswer: (key: string, value: string | null) => void;
  /** The card is closing; every answer has been reported. */
  onClose: () => void;
  /** The card has left the screen and can be unmounted. */
  onClosed: () => void;
}) {
  const strings = useCaptureStrings();
  const phone = useForkPhone();
  const keyboard = useKeyboardInset();
  const listId = useId();
  const listRef = useRef<HTMLDivElement | null>(null);
  // One function for every render: a new one would take the focus again each time
  // the card is drawn, also while it fades out behind the box.
  const listOpened = useCallback((element: HTMLDivElement | null) => {
    listRef.current = element;
    focusControl(element);
  }, []);
  const [open, setOpen] = useState(true);
  const [steps, setSteps] = useState<StepState>(() => stepStart(rows.length));
  const [answers, setAnswers] = useState<Record<string, string>>({});
  /** The open row's typed text or picked date, saved when the row is left. */
  const [draft, setDraft] = useState("");
  /** The highlighted option; -1 until an arrow key is pressed. */
  const [active, setActive] = useState(-1);
  const [picking, setPicking] = useState(false);

  const row = rows[steps.open];
  if (!row) return null;
  const optionCount =
    row.kind === "choice" ? row.options.length + (row.dayLabel ? 1 : 0) : 0;
  const answered =
    row.kind === "text"
      ? draft.trim() !== ""
      : picking
        ? stepIsDay(draft)
        : answers[row.key] !== undefined;

  const answer = (value: string | null) => {
    if ((answers[row.key] ?? null) === value) return;
    setAnswers((current) => {
      const { [row.key]: _, ...rest } = current;
      return value === null ? rest : { ...rest, [row.key]: value };
    });
    onAnswer(row.key, value);
  };
  /** Keeps what was typed in the open row before anything closes it. */
  const keepDraft = () => {
    if (row.kind === "text") answer(draft.trim() || null);
    else if (picking && draft === "") answer(null);
    else if (picking && stepIsDay(draft)) answer(draft);
  };

  const show = (next: StepState) => {
    const target = rows[next.open];
    if (!target || next.open === steps.open) return;
    const saved = answers[target.key];
    const index =
      target.kind === "choice"
        ? target.options.findIndex((option) => option.value === saved)
        : -1;
    const ownDay =
      target.kind === "choice" && saved !== undefined && index === -1;
    setSteps(next);
    setActive(index);
    setPicking(ownDay);
    setDraft(target.kind === "text" || ownDay ? (saved ?? "") : "");
  };
  /**
   * The focus is back in the box before this returns, not after the card has
   * faded: whatever is typed next belongs there.
   */
  const leave = () => {
    if (!open) return;
    flushSync(() => setOpen(false));
    // Not on a phone: focus there brings the keyboard back up over the page.
    if (!phone) returnFocus.current?.focus();
    onClose();
  };
  const close = () => {
    if (!open) return;
    keepDraft();
    leave();
  };
  /** On to the next question, or out after the last one. */
  const advance = () => {
    const next = stepNext(steps);
    if (next) show(next);
    else leave();
  };
  const moveOn = () => {
    keepDraft();
    advance();
  };
  const choose = (index: number) => {
    if (row.kind !== "choice") return;
    const option = row.options[index];
    if (option) {
      answer(option.value);
      advance();
    } else if (row.dayLabel) {
      setPicking(true);
      setDraft(answers[row.key] ?? "");
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Tab" && event.shiftKey) {
      event.preventDefault();
      keepDraft();
      show(stepBack(steps));
      return;
    }
    const listing = row.kind === "choice" && !picking;
    if (listing && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      event.preventDefault();
      const next = stepMove(
        active,
        optionCount,
        event.key === "ArrowDown" ? 1 : -1,
      );
      setActive(next);
      listRef.current?.focus();
      document
        .getElementById(`${listId}-${next}`)
        ?.scrollIntoView?.({ block: "nearest" });
      return;
    }
    if (event.key !== "Enter") return;
    // A focused button does what it says.
    if (event.target instanceof Element && event.target.closest("button")) {
      return;
    }
    if (event.shiftKey && row.kind === "text" && row.multiline) return;
    event.preventDefault();
    // The Enter that added the task may still be held down.
    if (event.repeat) return;
    if (listing && active >= 0) choose(active);
    else moveOn();
  };

  const shown = (shownRow: StepRow): ReactNode => {
    const value = answers[shownRow.key];
    if (value === undefined) return null;
    if (shownRow.kind === "text") return value;
    return (
      shownRow.options.find((option) => option.value === value)?.content ??
      shownRow.dayLabel?.(value)
    );
  };

  const control = (): ReactNode => {
    if (row.kind === "text") {
      const field = {
        "aria-label": row.label,
        className:
          "border-transparent bg-muted/60 text-base focus-visible:border-border focus-visible:ring-0 md:text-[15px] dark:bg-muted/60",
        maxLength: row.maxLength,
        placeholder: row.placeholder,
        ref: focusControl,
        value: draft,
      };
      return row.multiline ? (
        <Textarea
          {...field}
          className={cn(field.className, "max-h-60 min-h-22 resize-none")}
          onChange={(event) => setDraft(event.target.value)}
        />
      ) : (
        <Input
          {...field}
          autoComplete="off"
          className={cn(field.className, "h-11")}
          onChange={(event) => setDraft(event.target.value)}
        />
      );
    }
    if (picking) {
      return (
        <Input
          aria-label={row.label}
          className="h-11 w-48 border-input text-base md:text-[15px]"
          ref={focusDate}
          type="date"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
      );
    }
    const options: StepOption[] = row.dayLabel
      ? [...row.options, { value: "", content: strings.pickDate }]
      : [...row.options];
    return (
      <div
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        aria-label={row.label}
        className="-mx-3 flex flex-col outline-none"
        ref={listOpened}
        role="listbox"
        tabIndex={0}
      >
        {options.map((option, index) => (
          // biome-ignore lint/a11y/useKeyWithClickEvents: the listbox holds the focus and handles the keys
          // biome-ignore lint/a11y/useFocusableInteractive: aria-activedescendant points at the option
          <div
            aria-selected={
              option.value !== "" && option.value === answers[row.key]
            }
            className={OPTION}
            data-active={index === active ? "" : undefined}
            data-testid="step-option"
            id={`${listId}-${index}`}
            key={option.value}
            role="option"
            onClick={() => choose(index)}
          >
            <span className="flex min-w-0 flex-1 items-center gap-2">
              {option.content}
            </span>
            {option.hint && (
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                {option.hint}
              </span>
            )}
          </div>
        ))}
        {options.length === 0 && row.empty && (
          <p className="px-3 py-2 text-sm text-muted-foreground">{row.empty}</p>
        )}
      </div>
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
      }}
      onOpenChangeComplete={(next) => {
        if (!next) onClosed();
      }}
    >
      <DialogContent
        className={cn(
          "flex flex-col gap-0 p-0",
          phone
            ? "top-auto bottom-(--step-keyboard) left-0 max-h-[calc(100dvh-var(--step-keyboard)-1.5rem)] w-full max-w-none translate-x-0 translate-y-0 rounded-b-none data-open:slide-in-from-bottom-8 data-open:zoom-in-100 data-closed:slide-out-to-bottom-8 data-closed:zoom-out-100"
            : "top-[14vh] max-h-[78vh] translate-y-0 sm:max-w-[30rem]",
        )}
        data-kind={kind}
        data-testid="step-card"
        finalFocus={false}
        initialFocus={false}
        showCloseButton={false}
        style={{ "--step-keyboard": `${keyboard}px` } as CSSProperties}
        onKeyDown={onKeyDown}
      >
        <header className="flex items-start gap-3 ps-5 pe-3 pt-4 pb-2">
          <DialogTitle className="line-clamp-3 min-w-0 flex-1 pt-1 text-lg leading-snug font-semibold tracking-tight break-words">
            {title}
          </DialogTitle>
          <Button
            aria-label={strings.close}
            className="shrink-0 text-muted-foreground max-md:size-10"
            data-testid="step-close"
            size="icon-sm"
            variant="ghost"
            onClick={close}
          >
            <XIcon />
          </Button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5">
          {rows.map((item, index) => {
            const state = stepRowState(steps, index);
            return (
              <div
                data-state={state}
                data-step={item.key}
                data-testid="step-row"
                key={item.key}
              >
                <RowHead
                  answer={state === "open" ? null : shown(item)}
                  row={item}
                  state={state}
                  onOpen={() => {
                    keepDraft();
                    show(stepReopen(steps, index));
                  }}
                />
                {state === "open" && <div className="pb-2">{control()}</div>}
              </div>
            );
          })}
        </div>
        <footer
          className={cn(
            "flex justify-end px-5 pt-2 pb-4",
            phone &&
              keyboard === 0 &&
              "pb-[max(1rem,env(safe-area-inset-bottom))]",
          )}
        >
          <Button
            className="min-w-16 max-md:h-11 max-md:min-w-20"
            data-testid="step-next"
            variant="secondary"
            onClick={moveOn}
          >
            {strings[stepButton(steps, answered)]}
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}

/** A row's icon and name, with its answer once it is behind. */
function RowHead({
  row,
  state,
  answer,
  onOpen,
}: {
  row: StepRow;
  state: StepRowState;
  answer: ReactNode;
  onOpen: () => void;
}) {
  const inner = (
    <>
      <span className="flex min-w-0 items-center gap-2 text-[13px] text-muted-foreground [&>svg]:size-3.5 [&>svg]:shrink-0">
        {row.icon}
        <span className="truncate">{row.label}</span>
      </span>
      <span className="flex min-w-0 items-center gap-2 text-[15px] [&>span:last-child]:truncate">
        {typeof answer === "string" ? <span>{answer}</span> : answer}
      </span>
    </>
  );
  return state === "done" ? (
    <button
      className={cn(
        ROW_HEAD,
        "-mx-3 w-[calc(100%+1.5rem)] cursor-pointer rounded-lg px-3 outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring/50 max-md:min-h-11",
      )}
      type="button"
      onClick={onOpen}
    >
      {inner}
    </button>
  ) : (
    <div className={cn(ROW_HEAD, state === "todo" && "opacity-45")}>
      {inner}
    </div>
  );
}
