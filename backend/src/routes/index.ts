import { Router } from "express";
import authRoutes from "../modules/auth/auth.routes";
import usersRoutes from "../modules/users/users.routes";
import membershipSyncRoutes from "../modules/membership-sync/membership-sync.routes";
import electionsRoutes from "../modules/elections/elections.routes";
import {
  nestedRouter as positionsNestedRoutes,
  standaloneRouter as positionsStandaloneRoutes,
} from "../modules/positions/positions.routes";
import {
  nestedRouter as candidatesNestedRoutes,
  standaloneRouter as candidatesStandaloneRoutes,
  nominationsRouter as nominationsRoutes,
} from "../modules/candidates/candidates.routes";
import { router as votingRoutes } from "../modules/voting/voting.routes";
import approvalsRoutes from "../modules/approvals/approvals.routes";
import { router as resultsRoutes } from "../modules/results/results.routes";
import auditRoutes from "../modules/audit/audit.routes";
import notificationsRoutes from "../modules/notifications/notifications.routes";
import governanceRoutes from "../modules/ai-governance/ai-governance.routes";
import settingsRoutes from "../modules/settings/settings.routes";

const router = Router();

router.use("/auth", authRoutes);
router.use("/users", usersRoutes);
router.use("/membership-sync", membershipSyncRoutes);
router.use("/settings", settingsRoutes);
router.use("/elections", electionsRoutes);
router.use("/elections/:electionId/positions", positionsNestedRoutes);
router.use("/positions", positionsStandaloneRoutes);
router.use("/elections/:electionId/candidates", candidatesNestedRoutes);
router.use("/candidates", candidatesStandaloneRoutes);
router.use("/elections/:electionId/nominations", nominationsRoutes);
router.use("/elections/:electionId", votingRoutes);
router.use("/approval-requests", approvalsRoutes);
router.use("/elections/:electionId", resultsRoutes);
router.use("/audit-logs", auditRoutes);
router.use("/notifications", notificationsRoutes);
router.use("/governance", governanceRoutes);

export default router;
