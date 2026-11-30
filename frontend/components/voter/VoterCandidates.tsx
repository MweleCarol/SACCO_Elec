import type { User } from '@/types/api';

export function VoterCandidates({ user }: { user: User }) {
  return <div>Voter candidates view — welcome, {user.fullName}</div>;
}