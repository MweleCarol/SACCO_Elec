import { Router } from "express";
import { authenticate } from "../../shared/middleware/authenticate";
import { authorize } from "../../shared/middleware/authorize";
import { validate } from "../../shared/middleware/validate";
import * as controller from "./users.controller";
import {
  updateOwnProfileSchema,
  adminUpdateUserSchema,
  createAdminAccountSchema,
  listUsersQuerySchema,
  userIdParamSchema,
  requestRoleChangeSchema,
  requestMfaResetSchema,
} from "./users.schema";

const router = Router();

router.use(authenticate); // every route below requires a logged-in user

router.get("/me", controller.getMe);
router.patch(
  "/me",
  validate({ body: updateOwnProfileSchema }),
  controller.updateMe,
);

// Before "/:id" routes so "summary" is not read as an id.
router.get("/summary", authorize("ELECTION_ADMINISTRATOR"), controller.summary);

router.get(
  "/",
  authorize("ELECTION_ADMINISTRATOR"),
  validate({ query: listUsersQuerySchema }),
  controller.listUsers,
);
router.post(
  "/",
  authorize("ELECTION_ADMINISTRATOR"),
  validate({ body: createAdminAccountSchema }),
  controller.createAdminAccount,
);
router.patch(
  "/:id",
  authorize("ELECTION_ADMINISTRATOR"),
  validate({ params: userIdParamSchema, body: adminUpdateUserSchema }),
  controller.adminUpdateUser,
);
// Need another administrator's approval (DAT).
router.post(
  "/:id/role-change",
  authorize("ELECTION_ADMINISTRATOR"),
  validate({ params: userIdParamSchema, body: requestRoleChangeSchema }),
  controller.requestRoleChange,
);
router.post(
  "/:id/mfa-reset",
  authorize("ELECTION_ADMINISTRATOR"),
  validate({ params: userIdParamSchema, body: requestMfaResetSchema }),
  controller.requestMfaReset,
);

export default router;
