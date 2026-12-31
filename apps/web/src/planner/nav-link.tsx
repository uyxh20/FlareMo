import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CalendarCheck2Icon, GaugeIcon, TargetIcon } from "lucide-react";
import type { ReactNode } from "react";
import { NAV_ACTIVE_CLASS, NAV_ITEM_CLASS } from "@/components/nav-item-styles";
import { HealthNavLink } from "@/health/nav-link"; // fork: health tracker
import { useI18n } from "@/i18n";
import { MoneyNavLink } from "@/money/nav-link"; // fork: money tracker
import { plannerFetchReviewStatus } from "./goals-api";
import {
  plannerGoalsNavLabelFor,
  plannerNavLabelFor,
  plannerReviewDueLabelFor,
  plannerReviewNavLabelFor,
} from "./nav-label";
import { plannerFetchPeriodStatus } from "./period-api";
import { plannerQueryKeys } from "./query-keys";
import { usePlannerToday } from "./use-planner-clock";

// The planner's links in the explorer sidebar (fork-owned add-on,
// docs/planning-cockpit-implementation-plan.md, section 5, and
// docs/planning-cockpit-goals-review.md): Tasks, Goals and Review, then
// Health (Ask my diary is a bubble now, ask-bubble.tsx). They
// live here so the explorer's edit stays an import plus one element, and they are
// styled exactly like the explorer's other page links. The cockpit's icon is a
// gauge, distinct from the folder board of /projects and /team-projects beside
// it. The labels are the pages' own copy (the pages read them from the same
// place), kept in a tiny module so these links, which load with every page, do
// not pull in the pages' whole dictionaries.
//
// The review's link carries a dot from Saturday to Monday until the week's two
// parts are done (`GET /review/status`) and, when a month, quarter or year
// closes with the reviewed week, until its chapter is saved too
// (`GET /period-review/status`, docs/planning-cockpit-period-review.md).

// Same row and active look as the explorer's own links (Notes): one shared
// style, so every sidebar item matches and only the current page is raised.
const LINK_CLASS = NAV_ITEM_CLASS;
const ACTIVE = { className: NAV_ACTIVE_CLASS };

function PlannerLink({
  to,
  icon,
  label,
  onNavigate,
  children,
}: {
  to: "/cockpit" | "/goals" | "/review";
  icon: ReactNode;
  label: string;
  onNavigate?: () => void;
  children?: ReactNode;
}) {
  return (
    <Link
      activeProps={ACTIVE}
      className={LINK_CLASS}
      onClick={onNavigate}
      to={to}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {children}
    </Link>
  );
}

/** Whether a weekly review is due today; false while unknown or on a failed read. */
function useReviewDue(): boolean {
  const today = usePlannerToday();
  const status = useQuery({
    queryKey: plannerQueryKeys.reviewStatus(today),
    queryFn: () => plannerFetchReviewStatus(today),
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
  return status.data?.due ?? false;
}

/** Whether a month, quarter or year review closes with this week and is not done. */
function usePeriodDue(): boolean {
  const today = usePlannerToday();
  const status = useQuery({
    queryKey: plannerQueryKeys.periodStatus(today),
    queryFn: () => plannerFetchPeriodStatus(today),
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
  return status.data?.any_due ?? false;
}

/** The dot on Review: a week or a longer period is due and not done. */
export function usePlannerReviewDue(): boolean {
  const week = useReviewDue();
  const period = usePeriodDue();
  return week || period;
}

export function PlannerNavLink({ onNavigate }: { onNavigate?: () => void }) {
  const { locale } = useI18n();
  const due = usePlannerReviewDue();
  return (
    <>
      <PlannerLink
        icon={<GaugeIcon />}
        label={plannerNavLabelFor(locale)}
        to="/cockpit"
        onNavigate={onNavigate}
      />
      <PlannerLink
        icon={<TargetIcon />}
        label={plannerGoalsNavLabelFor(locale)}
        to="/goals"
        onNavigate={onNavigate}
      />
      <PlannerLink
        icon={<CalendarCheck2Icon />}
        label={plannerReviewNavLabelFor(locale)}
        to="/review"
        onNavigate={onNavigate}
      >
        {due && (
          <span
            className="size-2 shrink-0 rounded-full bg-brand-500 dark:bg-brand-400"
            data-testid="planner-review-due"
          >
            <span className="sr-only">{plannerReviewDueLabelFor(locale)}</span>
          </span>
        )}
      </PlannerLink>
      <HealthNavLink onNavigate={onNavigate} /> {/* fork: health tracker */}
      <MoneyNavLink onNavigate={onNavigate} /> {/* fork: money tracker */}
    </>
  );
}
