"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import * as usersService from "@/services/users.service";
import type { UserRole, UserStatus } from "@/types/api";

export function useUserList(params: {
  search: string;
  role?: UserRole;
  status?: UserStatus;
  page: number;
}) {
  return useQuery({
    queryKey: ["users", params],
    queryFn: () => usersService.listUsers({ ...params, pageSize: 20 }),
    placeholderData: keepPreviousData, // keep the list on screen while the next page loads
  });
}

// Every change refreshes the user list and the approval lists.
export function useUserActions() {
  const queryClient = useQueryClient();
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["users"] });
    queryClient.invalidateQueries({ queryKey: ["approval-requests"] });
  };
  return {
    create: useMutation({
      mutationFn: usersService.createStaffAccount,
      onSuccess: refresh,
    }),
    setStatus: useMutation({
      mutationFn: (v: {
        userId: string;
        status: "ACTIVE" | "SUSPENDED" | "DEACTIVATED";
      }) => usersService.setUserStatus(v.userId, v.status),
      onSuccess: refresh,
    }),
    requestRole: useMutation({
      mutationFn: (v: { userId: string; role: UserRole; reason: string }) =>
        usersService.requestRoleChange(v.userId, v.role, v.reason),
      onSuccess: refresh,
    }),
    requestMfaReset: useMutation({
      mutationFn: (v: { userId: string; reason: string }) =>
        usersService.requestMfaReset(v.userId, v.reason),
      onSuccess: refresh,
    }),
  };
}
