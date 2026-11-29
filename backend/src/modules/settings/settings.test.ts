import { prisma } from "../../config/prisma";
import {
  api,
  bearer,
  createOpenElection,
  createUser,
  waitFor,
} from "../../../tests/helpers";
import { runScheduledTasks } from "../../jobs/scheduler";

const REASON = "Board resolution 14/2026 asked for three approvals.";
const ask = (u: Parameters<typeof bearer>[0], body: object) =>
  api()
    .post("/api/v1/settings/change-request")
    .set(bearer(u))
    .send({ reason: REASON, ...body });
const decide = (
  id: string,
  u: Parameters<typeof bearer>[0],
  decision: "APPROVE" | "REJECT" = "APPROVE",
) =>
  api()
    .post(`/api/v1/approval-requests/${id}/decide`)
    .set(bearer(u))
    .send({
      decision,
      comment: decision === "REJECT" ? "Not agreed by the board." : undefined,
    });

describe("settings", () => {
  it("staff can read the settings and fixed rules (no secrets); members only the AI switches", async () => {
    const officer = await createUser("ELECTION_OFFICER");
    const res = await api().get("/api/v1/settings").set(bearer(officer));
    expect(res.status).toBe(200);
    expect(res.body.data.editable).toEqual({
      minimumApprovals: 2,
      closingReminderHours: 24,
      memberAssistantEnabled: true,
      staffCopilotEnabled: true,
    });
    expect(res.body.data.fixed).toMatchObject({
      staffTwoFactorRequired: true,
      accountChangeApprovals: 1,
    });
    expect(JSON.stringify(res.body)).not.toMatch(/GEMINI_API_KEY|JWT_|secret/i);
    const member = await createUser("MEMBER");
    expect(
      (await api().get("/api/v1/settings").set(bearer(member))).status,
    ).toBe(403);
    expect(
      (await api().get("/api/v1/settings/features").set(bearer(member))).body
        .data,
    ).toEqual({ memberAssistantEnabled: true, staffCopilotEnabled: true });
  });

  it("a change needs another administrator's approval, then applies and is audited", async () => {
    const admin = await createUser("ELECTION_ADMINISTRATOR");
    const admin2 = await createUser("ELECTION_ADMINISTRATOR");
    const req = await ask(admin, {
      minimumApprovals: 3,
      memberAssistantEnabled: false,
    });
    expect(req.status).toBe(200);
    expect(req.body.data).toMatchObject({
      actionType: "SETTINGS_CHANGE",
      resourceType: "Settings",
      requiredApprovals: 1,
    });
    expect(req.body.data.payload.changes).toEqual([
      {
        setting: "minimumApprovals",
        label: "Minimum approvals for election actions",
        from: 2,
        to: 3,
      },
      {
        setting: "memberAssistantEnabled",
        label: "Member help assistant",
        from: true,
        to: false,
      },
    ]);
    expect((await ask(admin, { closingReminderHours: 6 })).status).toBe(409); // one at a time
    expect(
      (await prisma.systemSettings.findUniqueOrThrow({ where: { id: 1 } }))
        .minimumApprovals,
    ).toBe(2);

    expect(
      (await decide(req.body.data.id, await createUser("ELECTION_OFFICER")))
        .status,
    ).toBe(403);
    expect((await decide(req.body.data.id, admin)).status).toBe(403);
    expect((await decide(req.body.data.id, admin2)).body.data.status).toBe(
      "EXECUTED",
    );

    const view = await api().get("/api/v1/settings").set(bearer(admin));
    expect(view.body.data.editable).toMatchObject({
      minimumApprovals: 3,
      memberAssistantEnabled: false,
    });
    expect(view.body.data.updatedBy).toBe(admin.fullName);
    expect(
      await prisma.auditLog.count({ where: { action: "SETTINGS_CHANGED" } }),
    ).toBe(1);
    await waitFor(
      () =>
        prisma.notification.count({
          where: { userId: admin2.id, title: "System settings changed" },
        }),
      (c) => c > 0,
    );
  });

  it("refuses unsafe values, no change, and non-administrators", async () => {
    const admin = await createUser("ELECTION_ADMINISTRATOR");
    expect((await ask(admin, { minimumApprovals: 1 })).status).toBe(422);
    expect((await ask(admin, { closingReminderHours: 100 })).status).toBe(422);
    expect((await ask(admin, {})).status).toBe(422);
    expect((await ask(admin, { minimumApprovals: 2 })).status).toBe(409);
    expect(
      (await ask(await createUser("ELECTION_OFFICER"), { minimumApprovals: 3 }))
        .status,
    ).toBe(403);
  });

  it("is not applied if the settings changed after the request", async () => {
    const admin = await createUser("ELECTION_ADMINISTRATOR");
    const admin2 = await createUser("ELECTION_ADMINISTRATOR");
    const req = await ask(admin, { minimumApprovals: 3 });
    await prisma.systemSettings.update({
      where: { id: 1 },
      data: { minimumApprovals: 4 },
    });
    expect((await decide(req.body.data.id, admin2)).status).toBe(409);
    expect(
      (await prisma.systemSettings.findUniqueOrThrow({ where: { id: 1 } }))
        .minimumApprovals,
    ).toBe(4);
  });
});

describe("what the settings control", () => {
  it("elections cannot need fewer approvals than the minimum, and new ones start at it", async () => {
    await prisma.systemSettings.upsert({
      where: { id: 1 },
      update: { minimumApprovals: 3 },
      create: { id: 1, minimumApprovals: 3 },
    });
    const officer = await createUser("ELECTION_OFFICER");
    const future = (h: number) =>
      new Date(Date.now() + h * 3600_000).toISOString();
    const body = { name: "AGM", startDate: future(24), endDate: future(48) };
    const low = await api()
      .post("/api/v1/elections")
      .set(bearer(officer))
      .send({ ...body, requiredApprovals: 2 });
    expect(low.status).toBe(422);
    expect(low.body.errors[0]).toMatchObject({ field: "requiredApprovals" });
    expect(
      (await api().post("/api/v1/elections").set(bearer(officer)).send(body))
        .body.data.requiredApprovals,
    ).toBe(3);
  });

  it("an older election's request still needs the current minimum", async () => {
    const officer = await createUser("ELECTION_OFFICER");
    const fx = await createOpenElection(officer.id);
    await prisma.election.update({
      where: { id: fx.election.id },
      data: { status: "CLOSED" },
    });
    await api()
      .post(`/api/v1/elections/${fx.election.id}/results/tally`)
      .set(bearer(officer));
    await prisma.systemSettings.upsert({
      where: { id: 1 },
      update: { minimumApprovals: 4 },
      create: { id: 1, minimumApprovals: 4 },
    });
    const pub = await api()
      .post(`/api/v1/elections/${fx.election.id}/results/publish`)
      .set(bearer(officer));
    expect(pub.body.data.requiredApprovals).toBe(4);
  });

  it("turned-off AI helpers refuse with 503", async () => {
    await prisma.systemSettings.upsert({
      where: { id: 1 },
      update: { memberAssistantEnabled: false, staffCopilotEnabled: false },
      create: {
        id: 1,
        memberAssistantEnabled: false,
        staffCopilotEnabled: false,
      },
    });
    const member = await createUser("MEMBER");
    const a = await api()
      .post("/api/v1/governance/assistant/query")
      .set(bearer(member))
      .send({ question: "How do I vote?" });
    expect(a.status).toBe(503);
    expect(a.body.message).toMatch(/turned off/);
    const c = await api()
      .post("/api/v1/governance/copilot/query")
      .set(bearer(await createUser("ELECTION_OFFICER")))
      .send({ question: "Any risks?" });
    expect(c.status).toBe(503);
  });

  it("reminds only members who have not voted, once, when voting closes within the set hours", async () => {
    const officer = await createUser("ELECTION_OFFICER");
    const fx = await createOpenElection(officer.id);
    const voted = await createUser("MEMBER");
    const notYet = await createUser("MEMBER");
    await api()
      .post(`/api/v1/elections/${fx.election.id}/ballot`)
      .set(bearer(voted))
      .send({
        selections: [
          { positionId: fx.chair.id, candidateId: fx.chairA.id },
          { positionId: fx.treasurer.id, candidateId: fx.treasA.id },
        ],
      });
    await prisma.election.update({
      where: { id: fx.election.id },
      data: { endDate: new Date(Date.now() + 30 * 3600_000) },
    });
    expect((await runScheduledTasks()).closingRemindersSent).toEqual([]); // 30 h away, reminder at 24 h

    await prisma.election.update({
      where: { id: fx.election.id },
      data: { endDate: new Date(Date.now() + 2 * 3600_000) },
    });
    expect((await runScheduledTasks()).closingRemindersSent).toEqual([
      fx.election.id,
    ]);
    expect((await runScheduledTasks()).closingRemindersSent).toEqual([]); // only once
    const count = (id: string) =>
      prisma.notification.count({
        where: { userId: id, type: "ELECTION_CLOSING_SOON" },
      });
    expect(await count(notYet.id)).toBe(1);
    expect(await count(voted.id)).toBe(0);
  });

  it("no reminder when it is set to 0", async () => {
    await prisma.systemSettings.upsert({
      where: { id: 1 },
      update: { closingReminderHours: 0 },
      create: { id: 1, closingReminderHours: 0 },
    });
    const officer = await createUser("ELECTION_OFFICER");
    const fx = await createOpenElection(officer.id);
    await prisma.election.update({
      where: { id: fx.election.id },
      data: { endDate: new Date(Date.now() + 3600_000) },
    });
    expect((await runScheduledTasks()).closingRemindersSent).toEqual([]);
  });
});
