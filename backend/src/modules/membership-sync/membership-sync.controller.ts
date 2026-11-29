import { Request, Response } from "express";
import { sendSuccess } from "../../shared/responses/ApiResponse";
import * as membershipSyncService from "./membership-sync.service";
import { ListRunsQuery, RunSyncInput } from "./membership-sync.schema";

export async function runSync(req: Request, res: Response): Promise<void> {
  const body = res.locals.validated?.body as RunSyncInput;
  const result = await membershipSyncService.runMembershipSync(
    body.records,
    req.user!.id,
    body.dryRun,
  );
  sendSuccess(
    res,
    result,
    body.dryRun
      ? "Preview ready. Nothing was saved."
      : "Membership sync completed.",
  );
}

export async function listRuns(req: Request, res: Response): Promise<void> {
  const query = res.locals.validated?.query as ListRunsQuery;
  sendSuccess(
    res,
    await membershipSyncService.listRuns(query.limit),
    "Sync history retrieved.",
  );
}
