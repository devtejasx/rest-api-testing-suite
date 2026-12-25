import request from "supertest";
import { createApp } from "../src/app";
import { env } from "../src/config/env";

describe("Behind a proxy", () => {
  it("limits each visitor separately, not everyone together", async () => {
    env.TRUST_PROXY = 1;
    const app = createApp();
    const badLogin = (ip: string) =>
      request(app).post("/api/auth/login").set("X-Forwarded-For", ip).send({});

    let status = 0;
    for (let i = 0; i < 21; i += 1) status = (await badLogin("203.0.113.1")).status;

    expect(status).toBe(429);
    expect((await badLogin("203.0.113.2")).status).toBe(400);
  });
});
