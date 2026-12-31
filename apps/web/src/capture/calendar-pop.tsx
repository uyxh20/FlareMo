import { Popover } from "@base-ui/react/popover";
import { useNavigate } from "@tanstack/react-router";
import { CalendarIcon } from "lucide-react";
import { useCallback, useState } from "react";
import { FlareMoTimeHorizon } from "@/components/flaremo-time-horizon";
import { Button } from "@/components/ui/button";
import type { WorkspaceSidebarContent } from "@/components/workspace/workspace-sidebar";
import { useI18n } from "@/i18n";
import { currentStreak } from "@/lib/activity";
import { dayFilterQuery } from "@/lib/calendar-date";
import { TIMELINE_SEARCH } from "@/lib/timeline-search";
import { PlannerOverdueReminders } from "@/planner/overdue-reminders";
import { useCaptureStrings } from "./strings";

// The calendar button on the Notes page (fork-owned, docs/fork-customizations.md
// "One writing box and a slim sidebar"): the stats, the task reminders and the
// calendar that used to fill the sidebar, in a pop-up. Picking a day filters the
// notes to it, as it did there.

export function CaptureCalendar({
  explorer,
}: {
  explorer: WorkspaceSidebarContent;
}) {
  const strings = useCaptureStrings();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        render={
          <Button
            aria-label={strings.calendar}
            data-testid="open-calendar"
            size="icon-sm"
            title={strings.calendar}
            variant="ghost"
          >
            <CalendarIcon />
          </Button>
        }
      />
      <Popover.Portal>
        <Popover.Positioner
          align="end"
          className="z-50 outline-none"
          collisionPadding={12}
          sideOffset={6}
        >
          <Popover.Popup
            aria-label={strings.calendar}
            className="glass max-h-(--available-height) w-[min(20rem,calc(100vw-1.5rem))] origin-(--transform-origin) overflow-y-auto overscroll-contain rounded-2xl bg-popover p-3 text-sm text-popover-foreground shadow-lg ring-1 ring-foreground/10 duration-150 ease-signal outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-97 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-97"
            data-testid="calendar-pop"
          >
            <CalendarPanel explorer={explorer} onDone={close} />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function CalendarPanel({
  explorer,
  onDone,
}: {
  explorer: WorkspaceSidebarContent;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [hovered, setHovered] = useState<string | null>(null);
  const { space, stats, statsError, timeZone, onRetryStats } = explorer;
  const streak = currentStreak(stats.activity);

  if (statsError) {
    return (
      <div className="flex items-center gap-2 text-destructive" role="alert">
        <span className="flex-1">{t("explorer.loadFailed")}</span>
        <Button size="sm" variant="ghost" onClick={onRetryStats}>
          {t("common.retry")}
        </Button>
      </div>
    );
  }
  return (
    <>
      <dl className="mb-3 grid grid-cols-3 divide-x divide-border/60 py-1">
        {[
          [t("explorer.records"), stats.counts.total],
          [t("explorer.tags"), stats.tags.length],
          [t("explorer.streak"), streak],
        ].map(([label, value]) => (
          <div
            className="flex min-w-0 flex-col-reverse items-center gap-1.5 px-1"
            key={label}
          >
            <dt className="max-w-full truncate text-xs text-muted-foreground">
              {label}
            </dt>
            <dd className="text-lg leading-none font-semibold tracking-tight tabular-nums">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <PlannerOverdueReminders />
      <FlareMoTimeHorizon
        hoveredDate={hovered}
        space={space}
        stats={stats}
        streak={streak}
        timeZone={timeZone}
        onDaySelect={(date) => {
          onDone();
          void navigate({
            to: "/",
            replace: true,
            search: {
              ...TIMELINE_SEARCH,
              space: space === "all" ? undefined : space,
              q: dayFilterQuery(date),
            },
          });
        }}
        onHoverDate={setHovered}
        onNavigate={onDone}
      />
    </>
  );
}
