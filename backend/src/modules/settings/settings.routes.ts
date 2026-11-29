import { Router } from "express";
import { authenticate } from "../../shared/middleware/authenticate";
import { authorize } from "../../shared/middleware/authorize";
import { validate } from "../../shared/middleware/validate";
import * as controller from "./settings.controller";
import { settingsChangeSchema } from "./settings.schema";

const router = Router();

router.use(authenticate);

// Which AI helpers are on: any signed-in user (the member app needs it).
router.get("/features", controller.features);
// The settings and the fixed security rules: all staff (officers need the
// minimum approvals when creating an election; auditors check the rules).
router.get(
  "/",
  authorize("ELECTION_OFFICER", "ELECTION_ADMINISTRATOR", "AUDITOR"),
  controller.get,
);
// Needs another administrator's approval (DAT).
router.post(
  "/change-request",
  authorize("ELECTION_ADMINISTRATOR"),
  validate({ body: settingsChangeSchema }),
  controller.requestChange,
);

export default router;
