import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/error";
import { moneyQueryKeys } from "./query-keys";
import { moneyStrings } from "./strings";

// One way to change money data (fork-owned add-on,
// docs/fork-money-tracker.md): run the request, refetch the page, and say so
// when it failed. Resolves to whether it worked, so a form can give back what
// was typed.

export function useMoneyWrite() {
  const queryClient = useQueryClient();
  const { mutateAsync } = useMutation({
    mutationFn: (request: () => Promise<unknown>) => request(),
    // Awaited, so a caller resumes once the page shows the change.
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: moneyQueryKeys.all }),
    onError: (error) => toast.error(errorMessage(error, moneyStrings.notSaved)),
  });
  return useCallback(
    (request: () => Promise<unknown>) =>
      mutateAsync(request).then(
        () => true,
        () => false,
      ),
    [mutateAsync],
  );
}

export type MoneyWrite = ReturnType<typeof useMoneyWrite>;
