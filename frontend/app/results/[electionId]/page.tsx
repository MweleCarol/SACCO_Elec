"use client";

import { useParams } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { MemberResultsDetail } from "@/components/voter/MemberResultsDetail";
import { StaffResultsDetail } from "@/components/results/StaffResultsDetail";

// Members: the official, published results. Staff: live turnout, close,
// count and request publication.
export default function ElectionResultsDetailPage() {
  const { electionId } = useParams<{ electionId: string }>();
  const { user } = useAuth();
  if (!user) return null;
  if (user.role === "MEMBER") return <MemberResultsDetail electionId={electionId} />;
  return <StaffResultsDetail electionId={electionId} role={user.role} userId={user.id} />;
}