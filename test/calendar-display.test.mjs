import assert from "node:assert/strict";
import test from "node:test";
import { getCalendarAttendanceTimes, mergeAttendanceStatuses, validateCalendarTimeInputs } from "../lib/calendar-display.ts";

test("calendar time inputs reject incomplete or invalid times without treating them as empty", () => {
  assert.deepEqual(validateCalendarTimeInputs("오전 09:00", ""), { clockIn: "09:00", clockOut: "" });
  assert.deepEqual(validateCalendarTimeInputs("오전 12:00", "오후 12:30"), { clockIn: "00:00", clockOut: "12:30" });
  assert.deepEqual(validateCalendarTimeInputs("오후 01:00", "오후 11:59"), { clockIn: "13:00", clockOut: "23:59" });
  for (const clockIn of ["", "오전 09:mm", "오전 00:00", "오전 09:60"]) {
    assert.throws(() => validateCalendarTimeInputs(clockIn, ""), /출근 시각/);
  }
  for (const clockOut of ["오후 08:mm", "오전 hh:30", "오후 13:00", "오후 08:60"]) {
    assert.throws(() => validateCalendarTimeInputs("오전 09:00", clockOut), /퇴근 시각/);
  }
});

test("calendar time inputs use the selected date and preserve optional overnight checkout", () => {
  assert.deepEqual(getCalendarAttendanceTimes("2026-12-31", "09:00", "18:00", false), {
    clockIn: "2026-12-31T09:00",
    clockOut: "2026-12-31T18:00",
  });
  assert.deepEqual(getCalendarAttendanceTimes("2026-12-31", "22:00", "02:00", true), {
    clockIn: "2026-12-31T22:00",
    clockOut: "2027-01-01T02:00",
  });
  assert.deepEqual(getCalendarAttendanceTimes("2026-12-31", "09:00", "", true), {
    clockIn: "2026-12-31T09:00",
    clockOut: null,
  });
  assert.deepEqual(getCalendarAttendanceTimes("2026-12-31", "", "", false), {
    clockIn: "",
    clockOut: null,
  });
});

test("late and early-leave statuses appear once beside the matching employee's shift", () => {
  const first = { id: "shift-1", employee_id: "one" };
  const second = { id: "shift-2", employee_id: "one" };
  const other = { id: "shift-3", employee_id: "two" };
  const late = { id: "status-1", employee_id: "one", status: "late_early" };
  const early = { id: "status-2", employee_id: "two", status: "early_leave" };

  const result = mergeAttendanceStatuses([first, second, other], [late, early]);
  assert.deepEqual(result.entries, [
    { record: first, status: late },
    { record: second, status: undefined },
    { record: other, status: early },
  ]);
  assert.deepEqual(result.standaloneStatuses, []);
});

test("absences and statuses without a shift remain separately editable", () => {
  const shift = { id: "shift-1", employee_id: "one" };
  const absent = { id: "status-1", employee_id: "one", status: "absent" };
  const late = { id: "status-2", employee_id: "two", status: "late" };
  const result = mergeAttendanceStatuses([shift], [absent, late]);

  assert.deepEqual(result.entries, [{ record: shift, status: undefined }]);
  assert.deepEqual(result.standaloneStatuses, [absent, late]);
});
