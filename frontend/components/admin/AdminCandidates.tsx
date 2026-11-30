import type { User } from "@/types/api";

export function AdminCandidates({ user }: { user: User }) {
  return <div>Admin candidates view — welcome, {user.fullName}</div>;
}
