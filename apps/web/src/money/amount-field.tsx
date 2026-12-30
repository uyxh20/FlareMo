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
  inline,
}: {
  /** Øre; null shows an empty field. */
  value: number | null;
  label: string;
  id?: string;
  /** The smallest amount accepted, in øre. */
  min?: number;
  onSave: (ore: number) => Promise<unknown>;
  className?: string;
  /**
   * Reads as plain text until hovered or focused, and an amount left as it was
   * sends nothing. (Elsewhere the same figure typed again is a new save: a
   * bank balance that has not moved.)
   */
  inline?: boolean;
}) {
  // What the owner typed, kept until the save has come back.
  const [draft, setDraft] = useState<string | null>(null);

  const commit = async () => {
    if (draft === null) return;
    const ore = moneyParseAmount(draft);
    const same =
      inline &&
      value !== null &&
      (ore === value || draft.trim() === moneyFormat(value));
    if (ore === null || ore < min || same) {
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
      className={cn(
        "h-10 text-right tabular-nums",
        inline &&
          "h-9 rounded-none border-0 border-b-2 border-transparent bg-transparent px-0 font-semibold shadow-none hover:border-border focus-visible:border-foreground focus-visible:ring-0 md:text-[15px] dark:bg-transparent",
        className,
      )}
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
