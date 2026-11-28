import { Award, Scale } from "lucide-react";
import type { Position, Result } from "@/types/api";
import { CandidateAvatar } from "@/components/voter/CandidateAvatar";

const votes = (n: number) => `${n.toLocaleString("en-KE")} vote${n === 1 ? "" : "s"}`;
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);

// Results grouped by position, in ballot order. Each candidate shows votes
// and share; winners say "Elected" and a tie for the last seat says "Tied"
// in words and with an icon, never by colour alone. Used by members (after
// publication) and staff (from the tally on).
export function PositionResults({ results, positions }: { results: Result[]; positions: Position[] }) {
  const order = new Map(positions.map((p) => [p.id, p.order]));
  const groups = new Map<string, { name: string; seats: number; rows: Result[] }>();
  for (const r of results) {
    const g = groups.get(r.positionId) ?? { name: r.positionName, seats: r.seats, rows: [] };
    g.rows.push(r);
    groups.set(r.positionId, g);
  }
  const sorted = [...groups.entries()].sort(
    ([a], [b]) => (order.get(a) ?? Number.MAX_SAFE_INTEGER) - (order.get(b) ?? Number.MAX_SAFE_INTEGER)
  );

  if (sorted.length === 0) {
    return <p className="text-sm text-[var(--sevs-text-muted)]">No results were recorded for this election.</p>;
  }

  return (
    <div className="space-y-6">
      {sorted.map(([positionId, { name, seats, rows }]) => {
        const total = rows.reduce((sum, r) => sum + r.voteCount, 0);
        const ranked = [...rows].sort((a, b) => b.voteCount - a.voteCount || Number(b.isWinner) - Number(a.isWinner));
        const tied = ranked.filter((r) => r.tiedForSeat);
        return (
          <section
            key={positionId}
            aria-labelledby={`res-${positionId}`}
            className="rounded-2xl border border-[var(--sevs-border)] bg-white p-5 shadow-sm"
          >
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h3 id={`res-${positionId}`} className="text-lg font-bold text-[var(--sevs-navy)]">
                {name}
                {seats > 1 && <span className="ml-2 text-sm font-normal text-[var(--sevs-text-muted)]">{seats} seats</span>}
              </h3>
              <p className="text-sm text-[var(--sevs-text-muted)]">{votes(total)} in total</p>
            </div>

            {tied.length > 0 && (
              <p className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
                <Scale className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  <strong>Tie for {seats > 1 ? "the last seat" : "this seat"}:</strong>{" "}
                  {tied.map((r) => r.candidateName).join(" and ")} have {votes(tied[0]!.voteCount)} each. Nobody tied is
                  declared elected; the SACCO resolves this under its by-laws.
                </span>
              </p>
            )}

            <ol className="space-y-4">
              {ranked.map((r) => {
                const share = pct(r.voteCount, total);
                return (
                  <li key={r.id}>
                    <div className="flex items-center gap-3">
                      <CandidateAvatar name={r.candidateName} photoUrl={null} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                          <p className="flex flex-wrap items-center gap-2 font-semibold text-[var(--sevs-navy)]">
                            {r.candidateName}
                            {r.isWinner && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-xs font-bold text-green-800 ring-1 ring-inset ring-green-600/20">
                                <Award className="h-3.5 w-3.5" aria-hidden="true" />
                                Elected
                              </span>
                            )}
                            {r.tiedForSeat && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-900 ring-1 ring-inset ring-amber-600/30">
                                <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                                Tied
                              </span>
                            )}
                          </p>
                          <p className="text-sm text-[var(--sevs-text-body)]">
                            <strong>{votes(r.voteCount)}</strong> · {share}%
                          </p>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
                          <div
                            className={`h-full rounded-full ${r.isWinner ? "bg-green-600" : r.tiedForSeat ? "bg-amber-500" : "bg-gray-400"}`}
                            style={{ width: `${share}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}