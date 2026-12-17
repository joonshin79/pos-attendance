import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { createCalendarAttendance } from "../lib/attendance-create.ts";

function createTestDatabase(legacy = false) {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE employees (id TEXT PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE attendance_day_statuses (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id),
      work_date TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(employee_id, work_date)
    );
    CREATE TABLE attendance_records (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id),
      clock_in TEXT NOT NULL,
      clock_out TEXT,
      ${legacy ? "calendar_event_id TEXT, calendar_sync_status TEXT NOT NULL DEFAULT 'local_only', calendar_sync_error TEXT," : ""}
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX one_open_shift
      ON attendance_records(employee_id) WHERE clock_out IS NULL;
    INSERT INTO employees (id, name) VALUES ('staff', '테스트 직원');
  `);
  return db;
}

const base = {
  employeeId: "staff",
  workDate: "2026-12-08",
  status: "present",
  clockIn: "2026-12-08T09:00",
  clockOut: "2026-12-08T17:00",
};

test("calendar registration stores a shift and its daily status together", () => {
  const db = createTestDatabase();
  try {
    const created = createCalendarAttendance(db, {
      ...base,
      status: "late",
    });
    assert.ok(created);
    assert.equal(created.clockIn, "2026-12-08T09:00:00+09:00");
    assert.equal(
      db.prepare("SELECT status FROM attendance_day_statuses").get().status,
      "late",
    );
  } finally {
    db.close();
  }
});

test("registering a shift preserves an existing non-absence status", () => {
  const db = createTestDatabase();
  try {
    db.prepare(
      `INSERT INTO attendance_day_statuses
       (id, employee_id, work_date, status, created_at, updated_at)
       VALUES ('status', 'staff', '2026-12-08', 'late', '2026-12-08', '2026-12-08')`,
    ).run();
    createCalendarAttendance(db, base);
    createCalendarAttendance(db, {
      ...base,
      clockIn: "2026-12-08T18:00",
      clockOut: "2026-12-08T20:00",
    });
    assert.equal(db.prepare("SELECT status FROM attendance_day_statuses").get().status, "late");
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM attendance_records").get().count, 2);
  } finally {
    db.close();
  }
});

test("local attendance works with legacy calendar columns without changing existing records", () => {
  const db = createTestDatabase(true);
  try {
    db.prepare(`
      INSERT INTO attendance_records
        (id, employee_id, clock_in, clock_out, calendar_event_id, calendar_sync_status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run("old", "staff", "2026-12-01T09:00:00+09:00", "2026-12-01T17:00:00+09:00",
      "existing-event", "synced", "2026-12-01", "2026-12-01");
    createCalendarAttendance(db, base);
    assert.deepEqual(
      { ...db.prepare("SELECT calendar_event_id, calendar_sync_status FROM attendance_records WHERE id = 'old'").get() },
      { calendar_event_id: "existing-event", calendar_sync_status: "synced" },
    );
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM attendance_records").get().count, 2);
  } finally {
    db.close();
  }
});

test("an absence can be replaced atomically by attendance or a late arrival", () => {
  const db = createTestDatabase();
  try {
    createCalendarAttendance(db, { ...base, status: "absent", clockIn: "", clockOut: null });
    const absentId = db.prepare("SELECT id FROM attendance_day_statuses").get().id;
    createCalendarAttendance(db, {
      ...base,
      status: "late",
      expectedAbsentStatusId: absentId,
    });
    const status = db.prepare("SELECT id, status FROM attendance_day_statuses").get();
    assert.equal(status.id, absentId);
    assert.equal(status.status, "late");
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM attendance_records").get().count, 1);
  } finally {
    db.close();
  }
});

test("invalid or conflicting replacement leaves the original absence untouched", () => {
  const db = createTestDatabase();
  try {
    createCalendarAttendance(db, { ...base, status: "absent", clockIn: "", clockOut: null });
    const absentId = db.prepare("SELECT id FROM attendance_day_statuses").get().id;
    assert.throws(
      () => createCalendarAttendance(db, { ...base, expectedAbsentStatusId: absentId, clockOut: "2026-12-08T08:00" }),
      /퇴근 시각/,
    );
    assert.throws(
      () => createCalendarAttendance(db, { ...base, expectedAbsentStatusId: "stale-id" }),
      /변경되었습니다/,
    );
    assert.throws(
      () => createCalendarAttendance(db, { ...base, clockIn: "2026-12-09T09:00", clockOut: "2026-12-09T17:00" }),
      /선택한 날짜/,
    );
    assert.equal(db.prepare("SELECT status FROM attendance_day_statuses").get().status, "absent");
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM attendance_records").get().count, 0);

    createCalendarAttendance(db, { ...base, expectedAbsentStatusId: absentId });
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM attendance_day_statuses").get().count, 0);
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM attendance_records").get().count, 1);
  } finally {
    db.close();
  }
});

test("overlapping shifts and absences on worked days are rejected", () => {
  const db = createTestDatabase();
  try {
    createCalendarAttendance(db, base);
    assert.throws(
      () => createCalendarAttendance(db, { ...base, clockIn: "2026-12-08T16:00", clockOut: "2026-12-08T18:00" }),
      /겹칩니다/,
    );
    assert.throws(
      () => createCalendarAttendance(db, { ...base, status: "absent", clockIn: "", clockOut: null }),
      /출퇴근 기록이 있는 날짜/,
    );
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM attendance_records").get().count, 1);
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM attendance_day_statuses").get().count, 0);
  } finally {
    db.close();
  }
});

test("registration supports overnight work and prevents a second open shift", () => {
  const db = createTestDatabase();
  try {
    createCalendarAttendance(db, {
      ...base,
      clockIn: "2026-12-08T22:00",
      clockOut: "2026-12-09T02:00",
    });
    createCalendarAttendance(db, {
      ...base,
      workDate: "2026-12-09",
      clockIn: "2026-12-09T03:00",
      clockOut: null,
    });
    assert.throws(
      () => createCalendarAttendance(db, {
        ...base,
        workDate: "2026-12-10",
        clockIn: "2026-12-10T09:00",
        clockOut: null,
      }),
      /겹칩니다|진행 중/,
    );
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM attendance_records").get().count, 2);
  } finally {
    db.close();
  }
});

test("overnight registration cannot overlap another day's recorded absence", () => {
  const db = createTestDatabase();
  try {
    createCalendarAttendance(db, {
      ...base,
      workDate: "2026-12-09",
      status: "absent",
      clockIn: "",
      clockOut: null,
    });
    assert.throws(
      () => createCalendarAttendance(db, {
        ...base,
        clockIn: "2026-12-08T22:00",
        clockOut: "2026-12-09T02:00",
      }),
      /결근 날짜와 겹칩니다/,
    );
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM attendance_records").get().count, 0);
    assert.equal(db.prepare("SELECT status FROM attendance_day_statuses").get().status, "absent");
  } finally {
    db.close();
  }
});
