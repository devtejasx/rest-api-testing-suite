import type { Prisma, UserApi } from "@prisma/client";
import { userApiRepository } from "../repositories/userApi.repository";
import { ApiError } from "../utils/ApiError";
import { decrypt, encrypt } from "../utils/secretBox";
import type { CreateUserApiInput } from "../validators/userApi.validator";
import { apiCheckerService, joinUrl, parseAddress, type ApiConfig, type ApiRun } from "./apiChecker.service";
import { importPostman } from "./postmanImport.service";

const MAX_APIS = 10;

/** Users with a check in progress. One at a time also stops an API from checking itself forever. */
const checking = new Set<string>();

/** What the owner sees. Header values and request bodies are never sent back. */
export interface UserApiView {
  id: string;
  name: string;
  url: string;
  headerName: string | null;
  notes: string[];
  checks: { name: string; method: string; url: string; expected: string; maxMs: number | null }[];
  lastRun: ApiRun | null;
  createdAt: Date;
}

function readConfig(api: UserApi): ApiConfig | null {
  try {
    return JSON.parse(decrypt(api.config)) as ApiConfig;
  } catch {
    return null; // saved with a different JWT_SECRET
  }
}

const UNREADABLE = "This API was saved with an older server key. Delete it and add it again.";

function toView(api: UserApi): UserApiView {
  const config = readConfig(api);
  return {
    id: api.id,
    name: api.name,
    url: config?.url ?? "",
    headerName: config?.header?.name ?? null,
    notes: config?.notes ?? [UNREADABLE],
    checks: (config?.checks ?? []).map(({ name, method, url, expectStatus, maxMs }) => ({
      name,
      method,
      url,
      expected: expectStatus?.join(" or ") ?? "200–299",
      maxMs: maxMs ?? null,
    })),
    lastRun: config ? (api.lastRun as unknown as ApiRun | null) : null,
    createdAt: api.createdAt,
  };
}

function toConfig({ url: typed, header, checks, postman }: CreateUserApiInput): ApiConfig {
  const url = typed && parseAddress(typed).toString();
  if (postman) return { ...importPostman(postman, url, header?.name), header };

  // Without any checks, see whether the address itself answers.
  const list = checks.length ? checks : [{ method: "GET", path: "", expectStatus: undefined, body: undefined }];
  return {
    url: url!,
    header,
    notes: [],
    checks: list.map(({ method, path, expectStatus, body }) => ({
      name: path ? `${method} ${path}` : "The address answers",
      method,
      url: joinUrl(url!, path),
      headers: body ? { "content-type": "application/json" } : undefined,
      body,
      expectStatus: expectStatus ? [expectStatus] : undefined,
    })),
  };
}

/** APIs that users add and check themselves. Each user sees only their own. */
export const userApiService = {
  async list(userId: string): Promise<UserApiView[]> {
    return (await userApiRepository.findMany(userId)).map(toView);
  },

  async create(userId: string, input: CreateUserApiInput): Promise<UserApiView> {
    const config = toConfig(input);
    if ((await userApiRepository.count(userId)) >= MAX_APIS) {
      throw ApiError.badRequest(`You can keep up to ${MAX_APIS} APIs. Delete one to add another.`);
    }
    const api = await userApiRepository.create({
      userId,
      name: input.name ?? new URL(config.url).hostname,
      config: encrypt(JSON.stringify(config)),
    });
    return toView(api);
  },

  /** Send the requests and save the result. */
  async run(id: string, userId: string): Promise<UserApiView> {
    const api = await userApiRepository.find(id, userId);
    if (!api) throw ApiError.notFound("API not found");
    const config = readConfig(api);
    if (!config) throw ApiError.badRequest(UNREADABLE);

    if (checking.has(userId)) {
      throw ApiError.conflict("Another check is still running. Wait for it to finish.");
    }
    checking.add(userId);
    try {
      const run = await apiCheckerService.run(config);
      return toView(await userApiRepository.saveRun(id, run as unknown as Prisma.InputJsonValue));
    } finally {
      checking.delete(userId);
    }
  },

  async remove(id: string, userId: string): Promise<void> {
    if (!(await userApiRepository.delete(id, userId))) throw ApiError.notFound("API not found");
  },
};
