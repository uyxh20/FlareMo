import type {
  PlannerBoardCard,
  PlannerBoardResponse,
  PlannerPillar,
} from "@flaremo/contracts";

// The Today list's rows (fork-owned, docs/fork-customizations.md "One writing box
// and a slim sidebar"), read from the same board the Tasks page shows.

/**
 * Every open task being worked on or lined up: Doing first, then To Do, each in
 * the board's own order, whatever its due date. Backlog stays on the board.
 */
export function captureTodayCards(
  board: PlannerBoardResponse | undefined,
): PlannerBoardCard[] {
  if (!board) return [];
  const { doing, todo } = board.columns;
  return [...doing, ...todo].filter((card) => card.dropped_at === null);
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
 * The rows to draw: the open cards, with the ones just ticked kept in their
 * place while the tick can still be taken back.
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
