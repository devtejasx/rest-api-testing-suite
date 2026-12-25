/** Application route paths — single source of truth for navigation. */
export const paths = {
  login: "/login",
  dashboard: "/",
  myApis: "/my-apis",
  collections: "/collections",
  collectionDetail: (id = ":id") => `/collections/${id}`,
  execution: "/execution",
  runCollection: (id: string) => `/execution?collection=${id}`,
  executions: "/executions",
  executionDetail: (id = ":id") => `/executions/${id}`,
  reports: "/reports",
  reportDetail: (id = ":id") => `/reports/${id}`,
  cicd: "/cicd",
  docker: "/docker",
  logs: "/logs",
  settings: "/settings",
} as const;
