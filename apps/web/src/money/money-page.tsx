import { healthDaysBetween } from "@flaremo/contracts";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeftIcon, ChevronRightIcon, WalletIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { QueryErrorState } from "@/components/query-error-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { WorkspaceLayout } from "@/components/workspace/workspace-layout";
import { WorkspacePageHeader } from "@/components/workspace/workspace-page-header";
import { cn } from "@/lib/utils";
import { moneyFetchCycle, moneyFetchYear } from "./api";
import { MoneyCycleDates } from "./cycle-dates";
import {
  moneyCycleLabel,
  moneyFormat,
  moneySpentAll,
  moneySpentOnCategories,
} from "./model";
import { MoneyMonthView } from "./month-view";
import { moneyQueryKeys } from "./query-keys";
import { moneyStrings as s } from "./strings";
import { useMoneyWrite } from "./use-money-write";
import { MoneyYearView, moneyYearSpent } from "./year-view";

// The Money page at /money (fork-owned add-on, docs/fork-money-tracker.md): one
// pay cycle, or a year of them, under one big number.

function Header({
  big,
  unit,
  over,
  label,
  view,
  onView,
  onPrevious,
  onNext,
  dates,
  after,
}: {
  big: string;
  unit: string;
  /** The cycle's dates, under the stepper (month view). */
  dates?: ReactNode;
  /** A short note after the unit, such as the days to go. */
  after?: string;
  over: boolean;
  label: string;
  view: "month" | "year";
  onView: (view: "month" | "year") => void;
  onPrevious: () => void;
  onNext: (() => void) | null;
}) {
  const number = (
    <p
      className={cn("flex items-baseline gap-2.5", over && "text-destructive")}
      data-testid="money-big"
      role="status"
    >
      <span className="text-6xl leading-none font-semibold tracking-tight tabular-nums">
        {big}
      </span>
      <span className={cn("text-base", !over && "text-muted-foreground")}>
        {unit}
        {after ? (
          <span className="text-muted-foreground"> · {after}</span>
        ) : null}
      </span>
    </p>
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center">
          <Button
            aria-label={s.previous}
            className="size-10"
            size="icon"
            type="button"
            variant="ghost"
            onClick={onPrevious}
          >
            <ChevronLeftIcon />
          </Button>
          <span className="min-w-20 text-center text-[15px] font-semibold">
            {label}
          </span>
          <Button
            aria-label={s.next}
            className="size-10"
            disabled={!onNext}
            size="icon"
            type="button"
            variant="ghost"
            onClick={() => onNext?.()}
          >
            <ChevronRightIcon />
          </Button>
        </div>
        <fieldset className="flex gap-0.5 rounded-xl bg-muted p-0.5">
          <legend className="sr-only">{s.view}</legend>
          {(["month", "year"] as const).map((value) => (
            <button
              aria-pressed={view === value}
              className={cn(
                "h-10 rounded-lg px-3.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                view === value && "bg-card font-semibold ring-1 ring-border",
              )}
              key={value}
              type="button"
              onClick={() => onView(value)}
            >
              {s[value]}
            </button>
          ))}
        </fieldset>
      </div>
      {dates}
      {number}
    </div>
  );
}

export function MoneyContent() {
  const [view, setView] = useState<"month" | "year">("month");
  // A day of the cycle on screen; undefined follows today.
  const [day, setDay] = useState<string | undefined>(undefined);
  const [year, setYear] = useState(0);
  const write = useMoneyWrite();
  const cycleQuery = useQuery({
    queryKey: moneyQueryKeys.cycle(day),
    queryFn: () => moneyFetchCycle(day),
    placeholderData: keepPreviousData,
  });
  const yearQuery = useQuery({
    queryKey: moneyQueryKeys.year(year),
    queryFn: () => moneyFetchYear(year),
    placeholderData: keepPreviousData,
    enabled: view === "year",
  });
  const cycle = cycleQuery.data;
  const failed = view === "month" ? cycleQuery : yearQuery;
  if (failed.isError) {
    return (
      <QueryErrorState
        className="min-h-40 text-muted-foreground"
        isRetrying={failed.isRefetching}
        onRetry={() => void failed.refetch()}
      />
    );
  }
  if (!cycle || (view === "year" && !yearQuery.data)) {
    return <Skeleton className="h-96 rounded-xl" />;
  }

  const showView = (next: "month" | "year") => {
    if (next === "year" && view === "month") setYear(cycle.cycle.year);
    setView(next);
  };

  if (view === "year" && yearQuery.data) {
    const data = yearQuery.data;
    return (
      <>
        <Header
          big={moneyFormat(moneyYearSpent(data))}
          label={String(data.year)}
          over={false}
          unit={s.spent}
          view={view}
          onNext={
            data.year < data.current_year ? () => setYear(data.year + 1) : null
          }
          onPrevious={() => setYear(data.year - 1)}
          onView={showView}
        />
        <MoneyYearView
          data={data}
          onOpenCycle={(opened) => {
            setDay(opened.start);
            setView("month");
          }}
        />
      </>
    );
  }

  const left =
    cycle.targets.splurge +
    cycle.targets.groceries +
    cycle.targets.transport +
    cycle.targets.other -
    moneySpentOnCategories(cycle.totals);
  const over = cycle.is_current && left < 0;
  return (
    <>
      <Header
        big={moneyFormat(
          cycle.is_current ? Math.abs(left) : moneySpentAll(cycle.totals),
        )}
        label={moneyCycleLabel(cycle.cycle)}
        over={over}
        after={
          cycle.is_current
            ? s.daysToGo(healthDaysBetween(cycle.today, cycle.cycle.end))
            : undefined
        }
        dates={
          <MoneyCycleDates cycle={cycle.cycle} write={write} onMoved={setDay} />
        }
        unit={cycle.is_current ? (over ? s.over : s.left) : s.spent}
        view={view}
        onNext={
          cycle.next_day ? () => setDay(cycle.next_day ?? undefined) : null
        }
        onPrevious={() => setDay(cycle.prev_day)}
        onView={showView}
      />
      {/* Keyed, so a selection or a half-made edit never crosses cycles. */}
      <MoneyMonthView data={cycle} key={cycle.cycle.start} write={write} />
    </>
  );
}

export function MoneyPage() {
  return (
    <WorkspaceLayout
      contentMaxWidth={880}
      header={({
        sidebarCollapsed,
        toggleSidebarCollapsed,
        mobileSheetOpen,
        setMobileSheetOpen,
        explorer,
      }) => (
        <WorkspacePageHeader
          explorer={explorer}
          icon={
            <WalletIcon className="size-4 shrink-0 text-brand-600 dark:text-brand-400" />
          }
          mobileSheetOpen={mobileSheetOpen}
          setMobileSheetOpen={setMobileSheetOpen}
          sidebarCollapsed={sidebarCollapsed}
          title={s.title}
          toggleSidebarCollapsed={toggleSidebarCollapsed}
        />
      )}
    >
      <div
        className="@container mx-auto flex w-full max-w-[44rem] flex-col gap-5 pt-2 pb-10"
        data-testid="money-page"
      >
        <MoneyContent />
      </div>
    </WorkspaceLayout>
  );
}
