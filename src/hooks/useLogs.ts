import { useQuery } from "@tanstack/react-query";
import { logsService } from "@/services/logs.service";

/** Fetch persisted logs, optionally filtered by type/level. Admin only. */
export function useLogs(filters: { type?: string; level?: string }, enabled: boolean) {
  return useQuery({
    queryKey: ["logs", filters],
    queryFn: () => logsService.list(filters),
    enabled,
  });
}
