// Who wins each position, decided in one place for both the tally and the
// results shown to people.
//
// - With no more candidates than seats, everyone standing is elected.
// - Otherwise the top `seats` candidates are elected, unless the last seat is
//   tied: then nobody tied for it is declared elected. The tie is flagged
//   (`tiedForSeat`) for officials to resolve under the SACCO's by-laws (for
//   example a run-off). The system never breaks a tie on its own, because any
//   automatic rule (who registered first, alphabetical order) would be an
//   unwritten election rule.
export function allocateSeats<T extends { voteCount: number }>(
  rows: T[],
  seats: number
): (T & { isWinner: boolean; tiedForSeat: boolean })[] {
  const ranked = [...rows].sort((a, b) => b.voteCount - a.voteCount);
  if (ranked.length <= seats) {
    return ranked.map((r) => ({ ...r, isWinner: true, tiedForSeat: false }));
  }
  const lastSeat = ranked[seats - 1]!.voteCount;
  const firstLoser = ranked[seats]!.voteCount;
  if (lastSeat > firstLoser) {
    return ranked.map((r, i) => ({ ...r, isWinner: i < seats, tiedForSeat: false }));
  }
  return ranked.map((r) => ({
    ...r,
    isWinner: r.voteCount > lastSeat,
    tiedForSeat: r.voteCount === lastSeat,
  }));
}