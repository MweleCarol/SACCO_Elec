"use client";

import { useAuth } from "@/contexts/AuthContext";
import { Topbar } from "@/components/layout/Topbar";
import { VoterDashboard } from "@/components/voter/VoterDashboard";
import { ElectionOfficerDashboard } from "@/components/admin/ElectionOfficerDashboard";
import { ElectionAdministratorDashboard } from "@/components/admin/ElectionAdministratorDashboard";
import { AuditorDashboard } from "@/components/admin/AuditorDashboard";

const SUBTITLES: Record<string, (firstName: string) => string> = {
  MEMBER: (firstName) => `Welcome back, ${firstName}`,
  ELECTION_OFFICER: () => "Manage elections, candidates and approvals",
  ELECTION_ADMINISTRATOR: () => "System administration and election oversight",
  AUDITOR: () => "Election oversight, audit activity and governance monitoring",
};

export default function DashboardPage() {
  const { user: member, status } = useAuth();
  const isLoading = status === "loading";

  if (isLoading) {
    return null;
  }

  if (!member) {
    return (
      <div className="p-8">
        <p className="text-[var(--sevs-text-muted)]">
          You&apos;re not signed in.{" "}
          <a
            href="/login"
            className="font-bold text-[var(--sevs-navy)] hover:underline"
          >
            Log in
          </a>{" "}
          to view your dashboard.
        </p>
      </div>
    );
  }

  const subtitle = SUBTITLES[member.role](member.fullName.split(" ")[0]);

  return (
    <>
      <Topbar title="Dashboard" subtitle={subtitle} />
      {member.role === "MEMBER" && <VoterDashboard user={member} />}
      {member.role === "ELECTION_OFFICER" && <ElectionOfficerDashboard />}
      {member.role === "ELECTION_ADMINISTRATOR" && (
        <ElectionAdministratorDashboard />
      )}
      {member.role === "AUDITOR" && <AuditorDashboard />}
    </>
  );
}
