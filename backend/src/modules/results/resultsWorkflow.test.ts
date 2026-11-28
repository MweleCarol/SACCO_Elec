import { prisma } from "../../config/prisma";
import { api, bearer, createOpenElection, createUser, waitFor } from "../../../tests/helpers";
import { allocateSeats } from "./seatAllocation";

describe("allocateSeats", () => {
  type Allocated = { id: string; voteCount: number; isWinner: boolean; tiedForSeat: boolean };
  const rows = (...votes: number[]) => votes.map((voteCount, i) => ({ id: `c${i}`, voteCount }));
  const winners = (r: Allocated[]) => r.filter((x) => x.isWinner).map((x) => x.id);
  const tied = (r: Allocated[]) => r.filter((x) => x.tiedForSeat).map((x) => x.id);

  it("elects the top candidates when there is a clear gap", () => {
    const r = allocateSeats(rows(5, 9, 2), 1);
    expect(winners(r)).toEqual(["c1"]);
    expect(tied(r)).toEqual([]);
  });
  it("a tie for the last seat elects nobody tied", () => {
    const r = allocateSeats(rows(7, 7, 1), 1);
    expect(winners(r)).toEqual([]);
    expect(tied(r).sort()).toEqual(["c0", "c1"]);
  });
  it("with two seats, a clear winner keeps their seat while a tie for the second is flagged", () => {
    const r = allocateSeats(rows(10, 4, 4, 1), 2);
    expect(winners(r)).toEqual(["c0"]);
    expect(tied(r).sort()).toEqual(["c1", "c2"]);
  });
  it("uncontested candidates are elected, even with no votes", () => {
    expect(winners(allocateSeats(rows(0), 1))).toEqual(["c0"]);
  });
  it("nobody votes in a contested race: everyone tied, nobody elected", () => {
    const r = allocateSeats(rows(0, 0), 1);
    expect(winners(r)).toEqual([]);
    expect(tied(r)).toHaveLength(2);
  });
});

describe("closing voting", () => {
  const close = (u: Parameters<typeof bearer>[0], id: string, body: object = {}) =>
    api().post(`/api/v1/elections/${id}/close`).set(bearer(u)).send(body);

  it("before the scheduled end needs a reason, which is audited and sent to members", async () => {
    const officer = await createUser("ELECTION_OFFICER");
    const member = await createUser("MEMBER");
    const fx = await createOpenElection(officer.id);
    const missing = await close(officer, fx.election.id);
    expect(missing.status).toBe(422);
    expect(missing.body.errors[0]).toMatchObject({ field: "reason" });
    expect((await close(officer, fx.election.id, { reason: "Too short" })).status).toBe(422);

    const reason = "Power outage at the main branch for the rest of the day.";
    expect((await close(officer, fx.election.id, { reason })).body.data.status).toBe("CLOSED");
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "ELECTION_CLOSED", electionId: fx.election.id } });
    expect(log.metadata).toMatchObject({ trigger: "MANUAL", early: true, reason });
    const note = await waitFor(
      () => prisma.notification.findFirst({ where: { userId: member.id, type: "ELECTION_CLOSED" } }),
      (n) => n !== null
    );
    expect(note!.title).toBe("Voting was closed early");
    expect(note!.message).toContain(reason);
  });

  it("after the scheduled end needs no reason", async () => {
    const officer = await createUser("ELECTION_OFFICER");
    const fx = await createOpenElection(officer.id);
    await prisma.election.update({ where: { id: fx.election.id }, data: { endDate: new Date(Date.now() - 1000) } });
    expect((await close(officer, fx.election.id)).status).toBe(200);
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "ELECTION_CLOSED", electionId: fx.election.id } });
    expect(log.metadata).toMatchObject({ early: false });
  });
});

describe("publication request", () => {
  async function talliedElection() {
    const officer = await createUser("ELECTION_OFFICER");
    const fx = await createOpenElection(officer.id);
    for (const [chair, treas] of [[fx.chairA.id, fx.treasA.id], [fx.chairA.id, fx.treasB.id], [fx.chairB.id, fx.treasB.id]]) {
      await api().post(`/api/v1/elections/${fx.election.id}/ballot`).set(bearer(await createUser("MEMBER"))).send({
        selections: [{ positionId: fx.chair.id, candidateId: chair }, { positionId: fx.treasurer.id, candidateId: treas }],
      });
    }
    await api().post(`/api/v1/elections/${fx.election.id}/close`).set(bearer(officer)).send({ reason: "All members have voted; closing early." });
    await api().post(`/api/v1/elections/${fx.election.id}/results/tally`).set(bearer(officer));
    return { officer, fx };
  }

  it("carries what approvers are approving: winners per position, in ballot order", async () => {
    const { officer, fx } = await talliedElection();
    const res = await api().post(`/api/v1/elections/${fx.election.id}/results/publish`).set(bearer(officer));
    expect(res.status).toBe(200);
    expect(res.body.data.payload.summary).toEqual([
      { position: "Chairperson", totalVotes: 3, elected: ["Alice (2)"], tied: [] },
      { position: "Treasurer", totalVotes: 3, elected: ["Dan (2)"], tied: [] },
    ]);
    expect(res.body.data.payload.talliedAt).toEqual(expect.any(String));
  });

  it("while it waits, results cannot be tallied again, and a second request is refused", async () => {
    const { officer, fx } = await talliedElection();
    await api().post(`/api/v1/elections/${fx.election.id}/results/publish`).set(bearer(officer));
    const again = await api().post(`/api/v1/elections/${fx.election.id}/results/tally`).set(bearer(officer));
    expect(again.status).toBe(409);
    expect(again.body.message).toMatch(/waiting for approval/);
    expect((await api().post(`/api/v1/elections/${fx.election.id}/results/publish`).set(bearer(officer))).status).toBe(409);
  });
});