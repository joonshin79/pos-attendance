import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { seedDevelopmentDatabase } from "./dev-seed.ts";

declare global {
  var attendanceDatabase: DatabaseSync | undefined;
}

function createDatabase() {
  const filename = path.join(
    process.cwd(),
    "data",
    path.basename(process.env.DATABASE_FILENAME ?? "pos-attendance.db"),
  );
  mkdirSync(path.dirname(filename), { recursive: true });

  return new DatabaseSync(filename);
}

function initializeDatabase(database: DatabaseSync) {
  database.exec(
    "PRAGMA busy_timeout = 10000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;",
  );
  database.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      employment_type TEXT NOT NULL DEFAULT 'hourly'
        CHECK (employment_type IN ('hourly', 'regular')),
      monthly_salary INTEGER CHECK (monthly_salary IS NULL OR monthly_salary > 0),
      wage_mode TEXT NOT NULL CHECK (wage_mode IN ('fixed', 'minimum')),
      hourly_wage INTEGER,
      weekly_hours REAL NOT NULL,
      daily_break_minutes INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS minimum_wages (
      id TEXT PRIMARY KEY,
      amount INTEGER NOT NULL CHECK (amount > 0),
      effective_from TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attendance_day_statuses (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id),
      work_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('absent', 'late', 'early_leave', 'late_early')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(employee_id, work_date)
    );
    CREATE INDEX IF NOT EXISTS idx_attendance_status_work_date
      ON attendance_day_statuses(work_date, employee_id);

    CREATE TABLE IF NOT EXISTS salary_advances (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id),
      advance_date TEXT NOT NULL,
      amount INTEGER NOT NULL CHECK (amount > 0),
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_salary_advances_date_employee
      ON salary_advances(advance_date, employee_id);

    CREATE TABLE IF NOT EXISTS attendance_records (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id),
      clock_in TEXT NOT NULL,
      clock_out TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_one_open_shift_per_employee
      ON attendance_records(employee_id) WHERE clock_out IS NULL;
    CREATE INDEX IF NOT EXISTS idx_attendance_clock_in
      ON attendance_records(clock_in);

    CREATE TABLE IF NOT EXISTS schedule_entries (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id),
      work_date TEXT NOT NULL,
      scheduled_hours REAL NOT NULL CHECK (scheduled_hours > 0 AND scheduled_hours <= 24),
      updated_at TEXT NOT NULL,
      UNIQUE(employee_id, work_date)
    );
    CREATE INDEX IF NOT EXISTS idx_schedule_work_date
      ON schedule_entries(work_date, employee_id);

    CREATE TABLE IF NOT EXISTS schedule_weeks (
      week_start TEXT PRIMARY KEY,
      copied_from_week_start TEXT,
      initialized_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      token_hash TEXT PRIMARY KEY,
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_admin_sessions_expiry
      ON admin_sessions(expires_at);
  `);

  const passwordSetting = database
    .prepare("SELECT value FROM settings WHERE key = 'admin_password_hash'")
    .get();
  if (passwordSetting) {
    database.prepare("DELETE FROM settings WHERE key = 'admin_pin_hash'").run();
  } else {
    database
      .prepare(
        "UPDATE settings SET key = 'admin_password_hash' WHERE key = 'admin_pin_hash'",
      )
      .run();
  }

  const employeeColumns = database
    .prepare("PRAGMA table_info(employees)")
    .all() as Array<{ name: string }>;
  if (employeeColumns.some((column) => column.name === "pin_hash")) {
    database.exec("ALTER TABLE employees DROP COLUMN pin_hash");
  }
  const updatedEmployeeColumns = database
    .prepare("PRAGMA table_info(employees)")
    .all() as Array<{ name: string }>;
  if (!updatedEmployeeColumns.some((column) => column.name === "employment_type")) {
    database.exec(
      "ALTER TABLE employees ADD COLUMN employment_type TEXT NOT NULL DEFAULT 'hourly' CHECK (employment_type IN ('hourly', 'regular'))",
    );
  }
  if (!updatedEmployeeColumns.some((column) => column.name === "monthly_salary")) {
    database.exec(
      "ALTER TABLE employees ADD COLUMN monthly_salary INTEGER CHECK (monthly_salary IS NULL OR monthly_salary > 0)",
    );
  }

  const minimumWageCount = database
    .prepare("SELECT COUNT(*) AS count FROM minimum_wages")
    .get() as { count: number };
  if (minimumWageCount.count === 0) {
    database
      .prepare(
        "INSERT INTO minimum_wages (id, amount, effective_from, created_at) VALUES (?, ?, ?, ?)",
      )
      .run(randomUUID(), 10320, "2026-01-01", new Date().toISOString());
  }
  return database;
}

const database = initializeDatabase(
  globalThis.attendanceDatabase ?? createDatabase(),
);

if (
  process.env.NODE_ENV === "development" &&
  process.env.SEED_DEMO_DATA === "true"
) {
  seedDevelopmentDatabase(database);
}

export const db = database;

if (process.env.NODE_ENV !== "production") {
  globalThis.attendanceDatabase = db;
}

export function isAdminConfigured() {
  const result = db
    .prepare("SELECT value FROM settings WHERE key = 'admin_password_hash'")
    .get();
  return Boolean(result);
}
