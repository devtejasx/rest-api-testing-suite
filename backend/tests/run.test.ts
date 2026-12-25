import { once } from "node:events";
import fs from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import request from "supertest";
import { env } from "../src/config/env";
import { prisma } from "../src/prisma/client";
import { postmanService } from "../src/services/postman.service";
import { app, loginAdmin } from "./helpers";

/** These tests start real Newman runs against this app, listening on a free port. */
describe("Running a collection", () => {
  let server: Server;
  let token: string;
  const created: string[] = [];

  async function createCollection(folders: string[]) {
    const res = await request(app)
      .post("/api/collections")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: `Jest ${folders.join(" + ") || "empty"}`, folders });
    expect(res.status).toBe(201);
    created.push(res.body.data.id);
    return res.body.data as { id: string; totalRequests: number; totalTests: number };
  }

  const run = (collectionId: string) =>
    request(app)
      .post("/api/executions/run")
      .set("Authorization", `Bearer ${token}`)
      .send({ collectionId });

  const requestNames = (folders: string[]) =>
    postmanService.resolve(folders).folders.flatMap((f) => f.requests.map((r) => r.name));

  beforeAll(async () => {
    server = app.listen(0);
    await once(server, "listening");
    env.NEWMAN_TARGET_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
    token = await loginAdmin();
  });

  afterAll(async () => {
    await prisma.collection.deleteMany({ where: { id: { in: created } } });
    await new Promise((resolve) => server.close(resolve));
  });

  it("runs only the folders linked to that collection", async () => {
    const auth = await createCollection(["Authentication"]);
    const collections = await createCollection(["Collections"]);

    const authRun = await run(auth.id);
    const collectionsRun = await run(collections.id);

    for (const [res, folder, collection] of [
      [authRun, "Authentication", auth],
      [collectionsRun, "Collections", collections],
    ] as const) {
      expect(res.status).toBe(201);
      expect(res.body.data.status).toBe("SUCCESS");
      expect(res.body.data.results.map((r: { name: string }) => r.name).sort()).toEqual(
        requestNames([folder]).sort(),
      );
      // The counts shown before a run match what the run really does.
      expect(res.body.data.results).toHaveLength(collection.totalRequests);
      expect(res.body.data.report.totalTests).toBe(collection.totalTests);
    }
  });

  it("never starts another run from inside a run", async () => {
    const { id } = await createCollection(["Authentication", "Collections", "Trigger Run"]);
    const before = await prisma.execution.count();

    const res = await run(id);

    expect(res.status).toBe(201);
    const nested = res.body.data.results.find(
      (r: { name: string }) => r.name === "Run Execution (auth)",
    );
    expect(nested.statusCode).toBe(409);
    expect(await prisma.execution.count()).toBe(before + 1);
  });

  it("rejects a second run of a collection that is still running (409)", async () => {
    const { id } = await createCollection(["Health"]);
    const statuses = (await Promise.all([run(id), run(id)])).map((r) => r.status);
    expect(statuses.sort()).toEqual([201, 409]);

    // The lock is released afterwards.
    expect((await run(id)).status).toBe(201);
  });

  it("refuses to run a collection with no tests linked (400)", async () => {
    const { id } = await createCollection([]);
    const res = await run(id);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/no tests/i);
  });

  it("rejects folders that are not in the Postman file (400)", async () => {
    const res = await request(app)
      .post("/api/collections")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Bad folder", folders: ["No such folder"] });
    expect(res.status).toBe(400);
    expect(res.body.errors[0].field).toBe("folders");
  });

  it("keeps passwords and login tokens out of the public HTML report", async () => {
    const { id } = await createCollection(["Authentication"]);
    const res = await run(id);
    const html = fs.readFileSync(
      path.join(env.REPORTS_DIR, res.body.data.report.reportPath),
      "utf-8",
    );
    expect(html).toContain("Get Profile (me)");
    expect(html).not.toContain(env.SEED_ADMIN_PASSWORD);
    expect(html).not.toMatch(/eyJ[\w-]+\.[\w-]+\.[\w-]+/); // a JWT
  });

  // Last, because it uses up this file's login allowance.
  it("does not let a made-up run header skip the login rate limit", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 25; i += 1) {
      const res = await request(app).post("/api/auth/login").set("X-Test-Run", `fake-${i}`).send({});
      statuses.push(res.status);
    }
    expect(statuses).toContain(429);
  });
});
