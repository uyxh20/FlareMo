import {
  MONEY_NOTE_MAX,
  type MoneyEntryDto,
  moneyCategories,
} from "@flaremo/contracts";
import { XIcon } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MoneyAmountField } from "./amount-field";
import {
  moneyCreateEntryRequest,
  moneyDeleteEntryRequest,
  moneyRestoreEntryRequest,
  moneyUpdateEntryRequest,
} from "./api";
import {
  moneyDayLabel,
  moneyFormat,
  moneyInputValue,
  moneyParseAmount,
} from "./model";
import { moneyStrings as s } from "./strings";
import { MONEY_COLUMNS, MoneyLine } from "./table";
import type { MoneyWrite } from "./use-money-write";

// Logging one thing on the selected day, and the day's entries (fork-owned
// add-on, docs/fork-money-tracker.md). The typed values live here and in the
// parent's `editing`, so a refetch never touches them. The day's entries sit in
// the page's columns: each amount under Spent.

const CHOICES = [...moneyCategories, "income"] as const;
type Choice = (typeof CHOICES)[number];

const choiceOf = (entry: MoneyEntryDto): Choice => entry.category ?? "income";

// A field with no box: a line under it only while it has the focus. The line's
// room is always there, so nothing jumps.
const LINE_FIELD =
  "h-11 w-full min-w-0 rounded-none border-0 border-b-2 border-transparent bg-transparent p-0 outline-none placeholder:text-muted-foreground focus:border-foreground aria-invalid:border-destructive focus:aria-invalid:border-destructive";

export function MoneyLogForm({
  day,
  editing,
  onEdit,
  onUndoId,
  write,
}: {
  day: string;
  editing: MoneyEntryDto | null;
  onEdit: (entry: MoneyEntryDto | null) => void;
  onUndoId: (id: string | null) => void;
  write: MoneyWrite;
}) {
  const [amount, setAmount] = useState("");
  const [choice, setChoice] = useState<Choice>("splurge");
  const [note, setNote] = useState("");
  const [invalid, setInvalid] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);

  const clear = () => {
    setAmount("");
    setChoice("splurge");
    setNote("");
    setInvalid(false);
  };

  // Loads the entry being edited into the form; empties it when that ends.
  const loaded = useRef<string | null>(null);
  useEffect(() => {
    if (editing && loaded.current !== editing.id) {
      loaded.current = editing.id;
      setAmount(moneyInputValue(editing.amount_ore));
      setChoice(choiceOf(editing));
      setNote(editing.note);
      setInvalid(false);
      amountRef.current?.focus();
    } else if (!editing && loaded.current !== null) {
      loaded.current = null;
      setAmount("");
      setChoice("splurge");
      setNote("");
      setInvalid(false);
    }
  }, [editing]);

  useEffect(() => {
    if (!editing) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === "Escape") onEdit(null);
    };
    document.addEventListener("keydown", cancel);
    return () => document.removeEventListener("keydown", cancel);
  }, [editing, onEdit]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const ore = moneyParseAmount(amount);
    if (!ore) {
      setInvalid(true);
      amountRef.current?.focus();
      return;
    }
    const values = {
      day,
      kind: choice === "income" ? ("income" as const) : ("spend" as const),
      category: choice === "income" ? null : choice,
      amount_ore: ore,
      note: note.trim(),
    };
    const typed = { amount, choice, note };
    const id = editing?.id;
    // Cleared at once, ready for the next one; given back if saving fails.
    clear();
    onUndoId(null);
    // Ready for the next one; done here, in the tap, so a phone keeps its keys.
    if (!id) amountRef.current?.focus();
    if (id) {
      loaded.current = null;
      onEdit(null);
    }
    const saved = await write(() =>
      id
        ? moneyUpdateEntryRequest(id, values)
        : moneyCreateEntryRequest(values),
    );
    if (!saved) {
      setAmount((now) => now || typed.amount);
      setNote((now) => now || typed.note);
      setChoice(typed.choice);
    }
  };

  return (
    <form
      className="flex min-w-0 flex-col gap-2"
      data-testid="money-log"
      noValidate
      onSubmit={submit}
    >
      <div className="grid grid-cols-[minmax(0,6rem)_minmax(0,1fr)_auto] items-center gap-3 @[30rem]:grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_auto]">
        <input
          aria-invalid={invalid || undefined}
          aria-label={s.amount}
          autoComplete="off"
          className={cn(
            LINE_FIELD,
            "text-xl font-semibold tabular-nums placeholder:font-normal",
          )}
          inputMode="decimal"
          placeholder={s.amountPlaceholder}
          ref={amountRef}
          value={amount}
          onChange={(event) => {
            setAmount(event.target.value);
            setInvalid(false);
          }}
        />
        <input
          aria-label={s.description}
          autoComplete="off"
          className={cn(LINE_FIELD, "truncate text-base")}
          maxLength={MONEY_NOTE_MAX}
          placeholder={s.description}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <button
          className="h-11 border-b-2 border-foreground px-0.5 font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring"
          type="submit"
        >
          {editing ? s.save : s.add}
        </button>
      </div>
      <fieldset className="flex min-w-0 justify-between @[30rem]:justify-start @[30rem]:gap-x-[1.125rem]">
        <legend className="sr-only">{s.category}</legend>
        {CHOICES.map((value) => (
          <label
            className={cn(
              "flex h-11 cursor-pointer items-center justify-center border-b-2 px-0.5 text-sm whitespace-nowrap has-focus-visible:ring-2 has-focus-visible:ring-ring @[30rem]:text-[15px]",
              choice === value
                ? "border-foreground font-semibold"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
            key={value}
          >
            <input
              checked={choice === value}
              className="sr-only"
              name="money-category"
              type="radio"
              value={value}
              onChange={() => setChoice(value)}
            />
            {s[value]}
          </label>
        ))}
      </fieldset>
    </form>
  );
}

/**
 * The selected day's entries. An amount is edited where it stands; tap the rest
 * of the line to edit the entry in the form.
 */
export function MoneyDayList({
  day,
  entries,
  editing,
  onEdit,
  undoId,
  onUndoId,
  write,
}: {
  day: string;
  entries: MoneyEntryDto[];
  editing: MoneyEntryDto | null;
  onEdit: (entry: MoneyEntryDto | null) => void;
  /** The entry just removed, offered back until the next action. */
  undoId: string | null;
  onUndoId: (id: string | null) => void;
  write: MoneyWrite;
}) {
  const remove = async (entry: MoneyEntryDto) => {
    if (editing?.id === entry.id) onEdit(null);
    onUndoId(null);
    if (await write(() => moneyDeleteEntryRequest(entry.id))) {
      onUndoId(entry.id);
    }
  };
  const changeAmount = (entry: MoneyEntryDto, amountOre: number) => {
    // The form holds the old amount: saving it would put that back.
    if (editing?.id === entry.id) onEdit(null);
    onUndoId(null);
    return write(() =>
      moneyUpdateEntryRequest(entry.id, {
        day: entry.day,
        kind: entry.kind,
        category: entry.category,
        amount_ore: amountOre,
        note: entry.note,
      }),
    );
  };
  const spent = entries
    .filter((entry) => entry.kind === "spend")
    .reduce((sum, entry) => sum + entry.amount_ore, 0);
  return (
    <section data-testid="money-day">
      <div
        className={cn(MONEY_COLUMNS, "min-h-10 text-sm text-muted-foreground")}
      >
        <h2 className="col-span-2 truncate pl-6 text-base font-semibold text-foreground">
          {moneyDayLabel(day)}
        </h2>
        <span className="text-right">{s.spentColumn}</span>
        <span />
      </div>
      {entries.map((entry) => {
        const name = entry.note || s[choiceOf(entry)];
        return (
          <MoneyLine
            amount={
              <span className="flex items-center justify-end font-semibold">
                {entry.kind === "income" ? "+" : ""}
                <MoneyAmountField
                  className={cn(
                    "min-w-0",
                    entry.kind === "income" && "field-sizing-content w-auto",
                  )}
                  inline
                  label={s.amountOf(name)}
                  min={1}
                  value={entry.amount_ore}
                  onSave={(ore) => changeAmount(entry, ore)}
                />
              </span>
            }
            amountOutside
            current={editing?.id === entry.id}
            first={name}
            key={entry.id}
            last={
              <Button
                aria-label={s.removeNamed(name)}
                className="size-9 text-muted-foreground hover:text-destructive"
                size="icon"
                type="button"
                variant="ghost"
                onClick={() => void remove(entry)}
              >
                <XIcon />
              </Button>
            }
            second={
              <span className="text-muted-foreground">
                {s[choiceOf(entry)]}
              </span>
            }
            onClick={() => {
              onUndoId(null);
              onEdit(editing?.id === entry.id ? null : entry);
            }}
          />
        );
      })}
      <MoneyLine
        amount={<span className="font-semibold">{moneyFormat(spent)}</span>}
        className="text-muted-foreground"
        first={s.dayTotal}
        last={
          undoId ? (
            <Button
              className="h-9"
              type="button"
              variant="outline"
              onClick={() => {
                onUndoId(null);
                void write(() => moneyRestoreEntryRequest(undoId));
              }}
            >
              {s.undo}
            </Button>
          ) : null
        }
      />
    </section>
  );
}
