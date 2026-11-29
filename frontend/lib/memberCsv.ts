import type { MemberRecordInput, MembershipStatus } from "@/types/api";

// Reads a SACCO member export (CSV) into records for membership sync.
// Checks each line the same way the server will, so problems are shown
// before anything is sent. Nothing here leaves the browser until the
// administrator previews and imports.

export const TEMPLATE_HEADER =
  "membershipNumber,fullName,branch,email,nationalId,membershipStatus";
export const TEMPLATE_CSV = `${TEMPLATE_HEADER}\nSACCO-1001,Jane Wanjiku,Nyeri,jane@example.com,12345678,ACTIVE\nSACCO-1002,Peter Otieno,Karatina,,,ACTIVE\n`;
export const MAX_RECORDS = 2000;

const STATUSES: MembershipStatus[] = [
  "ACTIVE",
  "INACTIVE",
  "SUSPENDED",
  "EXITED",
];

// Accept the usual ways a column might be named in an export.
const COLUMN: Record<string, keyof MemberRecordInput> = {
  membershipnumber: "membershipNumber",
  membershipno: "membershipNumber",
  memberno: "membershipNumber",
  membernumber: "membershipNumber",
  fullname: "fullName",
  name: "fullName",
  membername: "fullName",
  branch: "branch",
  email: "email",
  emailaddress: "email",
  nationalid: "nationalId",
  idnumber: "nationalId",
  nationalidnumber: "nationalId",
  membershipstatus: "membershipStatus",
  status: "membershipStatus",
};
const REQUIRED: (keyof MemberRecordInput)[] = [
  "membershipNumber",
  "fullName",
  "branch",
];
const LABEL: Record<keyof MemberRecordInput, string> = {
  membershipNumber: "membership number",
  fullName: "full name",
  branch: "branch",
  email: "email",
  nationalId: "national ID",
  membershipStatus: "membership status",
};

export interface FileProblem {
  line: number;
  message: string;
}
export interface ParsedFile {
  records: MemberRecordInput[];
  lines: number[]; // the spreadsheet row of each record (header = row 1), for the preview
  problems: FileProblem[];
  // A problem with the whole file (no header, missing column, too many rows).
  fatal: string | null;
}

// RFC 4180: quoted fields may hold commas, quotes ("") and line breaks.
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function readMemberCsv(raw: string): ParsedFile {
  const rows = parseCsv(raw.replace(/^\uFEFF/, "")); // drop a byte-order mark from Excel
  const header = rows[0];
  if (!header || header.every((h) => !h.trim()))
    return {
      records: [],
      lines: [],
      problems: [],
      fatal: "The file is empty.",
    };

  const columns = header.map(
    (h) => COLUMN[h.toLowerCase().replace(/[^a-z]/g, "")],
  );
  const missing = REQUIRED.filter((r) => !columns.includes(r));
  if (missing.length) {
    return {
      records: [],
      lines: [],
      problems: [],
      fatal: `The first line must name the columns. Missing: ${missing.map((m) => LABEL[m]).join(", ")}. Download the template to see the layout.`,
    };
  }

  const records: MemberRecordInput[] = [];
  const lines: number[] = [];
  const problems: FileProblem[] = [];
  rows.slice(1).forEach((cells, i) => {
    const line = i + 2;
    if (cells.every((c) => !c.trim())) return; // blank line
    const rec: Partial<MemberRecordInput> = {};
    columns.forEach((col, j) => {
      const v = (cells[j] ?? "").trim();
      if (col && v) (rec as Record<string, string>)[col] = v;
    });
    const issues: string[] = [];
    for (const r of REQUIRED) if (!rec[r]) issues.push(`no ${LABEL[r]}`);
    if (rec.fullName && rec.fullName.length < 2)
      issues.push("full name is too short");
    if (rec.email) {
      rec.email = rec.email.toLowerCase();
      if (!EMAIL.test(rec.email)) issues.push("email is not valid");
    }
    if (rec.membershipStatus) {
      const s = rec.membershipStatus.toUpperCase() as MembershipStatus;
      if (STATUSES.includes(s)) rec.membershipStatus = s;
      else
        issues.push(`membership status must be one of ${STATUSES.join(", ")}`);
    }
    if (issues.length) problems.push({ line, message: issues.join("; ") });
    else {
      records.push(rec as MemberRecordInput);
      lines.push(line);
    }
  });

  if (records.length > MAX_RECORDS) {
    return {
      records: [],
      lines: [],
      problems,
      fatal: `This file has ${records.length.toLocaleString("en-KE")} members. Import at most ${MAX_RECORDS.toLocaleString("en-KE")} at a time: split the file and import each part.`,
    };
  }
  if (records.length === 0 && problems.length === 0)
    return {
      records,
      lines,
      problems,
      fatal: "The file has no member rows under the header.",
    };
  return { records, lines, problems, fatal: null };
}
