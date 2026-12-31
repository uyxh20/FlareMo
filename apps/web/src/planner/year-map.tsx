import {
  type PlannerGoalDto,
  type PlannerPillar,
  plannerPillars,
} from "@flaremo/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { PencilIcon, PlusIcon } from "lucide-react";
import { type FormEvent, Fragment, type ReactNode, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  plannerCreateTaskRequest,
  plannerErrorMessage,
  plannerFetchBoard,
} from "./api";
import { plannerPillarClass } from "./goal-cards";
import type { PlannerGoalEditorTarget } from "./goal-editor";
import {
  plannerCellLines,
  plannerGoalText,
  plannerWeekNumber,
  plannerWeekRange,
} from "./goals-model";
import type { PlannerGoalsStrings } from "./goals-strings";
import { plannerTaskParamFromId } from "./panel-model";
import { plannerQueryKeys } from "./query-keys";
import { usePlannerStrings } from "./strings";
import {
  type PlannerMapGoals,
  type PlannerMapMark,
  type PlannerMapWeek,
  type PlannerYearMapData,
  plannerGoalParts,
  plannerGoalTasks,
  plannerMapInitialWeeks,
  plannerMapIsEmpty,
  plannerMapMark,
  plannerMapPath,
  plannerToggleMonthWeeks,
} from "./year-map-model";

// The Year map (fork-owned add-on, docs/planning-cockpit-goals-review.md): the
// Goals page's year. One grid: a time column, then one column per objective.
// The north star spans the top; the year and quarter goals are the coloured
// cards; months and weeks are plain cards under them. Each month folds out its
// weeks; a weekly goal opens a pop-up with its tasks and the goals above it.
// Picking an objective follows it: the grid gives way to PlannerFollowMap,
// that objective's year goal as a band and its quarters, months and weeks side
// by side (2026-12-31), and the picker switches between them. A phone opens
// the map following Work. Quarter and month goals show their points as the same tick list as year goals
// (2026-12-31; was a five-position progress bar); clicking a
// quarter goal lights up its column and fades the others (fork change,
// 2026-10-14). Quarter cards are month-sized, sit beside their quarter's label
// with no empty band above, and every box in a row is the same height
// (fork change, 2026-10-14).

type Edit = (target: PlannerGoalEditorTarget) => void;

const PHONE = "(max-width: 640px)";

export function initialFollow(): PlannerPillar | null {
  if (typeof window === "undefined" || !window.matchMedia) return null;
  return window.matchMedia(PHONE).matches ? "work" : null;
}

export function PlannerYearMap({
  map,
  currentWeek,
  today,
  strings,
  onEdit,
  toolbar,
}: {
  map: PlannerYearMapData;
  currentWeek: string;
  today: string;
  strings: PlannerGoalsStrings;
  onEdit: Edit;
  /** Sits at the end of the picker's row: the Goals page's view switch. */
  toolbar?: ReactNode;
}) {
  const [follow, setFollow] = useState<PlannerPillar | null>(initialFollow);
  const [open, setOpen] = useState<Set<string>>(() =>
    plannerMapInitialWeeks(map),
  );
  const [popGoal, setPopGoal] = useState<PlannerGoalDto | null>(null);
  // The objective whose quarter goal was clicked: its column stays lit.
  const [thread, setThread] = useState<PlannerPillar | null>(null);
  const lit = follow ? null : thread;

  const board = useQuery({
    queryKey: plannerQueryKeys.goalsBoard(today),
    queryFn: () => plannerFetchBoard({ today, doneDays: 366 }),
    staleTime: 30_000,
  });

  const progress = (goal: PlannerGoalDto) => {
    const tasks = plannerGoalTasks(goal.id, board.data);
    return {
      total: tasks.length,
      done: tasks.filter((task) => task.column === "done").length,
    };
  };

  const toggleWeek = (monday: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(monday)) next.delete(monday);
      else next.add(monday);
      return next;
    });

  const cell = (
    pillar: PlannerPillar,
    children: ReactNode,
    quarter = false,
  ) => (
    <div
      className={cn(
        "planner-yc",
        quarter && "is-quarter",
        plannerPillarClass(pillar),
        lit === pillar && "is-thread",
      )}
      key={pillar}
    >
      {children}
    </div>
  );

  /** One period's row of cards, plus a row for its goals with no objective. */
  const periodRow = (
    label: ReactNode,
    goals: PlannerMapGoals,
    strong: boolean,
    current: boolean,
    add: (pillar: PlannerPillar | null) => PlannerGoalEditorTarget,
    level: "year" | "quarter" | "month" = "year",
  ) => {
    const unit = (goal: PlannerGoalDto) => {
      const edit = () => onEdit({ kind: "edit", goal });
      // A quarter goal lights up its column; its pencil opens the editor.
      const threads = level === "quarter" && goal.pillar;
      return (
        <MapUnit
          goal={goal}
          key={goal.id}
          mark={plannerMapMark(goal)}
          pressed={threads ? lit === goal.pillar : undefined}
          progress={level !== "year"}
          strings={strings}
          onClick={
            threads
              ? () =>
                  setThread((current) =>
                    current === goal.pillar ? null : goal.pillar,
                  )
              : edit
          }
          onEditGoal={threads ? edit : undefined}
        />
      );
    };
    return (
      <>
        {label}
        {plannerPillars.map((pillar) =>
          cell(
            pillar,
            goals.byPillar[pillar].length ? (
              <Split current={current} strong={strong}>
                {goals.byPillar[pillar].map(unit)}
              </Split>
            ) : (
              <button
                aria-label={`${strings.editor.add} · ${strings.pillar[pillar]}`}
                className="planner-u planner-u-add"
                title={`${strings.editor.add} · ${strings.pillar[pillar]}`}
                type="button"
                onClick={() => onEdit(add(pillar))}
              >
                <PlusIcon aria-hidden="true" className="size-3.5" />
              </button>
            ),
            level === "quarter",
          ),
        )}
        {goals.loose.length > 0 && (
          <>
            <span />
            <Split current={current} span strong={strong}>
              {goals.loose.map(unit)}
            </Split>
          </>
        )}
      </>
    );
  };

  const themeRow = (
    label: ReactNode,
    theme: PlannerGoalDto | null,
    add?: () => void,
  ) => (
    <>
      {label}
      <div className="planner-qband">
        {theme ? (
          <button
            className="planner-theme"
            title={strings.editor.edit(plannerGoalText(theme))}
            type="button"
            onClick={() => onEdit({ kind: "edit", goal: theme })}
          >
            {plannerGoalText(theme)}
          </button>
        ) : (
          add && (
            <button
              aria-label={strings.editor.add}
              className="planner-theme planner-theme-add"
              title={strings.editor.add}
              type="button"
              onClick={add}
            >
              <PlusIcon aria-hidden="true" className="size-3.5" />
            </button>
          )
        )}
      </div>
    </>
  );

  const weekRows = (week: PlannerMapWeek) => {
    const hasPillarGoal = plannerPillars.some(
      (pillar) => week.goals.byPillar[pillar].length > 0,
    );
    const weekUnit = (goal: PlannerGoalDto) => (
      <MapUnit
        goal={goal}
        key={goal.id}
        label={strings.map.tasksFor(plannerGoalText(goal))}
        mark={plannerMapMark(goal, progress(goal))}
        strings={strings}
        onClick={() => setPopGoal(goal)}
      />
    );
    const now = week.kind === "now";
    const split = (goals: PlannerGoalDto[], span = false) => (
      <Split current={now} span={span} strong={false}>
        {goals.map(weekUnit)}
      </Split>
    );
    const label = (
      <Link
        aria-label={strings.map.openWeek(strings.week(week.number))}
        className={cn("planner-yl planner-wl", week.kind === "now" && "is-now")}
        search={{ week: week.monday }}
        to="/goals"
      >
        {strings.weekCode(week.number)}
      </Link>
    );
    const empty = (
      <Fragment key={week.monday}>
        {label}
        <div className="planner-span planner-loose">
          <span className="planner-u planner-u-empty">
            {week.kind === "future" || week.kind === "now"
              ? strings.map.notPlanned
              : strings.goals.noGoalsSet}
          </span>
        </div>
      </Fragment>
    );
    if (plannerMapIsEmpty(week.goals)) return empty;
    return (
      <Fragment key={week.monday}>
        {label}
        {hasPillarGoal ? (
          <>
            {plannerPillars.map((pillar) =>
              cell(
                pillar,
                week.goals.byPillar[pillar].length > 0 &&
                  split(week.goals.byPillar[pillar]),
              ),
            )}
            {week.goals.loose.length > 0 && (
              <>
                <span />
                {split(week.goals.loose, true)}
              </>
            )}
          </>
        ) : (
          split(week.goals.loose, true)
        )}
      </Fragment>
    );
  };

  return (
    <div className="flex flex-col gap-3.5">
      <div className="planner-viewbar">
        <fieldset aria-label={strings.map.follow} className="planner-picker">
          <button
            aria-pressed={follow === null}
            type="button"
            onClick={() => setFollow(null)}
          >
            {strings.map.allPillars}
          </button>
          {plannerPillars.map((pillar) => (
            <button
              aria-pressed={follow === pillar}
              className={plannerPillarClass(pillar)}
              key={pillar}
              type="button"
              onClick={() => setFollow(pillar)}
            >
              <i aria-hidden="true" className="planner-dot" />
              {strings.pillar[pillar]}
            </button>
          ))}
        </fieldset>
        {toolbar}
      </div>
      {follow ? (
        <PlannerFollowMap
          map={map}
          pillar={follow}
          progress={progress}
          strings={strings}
          onEdit={onEdit}
          onOpenGoal={setPopGoal}
        />
      ) : (
        <div className="overflow-x-auto pb-1">
          <div
            className="planner-ymap"
            data-testid="planner-year-map"
            data-thread={lit ?? undefined}
          >
            <span className="planner-yl is-star">
              {strings.goals.northStar}
            </span>
            <div className="planner-span">
              {map.northStar ? (
                <button
                  className="planner-ystar"
                  title={strings.editor.edit(strings.goals.northStar)}
                  type="button"
                  onClick={() =>
                    map.northStar &&
                    onEdit({ kind: "edit", goal: map.northStar })
                  }
                >
                  {plannerGoalText(map.northStar)}
                </button>
              ) : (
                <button
                  className="planner-ystar planner-theme-add"
                  type="button"
                  onClick={() =>
                    onEdit({
                      kind: "new",
                      level: "north_star",
                      periodStart: null,
                      pillar: null,
                    })
                  }
                >
                  {strings.goals.noNorthStar}
                </button>
              )}
            </div>
            {map.theme && themeRow(<span />, map.theme, () => {})}
            {periodRow(
              <span className="planner-yl is-period">
                {strings.goals.year(map.year)}
              </span>,
              map.goals,
              true,
              false,
              (pillar) => ({
                kind: "new",
                level: "year",
                periodStart: map.start,
                pillar,
              }),
            )}
            {map.quarters.map((quarter) => {
              const qlabel = (
                <span className="planner-yl is-period planner-qlab">
                  {strings.goals.quarter(quarter.quarter)}
                </span>
              );
              return (
                <Fragment key={quarter.quarter}>
                  {/* Quarters only have pillar goals: no "+" for a theme line. An
                  old theme still shows in its band; otherwise the quarter's
                  label sits beside its cards, like a month's. */}
                  {quarter.theme && themeRow(qlabel, quarter.theme)}
                  {periodRow(
                    quarter.theme ? <span /> : qlabel,
                    quarter.goals,
                    false,
                    false,
                    (pillar) => ({
                      kind: "new",
                      level: "quarter",
                      periodStart: quarter.start,
                      pillar,
                    }),
                    "quarter",
                  )}
                  {quarter.months.map((month) => {
                    const mondays = month.weeks.map((week) => week.monday);
                    const allOpen =
                      mondays.length > 0 &&
                      mondays.every((day) => open.has(day));
                    const name = strings.monthsLong[month.month] ?? "";
                    return (
                      <Fragment key={month.month}>
                        {periodRow(
                          <button
                            aria-expanded={allOpen}
                            aria-label={
                              allOpen
                                ? strings.map.closeWeeks(name)
                                : strings.map.openWeeks(name)
                            }
                            className={cn(
                              "planner-yl planner-ml",
                              month.current && "is-now",
                            )}
                            type="button"
                            onClick={() =>
                              setOpen((current) =>
                                plannerToggleMonthWeeks(current, mondays),
                              )
                            }
                          >
                            {strings.months[month.month]}
                          </button>,
                          month.goals,
                          false,
                          month.current,
                          (pillar) => ({
                            kind: "new",
                            level: "month",
                            periodStart: month.start,
                            pillar,
                          }),
                          "month",
                        )}
                        <span />
                        <fieldset
                          aria-label={strings.map.weeksOf(name)}
                          className="planner-span planner-wstrip"
                        >
                          {month.weeks.map((week) => {
                            const lines = plannerCellLines(
                              week.monday,
                              currentWeek,
                              week.record,
                              plannerMapIsEmpty(week.goals)
                                ? 0
                                : plannerPillars.reduce(
                                    (sum, pillar) =>
                                      sum + week.goals.byPillar[pillar].length,
                                    week.goals.loose.length,
                                  ),
                              strings,
                            );
                            return (
                              <button
                                aria-label={lines.join(", ")}
                                aria-pressed={open.has(week.monday)}
                                className="planner-wchip"
                                data-kind={week.kind}
                                data-testid="planner-week-cell"
                                key={week.monday}
                                title={lines.join("\n")}
                                type="button"
                                onClick={() => toggleWeek(week.monday)}
                              >
                                <b>{strings.weekCode(week.number)}</b>
                                <span>{shortDay(week.monday, strings)}</span>
                              </button>
                            );
                          })}
                        </fieldset>
                        {month.weeks
                          .filter((week) => open.has(week.monday))
                          .map(weekRows)}
                      </Fragment>
                    );
                  })}
                </Fragment>
              );
            })}
          </div>
        </div>
      )}
      <TaskPop
        goal={popGoal}
        map={map}
        strings={strings}
        today={today}
        currentWeek={currentWeek}
        onClose={() => setPopGoal(null)}
        onEdit={(goal) => {
          setPopGoal(null);
          onEdit({ kind: "edit", goal });
        }}
      />
    </div>
  );
}

/**
 * The Year map following one objective (fork change, 2026-12-31): the year
 * goal is a band across the top; under it each quarter sits beside its months,
 * and each month beside its weeks, so a row reads from the quarter to the week
 * that serves it. Every week is listed: planned ones as cards, a run of
 * unplanned ones as one quiet line. On a narrow screen it is one column, the
 * weeks indented under their month.
 */
function PlannerFollowMap({
  map,
  pillar,
  progress,
  strings,
  onEdit,
  onOpenGoal,
}: {
  map: PlannerYearMapData;
  pillar: PlannerPillar;
  progress: (goal: PlannerGoalDto) => { total: number; done: number };
  strings: PlannerGoalsStrings;
  onEdit: Edit;
  onOpenGoal: (goal: PlannerGoalDto) => void;
}) {
  const name = strings.pillar[pillar];
  const cards = (
    goals: PlannerGoalDto[],
    options: { strong?: boolean; current?: boolean; counted?: boolean },
    add: PlannerGoalEditorTarget,
  ) =>
    goals.length > 0 ? (
      <Split
        current={options.current ?? false}
        strong={options.strong ?? false}
      >
        {goals.map((goal) => (
          <MapUnit
            goal={goal}
            key={goal.id}
            mark={plannerMapMark(goal)}
            progress={options.counted}
            strings={strings}
            onClick={() => onEdit({ kind: "edit", goal })}
          />
        ))}
      </Split>
    ) : (
      <button
        aria-label={`${strings.editor.add} · ${name}`}
        className="planner-fv-add"
        title={`${strings.editor.add} · ${name}`}
        type="button"
        onClick={() => onEdit(add)}
      >
        <PlusIcon aria-hidden="true" className="size-3.5" />
        {strings.editor.add}
      </button>
    );
  const weekLink = (week: PlannerMapWeek, withDay: boolean) => (
    <Link
      aria-label={strings.map.openWeek(strings.week(week.number))}
      className={cn("planner-fv-wl", week.kind === "now" && "is-now")}
      key={week.monday}
      search={{ week: week.monday }}
      to="/goals"
    >
      <b>{strings.weekCode(week.number)}</b>
      {withDay && <span>{shortDay(week.monday, strings)}</span>}
    </Link>
  );
  /** A month's weeks: planned ones as cards, each run of the rest as a line. */
  const weeks = (all: PlannerMapWeek[]) => {
    const rows: ReactNode[] = [];
    let run: PlannerMapWeek[] = [];
    let runText = "";
    const flush = () => {
      const first = run[0];
      if (!first) return;
      rows.push(
        <div className="planner-fv-none" key={`none-${first.monday}`}>
          <span className="planner-fv-codes">
            {run.map((week) => weekLink(week, false))}
          </span>
          <span>{runText}</span>
        </div>,
      );
      run = [];
    };
    for (const week of all) {
      const mine = week.goals.byPillar[pillar];
      if (mine.length === 0) {
        const text =
          week.kind === "future" || week.kind === "now"
            ? strings.map.notPlanned
            : strings.goals.noGoal;
        if (text !== runText) flush();
        runText = text;
        run.push(week);
        continue;
      }
      flush();
      rows.push(
        <div className="planner-fv-week" key={week.monday}>
          {weekLink(week, true)}
          <Split current={week.kind === "now"} strong={false}>
            {mine.map((goal) => (
              <MapUnit
                goal={goal}
                key={goal.id}
                label={strings.map.tasksFor(plannerGoalText(goal))}
                mark={plannerMapMark(goal, progress(goal))}
                strings={strings}
                onClick={() => onOpenGoal(goal)}
              />
            ))}
          </Split>
        </div>,
      );
    }
    flush();
    return rows;
  };
  const theme = (goal: PlannerGoalDto) => (
    <button
      className="planner-theme"
      title={strings.editor.edit(plannerGoalText(goal))}
      type="button"
      onClick={() => onEdit({ kind: "edit", goal })}
    >
      {plannerGoalText(goal)}
    </button>
  );
  return (
    <div
      className={cn("planner-fv is-following", plannerPillarClass(pillar))}
      data-testid="planner-year-map"
    >
      <div className="planner-fv-star">
        <span className="planner-yl is-star">{strings.goals.northStar}</span>
        {map.northStar ? (
          <button
            className="planner-ystar"
            title={strings.editor.edit(strings.goals.northStar)}
            type="button"
            onClick={() =>
              map.northStar && onEdit({ kind: "edit", goal: map.northStar })
            }
          >
            {plannerGoalText(map.northStar)}
          </button>
        ) : (
          <button
            className="planner-ystar planner-theme-add"
            type="button"
            onClick={() =>
              onEdit({
                kind: "new",
                level: "north_star",
                periodStart: null,
                pillar: null,
              })
            }
          >
            {strings.goals.noNorthStar}
          </button>
        )}
      </div>
      {map.theme && theme(map.theme)}
      <div className="planner-fv-year">
        <span className="planner-yl is-period">
          {strings.goals.year(map.year)}
        </span>
        {cards(
          map.goals.byPillar[pillar],
          { strong: true },
          { kind: "new", level: "year", periodStart: map.start, pillar },
        )}
      </div>
      {map.quarters.map((quarter) => (
        <section className="planner-fv-q" key={quarter.quarter}>
          <div className="planner-fv-qc">
            <span className="planner-yl is-period">
              {strings.goals.quarter(quarter.quarter)}
            </span>
            {quarter.theme && theme(quarter.theme)}
            {cards(
              quarter.goals.byPillar[pillar],
              { counted: true },
              {
                kind: "new",
                level: "quarter",
                periodStart: quarter.start,
                pillar,
              },
            )}
          </div>
          <div className="planner-fv-months">
            {quarter.months.map((month) => (
              <div className="planner-fv-m" key={month.month}>
                <div className="planner-fv-mc">
                  <span className={cn("planner-yl", month.current && "is-now")}>
                    {strings.months[month.month]}
                  </span>
                  {cards(
                    month.goals.byPillar[pillar],
                    { current: month.current, counted: true },
                    {
                      kind: "new",
                      level: "month",
                      periodStart: month.start,
                      pillar,
                    },
                  )}
                </div>
                <div className="planner-fv-w">{weeks(month.weeks)}</div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** "6 Apr": a week's Monday, always with its month. */
export function shortDay(monday: string, strings: PlannerGoalsStrings): string {
  return strings.day({
    month: Number(monday.slice(5, 7)) - 1,
    day: Number(monday.slice(8, 10)),
  });
}

function markText(
  mark: PlannerMapMark,
  strings: PlannerGoalsStrings,
): { text: string; label: string } {
  switch (mark.kind) {
    case "met":
      return { text: "✓", label: strings.result.met };
    case "partial":
      return { text: "◐", label: strings.result.partial };
    case "missed":
      return { text: "✕", label: strings.result.missed };
    case "contested":
      return { text: "⚑", label: strings.status.contested };
    case "draft":
      return { text: strings.status.draft, label: strings.status.draft };
    case "closed":
      return { text: "—", label: strings.status.closed };
    case "tasks":
      return {
        text: `${mark.done}/${mark.total}`,
        label: strings.map.tasksDone(mark.done, mark.total),
      };
  }
}

/**
 * A period's goals in one objective: one row split into equal parts, one per
 * goal. Year and quarter rows are larger; only the current month and week are
 * coloured. `span` lays it across the four columns (goals with no objective).
 */
export function Split({
  strong,
  current,
  span = false,
  children,
}: {
  strong: boolean;
  current: boolean;
  span?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn("planner-split", span && "planner-span is-span")}
      data-current={current || undefined}
      data-strong={strong || undefined}
    >
      {children}
    </div>
  );
}

/**
 * One part of a split row: a dot and the goal's heading, then its points as
 * a plain list with a tick circle each, at every level (fork change,
 * 2026-12-31: replaces the point chips and the quarter and month five-position
 * progress bar). A wide card lays the list out in columns. A struck point has a
 * filled circle and a line through it; quarter and month goals still read out how
 * many points are done. The goal's result or task count is read out but not
 * drawn. A quarter goal that lights up its column gets a
 * pencil to open the editor.
 */
export function MapUnit({
  goal,
  mark,
  label,
  strings,
  progress = false,
  pressed,
  onClick,
  onEditGoal,
}: {
  goal: PlannerGoalDto;
  mark: PlannerMapMark | null;
  label?: string;
  strings: PlannerGoalsStrings;
  progress?: boolean;
  pressed?: boolean;
  onClick: () => void;
  onEditGoal?: () => void;
}) {
  const text = plannerGoalText(goal);
  const { head, points } = plannerGoalParts(goal);
  const shown = mark ? markText(mark, strings) : null;
  const done = points.filter((point) => point.struck).length;
  const count =
    progress && points.length > 0
      ? strings.map.pointsDone(done, points.length)
      : null;
  const hint = [text, shown?.label, count, goal.note]
    .filter(Boolean)
    .join("\n");
  const name = onEditGoal
    ? strings.map.showThread(head)
    : (label ?? strings.editor.edit(text));
  const body = (
    <>
      <span className="planner-u-h">
        <i aria-hidden="true" className="planner-dot" />
        <span className="planner-u-t">{head}</span>
      </span>
      {points.length > 0 && (
        <span aria-hidden="true" className="planner-points">
          {points.map((point) => (
            <span
              className="planner-point"
              data-struck={point.struck || undefined}
              key={point.text}
            >
              {point.text}
            </span>
          ))}
        </span>
      )}
    </>
  );
  const aria = [name, shown?.label, count].filter(Boolean).join(", ");
  if (!onEditGoal) {
    return (
      <button
        aria-label={aria}
        className={cn(
          "planner-u",
          progress && "is-progress",
          plannerPillarClass(goal.pillar),
        )}
        data-testid="planner-goal"
        title={hint}
        type="button"
        onClick={onClick}
      >
        {body}
      </button>
    );
  }
  return (
    <div
      className={cn(
        "planner-u is-progress is-thread-goal",
        plannerPillarClass(goal.pillar),
      )}
    >
      <button
        aria-label={aria}
        aria-pressed={pressed}
        className="planner-u-main"
        data-testid="planner-goal"
        title={hint}
        type="button"
        onClick={onClick}
      >
        {body}
      </button>
      <button
        aria-label={strings.editor.edit(text)}
        className="planner-u-edit"
        title={strings.editor.edit(text)}
        type="button"
        onClick={onEditGoal}
      >
        <PencilIcon aria-hidden="true" className="size-3.5" />
      </button>
    </div>
  );
}

/** A weekly goal's pop-up: the goals above it, its tasks, and a way to add one. */
export function TaskPop({
  goal,
  map,
  today,
  currentWeek,
  strings,
  onClose,
  onEdit,
}: {
  goal: PlannerGoalDto | null;
  map: PlannerYearMapData;
  today: string;
  currentWeek: string;
  strings: PlannerGoalsStrings;
  onClose: () => void;
  onEdit: (goal: PlannerGoalDto) => void;
}) {
  return (
    <Dialog
      open={goal !== null}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        className={cn(
          "planner-pop max-h-[calc(100dvh-2rem)] gap-3.5 overflow-y-auto sm:max-w-md",
          goal && plannerPillarClass(goal.pillar),
        )}
      >
        {goal && (
          <TaskPopBody
            currentWeek={currentWeek}
            goal={goal}
            key={goal.id}
            map={map}
            strings={strings}
            today={today}
            onEdit={onEdit}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function TaskPopBody({
  goal,
  map,
  today,
  currentWeek,
  strings,
  onEdit,
}: {
  goal: PlannerGoalDto;
  map: PlannerYearMapData;
  today: string;
  currentWeek: string;
  strings: PlannerGoalsStrings;
  onEdit: (goal: PlannerGoalDto) => void;
}) {
  const cockpit = usePlannerStrings();
  const queryClient = useQueryClient();
  const board = useQuery({
    queryKey: plannerQueryKeys.goalsBoard(today),
    queryFn: () => plannerFetchBoard({ today, doneDays: 366 }),
    staleTime: 30_000,
  });
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const monday = goal.period_start ?? currentWeek;
  const tasks = plannerGoalTasks(goal.id, board.data);
  const path = plannerMapPath(map, goal).filter(
    (step) => step.goals.length > 0,
  );
  const canAdd = monday >= currentWeek;
  const pillarName = goal.pillar
    ? strings.pillar[goal.pillar]
    : strings.noPillar;
  const head = [
    pillarName,
    strings.weekCode(plannerWeekNumber(monday)),
    plannerWeekRange(monday, strings),
  ].join(" · ");

  const add = async (event: FormEvent) => {
    event.preventDefault();
    const title = draft.trim();
    if (!title || busy) return;
    setBusy(true);
    try {
      // One request: the task is created already linked to the goal, so a
      // refused second request can no longer leave it in Backlog without one
      // while the kept draft invites a second task.
      const response = await plannerCreateTaskRequest({
        title,
        today,
        goal_id: goal.id,
      });
      setDraft("");
      if (response.goal_error) toast.warning(strings.map.taskAddedNoGoal);
      else toast.success(strings.map.taskAdded);
    } catch (error) {
      toast.error(
        plannerErrorMessage(
          error,
          strings.map.addTaskFailed,
          cockpit.toast.rateLimited,
        ),
      );
    } finally {
      setBusy(false);
      await queryClient.invalidateQueries({
        queryKey: plannerQueryKeys.boards,
      });
    }
  };

  return (
    <>
      <span className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <i aria-hidden="true" className="planner-dot" />
        {head}
      </span>
      <DialogTitle className="pr-8 text-lg leading-snug">
        {plannerGoalText(goal)}
      </DialogTitle>
      {goal.title.trim() && goal.lines.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
          {goal.lines.map((line) => (
            <li className={cn(line.struck && "line-through")} key={line.text}>
              {line.text}
            </li>
          ))}
        </ul>
      )}
      {goal.note && (
        <DialogDescription className="text-sm">{goal.note}</DialogDescription>
      )}
      {path.length > 0 && (
        <div className="planner-pop-path">
          {path.map((step) => (
            <div key={step.level}>
              <span className="font-mono text-[11px] text-muted-foreground uppercase">
                {step.level === "year"
                  ? strings.goals.year(map.year)
                  : step.level === "quarter"
                    ? strings.goals.quarter(step.quarter)
                    : strings.months[step.month]}
              </span>
              <span>{step.goals.map(plannerGoalText).join(" · ")}</span>
            </div>
          ))}
        </div>
      )}
      <ul aria-label={strings.goals.weeklyGoals} className="flex flex-col">
        {tasks.length === 0 && (
          <li className="py-2 text-sm text-muted-foreground">
            {board.isPending ? "…" : strings.map.noTasks}
          </li>
        )}
        {tasks.map(({ card, column }) => (
          <li className="border-b border-border last:border-b-0" key={card.id}>
            <Link
              className="flex items-center gap-3 py-2 text-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
              search={{ task: plannerTaskParamFromId(card.id) }}
              to="/cockpit"
            >
              <span
                className={cn(
                  "min-w-0 flex-1",
                  column === "done" && "text-muted-foreground line-through",
                )}
              >
                {card.title}
              </span>
              <span className="planner-pop-col" data-column={column}>
                {cockpit.column[column]}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {canAdd && (
        <form className="flex gap-2" onSubmit={add}>
          <Input
            aria-label={strings.map.newTask}
            disabled={busy}
            maxLength={500}
            placeholder={strings.map.newTask}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <Button
            disabled={busy || !draft.trim()}
            type="submit"
            variant="outline"
          >
            <PlusIcon data-icon="inline-start" />
            {strings.map.addTask}
          </Button>
        </form>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={() => onEdit(goal)}>
          {strings.map.editGoal}
        </Button>
        <Button render={<Link to="/cockpit" />}>
          {strings.map.openCockpit}
        </Button>
      </div>
    </>
  );
}
