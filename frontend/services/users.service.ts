import { api } from "@/services/api/axios";
import type {
  AccountSummary,
  ApiSuccess,
  ApprovalRequest,
  CreatedStaffAccount,
  User,
  UserList,
  UserRole,
  UserStatus,
} from "@/types/api";

// Account administration (API_CONTRACT.md, "Users"). Election administrators only.

export async function listUsers(params: {
  search?: string;
  role?: UserRole;
  status?: UserStatus;
  page?: number;
  pageSize?: number;
}): Promise<UserList> {
  const res = await api.get<ApiSuccess<UserList>>("/users", {
    params: {
      search: params.search || undefined,
      role: params.role,
      status: params.status,
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 20,
    },
  });
  return res.data.data;
}

// The account cannot sign in until another administrator approves it. The
// temporary password is returned only in this response.
export async function createStaffAccount(input: {
  email: string;
  fullName: string;
  role: Exclude<UserRole, "MEMBER">;
}): Promise<CreatedStaffAccount> {
  const res = await api.post<ApiSuccess<CreatedStaffAccount>>("/users", input);
  return res.data.data;
}

// Suspend, reactivate or deactivate: immediate.
export async function setUserStatus(
  userId: string,
  status: "ACTIVE" | "SUSPENDED" | "DEACTIVATED",
): Promise<User> {
  const res = await api.patch<ApiSuccess<User>>(`/users/${userId}`, { status });
  return res.data.data;
}

// Needs another administrator's approval.
export async function requestRoleChange(
  userId: string,
  role: UserRole,
  reason: string,
): Promise<ApprovalRequest> {
  const res = await api.post<ApiSuccess<ApprovalRequest>>(
    `/users/${userId}/role-change`,
    { role, reason },
  );
  return res.data.data;
}

// Needs another administrator's approval.
export async function requestMfaReset(
  userId: string,
  reason: string,
): Promise<ApprovalRequest> {
  const res = await api.post<ApiSuccess<ApprovalRequest>>(
    `/users/${userId}/mfa-reset`,
    { reason },
  );
  return res.data.data;
}

// Counts for the administrator's dashboard, in one request.
export async function getAccountSummary(): Promise<AccountSummary> {
  const res = await api.get<ApiSuccess<AccountSummary>>("/users/summary");
  return res.data.data;
}
