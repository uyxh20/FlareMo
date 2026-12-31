import type {
  PlannerBoardCard,
  PlannerBoardResponse,
  PlannerPillar,
} from "@flaremo/contracts";

// The Today list's rows (fork-owned, docs/fork-customizations.md "One writing box
// and a slim sidebar"), read from the same board the Tasks page shows.

/** Tasks due today and not done: Doing first, then To Do, then Backlog. */
export function captureTodayCards(
  board: PlannerBoardResponse | undefined,
  today: string,
): PlannerBoardCard[] {
  if (!board) return [];
  const { doing, todo, backlog } = board.columns;
  return [...doing, ...todo, ...backlog].filter(
    (card) => card.due_at === today && card.dropped_at === null,
  );
}

/** The pillar of the task's goal, when it is one of this week's. */
export function captureCardPillar(
  board: PlannerBoardResponse | undefined,
  card: PlannerBoardCard,
): PlannerPillar | null {
  if (card.goal_id === null) return null;
  return (
    board?.week?.goals.find((goal) => goal.id === card.goal_id)?.pillar ?? null
  );
}

/**
 * The rows to draw: the cards due now, plus the ones just ticked, which stay in
 * their place for a moment so the tick is seen.
 */
export function captureKeepTicked(
  cards: readonly PlannerBoardCard[],
  ticked: ReadonlyMap<string, { card: PlannerBoardCard; index: number }>,
): PlannerBoardCard[] {
  const rows = cards.filter((card) => !ticked.has(card.id));
  for (const { card, index } of [...ticked.values()].sort(
    (left, right) => left.index - right.index,
  )) {
    rows.splice(Math.min(index, rows.length), 0, card);
  }
  return rows;
}
