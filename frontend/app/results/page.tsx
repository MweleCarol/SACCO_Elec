"use client";

import { useAuth } from "@/contexts/AuthContext";
import { MemberResultsList } from "@/components/voter/MemberResultsList";
import { StaffResultsList } from "@/components/results/StaffResultsList";

// Members: published results only. Staff: closing, counting and publishing.
export default function ResultsPage() {
  const { user } = useAuth();
  if (!user) return null;
  return user.role === "MEMBER" ? <MemberResultsList /> : <StaffResultsList />;
}