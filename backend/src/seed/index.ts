import type { ExecutionStatus, Prisma } from "@prisma/client";
import { prisma } from "../prisma/client";
import { hashPassword } from "../utils/password";
import { env } from "../config/env";
import { logger } from "../config/logger";
import { collectionService } from "../services/collection.service";
import { postmanService } from "../services/postman.service";

/** Each collection runs its own folders of the Postman file. */
const COLLECTIONS = [
  { name: "Security & Edge Cases", description: "Bad tokens, malformed input, injection attempts and rate limits.", folders: ["Security & Edge Cases"] },
  { name: "Executions & Reports", description: "Execution history, reports and their details.", folders: ["Executions", "Reports"] },
  { name: "Collections", description: "Create, read, update and delete collections.", folders: ["Collections"] },
  { name: "Authentication", description: "Register, log in and read the user profile.", folders: ["Authentication"] },
  { name: "Dashboard & Status", description: "Health check, dashboard metrics and infrastructure status.", folders: ["Health", "Dashboard", "Docker", "GitHub"] },
];

const MAX_RESULTS_PER_EXECUTION = 5;
const EXECUTION_COUNT = 20;

function randomBetween(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** Remove existing data in FK-safe order. */
async function reset(): Promise<void> {
  await prisma.report.deleteMany();
  await prisma.requestResult.deleteMany();
  await prisma.execution.deleteMany();
  await prisma.collection.deleteMany();
  await prisma.user.deleteMany();
}

/**
 * Seed an empty database with demo data: 3 users, 5 collections that really run,
 * and 20 made-up past executions so the charts have something to show.
 *
 * A database that already has data is left alone, because the container runs
 * this on every start. Pass `reset` to delete everything and seed again.
 */
export async function seedDatabase({ reset: shouldReset = false } = {}): Promise<void> {
  if (shouldReset) {
    logger.warn("🧹 Reset requested — deleting existing data");
    await reset();
  } else if ((await prisma.user.count()) > 0 || (await prisma.collection.count()) > 0) {
    logger.info("🌱 Database already has data — skipping seed");
    return;
  }
  logger.info("🌱 Seeding database…");

  // 1 admin user.
  const adminPassword = await hashPassword(env.SEED_ADMIN_PASSWORD);
  await prisma.user.create({
    data: {
      name: "Admin",
      email: env.SEED_ADMIN_EMAIL,
      password: adminPassword,
      role: "ADMIN",
    },
  });
  logger.info(`   • admin user: ${env.SEED_ADMIN_EMAIL}`);

  // Demo users for role-based access (Feature 8).
  const demoPassword = await hashPassword("Password@123");
  await prisma.user.createMany({
    data: [
      { name: "Tester", email: "tester@rats.dev", password: demoPassword, role: "TESTER" },
      { name: "Viewer", email: "viewer@rats.dev", password: demoPassword, role: "VIEWER" },
    ],
    skipDuplicates: true,
  });
  logger.info("   • demo users: tester@rats.dev (TESTER), viewer@rats.dev (VIEWER)");

  const { missing } = postmanService.resolve(COLLECTIONS.flatMap((c) => c.folders));
  if (missing.length > 0) {
    logger.warn(`   • no demo collections: not in the Postman file: ${missing.join(", ")}`);
    return;
  }

  // 5 collections, one at a time so they always list in the same order.
  const collections = [];
  for (const c of COLLECTIONS) {
    collections.push(await collectionService.create({ ...c, totalRequests: 0, totalTests: 0 }));
  }
  logger.info(`   • ${collections.length} collections`);

  let resultCount = 0;
  let reportCount = 0;

  // 20 past executions, each with up to 5 request results and 1 report.
  for (let i = 0; i < EXECUTION_COUNT; i += 1) {
    const collection = collections[i % collections.length];
    const requests = postmanService
      .resolve(collection.folders)
      .folders.flatMap((f) => f.requests)
      .slice(0, MAX_RESULTS_PER_EXECUTION);
    const startedAt = new Date(Date.now() - i * 6 * 60 * 60 * 1000); // every 6h back

    const execution = await prisma.execution.create({
      data: { collectionId: collection.id, status: "RUNNING", startedAt },
    });

    const results: Prisma.RequestResultCreateManyInput[] = [];
    let passed = 0;
    let failed = 0;
    let totalResponseTime = 0;

    for (const { name, method, endpoint } of requests) {
      const responseTime = randomBetween(45, 480);
      const ok = Math.random() > 0.12;
      const statusCode = ok ? (method === "POST" ? 201 : 200) : randomBetween(400, 500);

      totalResponseTime += responseTime;
      ok ? (passed += 1) : (failed += 1);
      results.push({ executionId: execution.id, name, endpoint, method, statusCode, responseTime, passed: ok });
    }

    await prisma.requestResult.createMany({ data: results });
    resultCount += results.length;

    const averageResponseTime = Math.round(totalResponseTime / requests.length);
    const status: ExecutionStatus = failed > 0 ? "FAILED" : "SUCCESS";
    const duration = totalResponseTime + randomBetween(200, 1500);

    await prisma.execution.update({
      where: { id: execution.id },
      data: { status, duration, finishedAt: new Date(startedAt.getTime() + duration) },
    });

    await prisma.report.create({
      data: {
        executionId: execution.id,
        totalTests: requests.length,
        passed,
        failed,
        averageResponseTime,
      },
    });
    reportCount += 1;
  }

  logger.info(`   • ${EXECUTION_COUNT} executions`);
  logger.info(`   • ${resultCount} request results`);
  logger.info(`   • ${reportCount} reports`);
  logger.info("✅ Seed complete");
}
