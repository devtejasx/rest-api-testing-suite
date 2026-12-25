import request from "supertest";
import { app, login, loginAdmin } from "./helpers";

describe("Logs (Feature 12)", () => {
  const getLogs = (token: string, query = "") =>
    request(app).get(`/api/logs${query}`).set("Authorization", `Bearer ${token}`);

  it("rejects visitors who are not signed in (401)", async () => {
    const res = await request(app).get("/api/logs");
    expect(res.status).toBe(401);
    expect(res.body).not.toHaveProperty("data");
  });

  it.each(["viewer@rats.dev", "tester@rats.dev"])("forbids %s (403)", async (email) => {
    const { token } = await login(email, "Password@123");
    const res = await getLogs(token as string);
    expect(res.status).toBe(403);
  });

  it("lists logs for an Admin (paginated)", async () => {
    const res = await getLogs(await loginAdmin());
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data.items)).toBe(true);
    expect(typeof res.body.data.total).toBe("number");
  });

  it("filters logs by type", async () => {
    const res = await getLogs(await loginAdmin(), "?type=AUTH");
    expect(res.status).toBe(200);
    // Every returned entry (if any) should match the requested type.
    for (const log of res.body.data.items) {
      expect(log.type).toBe("AUTH");
    }
  });

  it("rejects an invalid type filter (400)", async () => {
    const res = await getLogs(await loginAdmin(), "?type=NONSENSE");
    expect(res.status).toBe(400);
  });
});
