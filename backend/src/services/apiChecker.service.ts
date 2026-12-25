import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, isIPv6, type LookupFunction } from "node:net";
import { env } from "../config/env";
import { ApiError } from "../utils/ApiError";

export interface ApiCheck {
  name: string;
  method: string;
  url: string;
  headers?: Record<string, string>;
  body?: string;
  expectStatus?: number[]; // any 2xx when left out
  maxMs?: number;
}

export interface ApiConfig {
  url: string;
  header?: { name: string; value: string }; // e.g. an API key, sent only to `url`
  checks: ApiCheck[];
  notes: string[]; // parts of an uploaded Postman file that are not used
}

export interface CheckResult {
  statusCode: number | null; // null when the API did not answer
  responseTime: number; // milliseconds until the API started to answer
  passed: boolean;
  error: string | null;
}

export interface ApiRun {
  at: string;
  passed: number;
  failed: number;
  results: CheckResult[]; // in the same order as the checks
}

const CHECK_TIMEOUT_MS = 10_000;
const RUN_TIMEOUT_MS = 60_000;
const MAX_REDIRECTS = 5;
const REDIRECTS = [301, 302, 303, 307, 308];

/** Headers that control the connection itself, so users can't set them. */
const CONNECTION_HEADERS =
  /^(host|connection|content-length|transfer-encoding|upgrade|expect|te|trailer|keep-alive|proxy-.*)$/i;

/* ---------------------------- address safety ----------------------------- */

const privateV4 = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16], // includes cloud metadata servers
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3], // multicast and reserved
] as const) {
  privateV4.addSubnet(network, prefix, "ipv4");
}

const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
const privateV6 = new BlockList();
privateV6.addSubnet("2001::", 23, "ipv6"); // special use, including Teredo
privateV6.addSubnet("2001:db8::", 32, "ipv6");
privateV6.addSubnet("2002::", 16, "ipv6"); // 6to4 can wrap a private IPv4 address

export function isPrivateAddress(ip: string): boolean {
  return isIPv6(ip)
    ? !publicV6.check(ip, "ipv6") || privateV6.check(ip, "ipv6")
    : privateV4.check(ip, "ipv4");
}

class PrivateAddressError extends Error {}

function assertPublic(ip: string): void {
  if (!env.ALLOW_PRIVATE_APIS && isPrivateAddress(ip)) throw new PrivateAddressError();
}

/**
 * DNS lookup that refuses private addresses. The connection uses exactly the
 * address checked here, so a domain can't pass the check and then switch.
 */
const safeLookup: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "");
    try {
      addresses.forEach((a) => assertPublic(a.address));
    } catch (blocked) {
      return callback(blocked as Error, "");
    }
    if (options.all) callback(null, addresses);
    else callback(null, addresses[0].address, addresses[0].family);
  });
};

/** Parse an API address typed by a user. Adds https:// when there is no scheme. */
export function parseAddress(text: string): URL {
  const invalid = (why: string) => ApiError.badRequest(`"${text}" can't be checked: ${why}`);
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    throw invalid("it is not a valid web address");
  }
  if (!isWebUrl(url)) throw invalid("it must start with http:// or https:// and use a normal web port");
  if (url.username || url.password) throw invalid("put the login in the API key field, not in the address");
  return url;
}

/** Web addresses only. Low ports other than 80 and 443 belong to services like mail. */
function isWebUrl({ protocol, port }: URL): boolean {
  return /^https?:$/.test(protocol) && (!port || port === "80" || port === "443" || Number(port) >= 1024);
}

/** Add a path (which may have a query) to an address, keeping the address's own query. */
export function joinUrl(base: string, path: string): string {
  const url = new URL(base);
  const [pathname, query] = path.split("#")[0].split(/\?(.*)/s);
  if (pathname) url.pathname = `${url.pathname.replace(/\/$/, "")}/${pathname.replace(/^\//, "")}`;
  new URLSearchParams(query).forEach((value, name) => url.searchParams.append(name, value));
  return url.toString();
}

/* ------------------------------- checking -------------------------------- */

interface Answer {
  status: number;
  location?: string;
}

function send(url: URL, check: ApiCheck, headers: Record<string, string>, signal: AbortSignal): Promise<Answer> {
  return new Promise((resolve, reject) => {
    const host = url.hostname.replace(/^\[|\]$/g, "");
    if (isIP(host)) assertPublic(host); // Node skips the lookup for plain IPs
    const { request } = url.protocol === "https:" ? https : http;
    const req = request(
      url,
      { method: check.method, headers, agent: false, lookup: safeLookup, signal },
      (res) => {
        res.on("error", () => undefined);
        resolve({ status: res.statusCode ?? 0, location: res.headers.location });
        res.destroy(); // the body is not needed
      },
    );
    req.on("error", reject);
    req.end(check.body);
  });
}

function headersFor(check: ApiCheck, { url, header }: ApiConfig): Record<string, string> {
  const headers: Record<string, string> = {
    "user-agent": "REST-API-Testing-Suite",
    accept: "*/*",
  };
  for (const [name, value] of Object.entries(check.headers ?? {})) {
    if (!CONNECTION_HEADERS.test(name)) headers[name.toLowerCase()] = value;
  }
  // The API key goes only to the API it belongs to.
  if (header && new URL(check.url).origin === new URL(url).origin) {
    headers[header.name.toLowerCase()] = header.value;
  }
  return headers;
}

/** Send the request and follow redirects the way a browser does. */
async function fetchStatus(check: ApiCheck, config: ApiConfig, signal: AbortSignal): Promise<number> {
  const first = new URL(check.url);
  let url = first;
  let headers = headersFor(check, config);

  for (let hop = 0; ; hop += 1) {
    const { status, location } = await send(url, check, headers, signal);
    const follow =
      location &&
      REDIRECTS.includes(status) &&
      ["GET", "HEAD"].includes(check.method) &&
      !check.expectStatus?.includes(status);
    if (!follow || hop === MAX_REDIRECTS || !URL.canParse(location, url.href)) return status;

    url = new URL(location, url);
    if (!isWebUrl(url)) return status;
    // Don't hand the user's keys to another site.
    const sameSite =
      url.origin === first.origin || (url.hostname === first.hostname && url.protocol === "https:");
    if (!sameSite) headers = headersFor({ ...check, headers: {} }, { ...config, header: undefined });
  }
}

function explain(err: unknown): string {
  if (err instanceof PrivateAddressError) {
    return "This is a private address, so it can't be reached from here";
  }
  const code = (err as NodeJS.ErrnoException).code ?? "";
  if (/^(ENOTFOUND|EAI_AGAIN)$/.test(code)) return "No server found at this address";
  if (code === "ECONNREFUSED") return "The server refused the connection";
  if (/CERT|SELF_SIGNED|UNABLE_TO/.test(code)) return "The site's security certificate is not valid";
  if (/^ERR_(INVALID_CHAR|INVALID_HTTP_TOKEN)$/.test(code)) return "This request has an invalid header";
  return `Could not connect${code ? ` (${code})` : ""}`;
}

async function runCheck(check: ApiCheck, config: ApiConfig, deadline: number): Promise<CheckResult> {
  const left = deadline - Date.now();
  if (left <= 0) {
    return { statusCode: null, responseTime: 0, passed: false, error: "Not checked: the run took too long" };
  }

  const limit = Math.min(CHECK_TIMEOUT_MS, left);
  const signal = AbortSignal.timeout(limit);
  const start = performance.now();
  const elapsed = () => Math.round(performance.now() - start);
  try {
    const status = await fetchStatus(check, config, signal);
    const responseTime = elapsed();
    const wanted = check.expectStatus;
    let error: string | null = null;
    if (wanted ? !wanted.includes(status) : status < 200 || status > 299) {
      error = `Expected ${wanted ? wanted.join(" or ") : "success (200–299)"}, got ${status}`;
    } else if (check.maxMs && responseTime >= check.maxMs) {
      error = `Took ${responseTime} ms, the limit is ${check.maxMs} ms`;
    }
    return { statusCode: status, responseTime, passed: !error, error };
  } catch (err) {
    const error = signal.aborted ? `No answer within ${Math.ceil(limit / 1000)} seconds` : explain(err);
    return { statusCode: null, responseTime: elapsed(), passed: false, error };
  }
}

export const apiCheckerService = {
  /** Send every check to the API, one after another, and compare the answers. */
  async run(config: ApiConfig): Promise<ApiRun> {
    const at = new Date();
    const results: CheckResult[] = [];
    for (const check of config.checks) {
      results.push(await runCheck(check, config, at.getTime() + RUN_TIMEOUT_MS));
    }
    const passed = results.filter((r) => r.passed).length;
    return { at: at.toISOString(), passed, failed: results.length - passed, results };
  },
};
