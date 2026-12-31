import { Link, useRouterState } from "@tanstack/react-router";
import {
  CalendarCheck2Icon,
  GaugeIcon,
  HeartPulseIcon,
  LayoutGridIcon,
  type LucideIcon,
  TargetIcon,
  WalletIcon,
} from "lucide-react";
import { healthStrings } from "@/health/strings";
import { useI18n } from "@/i18n";
import { TIMELINE_SEARCH } from "@/lib/timeline-search";
import { cn } from "@/lib/utils";
import { moneyStrings } from "@/money/strings";
import {
  plannerGoalsNavLabelFor,
  plannerNavLabelFor,
  plannerReviewDueLabelFor,
  plannerReviewNavLabelFor,
} from "@/planner/nav-label";
import { usePlannerReviewDue } from "@/planner/nav-link";
import { forkStringsFor } from "./strings";
import { useForkPhone } from "./use-phone";
import "./phone-tabs.css";

// The phone's way between pages (fork-owned, docs/fork-customizations.md "One
// writing box and a slim sidebar"): the sidebar's six links as a bar along the
// bottom, in place of the slide-out menu. Same icons and names as the sidebar.

export function ForkPhoneTabs() {
  return useForkPhone() ? <PhoneTabs /> : null;
}

function PhoneTabs() {
  const { locale, t } = useI18n();
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const reviewDue = usePlannerReviewDue();
  const tabs: Array<{
    to: "/" | "/cockpit" | "/goals" | "/review" | "/health" | "/money";
    label: string;
    Icon: LucideIcon;
  }> = [
    { to: "/", label: t("nav.allMemos"), Icon: LayoutGridIcon },
    { to: "/cockpit", label: plannerNavLabelFor(locale), Icon: GaugeIcon },
    { to: "/goals", label: plannerGoalsNavLabelFor(locale), Icon: TargetIcon },
    {
      to: "/review",
      label: plannerReviewNavLabelFor(locale),
      Icon: CalendarCheck2Icon,
    },
    { to: "/health", label: healthStrings.nav, Icon: HeartPulseIcon },
    { to: "/money", label: moneyStrings.title, Icon: WalletIcon },
  ];
  return (
    <nav
      aria-label={forkStringsFor(locale).pages}
      className="fixed inset-x-0 bottom-0 z-30 grid h-(--fork-tabs) grid-cols-6 border-t border-border/60 bg-background px-1 pb-[env(safe-area-inset-bottom,0px)]"
      data-fork-tabs=""
      data-testid="phone-tabs"
    >
      {tabs.map(({ to, label, Icon }) => {
        const active = pathname === to;
        return (
          <Link
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg text-[11px] leading-none outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
              active ? "font-medium text-foreground" : "text-muted-foreground",
            )}
            key={to}
            to={to}
            {...(to === "/" ? { search: { ...TIMELINE_SEARCH } } : {})}
          >
            <span className="relative">
              <Icon className={cn("size-5", active && "text-primary")} />
              {to === "/review" && reviewDue && (
                <span className="absolute -top-0.5 -right-1 size-2 rounded-full bg-brand-500 dark:bg-brand-400">
                  <span className="sr-only">
                    {plannerReviewDueLabelFor(locale)}
                  </span>
                </span>
              )}
            </span>
            <span className="max-w-full truncate">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
