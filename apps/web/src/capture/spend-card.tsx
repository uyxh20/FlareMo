import { MONEY_NOTE_MAX, type MoneyEntryPatch } from "@flaremo/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type RefObject, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { moneyUpdateEntryRequest } from "@/money/api";
import { moneyQueryKeys } from "@/money/query-keys";
import { moneyStrings } from "@/money/strings";
import { createStepSaver } from "./saver";
import {
  captureAmountLabel,
  captureCategories,
  captureCategoryPatch,
} from "./spend-model";
import { StepCard, type StepRow } from "./step-card";
import { useCaptureStrings } from "./strings";

// The step card of a spend that was just logged (fork-owned,
// docs/fork-customizations.md "One writing box and a slim sidebar"): what for, and
// which category. The entry was saved under Other when Add was pressed, so
// closing the card early never loses the amount; each answer updates that one
// entry, so it is never logged twice.

export default function CaptureSpendCard({
  entry,
  returnFocus,
  onClosed,
}: {
  entry: { id: string; amountOre: number };
  returnFocus: RefObject<HTMLElement | null>;
  onClosed: () => void;
}) {
  const strings = useCaptureStrings();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const income = useRef(false);
  const [saver] = useState(() =>
    createStepSaver<MoneyEntryPatch>(async (patch) => {
      await moneyUpdateEntryRequest(entry.id, patch);
      void queryClient.invalidateQueries({ queryKey: moneyQueryKeys.all });
    }),
  );
  const amount = captureAmountLabel(entry.amountOre);

  const rows = useMemo<StepRow[]>(
    () => [
      {
        key: "description",
        kind: "text",
        label: strings.description,
        placeholder: strings.descriptionPlaceholder,
        maxLength: MONEY_NOTE_MAX,
      },
      {
        key: "category",
        kind: "choice",
        label: moneyStrings.category,
        options: captureCategories.map((category) => ({
          value: category,
          content: moneyStrings[category],
        })),
      },
    ],
    [strings],
  );

  const finish = () => {
    toast.success(
      income.current ? strings.incomeAdded(amount) : strings.spendAdded(amount),
      {
        action: {
          label: strings.open,
          onClick: () => void navigate({ to: "/money" }),
        },
      },
    );
    const settle = async () => {
      if (await saver.flush()) return;
      toast.error(strings.answersNotSaved, {
        action: { label: strings.retry, onClick: () => void settle() },
      });
    };
    void settle();
  };

  return (
    <StepCard
      kind="spend"
      returnFocus={returnFocus}
      rows={rows}
      title={amount}
      onAnswer={(key, value) => {
        if (key === "description") {
          saver.save({ note: value ?? "" });
          return;
        }
        income.current = value === "income";
        saver.save(captureCategoryPatch(value));
      }}
      onClose={finish}
      onClosed={onClosed}
    />
  );
}
