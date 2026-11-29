import bcrypt from "bcrypt";
import crypto from "crypto";
import { Prisma, UserRole } from "@prisma/client";
import { ConflictError } from "../../shared/errors/ConflictError";
import { ForbiddenError } from "../../shared/errors/ForbiddenError";
import { ValidationError } from "../../shared/errors/ValidationError";
import { NotFoundError } from "../../shared/errors/NotFoundError";
import {
  writeAuditLog,
  writeAuditLogInTransaction,
} from "../audit/audit.service";
import {
  notify,
  notifyAdministrators,
} from "../notifications/notifications.service";
import { requestAdminApproval } from "../approvals/approvals.service";
import { ApprovalRequestDto } from "../approvals/approvals.dto";
import { isStaffRole } from "../../shared/utils/mfaPolicy";
import * as usersRepository from "./users.repository";
import { toSafeUserDto, PaginatedUsersDto } from "./users.dto";
import {
  UpdateOwnProfileInput,
  AdminUpdateUserInput,
  CreateAdminAccountInput,
  ListUsersQuery,
  RequestRoleChangeInput,
  RequestMfaResetInput,
} from "./users.schema";
import { SafeUserDto } from "../auth/auth.dto";

export async function getOwnProfile(userId: string): Promise<SafeUserDto> {
  const user = await usersRepository.findUserById(userId);
  if (!user) throw new NotFoundError("User");
  return toSafeUserDto(user);
}

export async function updateOwnProfile(
  userId: string,
  input: UpdateOwnProfileInput,
): Promise<SafeUserDto> {
  if (input.email) {
    const existing = await usersRepository.findUserByEmail(input.email);
    if (existing && existing.id !== userId) {
      throw new ValidationError([
        { field: "email", message: "This email address is already in use." },
      ]);
    }
  }

  // Only email/phoneNumber ever reach this function's `input` type at all
  // (see UpdateOwnProfileInput in users.schema.ts) — there is no field a
  // MEMBER could pass here that would touch membershipNumber, nationalId,
  // branch, membershipStatus, fullName, or role, even if the request body
  // contained extra keys, since Zod's schema strips anything not declared.
  const updated = await usersRepository.updateOwnProfile(userId, input);

  await writeAuditLog({
    actorId: userId,
    action: "PROFILE_UPDATED",
    resourceType: "User",
    resourceId: userId,
    outcome: "SUCCESS",
  });

  return toSafeUserDto(updated);
}

export async function listUsers(
  query: ListUsersQuery,
): Promise<PaginatedUsersDto> {
  const { users, totalCount } = await usersRepository.listUsers({
    role: query.role,
    status: query.status,
    search: query.search,
    page: query.page,
    pageSize: query.pageSize,
  });

  return {
    users: users.map(toSafeUserDto),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      totalCount,
      totalPages: Math.ceil(totalCount / query.pageSize),
    },
  };
}

export interface AccountSummaryDto {
  members: { total: number; active: number; pendingActivation: number; suspended: number; deactivated: number };
  staffWaitingForApproval: number; // new staff accounts not active yet
  suspended: number; // every role
}

// Counts for the administrator's dashboard, from one grouped query.
export async function getAccountSummary(): Promise<AccountSummaryDto> {
  const rows = await usersRepository.countByRoleAndStatus();
  const count = (match: (r: (typeof rows)[number]) => boolean) =>
    rows.filter(match).reduce((sum, r) => sum + r._count._all, 0);
  const member = (status?: string) => count((r) => r.role === "MEMBER" && (!status || r.status === status));
  return {
    members: {
      total: member(),
      active: member("ACTIVE"),
      pendingActivation: member("PENDING_ACTIVATION"),
      suspended: member("SUSPENDED"),
      deactivated: member("DEACTIVATED"),
    },
    staffWaitingForApproval: count((r) => isStaffRole(r.role) && r.status === "PENDING_ACTIVATION"),
    suspended: count((r) => r.status === "SUSPENDED"),
  };
}

export async function adminUpdateUser(
  actingAdminId: string,
  targetUserId: string,
  input: AdminUpdateUserInput,
): Promise<SafeUserDto> {
  const target = await usersRepository.findUserById(targetUserId);
  if (!target) throw new NotFoundError("User");

  // Prevents an administrator from changing their OWN role/status through
  // this endpoint — closes off both accidental self-lockout (setting your
  // own status to SUSPENDED) and, more importantly, using this as a
  // laundering path for privilege changes that should go through a
  // separate, more deliberate process if ever needed. They can still
  // update their own email/phoneNumber via /users/me instead.
  if (
    targetUserId === actingAdminId &&
    (input.role !== undefined || input.status !== undefined)
  ) {
    throw new ForbiddenError("You cannot change your own role or status.");
  }

  // Roles are never changed directly: a staff role lets someone approve
  // elections and results, so another administrator must agree.
  if (input.role !== undefined && input.role !== target.role) {
    throw new ConflictError(
      "Role changes need another administrator's approval. Use POST /users/:id/role-change.",
    );
  }
  // Suspending or reactivating stays immediate, so a compromised account can
  // be stopped at once. Two exceptions: a new staff account is activated only
  // by approval, and "pending activation" is the member sign-up state, which
  // an administrator cannot put anyone back into.
  if (
    input.status === "PENDING_ACTIVATION" &&
    target.status !== "PENDING_ACTIVATION"
  ) {
    throw new ConflictError(
      "An account cannot be put back to pending activation.",
    );
  }
  if (input.status === "ACTIVE" && target.status === "PENDING_ACTIVATION") {
    throw new ConflictError(
      isStaffRole(target.role)
        ? "A new staff account is activated when another administrator approves it."
        : "Members activate their own account when they register.",
    );
  }

  if (input.email) {
    const existing = await usersRepository.findUserByEmail(input.email);
    if (existing && existing.id !== targetUserId) {
      throw new ValidationError([
        { field: "email", message: "This email address is already in use." },
      ]);
    }
  }

  // Everything except the role (refused above if it would change anything).
  const changes: Omit<AdminUpdateUserInput, "role"> = {
    ...(input.email !== undefined ? { email: input.email } : {}),
    ...(input.phoneNumber !== undefined
      ? { phoneNumber: input.phoneNumber }
      : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
  };
  const updated = await usersRepository.adminUpdateUser(targetUserId, changes);

  await writeAuditLog({
    actorId: actingAdminId,
    action: "USER_UPDATED_BY_ADMIN",
    resourceType: "User",
    resourceId: targetUserId,
    outcome: "SUCCESS",
    metadata: {
      changedFields: Object.keys(changes), // field names only — never values, in case email/phone count as borderline-sensitive to log verbatim
      ...(changes.status && changes.status !== target.status
        ? { statusFrom: target.status, statusTo: changes.status }
        : {}),
    },
  });

  // Other administrators hear when a staff member is suspended or
  // deactivated, so one administrator cannot quietly remove the others.
  if (
    isStaffRole(target.role) &&
    changes.status &&
    ["SUSPENDED", "DEACTIVATED"].includes(changes.status) &&
    changes.status !== target.status
  ) {
    notifyAdministrators([actingAdminId, targetUserId], {
      type: "SYSTEM_ALERT",
      title:
        "A staff account was " +
        (changes.status === "SUSPENDED" ? "suspended" : "deactivated"),
      message: `${target.fullName}'s account was ${changes.status === "SUSPENDED" ? "suspended" : "deactivated"} by another administrator.`,
    }).catch(() => {});
  }

  return toSafeUserDto(updated);
}

export interface CreatedAdminAccountDto {
  user: SafeUserDto;
  // The approval that activates the account.
  approvalRequest: ApprovalRequestDto;
  // Returned exactly once, in this response only — never stored,
  // logged, or retrievable again afterward. The administrator creating
  // the account is responsible for conveying it to the new officer/
  // auditor through some out-of-band channel (in person, a call) until
  // the Notifications module (Phase 9) can deliver it via email instead.
  temporaryPassword: string;
}

export async function createAdminAccount(
  actingAdminId: string,
  input: CreateAdminAccountInput,
): Promise<CreatedAdminAccountDto> {
  const existing = await usersRepository.findUserByEmail(input.email);
  if (existing) {
    throw new ValidationError([
      { field: "email", message: "This email address is already in use." },
    ]);
  }

  const temporaryPassword = crypto.randomBytes(9).toString("base64url");
  const passwordHash = await bcrypt.hash(temporaryPassword, 12);

  const user = await usersRepository.createAdminAccount({
    email: input.email,
    fullName: input.fullName,
    role: input.role,
    passwordHash,
  });

  await writeAuditLog({
    actorId: actingAdminId,
    action: "ADMIN_ACCOUNT_CREATED",
    resourceType: "User",
    resourceId: user.id,
    outcome: "SUCCESS",
    metadata: { role: input.role },
  });

  const approvalRequest = await requestAdminApproval({
    actionType: "USER_ROLE_CHANGE",
    resourceType: "User",
    resourceId: user.id,
    requestedById: actingAdminId,
    payload: roleChangePayload(user, input.role, "New staff account.", true),
    summary: `Activate a new ${roleLabel(input.role)} account for ${user.fullName}`,
  });

  return { user: toSafeUserDto(user), approvalRequest, temporaryPassword };
}

// ---- Account changes that need another administrator's approval ----

const ROLE_LABEL: Record<UserRole, string> = {
  MEMBER: "Member",
  ELECTION_OFFICER: "Election Officer",
  ELECTION_ADMINISTRATOR: "Election Administrator",
  AUDITOR: "Auditor",
};
const roleLabel = (r: UserRole) => ROLE_LABEL[r];

// Kept with the request so approvers see who it is about, and so execution
// can check nothing changed in the meantime.
export type RoleChangePayload = {
  fullName: string;
  email: string;
  previousRole: UserRole;
  role: UserRole;
  newAccount: boolean;
  reason: string;
};
function roleChangePayload(
  user: { fullName: string; email: string; role: UserRole },
  role: UserRole,
  reason: string,
  newAccount = false,
): RoleChangePayload {
  return {
    fullName: user.fullName,
    email: user.email,
    previousRole: user.role,
    role,
    newAccount,
    reason,
  };
}

export async function requestRoleChange(
  actingAdminId: string,
  targetUserId: string,
  input: RequestRoleChangeInput,
): Promise<ApprovalRequestDto> {
  const target = await usersRepository.findUserById(targetUserId);
  if (!target) throw new NotFoundError("User");
  if (targetUserId === actingAdminId)
    throw new ForbiddenError("You cannot change your own role.");
  if (target.status === "DEACTIVATED")
    throw new ConflictError("This account is deactivated.");
  // A new staff account waiting for approval: asking again (after a
  // rejection or expiry) re-requests activation in its current role.
  const reactivating =
    target.status === "PENDING_ACTIVATION" && isStaffRole(target.role);
  if (!reactivating && input.role === target.role) {
    throw new ConflictError(`${target.fullName} already has this role.`);
  }
  if (reactivating && input.role !== target.role) {
    throw new ConflictError(
      "This new account is waiting for approval in its current role. Approve or reject that first.",
    );
  }
  if (input.role === "MEMBER" && !target.membershipNumber) {
    throw new ConflictError(
      "Only SACCO members (with a membership number) can have the Member role.",
    );
  }

  return requestAdminApproval({
    actionType: "USER_ROLE_CHANGE",
    resourceType: "User",
    resourceId: target.id,
    requestedById: actingAdminId,
    payload: roleChangePayload(target, input.role, input.reason, reactivating),
    summary: reactivating
      ? `Activate a new ${roleLabel(target.role)} account for ${target.fullName}`
      : `Change ${target.fullName}'s role from ${roleLabel(target.role)} to ${roleLabel(input.role)}`,
  });
}

export async function requestMfaReset(
  actingAdminId: string,
  targetUserId: string,
  input: RequestMfaResetInput,
): Promise<ApprovalRequestDto> {
  const target = await usersRepository.findUserById(targetUserId);
  if (!target) throw new NotFoundError("User");
  if (targetUserId === actingAdminId) {
    throw new ForbiddenError(
      "Another administrator must request a reset of your own two-factor sign-in.",
    );
  }
  if (!target.mfaEnabled)
    throw new ConflictError(
      `${target.fullName} does not have two-factor sign-in turned on.`,
    );

  return requestAdminApproval({
    actionType: "USER_MFA_RESET",
    resourceType: "User",
    resourceId: target.id,
    requestedById: actingAdminId,
    payload: {
      fullName: target.fullName,
      email: target.email,
      role: target.role,
      reason: input.reason,
    },
    summary: `Reset ${target.fullName}'s two-factor sign-in`,
  });
}

// Called by approvals.service inside its resolution transaction. The
// request may be days old, so check the account is still as it was.
export async function executeRoleChange(
  userId: string,
  requestedById: string,
  payload: RoleChangePayload,
  tx: Prisma.TransactionClient,
): Promise<() => void> {
  const user = await tx.user.findUnique({ where: { id: userId } });
  if (!user || user.role !== payload.previousRole) {
    throw new ConflictError(
      "This person's role has changed since the request was made. Request it again.",
    );
  }
  if (payload.newAccount && user.status !== "PENDING_ACTIVATION") {
    throw new ConflictError(
      "This account is no longer waiting for activation.",
    );
  }
  if (!payload.newAccount && user.status === "DEACTIVATED") {
    throw new ConflictError(
      "This account has been deactivated since the request was made.",
    );
  }

  await tx.user.update({
    where: { id: userId },
    data: {
      role: payload.role,
      ...(payload.newAccount ? { status: "ACTIVE" as const } : {}),
    },
  });
  // Sign them out everywhere, so the new role takes effect at once.
  await tx.refreshToken.updateMany({
    where: { userId, revoked: false },
    data: { revoked: true, revokedAt: new Date() },
  });

  await writeAuditLogInTransaction(tx, {
    actorId: requestedById,
    action: payload.newAccount
      ? "STAFF_ACCOUNT_ACTIVATED"
      : "USER_ROLE_CHANGED",
    resourceType: "User",
    resourceId: userId,
    outcome: "SUCCESS",
    metadata: { from: payload.previousRole, to: payload.role },
  });

  return () => {
    notify([userId], {
      type: "SYSTEM_ALERT",
      title: payload.newAccount
        ? "Your account is active"
        : "Your role has changed",
      message: payload.newAccount
        ? `Your ${roleLabel(payload.role)} account has been approved. Sign in with the temporary password you were given, then change it.`
        : `Your role is now ${roleLabel(payload.role)} (was ${roleLabel(payload.previousRole)}). Please sign in again.`,
    }).catch(() => {});
  };
}

export async function executeMfaReset(
  userId: string,
  requestedById: string,
  tx: Prisma.TransactionClient,
): Promise<() => void> {
  const user = await tx.user.findUnique({ where: { id: userId } });
  if (!user) throw new NotFoundError("User");

  await tx.user.update({
    where: { id: userId },
    data: { mfaEnabled: false, totpSecret: null, lastUsedTimeStep: null },
  });
  await tx.mfaBackupCode.deleteMany({ where: { userId } });
  await tx.refreshToken.updateMany({
    where: { userId, revoked: false },
    data: { revoked: true, revokedAt: new Date() },
  });

  await writeAuditLogInTransaction(tx, {
    actorId: requestedById,
    action: "MFA_RESET_BY_ADMIN",
    resourceType: "User",
    resourceId: userId,
    outcome: "SUCCESS",
  });

  return () => {
    notify([userId], {
      type: "SYSTEM_ALERT",
      title: "Your two-factor sign-in was reset",
      message: isStaffRole(user.role)
        ? "An administrator reset your two-factor sign-in. Sign in with your password and set it up again with your new phone."
        : "An administrator reset your two-factor sign-in. You can turn it on again from your profile.",
    }).catch(() => {});
  };
}
