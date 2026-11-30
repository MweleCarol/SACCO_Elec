import { prisma } from "../../config/prisma";
import { api, bearer, createUser } from "../../../tests/helpers";
import { writeAuditLog } from "./audit.service";

describe("reading the audit trail", () => {
  it("entries name who did it, and can be filtered by outcome", async () => {
    const auditor = await createUser("AUDITOR");
    const officer = await createUser("ELECTION_OFFICER");
    await writeAuditLog({
      actorId: officer.id,
      action: "TEST_ACTION",
      outcome: "SUCCESS",
    });
    await writeAuditLog({
      actorId: null,
      action: "TEST_ACTION",
      outcome: "FAILURE",
    });

    const res = await api()
      .get("/api/v1/audit-logs?action=TEST_ACTION")
      .set(bearer(auditor));
    expect(res.body.data.logs.map((l: { actor: unknown }) => l.actor)).toEqual([
      null,
      { fullName: officer.fullName, role: "ELECTION_OFFICER" },
    ]);
    const failed = await api()
      .get("/api/v1/audit-logs?action=TEST_ACTION&outcome=FAILURE")
      .set(bearer(auditor));
    expect(failed.body.data.pagination.totalCount).toBe(1);
    await writeAuditLog({
      actorId: null,
      action: "OTHER_ACTION",
      outcome: "SUCCESS",
    });
    const several = await api()
      .get("/api/v1/audit-logs?action=TEST_ACTION,OTHER_ACTION")
      .set(bearer(auditor));
    expect(several.body.data.pagination.totalCount).toBe(3);
  });

  it("lists the action names in use, with counts", async () => {
    const auditor = await createUser("AUDITOR");
    await writeAuditLog({
      actorId: null,
      action: "ZZ_ONE",
      outcome: "SUCCESS",
    });
    await writeAuditLog({
      actorId: null,
      action: "ZZ_ONE",
      outcome: "SUCCESS",
    });
    const res = await api()
      .get("/api/v1/audit-logs/actions")
      .set(bearer(auditor));
    expect(res.body.data).toContainEqual({ action: "ZZ_ONE", count: 2 });
  });

  it("counts activity per day, every day present, with the last chain check", async () => {
    const auditor = await createUser("AUDITOR");
    await writeAuditLog({ actorId: null, action: "X", outcome: "FAILURE" });
    const before = await api()
      .get("/api/v1/audit-logs/stats?days=7")
      .set(bearer(auditor));
    expect(before.body.data.days).toHaveLength(7);
    expect(before.body.data.failures).toBeGreaterThanOrEqual(1);
    expect(before.body.data.lastVerification).toBeNull();

    const v = await api()
      .get("/api/v1/audit-logs/verify-chain")
      .set(bearer(auditor));
    expect(v.body.data.intact).toBe(true);
    const after = await api()
      .get("/api/v1/audit-logs/stats?days=7")
      .set(bearer(auditor));
    expect(after.body.data.lastVerification).toMatchObject({
      by: auditor.fullName,
      intact: true,
      breaks: 0,
    });
    expect(after.body.data.lastVerification.recordsChecked).toBeGreaterThan(0);
    // Recording the check keeps the chain intact.
    expect(
      (await api().get("/api/v1/audit-logs/verify-chain").set(bearer(auditor)))
        .body.data.intact,
    ).toBe(true);
  });

  it("exports the filtered trail as CSV, neutralises formulas, and records the export", async () => {
    const auditor = await createUser("AUDITOR");
    await writeAuditLog({
      actorId: null,
      action: "CSV_TEST",
      outcome: "SUCCESS",
      metadata: { note: '=HYPERLINK("x")' },
    });
    const res = await api()
      .get("/api/v1/audit-logs/export?action=CSV_TEST")
      .set(bearer(auditor));
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/text\/csv/);
    expect(res.headers["content-disposition"]).toMatch(
      /attachment; filename="sevs-audit-log-/,
    );
    const lines = res.text
      .replace(/^\uFEFF/, "")
      .trim()
      .split("\r\n");
    expect(lines[0]).toBe(
      "createdAt,actorName,actorRole,actorId,action,outcome,resourceType,resourceId,electionId,metadata,id",
    );
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain("System,,,CSV_TEST,SUCCESS");
    expect(lines[1]).toContain('"{""note"":""=HYPERLINK(\\""x\\"")""}"'); // JSON, not a formula
    const log = await prisma.auditLog.findFirstOrThrow({
      where: { action: "AUDIT_LOG_EXPORTED" },
    });
    expect(log).toMatchObject({ actorId: auditor.id });
    expect(log.metadata).toMatchObject({
      rows: 1,
      truncated: false,
      filters: { action: "CSV_TEST" },
    });
  });

  it("a value starting with = is prefixed so spreadsheets show it as text", async () => {
    const auditor = await createUser("AUDITOR");
    await writeAuditLog({ actorId: null, action: "=cmd", outcome: "SUCCESS" });
    const res = await api()
      .get("/api/v1/audit-logs/export?action=%3Dcmd")
      .set(bearer(auditor));
    expect(res.text).toContain(",'=cmd,");
  });

  it("members and officers cannot read, count or export the trail", async () => {
    for (const role of ["MEMBER", "ELECTION_OFFICER"] as const) {
      const u = await createUser(role);
      for (const path of ["/actions", "/stats", "/export"]) {
        expect(
          (await api().get(`/api/v1/audit-logs${path}`).set(bearer(u))).status,
        ).toBe(403);
      }
    }
  });
});
