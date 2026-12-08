import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { getOverviewYears } from "../lib/overview-years.ts";

test("available years cover attendance, status and advance dates as well as today", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(`
      CREATE TABLE attendance_records (clock_in TEXT, clock_out TEXT);
      CREATE TABLE attendance_day_statuses (work_date TEXT);
      CREATE TABLE salary_advances (advance_date TEXT);
      INSERT INTO attendance_records VALUES ('2024-12-31T23:00:00+09:00', '2025-01-01T01:00:00+09:00');
      INSERT INTO attendance_day_statuses VALUES ('2023-02-01');
      INSERT INTO salary_advances VALUES ('2028-01-02');
    `);
    assert.deepEqual(getOverviewYears(db, "2026-12-08"), [
      "2023", "2024", "2025", "2026", "2027", "2028",
    ]);
    db.exec("DELETE FROM attendance_records; DELETE FROM attendance_day_statuses; DELETE FROM salary_advances;");
    assert.deepEqual(getOverviewYears(db, "2026-12-08"), ["2026"]);
    db.exec("INSERT INTO attendance_records VALUES ('2025-12-31T23:00:00+09:00', '2026-01-01T01:00:00+09:00')");
    assert.deepEqual(getOverviewYears(db, "2025-12-31"), ["2025", "2026"]);
  } finally {
    db.close();
  }
});
