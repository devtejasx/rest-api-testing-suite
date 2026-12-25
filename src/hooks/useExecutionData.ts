import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { executionService } from "@/services";
import { queryKeys } from "./queryKeys";

/** Run a collection (POST /executions/run), then refresh everything it changes. */
export function useRunCollection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (collectionId: string) => executionService.run(collectionId),
    onSettled: () => {
      for (const queryKey of [
        queryKeys.dashboard,
        queryKeys.collections,
        queryKeys.executions,
        queryKeys.reports,
      ]) {
        queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}

/** List persisted execution history (GET /executions). */
export function useExecutions() {
  return useQuery({
    queryKey: queryKeys.executions,
    queryFn: executionService.list,
  });
}

/** Fetch a single persisted execution with its request results. */
export function useExecutionRecord(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.execution(id ?? "unknown"),
    queryFn: () => executionService.getById(id as string),
    enabled: Boolean(id),
  });
}
