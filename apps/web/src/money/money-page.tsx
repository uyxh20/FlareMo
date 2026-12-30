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
// pay cycle, or a year of them, under its big numbers.

type Figure = {
  id: "spent" | "left" | "days";
  /** Null keeps the number's room empty: the unit says it all. */
  value: string | null;
  unit: string;
  over?: boolean;
  /** The figure the page is about. */
  main?: boolean;
};

/**
 * The big numbers in one row across the page, first flush left and last flush
 * right, all one size. They step down together on a narrow page, and again when
 * an amount is longer than six characters, so none wraps or clips.
 */
function Figures({ figures }: { figures: Figure[] }) {
  const long = figures.some(
    (figure) => figure.id !== "days" && (figure.value?.length ?? 0) > 6,
  );
  return (
    <div className="flex justify-between gap-3">
      {figures.map(({ id, value, unit, over, main }, index) => {
        // The number sets the width, so the gaps between the numbers are
        // even; the last one and its unit end on the right margin.
        const last = index > 0 && index === figures.length - 1;
        const figure = (
          <div
            className={cn(
              "flex flex-col gap-1",
              last && "items-end",
              over && "text-destructive",
            )}
            data-testid={`money-${id}`}
            key={id}
          >
            <span
              aria-hidden={value === null || undefined}
              className={cn(
                "leading-none font-semibold tracking-tight whitespace-nowrap proportional-nums",
                long
                  ? "text-[1.375rem] @[34rem]:text-[2.375rem]"
                  : "text-[1.75rem] @[34rem]:text-5xl",
              )}
            >
              {value ?? "\u00a0"}
            </span>
            <span
              className={cn(
                "flex w-0 text-sm whitespace-nowrap @[34rem]:text-base",
                last && "justify-end",
                !over && value !== null && "text-muted-foreground",
              )}
            >
              {unit}
            </span>
          </div>
        );
        return main ? (
          <div data-testid="money-big" key={id} role="status">
            {figure}
          </div>
        ) : (
          figure
        );
      })}
    </div>
  );
}

function Header({
  figures,
  label,
  view,
  onView,
  onPrevious,
  onNext,
  dates,
}: {
  figures: Figure[];
  /** The cycle's dates, under the stepper (month view). */
  dates?: ReactNode;
  label: string;
  view: "month" | "year";
  onView: (view: "month" | "year") => void;
  onPrevious: () => void;
  onNext: (() => void) | null;
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="-ml-3.5 flex items-center">
          <Button
            aria-label={s.previous}
            className="size-11"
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
            className="size-11"
            disabled={!onNext}
            size="icon"
            type="button"
            variant="ghost"
            onClick={() => onNext?.()}
          >
            <ChevronRightIcon />
          </Button>
        </div>
        <fieldset className="-mr-3 flex">
          <legend className="sr-only">{s.view}</legend>
          {(["month", "year"] as const).map((value) => (
            <button
              aria-pressed={view === value}
              className={cn(
                "min-h-11 rounded px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
                view === value
                  ? "font-semibold text-foreground"
                  : "text-muted-foreground hover:text-foreground",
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
      <Figures figures={figures} />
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
          figures={[
            {
              id: "spent",
              value: moneyFormat(moneyYearSpent(data)),
              unit: s.spent,
              main: true,
            },
          ]}
          label={String(data.year)}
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
  const over = left < 0;
  const spent: Figure = {
    id: "spent",
    value: moneyFormat(moneySpentAll(cycle.totals)),
    unit: s.spent,
  };
  const remaining: Figure = {
    id: "left",
    value: moneyFormat(Math.abs(left)),
    unit: over ? s.over : s.left,
    over,
    main: true,
  };
  let figures: Figure[];
  if (cycle.is_current) {
    const toGo = healthDaysBetween(cycle.today, cycle.cycle.end);
    figures = [
      spent,
      remaining,
      {
        id: "days",
        value: toGo > 0 ? String(toGo) : null,
        unit: toGo > 0 ? s.daysToGo(toGo) : s.lastDay,
      },
    ];
  } else if (cycle.is_future) {
    const length = healthDaysBetween(cycle.cycle.start, cycle.cycle.end) + 1;
    figures = [
      remaining,
      { id: "days", value: String(length), unit: s.daysUnit },
    ];
  } else {
    figures = [{ ...spent, main: true }];
  }
  return (
    <>
      <Header
        dates={
          <MoneyCycleDates
            cycle={cycle.cycle}
            key={cycle.cycle.start}
            write={write}
            onMoved={setDay}
          />
        }
        figures={figures}
        label={moneyCycleLabel(cycle.cycle)}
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
