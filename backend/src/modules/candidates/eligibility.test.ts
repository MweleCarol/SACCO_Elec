import { prisma } from "../../config/prisma";
import { api, bearer, createCandidate, createElection, createPosition, createUser } from "../../../tests/helpers";

const ALL = ["consent", "no_conviction", "financial_standing", "membership_period"];

async function pending() {
  const officer = await createUser("ELECTION_OFFICER");
  const e = await createElection(officer.id, { status: "APPROVED", approvedAt: new Date() });
  const p = await createPosition(e.id, "Treasurer");
  const c = await createCandidate(e.id, p.id, "PENDING_REVIEW", "Grace Muthoni");
  return { officer, e, p, c };
}
const approve = (o: Parameters<typeof bearer>[0], id: string, attestations: string[] = ALL) =>
  api().post(`/api/v1/candidates/${id}/approve`).set(bearer(o)).send({ decision: "APPROVE", attestations });

describe("approving against the member record", () => {
  it("succeeds when the system checks pass and every attestation is given, and records both", async () => {
    const { officer, c } = await pending();
    const res = await approve(officer, c.id);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("APPROVED");
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "CANDIDATE_APPROVED", resourceId: c.id } });
    expect(log.actorId).toBe(officer.id);
    expect(log.metadata).toMatchObject({ attestations: ALL });
    expect((log.metadata as { eligibility: { id: string; status: string }[] }).eligibility).toContainEqual(expect.objectContaining({ id: "staff", status: "passed" }));
  });

  it("is refused with 422 when an attestation is missing, and nothing changes", async () => {
    const { officer, c } = await pending();
    const res = await approve(officer, c.id, ["consent"]);
    expect(res.status).toBe(422);
    expect(res.body.errors[0]).toMatchObject({ field: "attestations" });
    expect((await prisma.candidate.findUniqueOrThrow({ where: { id: c.id } })).status).toBe("PENDING_REVIEW");
  });

  it.each([
    ["a staff account", { role: "AUDITOR" as const }, /staff account/],
    ["a suspended SACCO membership", { membershipStatus: "SUSPENDED" as const }, /membership is suspended/],
    ["an unrecorded membership status", { membershipStatus: null }, /not recorded/],
  ])("is refused with 409 and a specific reason for %s", async (_label, change, message) => {
    const { officer, c } = await pending();
    await prisma.user.update({ where: { id: c.memberId! }, data: change });
    const res = await approve(officer, c.id);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/^Cannot approve: /);
    expect(res.body.message).toMatch(message);
    expect(res.body.errors[0]).toMatchObject({ field: "eligibility" });
    expect((await prisma.candidate.findUniqueOrThrow({ where: { id: c.id } })).status).toBe("PENDING_REVIEW");
  });

  it("a candidate with no member link can never be approved", async () => {
    const { officer, e, p } = await pending();
    const orphan = await prisma.candidate.create({ data: { electionId: e.id, positionId: p.id, displayName: "Typed In", status: "PENDING_REVIEW" } });
    const res = await approve(officer, orphan.id);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/not linked to a member account/);
  });

  it("rejecting needs no eligibility check", async () => {
    const { officer, c } = await pending();
    await prisma.user.update({ where: { id: c.memberId! }, data: { role: "AUDITOR" } });
    const res = await api().post(`/api/v1/candidates/${c.id}/reject`).set(bearer(officer)).send({ decision: "REJECT", comment: "Staff cannot stand." });
    expect(res.status).toBe(200);
  });
});

describe("GET /candidates/:id/eligibility", () => {
  it("returns the checks and what only the officer can confirm; earlier rejections are information only", async () => {
    const { officer, c, p } = await pending();
    const old = await createElection(officer.id, { status: "ARCHIVED", name: "Board 2025" });
    const op = await createPosition(old.id, "Chair");
    await prisma.candidate.create({ data: { electionId: old.id, positionId: op.id, displayName: "Grace", status: "REJECTED", memberId: c.memberId } });

    const res = await api().get(`/api/v1/candidates/${c.id}/eligibility`).set(bearer(officer));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ passed: true, positionName: p.name });
    const byId = Object.fromEntries(res.body.data.checks.map((x: { id: string }) => [x.id, x]));
    expect(byId.membership.status).toBe("passed");
    expect(byId.earlier).toMatchObject({ status: "info" });
    expect(byId.earlier.detail).toContain("Board 2025");
    expect(res.body.data.attestations.map((a: { id: string }) => a.id)).toEqual(ALL);
  });

  it("is for election officers only", async () => {
    const { c } = await pending();
    for (const role of ["MEMBER", "AUDITOR", "ELECTION_ADMINISTRATOR"] as const) {
      expect((await api().get(`/api/v1/candidates/${c.id}/eligibility`).set(bearer(await createUser(role)))).status).toBe(403);
    }
  });
});