import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, unlinkSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";

const filename = `employee-pin-migration-${randomUUID()}.db`;
const databasePath = path.join(process.cwd(), "data", filename);
mkdirSync(path.dirname(databasePath), { recursive: true });

const legacyDatabase = new DatabaseSync(databasePath);
legacyDatabase.exec(`
  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  INSERT INTO settings (key, value) VALUES ('admin_pin_hash', 'legacy-password-hash');
  CREATE TABLE employees (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    pin_hash TEXT NOT NULL,
    wage_mode TEXT NOT NULL CHECK (wage_mode IN ('fixed', 'minimum')),
    hourly_wage INTEGER,
    weekly_hours REAL NOT NULL,
    daily_break_minutes INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  INSERT INTO employees (
    id, name, pin_hash, wage_mode, hourly_wage, weekly_hours,
    daily_break_minutes, active, created_at, updated_at
  ) VALUES ('legacy-employee', '기존 직원', 'old-hash', 'minimum', NULL, 20, 60, 1, '2026-01-01', '2026-01-01');
`);
globalThis.attendanceDatabase = legacyDatabase;

process.env.DATABASE_FILENAME = filename;
const { db } = await import("../lib/db.ts");

after(() => {
  db.close();
  delete globalThis.attendanceDatabase;
  for (const suffix of ["", "-wal", "-shm"]) {
    const file = `${databasePath}${suffix}`;
    if (existsSync(file)) unlinkSync(file);
  }
});

test("legacy employee rows gain hourly defaults and keep their records", () => {
  const columns = db
    .prepare("PRAGMA table_info(employees)")
    .all()
    .map((column) => column.name);
  assert.equal(columns.includes("pin_hash"), false);
  assert.equal(columns.includes("employment_type"), true);
  assert.equal(columns.includes("monthly_salary"), true);
  const legacyEmployee = db
    .prepare("SELECT id, name, employment_type, monthly_salary FROM employees")
    .get();
  assert.equal(legacyEmployee.id, "legacy-employee");
  assert.equal(legacyEmployee.name, "기존 직원");
  assert.equal(legacyEmployee.employment_type, "hourly");
  assert.equal(legacyEmployee.monthly_salary, null);

  assert.doesNotThrow(() => {
    db.prepare(
      `INSERT INTO employees (
         id, name, employment_type, monthly_salary, wage_mode,
         hourly_wage, weekly_hours, daily_break_minutes, active,
         created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      "new-employee",
      "새 직원",
      "hourly",
      null,
      "minimum",
      null,
      15,
      60,
      1,
      "2026-01-01",
      "2026-01-01",
    );
  });
});

test("legacy admin PIN hash is migrated to the password setting", () => {
  const setting = db
    .prepare("SELECT value FROM settings WHERE key = 'admin_password_hash'")
    .get();
  assert.equal(setting.value, "legacy-password-hash");
  assert.equal(
    db.prepare("SELECT value FROM settings WHERE key = 'admin_pin_hash'").get(),
    undefined,
  );
});

test("legacy databases initialize attendance status and salary advance tables", () => {
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all()
    .map((row) => row.name);
  assert.equal(tables.includes("attendance_day_statuses"), true);
  assert.equal(tables.includes("salary_advances"), true);

  assert.doesNotThrow(() => {
    db.prepare(
      `INSERT INTO attendance_day_statuses (
         id, employee_id, work_date, status, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(
      "status-id",
      "legacy-employee",
      "2026-01-05",
      "absent",
      "2026-01-05T00:00:00+09:00",
      "2026-01-05T00:00:00+09:00",
    );
    db.prepare(
      `INSERT INTO salary_advances (
         id, employee_id, advance_date, amount, note, created_at
       ) VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(
      "advance-id",
      "legacy-employee",
      "2026-01-05",
      10000,
      "",
      "2026-01-05T00:00:00+09:00",
    );
  });
});
