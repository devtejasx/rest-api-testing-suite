import { apiDelete, apiGet, apiPost } from "./axios";
import type { HttpMethod, NewUserApi, UserApi } from "@/types";

/** The backend stops a check after a minute, so wait slightly longer than that. */
const CHECK_TIMEOUT_MS = 70_000;

interface ApiUserApi extends Omit<UserApi, "lastRun"> {
  lastRun: {
    at: string;
    passed: number;
    failed: number;
    results: {
      statusCode: number | null;
      responseTime: number;
      passed: boolean;
      error: string | null;
    }[]; // in the same order as the checks
  } | null;
}

function mapUserApi(api: ApiUserApi): UserApi {
  return {
    ...api,
    lastRun: api.lastRun && {
      at: api.lastRun.at,
      passed: api.lastRun.passed,
      failed: api.lastRun.failed,
      requests: api.lastRun.results.map((result, i) => ({
        id: `${api.id}-${i}`,
        name: api.checks[i].name,
        method: api.checks[i].method as HttpMethod,
        endpoint: api.checks[i].url,
        status: result.passed ? "passed" : "failed",
        statusCode: result.statusCode ?? 0,
        responseTimeMs: result.responseTime,
        error: result.error,
      })),
    },
  };
}

/** The signed-in user's own APIs (/my-apis). */
export const userApisService = {
  async list(): Promise<UserApi[]> {
    return (await apiGet<ApiUserApi[]>("/my-apis")).map(mapUserApi);
  },

  async add(input: NewUserApi): Promise<UserApi> {
    return mapUserApi(await apiPost<ApiUserApi>("/my-apis", input));
  },

  /** Send the requests to the API. Resolves with the results once it is done. */
  async check(id: string): Promise<UserApi> {
    return mapUserApi(
      await apiPost<ApiUserApi>(`/my-apis/${id}/run`, undefined, { timeout: CHECK_TIMEOUT_MS }),
    );
  },

  remove(id: string): Promise<void> {
    return apiDelete(`/my-apis/${id}`);
  },
};
