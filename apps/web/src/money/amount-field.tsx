import { useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { moneyFormat, moneyParseAmount } from "./model";

// An amount that is edited in place (fork-owned add-on,
// docs/fork-money-tracker.md): a target, a bill, the bank balance. It saves on
// Enter or on leaving the field, and only what was typed: an untouched field
// never writes its rounded display back. Anything unreadable reverts.

export function MoneyAmountField({
  value,
  label,
  id,
  min = 0,
  onSave,
  className,
}: {
  /** Øre; null shows an empty field. */
  value: number | null;
  label: string;
  id?: string;
  /** The smallest amount accepted, in øre. */
  min?: number;
  onSave: (ore: number) => Promise<unknown>;
  className?: string;
}) {
  // What the owner typed, kept until the save has come back.
  const [draft, setDraft] = useState<string | null>(null);

  const commit = async () => {
    if (draft === null) return;
    const ore = moneyParseAmount(draft);
    if (ore === null || ore < min) {
      setDraft(null);
      return;
    }
    const sent = moneyFormat(ore);
    setDraft(sent);
    await onSave(ore);
    // Typed again while saving: leave that for the next save.
    setDraft((now) => (now === sent ? null : now));
  };

  return (
    <Input
      aria-label={label}
      autoComplete="off"
      className={cn("h-10 text-right tabular-nums", className)}
      id={id}
      inputMode="decimal"
      value={draft ?? (value === null ? "" : moneyFormat(value))}
      onBlur={() => void commit()}
      onChange={(event) => setDraft(event.target.value)}
      onFocus={(event) => event.target.select()}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") setDraft(null);
      }}
    />
  );
}
