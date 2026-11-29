"use client";

import { useAuth } from "@/contexts/AuthContext";
import { MemberCandidatesView } from "@/components/voter/MemberCandidatesView";
import { StaffCandidatesPage } from "@/components/staff/StaffCandidatesPage";

// Members see the approved candidates; staff see every application, and
// officers review them.
export default function CandidatesPage() {
  const { user } = useAuth();
  if (!user) return null;
  return user.role === "MEMBER" ? <MemberCandidatesView /> : <StaffCandidatesPage role={user.role} />;
}