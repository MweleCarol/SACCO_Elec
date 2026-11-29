import { Prisma, SystemSettings } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { env } from "../../config/env";
import { ConflictError } from "../../shared/errors/ConflictError";
import { writeAuditLogInTransaction } from "../audit/audit.service";
import { notifyAdministrators } from "../notifications/notifications.service";
import { requestAdminApproval } from "../approvals/approvals.service";
import {
  ApprovalRequestDto,
  toApprovalRequestDto,
} from "../approvals/approvals.dto";
import {
  findPendingForResource,
  getTally,
} from "../approvals/approvals.repository";
import { SettingsChangeInput } from "./settings.schema";

export const EDITABLE = [
  "minimumApprovals",
  "closingReminderHours",
  "memberAssistantEnabled",
  "staffCopilotEnabled",
] as const;
type Editable = (typeof EDITABLE)[number];
export type EditableSettings = Pick<SystemSettings, Editable>;

const LABEL: Record<Editable, string> = {
  minimumApprovals: "Minimum approvals for election actions",
  closingReminderHours: "Voting-closes-soon reminder (hours before)",
  memberAssistantEnabled: "Member help assistant",
  staffCopilotEnabled: "Staff Copilot",
};

// The one settings row. Created with the defaults if it is missing (a new or
// emptied database), so callers never have to handle "no settings".
export async function getSettings(
  client: Prisma.TransactionClient = prisma,
): Promise<SystemSettings> {
  return client.systemSettings.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });
}

function pick(s: SystemSettings): EditableSettings {
  return {
    minimumApprovals: s.minimumApprovals,
    closingReminderHours: s.closingReminderHours,
    memberAssistantEnabled: s.memberAssistantEnabled,
    staffCopilotEnabled: s.staffCopilotEnabled,
  };
}

// Security rules fixed in the server configuration. Shown so administrators
// and auditors can see what is in force; changed only by redeploying.
// Never includes a secret: the AI key is reported only as set or not.
function fixedRules() {
  return {
    staffTwoFactorRequired: true,
    accountChangeApprovals: 1,
    approvalRequestExpiryDays: 7,
    rejectionNeedsReason: true,
    accessTokenLifetime: env.JWT_ACCESS_EXPIRES_IN,
    refreshTokenLifetime: env.JWT_REFRESH_EXPIRES_IN,
    signInAttemptsPer15Minutes: env.AUTH_RATE_LIMIT_MAX,
    aiQuestionsPer15Minutes: env.AI_RATE_LIMIT_MAX,
    aiKeyConfigured: Boolean(env.GEMINI_API_KEY),
    timeZone: env.GOVERNANCE_TIMEZONE,
    // Only ever true on a development machine; the server will not start
    // with it in production.
    devSkipMfa: env.DEV_SKIP_MFA && env.NODE_ENV === "development",
  };
}

export interface SettingsDto {
  editable: EditableSettings;
  updatedAt: Date;
  updatedBy: string | null;
  pendingChange: ApprovalRequestDto | null;
  fixed: ReturnType<typeof fixedRules>;
}

export async function getSettingsView(): Promise<SettingsDto> {
  const s = await getSettings();
  const [updatedBy, pending] = await Promise.all([
    s.updatedById
      ? prisma.user.findUnique({
          where: { id: s.updatedById },
          select: { fullName: true },
        })
      : null,
    findPendingForResource("Settings", "system", "SETTINGS_CHANGE"),
  ]);
  return {
    editable: pick(s),
    updatedAt: s.updatedAt,
    updatedBy: updatedBy?.fullName ?? null,
    pendingChange: pending
      ? toApprovalRequestDto(pending, await getTally(pending.id))
      : null,
    fixed: fixedRules(),
  };
}

// For every signed-in user: which AI helpers are switched on.
export async function getFeatures() {
  const s = await getSettings();
  return {
    memberAssistantEnabled: s.memberAssistantEnabled,
    staffCopilotEnabled: s.staffCopilotEnabled,
  };
}

export type SettingsChangePayload = {
  changes: {
    setting: Editable;
    label: string;
    from: number | boolean;
    to: number | boolean;
  }[];
  reason: string;
};

export async function requestSettingsChange(
  adminId: string,
  input: SettingsChangeInput,
): Promise<ApprovalRequestDto> {
  const current = pick(await getSettings());
  const changes = EDITABLE.filter(
    (k) => input[k] !== undefined && input[k] !== current[k],
  ).map((k) => ({
    setting: k,
    label: LABEL[k],
    from: current[k],
    to: input[k] as number | boolean,
  }));
  if (changes.length === 0)
    throw new ConflictError(
      "Nothing would change: these are the current settings.",
    );

  const payload: SettingsChangePayload = { changes, reason: input.reason };
  return requestAdminApproval({
    actionType: "SETTINGS_CHANGE",
    resourceType: "Settings",
    resourceId: "system",
    requestedById: adminId,
    payload,
    summary: `Change ${changes.map((c) => c.label.toLowerCase()).join(", ")}`,
  });
}

// Called by approvals.service inside its resolution transaction. Applies the
// change only if the settings are still what the approver saw.
export async function executeSettingsChange(
  requestedById: string,
  payload: SettingsChangePayload,
  tx: Prisma.TransactionClient,
): Promise<() => void> {
  const current = pick(await getSettings(tx));
  if (payload.changes.some((c) => current[c.setting] !== c.from)) {
    throw new ConflictError(
      "The settings have changed since this request was made. Request the change again.",
    );
  }
  const data = Object.fromEntries(
    payload.changes.map((c) => [c.setting, c.to]),
  ) as Partial<EditableSettings>;
  await tx.systemSettings.update({
    where: { id: 1 },
    data: { ...data, updatedById: requestedById },
  });

  await writeAuditLogInTransaction(tx, {
    actorId: requestedById,
    action: "SETTINGS_CHANGED",
    resourceType: "Settings",
    resourceId: "system",
    outcome: "SUCCESS",
    metadata: {
      changes: payload.changes.map(({ setting, from, to }) => ({
        setting,
        from,
        to,
      })),
    },
  });

  return () => {
    notifyAdministrators([], {
      type: "SYSTEM_ALERT",
      title: "System settings changed",
      message:
        payload.changes
          .map((c) => `${c.label}: ${show(c.from)} → ${show(c.to)}`)
          .join("; ") + ".",
    }).catch(() => {});
  };
}

const show = (v: number | boolean) =>
  typeof v === "boolean" ? (v ? "on" : "off") : String(v);
