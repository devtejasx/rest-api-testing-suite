import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { ApiError } from "./ApiError";

/** Header the Postman collection adds to every request it sends during a run. */
const TEST_RUN_HEADER = "x-test-run";

/** Runs in progress: one-time token → collection id. */
const active = new Map<string, string>();

/**
 * Tracks runs in progress. The suite tests this same API, so the API needs to
 * recognise its own test traffic: to stop a run from starting another run, and
 * to keep test logins from using up a real user's rate limit.
 */
export const testRuns = {
  /** Register a run and return its token. Rejects a second run of the same collection. */
  start(collectionId: string): string {
    if ([...active.values()].includes(collectionId)) {
      throw ApiError.conflict("This collection is already running");
    }
    const token = crypto.randomUUID();
    active.set(token, collectionId);
    return token;
  },

  finish(token: string): void {
    active.delete(token);
  },

  /** The token of the run that sent this request, if that run is still in progress. */
  tokenOf(req: Request): string | undefined {
    const token = req.get(TEST_RUN_HEADER);
    return token && active.has(token) ? token : undefined;
  },
};

/** Block a request sent by a test run from starting another run. */
export function rejectNestedRun(req: Request, _res: Response, next: NextFunction): void {
  if (testRuns.tokenOf(req)) {
    throw ApiError.conflict("A test run cannot start another run");
  }
  next();
}
