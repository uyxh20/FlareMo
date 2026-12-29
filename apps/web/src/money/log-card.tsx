import {
  MONEY_NOTE_MAX,
  type MoneyEntryDto,
  moneyCategories,
} from "@flaremo/contracts";
import { XIcon } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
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
import type { MoneyWrite } from "./use-money-write";

// Logging one thing on the selected day, and the day's entries (fork-owned
// add-on, docs/fork-money-tracker.md). The typed values live here and in the
// parent's `editing`, so a refetch never touches them.

const CHOICES = [...moneyCategories, "income"] as const;
type Choice = (typeof CHOICES)[number];

const choiceOf = (entry: MoneyEntryDto): Choice => entry.category ?? "income";

export function MoneyLogCard({
  day,
  entries,
  editing,
  onEdit,
  undoId,
  onUndoId,
  write,
}: {
  day: string;
  /** The selected day's entries. */
  entries: MoneyEntryDto[];
  editing: MoneyEntryDto | null;
  onEdit: (entry: MoneyEntryDto | null) => void;
  /** The entry just removed, offered back until the next action. */
  undoId: string | null;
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

  const remove = async (entry: MoneyEntryDto) => {
    if (editing?.id === entry.id) onEdit(null);
    onUndoId(null);
    if (await write(() => moneyDeleteEntryRequest(entry.id))) {
      onUndoId(entry.id);
    }
  };

  return (
    <section className="flex min-w-0 flex-col gap-2.5 rounded-xl border border-border/60 bg-card p-4">
      <h2 className="text-base font-semibold tracking-tight">
        {moneyDayLabel(day)}
      </h2>
      <form className="flex flex-col gap-2.5" noValidate onSubmit={submit}>
        <Input
          aria-invalid={invalid || undefined}
          aria-label={s.amount}
          autoComplete="off"
          className="h-14 text-2xl font-semibold tabular-nums placeholder:font-normal md:text-2xl"
          inputMode="decimal"
          placeholder={s.amountPlaceholder}
          ref={amountRef}
          value={amount}
          onChange={(event) => {
            setAmount(event.target.value);
            setInvalid(false);
          }}
        />
        <fieldset className="grid grid-cols-2 gap-1.5 @[30rem]:grid-cols-4">
          <legend className="sr-only">{s.category}</legend>
          {CHOICES.map((value) => (
            <label
              className={cn(
                "flex h-11 cursor-pointer items-center justify-center rounded-lg border px-1 text-sm whitespace-nowrap has-focus-visible:ring-3 has-focus-visible:ring-ring/40",
                choice === value
                  ? "border-foreground font-semibold ring-1 ring-foreground"
                  : "border-border hover:bg-muted",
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
        <Input
          aria-label={s.description}
          autoComplete="off"
          className="h-11"
          maxLength={MONEY_NOTE_MAX}
          placeholder={s.description}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <Button className="h-11" type="submit">
          {editing ? s.save : s.add}
        </Button>
      </form>
      {entries.length > 0 && (
        <ul>
          {entries.map((entry) => {
            const name = entry.note || s[choiceOf(entry)];
            return (
              <li
                className="flex items-center gap-1 border-t border-border/60"
                key={entry.id}
              >
                <button
                  className={cn(
                    "flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                    editing?.id === entry.id && "font-semibold",
                  )}
                  type="button"
                  onClick={() => {
                    onUndoId(null);
                    onEdit(editing?.id === entry.id ? null : entry);
                  }}
                >
                  <span className="min-w-0 flex-1 truncate">{name}</span>
                  {entry.note && (
                    <span className="text-xs whitespace-nowrap text-muted-foreground">
                      {s[choiceOf(entry)]}
                    </span>
                  )}
                  <span className="font-semibold tabular-nums">
                    {entry.kind === "income" ? "+" : ""}
                    {moneyFormat(entry.amount_ore)}
                  </span>
                </button>
                <Button
                  aria-label={s.removeNamed(name)}
                  className="size-10 text-muted-foreground hover:text-destructive"
                  size="icon"
                  type="button"
                  variant="ghost"
                  onClick={() => void remove(entry)}
                >
                  <XIcon />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {undoId && (
        <Button
          className="h-10 self-start"
          type="button"
          variant="outline"
          onClick={() => {
            onUndoId(null);
            void write(() => moneyRestoreEntryRequest(undoId));
          }}
        >
          {s.undo}
        </Button>
      )}
    </section>
  );
}
