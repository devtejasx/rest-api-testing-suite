import { z } from "zod";
import { ApiError } from "../utils/ApiError";
import { joinUrl, parseAddress, type ApiCheck, type ApiConfig } from "./apiChecker.service";

export const MAX_CHECKS = 50;
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

/* The parts of a Postman collection file (v2.x) that are used here. */

const pair = z.object({
  key: z.string().nullish(),
  value: z.unknown(),
  disabled: z.boolean().nullish(),
});
const auth = z.object({ type: z.string() }).nullish();

const requestSchema = z.object({
  method: z.string().default("GET"),
  url: z.union([z.string(), z.object({ raw: z.string().default(""), variable: z.array(pair).nullish() })]),
  header: z.union([z.array(pair), z.string()]).nullish(),
  body: z
    .object({
      mode: z.string().nullish(),
      raw: z.string().nullish(),
      urlencoded: z.array(pair).nullish(),
      options: z.object({ raw: z.object({ language: z.string().nullish() }).nullish() }).nullish(),
    })
    .nullish(),
  auth,
});

const eventSchema = z.object({
  listen: z.string(),
  script: z.object({ exec: z.union([z.array(z.string()), z.string()]).nullish() }).nullish(),
});

interface Item {
  name: string;
  item?: Item[];
  request?: string | z.infer<typeof requestSchema>;
  event?: z.infer<typeof eventSchema>[] | null;
  auth?: z.infer<typeof auth>;
}

const itemSchema: z.ZodType<Item, z.ZodTypeDef, unknown> = z.lazy(() =>
  z.object({
    name: z.string().default("Request"),
    item: z.array(itemSchema).optional(),
    request: z.union([z.string(), requestSchema]).optional(),
    event: z.array(eventSchema).nullish(),
    auth,
  }),
);

const fileSchema = z.object({
  item: z.array(itemSchema),
  variable: z.array(pair).nullish(),
  event: z.array(eventSchema).nullish(),
  auth,
});

/* ------------------------------- test scripts ------------------------------ */

const STATUS_CHECKS = [
  /pm\.response\.to\.have\.status\(\s*(\d{3})\s*\)/,
  /pm\.expect\(\s*pm\.response\.code\s*\)\.to\.(?:be\.)?(?:eql|equals?|eq)\(\s*(\d{3})\s*\)/,
  /pm\.expect\(\s*pm\.response\.code\s*\)\.to\.be\.oneOf\(\s*\[([\d\s,]+)\]\s*\)/,
];
/** Any other use of the status, such as `.to.be.below(500)`. */
const MENTIONS_STATUS = /pm\.response\.code|responseCode|\.have\.status\(/;
const TIME_CHECK = /pm\.expect\(\s*pm\.response\.responseTime\s*\)\.to\.be\.(?:below|lessThan)\(\s*(\d+)\s*\)/;
const ANY_CHECK = /pm\.expect\(|pm\.response\.to\./g;

/**
 * Read the status and response-time checks out of a test script. The script is
 * never run: it is code from a stranger, and this server holds secrets.
 */
function readScript(events: Item["event"]) {
  const code = (events ?? [])
    .filter((e) => e.listen === "test")
    .flatMap((e) => e.script?.exec ?? [])
    .join("\n")
    .replace(/^\s*\/\/.*$/gm, "");
  const status = STATUS_CHECKS.map((pattern) => pattern.exec(code)?.[1]).find(Boolean);
  const time = TIME_CHECK.exec(code)?.[1];
  const total = code.match(ANY_CHECK)?.length ?? 0;
  return {
    unreadable: !status && MENTIONS_STATUS.test(code),
    expectStatus: status?.match(/\d{3}/g)?.map(Number),
    maxMs: time ? Number(time) : undefined,
    total,
    unused: total - (status ? 1 : 0) - (time ? 1 : 0),
  };
}

/* ---------------------------------- import --------------------------------- */

const enabled = (pairs?: z.infer<typeof pair>[] | null) =>
  (pairs ?? []).filter((p) => p.key && !p.disabled).map((p) => [p.key!, String(p.value ?? "")] as const);

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/**
 * Turn a Postman collection file into checks. `address` replaces a variable at
 * the start of a URL, such as {{baseUrl}}. Whatever can't be used ends up in
 * `notes`, so the user knows what was not checked.
 */
export function importPostman(file: unknown, address?: string, headerName?: string): Omit<ApiConfig, "header"> {
  const parsed = fileSchema.safeParse(file);
  if (!parsed.success) {
    throw ApiError.badRequest("This is not a Postman collection file. In Postman, use Export on the collection.");
  }

  // Scripts often fill in a variable that is saved empty, so empty means missing.
  const variables = new Map(enabled(parsed.data.variable).filter(([, value]) => value));
  const fill = (text: string) => {
    let filled = text;
    // Twice, because a variable may use another variable.
    for (let i = 0; i < 2; i += 1) {
      filled = filled.replace(/\{\{([^{}]+)\}\}/g, (all, name: string) => variables.get(name.trim()) ?? all);
    }
    return filled;
  };

  const checks: ApiCheck[] = [];
  const missing = new Set<string>();
  let base = address;
  let needsValues = 0;
  let cantSend = 0;
  let unreadable = 0;
  let total = 0;
  let unused = 0;
  let hasSetup = false;
  let hasAuth = false;

  const requestUrl = (request: z.infer<typeof requestSchema>) => {
    let raw = typeof request.url === "string" ? request.url : request.url.raw;
    if (typeof request.url === "object") {
      for (const [key, value] of enabled(request.url.variable)) {
        raw = raw.replace(new RegExp(`/:${key.replace(/\W/g, "\\$&")}(?=[/?#]|$)`), () => `/${value}`);
      }
    }
    const start = /^\s*\{\{[^{}]+\}\}/.exec(raw)?.[0];
    if (!start) return fill(raw);
    if (!base) {
      const value = fill(start).trim();
      if (value.includes("{{")) {
        throw ApiError.badRequest(`This file uses ${start.trim()} for the address. Enter the API address too.`);
      }
      base = parseAddress(value).toString();
    }
    return joinUrl(base, fill(raw.slice(start.length)));
  };

  const add = (item: Item) => {
    const request = requestSchema.parse(
      typeof item.request === "string" ? { url: item.request } : item.request,
    );
    const { body } = request;
    const method = request.method.toUpperCase();
    if (!METHODS.includes(method) || (body?.mode && !["raw", "urlencoded"].includes(body.mode))) {
      cantSend += 1;
      return;
    }

    const headers: Record<string, string> = {};
    if (body?.mode === "raw" && body.options?.raw?.language === "json") {
      headers["content-type"] = "application/json";
    }
    if (body?.mode === "urlencoded") headers["content-type"] = "application/x-www-form-urlencoded";
    for (const [name, value] of Array.isArray(request.header) ? enabled(request.header) : []) {
      // The key the user typed in replaces the one in the file.
      if (name.toLowerCase() !== headerName?.toLowerCase()) headers[name.toLowerCase()] = fill(value);
    }

    const script = readScript(item.event);
    if (script.unreadable) {
      unreadable += 1; // guessing what it expects could call a working API broken
      return;
    }
    const check: ApiCheck = {
      name: item.name,
      method,
      url: requestUrl(request),
      headers,
      body:
        body?.mode === "urlencoded"
          ? new URLSearchParams(enabled(body.urlencoded).map(([k, v]): [string, string] => [k, fill(v)])).toString()
          : fill(body?.raw ?? "") || undefined,
      expectStatus: script.expectStatus,
      maxMs: script.maxMs,
    };

    const left = JSON.stringify([check.url, headers, check.body])
      .replace(/%7B/gi, "{") // joinUrl encodes braces
      .replace(/%7D/gi, "}")
      .match(/\{\{[^{}]+\}\}/g);
    if (left) {
      left.forEach((name) => missing.add(name));
      needsValues += 1;
      return;
    }
    check.url = parseAddress(check.url).toString();
    total += script.total;
    unused += script.unused;
    hasAuth ||= isAuth(request.auth);
    checks.push(check);
  };

  const walk = (items: Item[]) => {
    for (const item of items) {
      hasSetup ||= hasPrerequest(item.event);
      hasAuth ||= isAuth(item.auth);
      if (item.request) add(item);
      if (item.item) walk(item.item);
    }
  };
  hasSetup = hasPrerequest(parsed.data.event);
  hasAuth = isAuth(parsed.data.auth);
  walk(parsed.data.item);

  const notes: string[] = [];
  if (needsValues) {
    notes.push(`${count(needsValues, "request")} left out: no value in the file for ${[...missing].join(", ")}.`);
  }
  if (cantSend) {
    notes.push(`${count(cantSend, "request")} left out: files, form-data and unusual methods can't be sent.`);
  }
  if (unreadable) {
    notes.push(`${count(unreadable, "request")} left out: the expected status can't be read from the script.`);
  }
  if (checks.length > MAX_CHECKS) notes.push(`Only the first ${MAX_CHECKS} of ${checks.length} requests are used.`);
  if (unused) {
    notes.push(`Checks in the file that are not used: ${unused} of ${total}. Only status codes and response times are.`);
  }
  if (hasSetup) notes.push("Scripts that run before a request are not run.");
  if (hasAuth && !headerName) notes.push("The login settings in the file are not used. Add an API key if the API needs one.");

  if (checks.length === 0) {
    throw ApiError.badRequest(["No request in this file can be checked.", ...notes].join(" "));
  }
  return {
    url: base ?? new URL(checks[0].url).origin,
    checks: checks.slice(0, MAX_CHECKS),
    notes,
  };
}

const hasPrerequest = (events: Item["event"]) =>
  (events ?? []).some(
    (e) => e.listen === "prerequest" && [e.script?.exec ?? []].flat().some((line) => line.trim()),
  );

const isAuth = (value: z.infer<typeof auth>) => Boolean(value && value.type !== "noauth");
