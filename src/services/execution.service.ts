import { apiGet, apiPost } from "./axios";
import { mapExecution } from "./mappers";
import type { ApiExecution, ApiPaginated } from "./api.types";
import type { ExecutionRecord } from "@/types";

/** The backend stops a run after 2 minutes, so wait slightly longer than that. */
const RUN_TIMEOUT_MS = 130_000;

/**
 * Executions service. Starts runs (POST /executions/run) and reads the
 * execution history (GET /executions, GET /executions/:id).
 */
export const executionService = {
  /** Run a collection. Resolves with the results once the run has finished. */
  async run(collectionId: string): Promise<ExecutionRecord> {
    const execution = await apiPost<ApiExecution>(
      "/executions/run",
      { collectionId },
      { timeout: RUN_TIMEOUT_MS },
    );
    return mapExecution(execution);
  },

  async list(): Promise<ExecutionRecord[]> {
    const page = await apiGet<ApiPaginated<ApiExecution>>("/executions", {
      params: { pageSize: 50 },
    });
    return page.items.map(mapExecution);
  },

  async getById(id: string): Promise<ExecutionRecord> {
    const execution = await apiGet<ApiExecution>(`/executions/${id}`);
    return mapExecution(execution);
  },
};
