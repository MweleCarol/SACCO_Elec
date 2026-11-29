import { prisma } from "../../config/prisma";
import { api, bearer, createUser } from "../../../tests/helpers";

const run = (
  admin: Parameters<typeof bearer>[0],
  records: object[],
  dryRun = false,
) =>
  api()
    .post("/api/v1/membership-sync/run")
    .set(bearer(admin))
    .send({ records, dryRun });

describe("membership sync preview and history", () => {
  it("a dry run reports what would happen for every record and saves nothing", async () => {
    const admin = await createUser("ELECTION_ADMINISTRATOR");
    await run(admin, [
      {
        membershipNumber: "P-1",
        fullName: "Peris One",
        branch: "Nyeri",
        nationalId: "11111111",
      },
    ]);

    const res = await run(
      admin,
      [
        {
          membershipNumber: "P-1",
          fullName: "Peris One",
          branch: "Karatina",
          nationalId: "11111111",
        }, // branch changes
        { membershipNumber: "P-2", fullName: "Paul Two", branch: "Nyeri" }, // new
        {
          membershipNumber: "P-3",
          fullName: "Clash Three",
          branch: "Nyeri",
          nationalId: "11111111",
        }, // national ID taken
      ],
      true,
    );
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      dryRun: true,
      recordsCreated: 1,
      recordsUpdated: 1,
      recordsFailed: 1,
    });
    expect(res.body.data.rows).toEqual([
      {
        membershipNumber: "P-1",
        fullName: "Peris One",
        outcome: "updated",
        changes: ["branch"],
      },
      { membershipNumber: "P-2", fullName: "Paul Two", outcome: "created" },
      {
        membershipNumber: "P-3",
        fullName: "Clash Three",
        outcome: "failed",
        reason: "Another account already uses this national ID.",
      },
    ]);
    expect(
      await prisma.user.count({ where: { membershipNumber: "P-2" } }),
    ).toBe(0);
    expect(
      (
        await prisma.user.findUniqueOrThrow({
          where: { membershipNumber: "P-1" },
        })
      ).branch,
    ).toBe("Nyeri");
    expect(
      await prisma.auditLog.count({
        where: { action: "MEMBERSHIP_SYNC_COMPLETED" },
      }),
    ).toBe(1); // only the real run
  });

  it("counts unchanged records and refuses a membership number that appears twice", async () => {
    const admin = await createUser("ELECTION_ADMINISTRATOR");
    const rec = {
      membershipNumber: "U-1",
      fullName: "Una One",
      branch: "Nyeri",
    };
    await run(admin, [rec]);
    const res = await run(admin, [rec, rec]);
    expect(res.body.data).toMatchObject({
      recordsUnchanged: 1,
      recordsUpdated: 0,
      recordsFailed: 1,
    });
    expect(res.body.data.errors[0].reason).toMatch(/more than once/);
    expect(res.body.data.rows).toBeUndefined();
  });

  it("lists past runs, newest first, with who ran them", async () => {
    const admin = await createUser("ELECTION_ADMINISTRATOR");
    await run(admin, [
      { membershipNumber: "H-1", fullName: "Hawa One", branch: "Nyeri" },
    ]);
    await run(admin, [
      { membershipNumber: "H-2", fullName: "Hamisi Two", branch: "Nyeri" },
      { membershipNumber: "H-2", fullName: "Hamisi Two", branch: "Nyeri" },
    ]);
    const res = await api()
      .get("/api/v1/membership-sync/runs?limit=5")
      .set(bearer(admin));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data[0]).toMatchObject({
      ranBy: admin.fullName,
      recordsCreated: 1,
      recordsFailed: 1,
    });
    expect(res.body.data[0].errors[0]).toMatchObject({
      membershipNumber: "H-2",
    });
    expect(
      (
        await api()
          .get("/api/v1/membership-sync/runs")
          .set(bearer(await createUser("ELECTION_OFFICER")))
      ).status,
    ).toBe(403);
  });

  it("refuses more than 2000 records in one run", async () => {
    const admin = await createUser("ELECTION_ADMINISTRATOR");
    const many = Array.from({ length: 2001 }, (_, i) => ({
      membershipNumber: `B-${i}`,
      fullName: "Bulk Member",
      branch: "Nyeri",
    }));
    expect((await run(admin, many, true)).status).toBe(422);
  });
});
