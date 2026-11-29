import { Request, Response } from "express";
import { sendSuccess } from "../../shared/responses/ApiResponse";
import * as settingsService from "./settings.service";
import { SettingsChangeInput } from "./settings.schema";

export async function get(_req: Request, res: Response): Promise<void> {
  sendSuccess(
    res,
    await settingsService.getSettingsView(),
    "Settings retrieved.",
  );
}

export async function features(_req: Request, res: Response): Promise<void> {
  sendSuccess(res, await settingsService.getFeatures(), "Features retrieved.");
}

export async function requestChange(
  req: Request,
  res: Response,
): Promise<void> {
  const body = res.locals.validated?.body as SettingsChangeInput;
  const request = await settingsService.requestSettingsChange(
    req.user!.id,
    body,
  );
  sendSuccess(
    res,
    request,
    "Settings change requested. Another administrator must approve it.",
  );
}
