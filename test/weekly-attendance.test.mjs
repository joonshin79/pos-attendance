import assert from "node:assert/strict";
import test from "node:test";
import { getWeeklyAttendanceSummary } from "../lib/weekly-attendance.ts";

test("weekly summary includes status-only days and merges a status with multiple shifts", () => {
  const employees = [
    { id: "one", name: "One", daily_break_minutes: 0, active: 1 },
    { id: "two", name: "Two", daily_break_minutes: 0, active: 0 },
    { id: "three", name: "Three", daily_break_minutes: 0, active: 1 },
  ];
  const records = [
    { id: "a", employee_id: "one", employee_name: "One", clock_in: "2026-12-07T09:00:00+09:00", clock_out: "2026-12-07T12:00:00+09:00" },
    { id: "b", employee_id: "one", employee_name: "One", clock_in: "2026-12-07T13:00:00+09:00", clock_out: "2026-12-07T15:00:00+09:00" },
    { id: "c", employee_id: "three", employee_name: "Three", clock_in: "2026-12-07T23:00:00+09:00", clock_out: "2026-12-08T02:00:00+09:00" },
  ];
  const attendanceStatuses = [
    { employee_id: "one", work_date: "2026-12-07", status: "late_early" },
    { employee_id: "two", work_date: "2026-12-07", status: "absent" },
    { employee_id: "three", work_date: "2026-12-08", status: "early_leave" },
    { employee_id: "one", work_date: "2026-12-09", status: "late" },
  ];
  const summary = getWeeklyAttendanceSummary({
    weekStart: "2026-12-07",
    employees,
    records,
    attendanceStatuses,
    now: new Date("2026-12-14T00:00:00+09:00"),
  });

  assert.deepEqual(summary.employeeTotals.map((employee) => employee.totalWorkedMinutes), [300, 0, 180]);
  const monday = summary.days[0];
  assert.equal(monday.totalWorkedMinutes, 360);
  assert.equal(monday.entries.find((entry) => entry.employeeId === "one").status, "late_early");
  assert.equal(monday.entries.find((entry) => entry.employeeId === "one").shifts.length, 2);
  assert.equal(monday.entries.find((entry) => entry.employeeId === "two").status, "absent");
  assert.equal(monday.entries.find((entry) => entry.employeeId === "two").workedMinutes, 0);
  assert.equal(summary.days[1].entries[0].status, "early_leave");
  assert.equal(summary.days[1].entries[0].workedMinutes, 120);
  assert.equal(summary.days[2].entries[0].status, "late");
  assert.equal(summary.days[3].entries.length, 0);
});

test("an overnight open shift remains in progress on the following day", () => {
  const summary = getWeeklyAttendanceSummary({
    weekStart: "2026-12-07",
    employees: [{ id: "one", name: "One", daily_break_minutes: 0, active: 1 }],
    records: [{ id: "a", employee_id: "one", employee_name: "One", clock_in: "2026-12-07T23:00:00+09:00", clock_out: null }],
    attendanceStatuses: [],
    now: new Date("2026-12-08T02:00:00+09:00"),
  });
  assert.equal(summary.days[0].entries[0].inProgress, true);
  assert.equal(summary.days[1].entries[0].inProgress, true);
  assert.equal(summary.days[1].entries[0].workedMinutes, 120);
});
