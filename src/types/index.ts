/**
 * Central domain type definitions for the REST API Testing Suite.
 * These describe the shapes the (future) backend will return. For now they
 * are satisfied by the mock data layer under `src/services/mock`.
 */

/* ------------------------------------------------------------------ */
/* Shared primitives                                                   */
/* ------------------------------------------------------------------ */

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";

export type RunStatus = "passed" | "failed" | "running" | "queued" | "skipped" | "cancelled";

export type HealthStatus = "healthy" | "degraded" | "down" | "unknown";

export type Environment = "development" | "staging" | "production";

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

export interface DashboardStats {
  totalApis: number;
  collections: number;
  testsExecuted: number;
  passedTests: number;
  failedTests: number;
  avgResponseTimeMs: number;
  lastExecution: string; // ISO date
  dockerStatus: HealthStatus;
  githubActionsStatus: RunStatus;
}

export interface PassFailDatum {
  name: "Passed" | "Failed" | "Skipped";
  value: number;
}

export interface ResponseTimePoint {
  timestamp: string; // label e.g. "09:00"
  responseTime: number; // ms
  p95: number; // ms
}

export interface ExecutionTrendPoint {
  date: string; // e.g. "Mon"
  passed: number;
  failed: number;
}

export interface ActivityItem {
  id: string;
  collection: string;
  status: RunStatus;
  triggeredBy: string;
  environment: Environment;
  durationMs: number;
  timestamp: string; // ISO
}

export interface DashboardData {
  stats: DashboardStats;
  passFail: PassFailDatum[];
  responseTimes: ResponseTimePoint[];
  executionTrend: ExecutionTrendPoint[];
  recentActivity: ActivityItem[];
}

/* ------------------------------------------------------------------ */
/* Collections                                                         */
/* ------------------------------------------------------------------ */

export interface Collection {
  id: string;
  name: string;
  description: string;
  requestCount: number;
  testCount: number;
  lastRun: string; // ISO
  status: RunStatus;
  passRate: number; // 0-100
  tags: string[];
  runnable: boolean; // false when no tests are linked to it
}

export interface ApiRequest {
  id: string;
  name: string;
  method: HttpMethod;
  endpoint: string;
  tests: string[]; // assertion descriptions
}

export interface CollectionFolder {
  id: string;
  name: string;
  requests: ApiRequest[];
}

export interface CollectionDetail extends Collection {
  baseUrl: string;
  folders: CollectionFolder[];
}

/* ------------------------------------------------------------------ */
/* Test execution                                                      */
/* ------------------------------------------------------------------ */

export interface ExecutionRequestResult {
  id: string;
  name: string;
  method: HttpMethod;
  endpoint: string;
  status: RunStatus;
  statusCode: number;
  responseTimeMs: number;
  error: string | null; // first failed check, if any
}

/** A persisted execution record returned by GET /executions. */
export interface ExecutionRecord {
  id: string;
  collection: string;
  status: RunStatus;
  durationMs: number;
  startedAt: string;
  finishedAt: string | null;
  passed: number;
  failed: number;
  total: number;
  averageResponseTimeMs: number;
  requests: ExecutionRequestResult[];
}

/* ------------------------------------------------------------------ */
/* My APIs                                                             */
/* ------------------------------------------------------------------ */

/** An API the signed-in user added, with the result of its latest check. */
export interface UserApi {
  id: string;
  name: string;
  url: string;
  headerName: string | null; // set when an API key is saved
  notes: string[]; // parts of an uploaded file that are not used
  checks: { name: string; method: HttpMethod; url: string; expected: string }[];
  lastRun: {
    at: string;
    passed: number;
    failed: number;
    requests: ExecutionRequestResult[];
  } | null;
}

/** What the user enters to add an API. Only `url` or `postman` is needed. */
export interface NewUserApi {
  name?: string;
  url?: string;
  header?: { name: string; value: string };
  checks?: { method: HttpMethod; path: string; expectStatus?: number; body?: string }[];
  postman?: unknown; // the contents of a Postman collection file
}

/* ------------------------------------------------------------------ */
/* Reports                                                             */
/* ------------------------------------------------------------------ */

export interface ReportSummary {
  id: string;
  collection: string;
  date: string; // ISO
  durationMs: number;
  passPct: number;
  failPct: number;
  status: RunStatus;
  environment: Environment;
  totalRequests: number;
}

export interface AssertionResult {
  id: string;
  request: string;
  assertion: string;
  status: "passed" | "failed";
  actual?: string;
}

export interface FailedRequest {
  id: string;
  name: string;
  method: HttpMethod;
  endpoint: string;
  statusCode: number;
  error: string;
  responseTimeMs: number;
}

export interface ReportDetail extends ReportSummary {
  passed: number;
  failed: number;
  skipped: number;
  assertions: AssertionResult[];
  failedRequests: FailedRequest[];
  responseTimes: ResponseTimePoint[];
}

/* ------------------------------------------------------------------ */
/* CI/CD                                                               */
/* ------------------------------------------------------------------ */

export type PipelineStepStatus = "success" | "failed" | "running" | "pending" | "skipped";

export interface PipelineStep {
  id: string;
  name: string;
  status: PipelineStepStatus;
  durationMs: number;
  startedAt: string; // ISO
}

export interface WorkflowRun {
  id: string;
  name: string;
  branch: string;
  commit: string;
  commitMessage: string;
  author: string;
  status: RunStatus;
  triggeredBy: "push" | "pull_request" | "schedule" | "manual";
  startedAt: string;
  durationMs: number;
  steps: PipelineStep[];
}

/* ------------------------------------------------------------------ */
/* Docker                                                              */
/* ------------------------------------------------------------------ */

export interface DockerContainer {
  id: string;
  name: string;
  image: string;
  status: HealthStatus;
  state: "running" | "exited" | "restarting";
  ports: string[];
  cpuPct: number;
  memoryUsedMb: number;
  memoryLimitMb: number;
  uptime: string;
  logs: string[];
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

export interface AppSettings {
  theme: "dark" | "light";
  environment: Environment;
  apiUrl: string;
  postmanEnvironment: string;
  github: {
    repository: string;
    workflow: string;
    token: string; // masked in UI
  };
}
