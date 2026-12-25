import type { Request } from "express";
import rateLimit from "express-rate-limit";
import { env } from "../config/env";
import { testRuns } from "../utils/testRuns";
import type { AuthenticatedRequest, ErrorResponse } from "../types";

const tooMany: ErrorResponse = {
  success: false,
  message: "Too many requests, please try again later",
  errors: [],
};

/** Limit by IP, but give each test run its own allowance so it can't lock users out. */
function keyGenerator(req: Request): string {
  const run = testRuns.tokenOf(req);
  return run ? `run:${run}` : (req.ip ?? "unknown");
}

/** Global API rate limiter. */
export const apiLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.RATE_LIMIT_MAX,
  keyGenerator,
  standardHeaders: true,
  legacyHeaders: false,
  message: tooMany,
});

/** Stricter limiter for auth endpoints to slow brute-force attempts. */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  keyGenerator,
  standardHeaders: true,
  legacyHeaders: false,
  message: tooMany,
});

/** Limit how often one user can check their own APIs. Must run after `authenticate`. */
export const userApiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyGenerator: (req) => (req as AuthenticatedRequest).user!.id,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ...tooMany, message: "You can run 30 checks every 15 minutes. Please try again later." },
});
