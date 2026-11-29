import { prisma } from "../../config/prisma";
import { api, bearer, createUser, waitFor } from "../../../tests/helpers";

const REASON = "Moved to the elections office this month.";
const decide = (
  requestId: string,
  u: Parameters<typeof bearer>[0],
  decision: "APPROVE" | "REJECT",
  comment?: string,
) =>
  api()
    .post(`/api/v1/approval-requests/${requestId}/decide`)
    .set(bearer(u))
    .send({ decision, comment });

describe("role changes need another administrator", () => {
  it("cannot be made directly, only requested; one other administrator's approval carries it out", async () => {
    const admin = await createUser("ELECTION_ADMINISTRATOR");
    const admin2 = await createUser("ELECTION_ADMINISTRATOR");
    const member = await createUser("MEMBER");

    const direct = await api()
      .patch(`/api/v1/users/${member.id}`)
      .set(bearer(admin))
      .send({ role: "ELECTION_OFFICER" });
    expect(direct.status).toBe(409);
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: member.id } })).role,
    ).toBe("MEMBER");

    const req = await api()
      .post(`/api/v1/users/${member.id}/role-change`)
      .set(bearer(admin))
      .send({ role: "ELECTION_OFFICER", reason: REASON });
    expect(req.status).toBe(200);
    expect(req.body.data).toMatchObject({
      actionType: "USER_ROLE_CHANGE",
      resourceType: "User",
      resourceId: member.id,
      electionId: null,
      requiredApprovals: 1,
      payload: {
        previousRole: "MEMBER",
        role: "ELECTION_OFFICER",
        fullName: member.fullName,
        reason: REASON,
      },
    });
    // A second request for the same person waits for the first.
    expect(
      (
        await api()
          .post(`/api/v1/users/${member.id}/role-change`)
          .set(bearer(admin))
          .send({ role: "AUDITOR", reason: REASON })
      ).status,
    ).toBe(409);

    const done = await decide(req.body.data.id, admin2, "APPROVE");
    expect(done.body.data.status).toBe("EXECUTED");
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: member.id } })).role,
    ).toBe("ELECTION_OFFICER");
    expect(
      await prisma.auditLog.count({
        where: { action: "USER_ROLE_CHANGED", resourceId: member.id },
      }),
    ).toBe(1);
    const note = await waitFor(
      () =>
        prisma.notification.findFirst({
          where: { userId: member.id, title: "Your role has changed" },
        }),
      (n) => n !== null,
    );
    expect(note).not.toBeNull();
  });

  it("only another administrator may decide: not officers, not the requester, not the person concerned", async () => {
    const admin = await createUser("ELECTION_ADMINISTRATOR");
    const officer = await createUser("ELECTION_OFFICER");
    const target = await createUser("ELECTION_ADMINISTRATOR");
    const req = await api()
      .post(`/api/v1/users/${target.id}/role-change`)
      .set(bearer(admin))
      .send({ role: "AUDITOR", reason: REASON });
    expect(req.status).toBe(200);
    expect((await decide(req.body.data.id, officer, "APPROVE")).status).toBe(
      403,
    );
    expect((await decide(req.body.data.id, admin, "APPROVE")).status).toBe(403);
    expect(
      (
        await decide(
          req.body.data.id,
          target,
          "REJECT",
          "I do not agree with this change.",
        )
      ).status,
    ).toBe(403);
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: target.id } })).role,
    ).toBe("ELECTION_ADMINISTRATOR");
  });

  it("only other administrators are notified of the request", async () => {
    const admin = await createUser("ELECTION_ADMINISTRATOR");
    const admin2 = await createUser("ELECTION_ADMINISTRATOR");
    const officer = await createUser("ELECTION_OFFICER");
    const member = await createUser("MEMBER");
    await api()
      .post(`/api/v1/users/${member.id}/role-change`)
      .set(bearer(admin))
      .send({ role: "AUDITOR", reason: REASON });
    await waitFor(
      () =>
        prisma.notification.count({
          where: { userId: admin2.id, type: "APPROVAL_REQUESTED" },
        }),
      (c) => c > 0,
    );
    expect(
      await prisma.notification.count({
        where: {
          userId: { in: [officer.id, admin.id, member.id] },
          type: "APPROVAL_REQUESTED",
        },
      }),
    ).toBe(0);
  });

  it("refuses your own role, the same role, and Member for someone with no membership number", async () => {
    const admin = await createUser("ELECTION_ADMINISTRATOR");
    const auditor = await createUser("AUDITOR");
    await prisma.user.update({
      where: { id: auditor.id },
      data: { membershipNumber: null },
    });
    const ask = (id: string, role: string) =>
      api()
        .post(`/api/v1/users/${id}/role-change`)
        .set(bearer(admin))
        .send({ role, reason: REASON });
    expect((await ask(admin.id, "AUDITOR")).status).toBe(403);
    expect((await ask(auditor.id, "AUDITOR")).status).toBe(409);
    expect((await ask(auditor.id, "MEMBER")).status).toBe(409);
    expect(
      (
        await api()
          .post(`/api/v1/users/${auditor.id}/role-change`)
          .set(bearer(admin))
          .send({ role: "MEMBER", reason: "short" })
      ).status,
    ).toBe(422);
  });

  it("is not carried out if the role changed in the meantime", async () => {
    const admin = await createUser("ELECTION_ADMINISTRATOR");
    const admin2 = await createUser("ELECTION_ADMINISTRATOR");
    const member = await createUser("MEMBER");
    const req = await api()
      .post(`/api/v1/users/${member.id}/role-change`)
      .set(bearer(admin))
      .send({ role: "ELECTION_OFFICER", reason: REASON });
    await prisma.user.update({
      where: { id: member.id },
      data: { role: "AUDITOR" },
    });
    expect((await decide(req.body.data.id, admin2, "APPROVE")).status).toBe(
      409,
    );
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: member.id } })).role,
    ).toBe("AUDITOR");
  });

  it("a new staff account cannot be switched on directly, and a rejection keeps it off", async () => {
    const admin = await createUser("ELECTION_ADMINISTRATOR");
    const admin2 = await createUser("ELECTION_ADMINISTRATOR");
    const created = await api()
      .post("/api/v1/users")
      .set(bearer(admin))
      .send({
        email: "aud@test.local",
        fullName: "New Auditor",
        role: "AUDITOR",
      });
    const id = created.body.data.user.id;
    expect(
      (
        await api()
          .patch(`/api/v1/users/${id}`)
          .set(bearer(admin))
          .send({ status: "ACTIVE" })
      ).status,
    ).toBe(409);
    await decide(
      created.body.data.approvalRequest.id,
      admin2,
      "REJECT",
      "We do not need another auditor.",
    );
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id } })).status,
    ).toBe("PENDING_ACTIVATION");
    // It can be asked for again, in the same role.
    const again = await api()
      .post(`/api/v1/users/${id}/role-change`)
      .set(bearer(admin))
      .send({ role: "AUDITOR", reason: "Second auditor needed for the AGM." });
    expect(again.body.data.payload).toMatchObject({
      newAccount: true,
      role: "AUDITOR",
    });
  });

  it("suspending a staff member stays immediate, and other administrators are told", async () => {
    const admin = await createUser("ELECTION_ADMINISTRATOR");
    const admin2 = await createUser("ELECTION_ADMINISTRATOR");
    const officer = await createUser("ELECTION_OFFICER");
    const res = await api()
      .patch(`/api/v1/users/${officer.id}`)
      .set(bearer(admin))
      .send({ status: "SUSPENDED" });
    expect(res.body.data.status).toBe("SUSPENDED");
    const n = await waitFor(
      () =>
        prisma.notification.findFirst({
          where: { userId: admin2.id, title: "A staff account was suspended" },
        }),
      (x) => x !== null,
    );
    expect(n!.message).toContain(officer.fullName);
  });
});

describe("two-factor reset", () => {
  it("needs another administrator; on approval it turns 2FA off, removes backup codes and signs the person out", async () => {
    const admin = await createUser("ELECTION_ADMINISTRATOR");
    const admin2 = await createUser("ELECTION_ADMINISTRATOR");
    const officer = await createUser("ELECTION_OFFICER"); // staff have 2FA on in tests
    await prisma.mfaBackupCode.create({
      data: { userId: officer.id, codeHash: "x" },
    });
    await prisma.refreshToken.create({
      data: {
        userId: officer.id,
        tokenHash: `t-${officer.id}`,
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });

    const req = await api()
      .post(`/api/v1/users/${officer.id}/mfa-reset`)
      .set(bearer(admin))
      .send({ reason: "Lost their phone on the way to the office." });
    expect(req.status).toBe(200);
    expect(req.body.data).toMatchObject({
      actionType: "USER_MFA_RESET",
      requiredApprovals: 1,
    });
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: officer.id } }))
        .mfaEnabled,
    ).toBe(true);

    expect(
      (await decide(req.body.data.id, admin2, "APPROVE")).body.data.status,
    ).toBe("EXECUTED");
    const after = await prisma.user.findUniqueOrThrow({
      where: { id: officer.id },
    });
    expect(after).toMatchObject({ mfaEnabled: false, totpSecret: null });
    expect(
      await prisma.mfaBackupCode.count({ where: { userId: officer.id } }),
    ).toBe(0);
    expect(
      await prisma.refreshToken.count({
        where: { userId: officer.id, revoked: false },
      }),
    ).toBe(0);
    expect(
      await prisma.auditLog.count({
        where: { action: "MFA_RESET_BY_ADMIN", resourceId: officer.id },
      }),
    ).toBe(1);
    await waitFor(
      () =>
        prisma.notification.findFirst({
          where: {
            userId: officer.id,
            title: "Your two-factor sign-in was reset",
          },
        }),
      (n) => n !== null,
    );
  });

  it("refuses your own account and someone without 2FA", async () => {
    const admin = await createUser("ELECTION_ADMINISTRATOR");
    const member = await createUser("MEMBER");
    const body = { reason: "Lost their phone on the way to the office." };
    expect(
      (
        await api()
          .post(`/api/v1/users/${admin.id}/mfa-reset`)
          .set(bearer(admin))
          .send(body)
      ).status,
    ).toBe(403);
    expect(
      (
        await api()
          .post(`/api/v1/users/${member.id}/mfa-reset`)
          .set(bearer(admin))
          .send(body)
      ).status,
    ).toBe(409);
    const officer = await createUser("ELECTION_OFFICER");
    expect(
      (
        await api()
          .post(`/api/v1/users/${officer.id}/mfa-reset`)
          .set(bearer(officer))
          .send(body)
      ).status,
    ).toBe(403);
  });
});

describe("account summary", () => {
  it("counts members by status and staff waiting for approval, for administrators only", async () => {
    const admin = await createUser("ELECTION_ADMINISTRATOR");
    await createUser("MEMBER");
    const pending = await createUser("MEMBER");
    await prisma.user.update({ where: { id: pending.id }, data: { status: "PENDING_ACTIVATION" } });
    const suspended = await createUser("MEMBER");
    await prisma.user.update({ where: { id: suspended.id }, data: { status: "SUSPENDED" } });
    await api().post("/api/v1/users").set(bearer(admin)).send({ email: "wait@test.local", fullName: "Waiting Officer", role: "ELECTION_OFFICER" });

    const res = await api().get("/api/v1/users/summary").set(bearer(admin));
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      members: { total: 3, active: 1, pendingActivation: 1, suspended: 1, deactivated: 0 },
      staffWaitingForApproval: 1,
      suspended: 1,
    });
    expect((await api().get("/api/v1/users/summary").set(bearer(await createUser("ELECTION_OFFICER")))).status).toBe(403);
  });
});