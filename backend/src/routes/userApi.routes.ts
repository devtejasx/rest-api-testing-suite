import { Router } from "express";
import { userApiController } from "../controllers/userApi.controller";
import { authenticate } from "../middleware/auth";
import { userApiLimiter } from "../middleware/rateLimiter";
import { validate } from "../middleware/validate";
import { idParamSchema } from "../validators/common.validator";
import { createUserApiSchema } from "../validators/userApi.validator";

const router = Router();

// Any signed-in user, whatever their role. The service limits each to their own APIs.
router.use(authenticate);

router.get("/", userApiController.list);
router.post("/", validate({ body: createUserApiSchema }), userApiController.create);
router.post("/:id/run", userApiLimiter, validate({ params: idParamSchema }), userApiController.run);
router.delete("/:id", validate({ params: idParamSchema }), userApiController.remove);

export default router;
