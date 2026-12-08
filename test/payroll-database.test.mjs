import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, unlinkSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";

const filename = `payroll-cases-${randomUUID()}.db`;
const databasePath = path.join(process.cwd(), "data", filename);
const previousDatabaseFilename = process.env.DATABASE_FILENAME;
mkdirSync(path.dirname(databasePath), { recursive: true });

globalThis.attendanceDatabase = new DatabaseSync(databasePath);
process.env.DATABASE_FILENAME = filename;
const { db } = await import("../lib/db.ts");
const { calculatePayroll } = await import("../lib/payroll.ts");

after(() => {
  db.close();
  delete globalThis.attendanceDatabase;
  if (previousDatabaseFilename === undefined) {
    delete process.env.DATABASE_FILENAME;
  } else {
    process.env.DATABASE_FILENAME = previousDatabaseFilename;
  }
  for (const suffix of ["", "-wal", "-shm"]) {
    const file = `${databasePath}${suffix}`;
    if (existsSync(file)) unlinkSync(file);
  }
});

function addEmployee(id, weeklyHours, dailyBreakMinutes = 0) {
  db.prepare(
    `INSERT INTO employees (
       id, name, employment_type, monthly_salary, wage_mode, hourly_wage,
       weekly_hours, daily_break_minutes, active, created_at, updated_at
     ) VALUES (?, ?, 'hourly', NULL, 'fixed', 12000, ?, ?, 1, ?, ?)`,
  ).run(id, id, weeklyHours, dailyBreakMinutes, "2026-01-01", "2026-01-01");
}

function addShift(id, employeeId, date, start, end) {
  db.prepare(
    `INSERT INTO attendance_records (
       id, employee_id, clock_in, clock_out, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    employeeId,
    `${date}T${start}:00+09:00`,
    end ? `${date}T${end}:00+09:00` : null,
    `${date}T${start}:00+09:00`,
    `${date}T${start}:00+09:00`,
  );
}

function addStatus(employeeId, date, status) {
  db.prepare(
    `INSERT INTO attendance_day_statuses (
       id, employee_id, work_date, status, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(
    randomUUID(),
    employeeId,
    date,
    status,
    `${date}T00:00:00+09:00`,
    `${date}T00:00:00+09:00`,
  );
}

test("temporary test database covers holiday pay, attendance statuses, progress, and advances", () => {
  addEmployee("eligible", 20, 60);
  addEmployee("absent", 30);
  addEmployee("scheduled-low", 14);
  addEmployee("worked-low", 20);
  addEmployee("capped", 40);
  addEmployee("progress", 20);

  for (const day of ["2026-12-07", "2026-12-08", "2026-12-09"]) {
    addShift(`eligible-${day}`, "eligible", day, "09:00", "15:00");
    addShift(`absent-${day}`, "absent", day, "09:00", "14:00");
    addShift(`scheduled-low-${day}`, "scheduled-low", day, "09:00", "14:00");
  }
  addStatus("eligible", "2026-12-08", "late");
  addStatus("eligible", "2026-12-09", "early_leave");
  addStatus("absent", "2026-12-10", "absent");
  addShift("worked-low-1", "worked-low", "2026-12-07", "09:00", "16:30");
  addShift("worked-low-2", "worked-low", "2026-12-08", "09:00", "16:29");

  for (const [index, day] of ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"].entries()) {
    addShift(`capped-${index}`, "capped", day, "09:00", "17:00");
  }
  addShift("progress-1", "progress", "2026-12-07", "09:00", "15:00");
  addShift("progress-2", "progress", "2026-12-08", "09:00", "15:00");
  addShift("progress-open", "progress", "2026-12-10", "09:00", null);

  const addAdvance = db.prepare(
    `INSERT INTO salary_advances (
       id, employee_id, advance_date, amount, note, created_at
     ) VALUES (?, ?, ?, ?, '', ?)`,
  );
  addAdvance.run("advance-dec-1", "eligible", "2026-12-08", 12000, "2026-12-08T10:00:00+09:00");
  addAdvance.run("advance-dec-2", "eligible", "2026-12-10", 13000, "2026-12-10T10:00:00+09:00");
  addAdvance.run("advance-jan", "eligible", "2027-01-02", 50000, "2027-01-02T10:00:00+09:00");

  const employees = db
    .prepare("SELECT * FROM employees ORDER BY id")
    .all();
  const records = db
    .prepare(
      `SELECT employee_id, clock_in, clock_out
       FROM attendance_records
       ORDER BY clock_in`,
    )
    .all();
  const statuses = db
    .prepare(
      `SELECT employee_id, work_date, status
       FROM attendance_day_statuses
       ORDER BY work_date`,
    )
    .all();
  const monthAdvances = db
    .prepare(
      `SELECT employee_id, amount FROM salary_advances
       WHERE advance_date >= ? AND advance_date < ?`,
    )
    .all("2026-12-01", "2027-01-01");
  assert.equal(monthAdvances.length, 2);
  assert.equal(
    monthAdvances.reduce((total, advance) => total + advance.amount, 0),
    25000,
  );

  const recordsByEmployee = new Map();
  for (const record of records) {
    const employeeRecords = recordsByEmployee.get(record.employee_id) ?? [];
    employeeRecords.push(record);
    recordsByEmployee.set(record.employee_id, employeeRecords);
  }
  const statusesByEmployee = new Map();
  for (const status of statuses) {
    const employeeStatuses = statusesByEmployee.get(status.employee_id) ?? [];
    employeeStatuses.push(status);
    statusesByEmployee.set(status.employee_id, employeeStatuses);
  }
  const advancesByEmployee = new Map();
  for (const advance of monthAdvances) {
    advancesByEmployee.set(
      advance.employee_id,
      (advancesByEmployee.get(advance.employee_id) ?? 0) + advance.amount,
    );
  }
  const wages = [{ effective_from: "2026-01-01", amount: 10320 }];
  const now = new Date("2026-12-10T12:00:00+09:00");
  const calculateFor = (id, includeInProgress = false) => {
    const employee = employees.find((item) => item.id === id);
    return calculatePayroll({
      employee: { ...employee, weeklyScheduledHours: employee.weekly_hours },
      records: recordsByEmployee.get(id) ?? [],
      attendanceStatuses: statusesByEmployee.get(id) ?? [],
      minimumWages: wages,
      month: "2026-12",
      now,
      includeInProgress,
      advanceDeduction: advancesByEmployee.get(id) ?? 0,
    });
  };

  const eligible = calculateFor("eligible");
  assert.equal(eligible.workedMinutes, 900);
  assert.equal(eligible.holidayPay, 36000);
  assert.equal(eligible.advanceDeduction, 25000);
  assert.equal(eligible.totalPay, 191000);
  assert.deepEqual(
    eligible.holidayPayEstimate.weeks.find((week) => week.weekStart === "2026-12-07")
      .attendanceStatuses.map((status) => status.status),
    ["late", "early_leave"],
  );

  const absent = calculateFor("absent");
  const absentWeek = absent.holidayPayEstimate.weeks.find(
    (week) => week.weekStart === "2026-12-07",
  );
  assert.equal(absentWeek.eligibility, "absent");
  assert.equal(absentWeek.holidayPay, 0);

  const scheduledBelowThreshold = calculateFor("scheduled-low");
  const scheduledWeek = scheduledBelowThreshold.holidayPayEstimate.weeks.find(
    (week) => week.weekStart === "2026-12-07",
  );
  assert.equal(scheduledWeek.workedMinutes, 900);
  assert.equal(scheduledWeek.eligibility, "scheduled_hours_below_15");
  assert.equal(scheduledWeek.holidayPay, 0);

  const actualBelowThreshold = calculateFor("worked-low");
  const actualWeek = actualBelowThreshold.holidayPayEstimate.weeks.find(
    (week) => week.weekStart === "2026-12-07",
  );
  assert.equal(actualWeek.workedMinutes, 899);
  assert.equal(actualWeek.eligibility, "worked_hours_below_15");

  const capped = calculateFor("capped");
  const cappedWeek = capped.holidayPayEstimate.weeks.find(
    (week) => week.weekStart === "2026-11-30",
  );
  assert.equal(cappedWeek.recognizedHolidayMinutes, 480);
  assert.equal(cappedWeek.holidayPay, 96000);

  assert.equal(calculateFor("progress", false).holidayPay, 0);
  const includedProgress = calculateFor("progress", true);
  assert.equal(includedProgress.holidayPay, 36000);
  assert.equal(includedProgress.estimatedHolidayWeeks, 1);
});
