import type { Request, Response } from "express";
import { userApiService } from "../services/userApi.service";
import { sendSuccess } from "../utils/ApiResponse";
import { asyncHandler } from "../utils/asyncHandler";
import type { AuthenticatedRequest } from "../types";

const userId = (req: Request) => (req as AuthenticatedRequest).user!.id;

export const userApiController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await userApiService.list(userId(req)));
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await userApiService.create(userId(req), req.body), 201, "API added");
  }),

  run: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await userApiService.run(req.params.id, userId(req)), 200, "Check finished");
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    await userApiService.remove(req.params.id, userId(req));
    sendSuccess(res, { id: req.params.id }, 200, "API deleted");
  }),
};
