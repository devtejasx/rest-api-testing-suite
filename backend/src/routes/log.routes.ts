import { Router } from "express";
import { logController } from "../controllers/log.controller";
import { validate } from "../middleware/validate";
import { authenticate, authorize } from "../middleware/auth";
import { logQuerySchema } from "../validators/log.validator";

const router = Router();

// Read-only log stream for the Log Viewer (Feature 12). Admin-only: entries
// contain user emails, and anyone can register a Viewer account.
router.get(
  "/",
  authenticate,
  authorize("ADMIN"),
  validate({ query: logQuerySchema }),
  logController.list,
);

export default router;
