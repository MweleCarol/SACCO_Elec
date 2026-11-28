import { Prisma } from "@prisma/client";
import { ConflictError } from "../../shared/errors/ConflictError";
import { ForbiddenError } from "../../shared/errors/ForbiddenError";
import { NotFoundError } from "../../shared/errors/NotFoundError";
import { countEligibleVoters, findElectionById } from "../elections/elections.repository";
import { writeAuditLog, writeAuditLogInTransaction } from "../audit/audit.service";
import { requestApproval } from "../approvals/approvals.service";
import { notifyAllActiveMembers } from "../notifications/notifications.service";
import * as resultsRepository from "./results.repository";
import { ResultDto, TurnoutDto } from "./results.dto";
import { allocateSeats } from "./seatAllocation";
import { findPendingRequest } from "../approvals/approvals.repository";

async function getElectionOrThrow(electionId: string) {
  const election = await findElectionById(electionId);
  if (!election) throw new NotFoundError("Election");
  return election;
}

export async function tallyResults(officerId: string, electionId: string): Promise<void> {
  const election = await getElectionOrThrow(electionId);

  // Only CLOSED: tally can be re-run to fix a mistake, but never after
  // publication has made results final.
  if (election.status !== "CLOSED") {
    throw new ForbiddenError("Results can only be tallied once voting has closed.");
  }
  // Approvers must decide on the numbers they were shown: no re-tally while a
  // publication request is waiting.
  if (await findPendingRequest(electionId, "RESULT_PUBLICATION")) {
    throw new ConflictError("A request to publish these results is waiting for approval, so they cannot be tallied again now.");
  }

  const [tally, positions] = await Promise.all([
    resultsRepository.getVoteTally(electionId),
    resultsRepository.getApprovedCandidatesByPosition(electionId),
  ]);

  const tallyMap = new Map(tally.map((t) => [`${t.positionId}:${t.candidateId}`, t.voteCount]));

  const results: { positionId: string; candidateId: string; voteCount: number; isWinner: boolean }[] = [];

  for (const position of positions) {
    const withCounts = position.candidates.map((c) => ({
      candidateId: c.id,
      voteCount: tallyMap.get(`${position.id}:${c.id}`) ?? 0,
    }));
    // A tie for the last seat elects nobody tied (see seatAllocation.ts).
    for (const c of allocateSeats(withCounts, position.seats)) {
      results.push({ positionId: position.id, candidateId: c.candidateId, voteCount: c.voteCount, isWinner: c.isWinner });
    }
  }
  const ties = positions.filter((p) =>
    allocateSeats(
      p.candidates.map((c) => ({ voteCount: tallyMap.get(`${p.id}:${c.id}`) ?? 0 })),
      p.seats
    ).some((r) => r.tiedForSeat)
  );

  await resultsRepository.replaceResults(electionId, results);

  await writeAuditLog({
    actorId: officerId, action: "RESULTS_TALLIED", resourceType: "Election",
    resourceId: electionId, electionId, outcome: "SUCCESS",
    metadata: { resultCount: results.length, tiedPositions: ties.map((p) => p.name) },
  });
}

// Requests DAT approval to publish, using the same quorum/veto machinery as
// election activation.
export async function requestPublish(officerId: string, electionId: string) {
  const election = await getElectionOrThrow(electionId);

  if (election.status !== "CLOSED") {
    throw new ForbiddenError("Results can only be published once voting has closed.");
  }

  const existingResults = await resultsRepository.listResults(electionId);
  if (existingResults.length === 0) {
    throw new ConflictError("Results must be tallied before publication can be requested.");
  }

  // What the approvers are approving, kept with the request: each position's
  // winners and any tie, and when the tally was run.
  const byPosition = new Map<string, { position: string; order: number; rows: ResultDto[] }>();
  for (const r of toResultDtos(existingResults)) {
    const g = byPosition.get(r.positionId) ?? { position: r.positionName, order: 0, rows: [] };
    g.rows.push(r);
    byPosition.set(r.positionId, g);
  }
  const order = new Map(existingResults.map((r) => [r.positionId, r.position.order]));
  const summary = [...byPosition.entries()]
    .sort(([a], [b]) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
    .map(([, g]) => ({
      position: g.position,
      totalVotes: g.rows.reduce((s, r) => s + r.voteCount, 0),
      elected: g.rows.filter((r) => r.isWinner).map((r) => `${r.candidateName} (${r.voteCount})`),
      tied: g.rows.filter((r) => r.tiedForSeat).map((r) => `${r.candidateName} (${r.voteCount})`),
    }));

  return requestApproval({
    actionType: "RESULT_PUBLICATION",
    electionId,
    requestedById: officerId,
    requiredApprovals: election.requiredApprovals,
    payload: { talliedAt: existingResults[0]!.computedAt.toISOString(), summary },
    ifPending: "conflict",
    summary: `Publish results for "${election.name}"`,
  });
}

// Called only by approvals.service inside its resolution transaction, after DAT
// quorum. FAIL-CLOSED: the audit row is written in the same transaction, so a
// failed audit write rolls publication back. Returns a callback that runs only
// after the transaction commits.
export async function executePublish(
  electionId: string, officerId: string, tx: Prisma.TransactionClient
): Promise<() => void> {
  // The approval may be old: re-check the election is still closed.
  const current = await tx.election.findUnique({ where: { id: electionId } });
  if (!current || current.status !== "CLOSED") {
    throw new ConflictError("Results can only be published for a closed election.");
  }

  await tx.election.update({
    where: { id: electionId }, data: { status: "RESULTS_PUBLISHED", resultsPublishedAt: new Date() },
  });
  await resultsRepository.publishResults(electionId, tx);

  await writeAuditLogInTransaction(tx, {
    actorId: officerId, action: "RESULTS_PUBLISHED", resourceType: "Election",
    resourceId: electionId, electionId, outcome: "SUCCESS",
  });

  return () => {
    notifyAllActiveMembers({
      type: "RESULTS_PUBLISHED", title: "Election results published",
      message: `Results for "${current.name}" have been published.`, electionId,
    }).catch(() => {});
  };
}

export async function getResults(
  requesterRole: string, electionId: string
): Promise<ResultDto[]> {
  const election = await getElectionOrThrow(electionId);

  const privilegedRoles = ["ELECTION_OFFICER", "ELECTION_ADMINISTRATOR", "AUDITOR"];
  // resultsPublishedAt, not the current status: once published, results stay
  // readable for members after the election is archived.
  if (election.resultsPublishedAt === null && !privilegedRoles.includes(requesterRole)) {
    throw new ForbiddenError("Results have not been published yet.");
  }

  return toResultDtos(await resultsRepository.listResults(electionId));
}

// Ties are worked out again from the votes so the flag can never disagree
// with the stored winners.
function toResultDtos(results: Awaited<ReturnType<typeof resultsRepository.listResults>>): ResultDto[] {
  const tiedIds = new Set<string>();
  const groups = new Map<string, typeof results>();
  for (const r of results) groups.set(r.positionId, [...(groups.get(r.positionId) ?? []), r]);
  for (const rows of groups.values()) {
    for (const r of allocateSeats(rows, rows[0]!.position.seats)) if (r.tiedForSeat) tiedIds.add(r.id);
  }
  return results.map((r) => ({
    id: r.id, positionId: r.positionId, positionName: r.position.name,
    candidateId: r.candidateId, candidateName: r.candidate.displayName,
    voteCount: r.voteCount, isWinner: r.isWinner, tiedForSeat: tiedIds.has(r.id), seats: r.position.seats,
    status: r.status, computedAt: r.computedAt, publishedAt: r.publishedAt,
  }));
}
// Turnout follows the same rule as results: officers, administrators and
// auditors may watch it live; members only see it once results are
// published (decided: no live turnout for members).
export async function getTurnout(requesterRole: string, electionId: string): Promise<TurnoutDto> {
  const election = await getElectionOrThrow(electionId);

  const privilegedRoles = ["ELECTION_OFFICER", "ELECTION_ADMINISTRATOR", "AUDITOR"];
  if (election.resultsPublishedAt === null && !privilegedRoles.includes(requesterRole)) {
    throw new ForbiddenError("Turnout is shared with members when results are published.");
  }

  const votesCast = await resultsRepository.countParticipations(electionId);
  const isLive = election.status === "ACTIVE";
  // While voting is open the snapshot does not exist yet, so use today's count.
  const eligibleVoters = isLive ? await countEligibleVoters() : election.eligibleVoterCount;
  const turnoutPercent =
    eligibleVoters && eligibleVoters > 0 ? Math.round((votesCast / eligibleVoters) * 1000) / 10 : null;

  return { votesCast, eligibleVoters, turnoutPercent, isLive };
}