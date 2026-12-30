import { MONEY_BILL_NAME_MAX, type MoneyBillDto } from "@flaremo/contracts";
import { PlusIcon, XIcon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { MoneyAmountField } from "./amount-field";
import {
  moneyCreateBillRequest,
  moneySetBillPaidRequest,
  moneyUpdateBillRequest,
} from "./api";
import { moneyFormat, moneyParseAmount } from "./model";
import { moneyStrings as s } from "./strings";
import { MONEY_COLUMNS } from "./table";
import type { MoneyWrite } from "./use-money-write";

// The bills of one cycle (fork-owned add-on, docs/fork-money-tracker.md): tick
// when paid, edit the amount, add or remove. A past cycle is read only. A paid
// bill has no remove button: its money counts, so untick it first.

function AddBill({ write }: { write: MoneyWrite }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [invalid, setInvalid] = useState(false);

  if (!open) {
    return (
      <Button
        aria-label={s.addBill}
        className="ml-5 size-10 text-muted-foreground"
        size="icon"
        type="button"
        variant="ghost"
        onClick={() => setOpen(true)}
      >
        <PlusIcon />
      </Button>
    );
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const ore = moneyParseAmount(amount);
    if (!name.trim() || !ore) {
      setInvalid(true);
      return;
    }
    const added = await write(() =>
      moneyCreateBillRequest({ name: name.trim(), amount_ore: ore }),
    );
    if (added) {
      setName("");
      setAmount("");
      setOpen(false);
    }
  };

  return (
    <form
      className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-2 pl-6"
      noValidate
      onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}
    >
      <Input
        aria-invalid={(invalid && !name.trim()) || undefined}
        aria-label={s.billName}
        autoComplete="off"
        autoFocus
        className="h-10 min-w-0 flex-1 basis-32"
        maxLength={MONEY_BILL_NAME_MAX}
        placeholder={s.billName}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <Input
        aria-invalid={(invalid && !moneyParseAmount(amount)) || undefined}
        aria-label={s.amount}
        autoComplete="off"
        className="h-10 w-26 text-right"
        inputMode="decimal"
        placeholder={s.amountPlaceholder}
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
      />
      <Button className="h-10" type="submit">
        {s.add}
      </Button>
    </form>
  );
}

export function MoneyBills({
  bills,
  cycleStart,
  readOnly,
  write,
}: {
  bills: MoneyBillDto[];
  cycleStart: string;
  readOnly: boolean;
  write: MoneyWrite;
}) {
  // Ticked boxes not yet confirmed by the server.
  const [pending, setPending] = useState<Record<string, boolean>>({});

  const tick = async (id: string, paid: boolean) => {
    setPending((now) => ({ ...now, [id]: paid }));
    await write(() => moneySetBillPaidRequest(id, cycleStart, paid));
    setPending(({ [id]: _done, ...rest }) => rest);
  };

  return (
    <>
      <ul>
        {bills.map((bill) => {
          const paid = pending[bill.id] ?? bill.paid;
          return (
            <li
              className={cn(
                MONEY_COLUMNS,
                "min-h-12 border-t border-border/60 text-[15px]",
              )}
              data-bill={bill.name}
              key={bill.id}
            >
              <span className="col-span-2 flex min-w-0 items-center gap-1 pl-6">
                <label className="flex min-h-11 min-w-0 flex-1 items-center gap-3">
                  <input
                    checked={paid}
                    className="size-5 shrink-0 accent-primary"
                    disabled={readOnly}
                    type="checkbox"
                    onChange={(event) =>
                      void tick(bill.id, event.target.checked)
                    }
                  />
                  <span
                    className={cn(
                      "truncate",
                      paid && "text-muted-foreground line-through",
                    )}
                  >
                    {bill.name}
                  </span>
                </label>
                {!readOnly && !paid && !bill.archived ? (
                  <Button
                    aria-label={s.removeNamed(bill.name)}
                    className="size-9 shrink-0 text-muted-foreground hover:text-destructive"
                    size="icon"
                    type="button"
                    variant="ghost"
                    onClick={() =>
                      void write(() =>
                        moneyUpdateBillRequest(bill.id, { archived: true }),
                      )
                    }
                  >
                    <XIcon />
                  </Button>
                ) : null}
              </span>
              <span className="text-right tabular-nums" data-paid>
                {paid ? moneyFormat(bill.amount_ore) : ""}
              </span>
              {readOnly ? (
                <span className="pr-2.5 text-right tabular-nums">
                  {moneyFormat(bill.amount_ore)}
                </span>
              ) : (
                <MoneyAmountField
                  className="w-full"
                  label={s.billAmount(bill.name)}
                  min={1}
                  value={bill.amount_ore}
                  onSave={(ore) =>
                    write(() =>
                      moneyUpdateBillRequest(bill.id, { amount_ore: ore }),
                    )
                  }
                />
              )}
            </li>
          );
        })}
      </ul>
      {!readOnly && <AddBill write={write} />}
    </>
  );
}
