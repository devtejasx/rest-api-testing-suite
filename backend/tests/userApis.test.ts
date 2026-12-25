import { once } from "node:events";
import fs from "node:fs";
import http, { type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import request from "supertest";
import { env } from "../src/config/env";
import { prisma } from "../src/prisma/client";
import { isPrivateAddress } from "../src/services/apiChecker.service";
import { app } from "./helpers";

interface Seen {
  method: string;
  url: string;
  headers: IncomingHttpHeaders;
  body: string;
}

/** Checks are sent to a small API started here, so the tests need no internet. */
describe("My APIs", () => {
  const seen: Seen[] = [];
  let api: Server;
  let other: Server;
  let base: string;
  let otherBase: string;
  let owner: string;
  let stranger: string;
  const emails: string[] = [];

  const listen = async (handler: http.RequestListener) => {
    const server = http.createServer(handler).listen(0, "127.0.0.1");
    await once(server, "listening");
    return { server, base: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
  };

  async function signUp(name: string): Promise<string> {
    const email = `${name}-${Date.now()}@example.com`;
    emails.push(email);
    const res = await request(app).post("/api/auth/register").send({ name, email, password: "Secret@123" });
    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe("VIEWER");
    return res.body.data.token;
  }

  const call = (method: "get" | "post" | "delete", url: string, token = owner) =>
    request(app)[method](`/api/my-apis${url}`).set("Authorization", `Bearer ${token}`);
  const add = (body: object, token?: string) => call("post", "", token).send(body);

  /** Add an API, check it, and return its results. */
  async function check(body: object) {
    seen.length = 0;
    const added = await add(body);
    expect(added.body.message).toBe("API added");
    const res = await call("post", `/${added.body.data.id}/run`);
    expect(res.status).toBe(200);
    await call("delete", `/${added.body.data.id}`);
    return { ...res.body.data.lastRun, api: res.body.data };
  }

  beforeAll(async () => {
    env.ALLOW_PRIVATE_APIS = true;
    ({ server: other, base: otherBase } = await listen((req, res) => {
      seen.push({ method: req.method!, url: req.url!, headers: req.headers, body: "" });
      res.end("ok");
    }));
    ({ server: api, base } = await listen(async (req, res) => {
      let body = "";
      for await (const chunk of req) body += chunk;
      seen.push({ method: req.method!, url: req.url!, headers: req.headers, body });
      const route = req.url!.split("?")[0];
      if (route === "/moved") return res.writeHead(302, { location: "/ok" }).end();
      if (route === "/away") return res.writeHead(302, { location: `${otherBase}/landed` }).end();
      if (route === "/trap") {
        env.ALLOW_PRIVATE_APIS = false; // from here on, act like the public site
        return res.writeHead(302, { location: `${otherBase}/internal` }).end();
      }
      if (route === "/loop") return res.writeHead(302, { location: "/loop" }).end();
      if (route === "/slow") return setTimeout(() => res.end("late"), 400);
      if (route === "/hang") return undefined;
      if (route === "/private") {
        return res.writeHead(req.headers.authorization === "Bearer my-key" ? 200 : 401).end();
      }
      const status = { "/ok": 200, "/v1/users": 200, "/": 200, "/created": 201 }[route] ?? 404;
      return res.writeHead(status).end("{}");
    }));
    owner = await signUp("owner");
    stranger = await signUp("stranger");
  });

  beforeEach(() => {
    env.ALLOW_PRIVATE_APIS = true;
  });

  afterAll(async () => {
    env.ALLOW_PRIVATE_APIS = false;
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
    for (const server of [api, other]) {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
  });

  describe("adding and checking", () => {
    it("needs only an address", async () => {
      const run = await check({ url: `${base}/ok` });
      expect(run).toMatchObject({ passed: 1, failed: 0, results: [{ statusCode: 200, passed: true, error: null }] });
      expect(run.api.name).toBe("127.0.0.1");
    });

    it("says what went wrong when the API does not work", async () => {
      expect((await check({ url: `${base}/nope` })).results[0]).toMatchObject({
        statusCode: 404,
        passed: false,
        error: "Expected success (200–299), got 404",
      });

      const { server, base: closed } = await listen(() => undefined);
      await new Promise((resolve) => server.close(resolve));
      expect((await check({ url: closed })).results[0]).toMatchObject({
        statusCode: null,
        error: "The server refused the connection",
      });
      expect((await check({ url: "http://no-such-api.invalid" })).results[0].error).toBe(
        "No server found at this address",
      );
    });

    it("sends the user's own checks and compares the status they expect", async () => {
      const run = await check({
        url: `${base}/v1?key=1`,
        checks: [
          { path: "/users?page=2" },
          { path: "missing", expectStatus: 404 },
          { method: "POST", path: "/users", body: '{"name":"A"}', expectStatus: 201 },
        ],
      });
      expect(seen.map((s) => `${s.method} ${s.url}`)).toEqual([
        "GET /v1/users?key=1&page=2",
        "GET /v1/missing?key=1",
        "POST /v1/users?key=1",
      ]);
      expect(seen[2]).toMatchObject({ body: '{"name":"A"}', headers: { "content-type": "application/json" } });
      expect(run.results.map((r: { passed: boolean }) => r.passed)).toEqual([true, true, false]);
      expect(run.results[2].error).toBe("Expected 201, got 200");
    });

    it("follows redirects, but not forever", async () => {
      expect((await check({ url: `${base}/moved` })).results[0]).toMatchObject({ statusCode: 200, passed: true });
      const seen302 = await check({ url: base, checks: [{ path: "/moved", expectStatus: 302 }] });
      expect(seen302.passed).toBe(1);
      expect((await check({ url: `${base}/loop` })).results[0]).toMatchObject({ statusCode: 302, passed: false });
    });

    it("gives up on an API that never answers", async () => {
      expect((await check({ url: `${base}/hang` })).results[0]).toMatchObject({
        statusCode: null,
        error: "No answer within 10 seconds",
      });
    });
  });

  describe("Postman files", () => {
    const file = (item: object[], rest = {}) => ({ info: { name: "Mine" }, item, ...rest });
    const tests = (...exec: string[]) => [{ listen: "test", script: { exec } }];

    it("checks the example file offered on the page", async () => {
      const example = JSON.parse(
        fs.readFileSync(path.resolve("../public/example.postman_collection.json"), "utf-8"),
      );
      const run = await check({ url: `${base}/v1`, postman: example });
      expect(seen.map((s) => s.url)).toEqual(["/v1/posts", "/v1/posts/0"]);
      expect(run.api).toMatchObject({ notes: [], checks: [{ expected: "200" }, { expected: "404" }] });
      expect(run.results.map((r: { passed: boolean }) => r.passed)).toEqual([false, true]);
    });

    it("reads folders, variables, headers, bodies and status checks", async () => {
      const run = await check({
        postman: file(
          [
            {
              name: "Folder",
              item: [
                {
                  name: "Create",
                  request: {
                    method: "POST",
                    url: { raw: "{{host}}/created" },
                    header: [{ key: "X-Team", value: "{{team}}" }, { key: "Host", value: "evil.example" }],
                    body: { mode: "raw", raw: '{"t":"{{team}}"}', options: { raw: { language: "json" } } },
                  },
                  event: tests("pm.test('x', () => { pm.expect(pm.response.code).to.be.oneOf([200, 201]); });"),
                },
              ],
            },
            {
              name: "Slow",
              request: `${base}/slow`,
              event: tests("pm.expect(pm.response.responseTime).to.be.below(100)"),
            },
            { name: "User", request: { url: { raw: `${base}/:v/users`, variable: [{ key: "v", value: "v1" }] } } },
          ],
          { variable: [{ key: "host", value: base }, { key: "team", value: "blue" }] },
        ),
      });
      expect(seen[0]).toMatchObject({
        method: "POST",
        url: "/created",
        body: '{"t":"blue"}',
        headers: { "x-team": "blue", "content-type": "application/json", host: base.slice(7) },
      });
      expect(run.results.map((r: { passed: boolean }) => r.passed)).toEqual([true, false, true]);
      expect(run.results[1].error).toMatch(/^Took \d+ ms, the limit is 100 ms$/);
      expect(run.api.notes).toEqual([]);
    });

    it("never runs scripts, and says what was left out", async () => {
      const run = await check({
        postman: file([
          {
            name: "Mixed",
            request: `${base}/ok`,
            event: [
              { listen: "prerequest", script: { exec: ["throw new Error('ran')"] } },
              ...tests("pm.response.to.have.status(200);", "pm.expect(pm.response.json().id).to.eql(1);", "process.exit(1)"),
            ],
          },
          { name: "Token", request: { url: `${base}/ok`, header: [{ key: "X-Token", value: "{{token}}" }] } },
          { name: "Upload", request: { method: "POST", url: `${base}/ok`, body: { mode: "formdata" } } },
          { name: "Odd", request: `${base}/nope`, event: tests("pm.expect(pm.response.code).to.be.below(500)") },
          { name: "Tunnel", request: { method: "CONNECT", url: `${base}/ok` } },
        ], { variable: [{ key: "token", value: "" }] }),
      });
      expect(run).toMatchObject({ passed: 1, failed: 0 });
      expect(run.api.notes).toEqual([
        "1 request left out: no value in the file for {{token}}.",
        "2 requests left out: files, form-data and unusual methods can't be sent.",
        "1 request left out: the expected status can't be read from the script.",
        "Checks in the file that are not used: 1 of 2. Only status codes and response times are.",
        "Scripts that run before a request are not run.",
      ]);
    });

    it("explains files it can't use (400)", async () => {
      for (const [postman, message] of [
        [{ hello: 1 }, /not a Postman collection/],
        [file([]), /No request in this file/],
        [file([{ name: "x", request: "{{baseUrl}}/a" }]), /uses \{\{baseUrl\}\}.*Enter the API address/],
      ] as const) {
        const res = await add({ postman });
        expect(res.status).toBe(400);
        expect(res.body.message).toMatch(message);
      }
    });
  });

  describe("API keys", () => {
    const header = { name: "Authorization", value: "Bearer my-key" };

    it("sends the key to the API but never back to the browser", async () => {
      const run = await check({ url: `${base}/private`, header });
      expect(run.passed).toBe(1);
      expect(run.api.headerName).toBe("Authorization");
      expect(JSON.stringify(run)).not.toContain("my-key");
    });

    it("stores it encrypted", async () => {
      const { id } = (await add({ url: `${base}/private`, header })).body.data;
      const row = await prisma.userApi.findUniqueOrThrow({ where: { id } });
      expect(JSON.stringify(row)).not.toContain("my-key");
      expect(Buffer.from(row.config, "base64").toString("latin1")).not.toContain("my-key");

      // A row that can't be read any more must not break the whole list.
      await prisma.userApi.update({ where: { id }, data: { config: "broken" } });
      const listed = await call("get", "");
      expect(listed.body.data[0].notes[0]).toMatch(/older server key/);
      expect((await call("post", `/${id}/run`)).status).toBe(400);
      expect((await call("delete", `/${id}`)).status).toBe(200);
    });

    it("does not give it to another site", async () => {
      await check({ url: `${base}/away`, header });
      expect(seen.map((s) => s.url)).toEqual(["/away", "/landed"]);
      expect(seen[0].headers.authorization).toBe("Bearer my-key");
      expect(seen[1].headers.authorization).toBeUndefined();

      const postman = { item: [{ name: "Elsewhere", request: `${otherBase}/x` }] };
      await check({ url: base, header, postman });
      expect(seen[0].headers.authorization).toBeUndefined();
    });
  });

  describe("privacy and safety", () => {
    it("needs a signed-in user (401)", async () => {
      expect((await request(app).get("/api/my-apis")).status).toBe(401);
      expect((await request(app).post("/api/my-apis").send({ url: base })).status).toBe(401);
    });

    it("hides a user's APIs from everyone else", async () => {
      const { id } = (await add({ url: `${base}/ok` })).body.data;
      expect((await call("get", "", stranger)).body.data).toEqual([]);
      expect((await call("post", `/${id}/run`, stranger)).status).toBe(404);
      expect((await call("delete", `/${id}`, stranger)).status).toBe(404);
      expect((await call("get", "")).body.data).toHaveLength(1);
      expect((await call("delete", `/${id}`)).status).toBe(200);
    });

    it("refuses private addresses, however they are written", async () => {
      env.ALLOW_PRIVATE_APIS = false;
      const port = new URL(base).port;
      for (const host of ["127.0.0.1", "localhost", "2130706433", "0x7f.1", "[::1]", "[::ffff:127.0.0.1]", "0.0.0.0"]) {
        const run = await check({ url: `http://${host}:${port}/ok` });
        expect([host, run.results[0].error]).toEqual([
          host,
          "This is a private address, so it can't be reached from here",
        ]);
      }
      expect(seen).toEqual([]);
    });

    it("does not follow a redirect to a private address", async () => {
      const run = await check({ url: `${base}/trap` });
      expect(run.results[0].error).toMatch(/private address/);
      expect(seen.map((s) => s.url)).toEqual(["/trap"]);
    });

    it.each([
      ["10.1.2.3", true],
      ["172.31.0.1", true],
      ["192.168.1.1", true],
      ["169.254.169.254", true],
      ["100.64.0.1", true],
      ["255.255.255.255", true],
      ["fd00::1", true],
      ["fe80::1", true],
      ["::", true],
      ["64:ff9b::7f00:1", true],
      ["2002:7f00:1::", true],
      ["8.8.8.8", false],
      ["172.32.0.1", false],
      ["2606:4700::1111", false],
    ])("treats %s as private: %s", (ip, expected) => {
      expect(isPrivateAddress(ip)).toBe(expected);
    });

    it("rejects addresses that are not web addresses (400)", async () => {
      for (const url of ["ftp://example.com", "file:///etc/passwd", "http://example.com:25", "https://a:b@example.com", "http://", "a b"]) {
        const res = await add({ url });
        expect([url, res.status]).toEqual([url, 400]);
      }
      expect((await add({})).body.errors[0].message).toBe("Enter the API address or choose a Postman file");
      expect((await add({ url: base, checks: [{ path: "http://169.254.169.254/" }] })).status).toBe(400);
    });

    it("runs one check at a time for each user (409)", async () => {
      const { id } = (await add({ url: `${base}/slow` })).body.data;
      const statuses = (await Promise.all([1, 2].map(() => call("post", `/${id}/run`)))).map((r) => r.status);
      expect(statuses.sort()).toEqual([200, 409]);
      await call("delete", `/${id}`);
    });

    it("keeps at most 10 APIs per user", async () => {
      const statuses: number[] = [];
      for (let i = 0; i < 11; i += 1) statuses.push((await add({ url: base }, stranger)).status);
      expect(statuses).toEqual([...Array(10).fill(201), 400]);
    });

    it("limits how often a user can check (429)", async () => {
      const busy = await signUp("busy");
      const { id } = (await add({ url: `${base}/ok` }, busy)).body.data;
      const statuses: number[] = [];
      for (let i = 0; i < 31; i += 1) statuses.push((await call("post", `/${id}/run`, busy)).status);
      expect(statuses).toEqual([...Array(30).fill(200), 429]);
    });
  });
});
