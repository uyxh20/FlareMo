import { useQuery } from "@tanstack/react-query";
import { plannerFetchBoard } from "@/planner/api";
import { plannerQueryKeys } from "@/planner/query-keys";
import { usePlannerToday } from "@/planner/use-planner-clock";

/**
 * The board the Tasks page shows, for the Notes page (fork-owned): today's tasks
 * and the week's goals. One cache entry for both pages, so a change on either
 * shows on the other.
 */
export function useCaptureBoard() {
  const today = usePlannerToday();
  const board = useQuery({
    queryKey: plannerQueryKeys.board(today, false),
    queryFn: () => plannerFetchBoard({ today }),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
  return { today, board: board.data };
}
