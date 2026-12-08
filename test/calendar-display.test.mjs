import assert from "node:assert/strict";
import test from "node:test";
import { mergeAttendanceStatuses } from "../lib/calendar-display.ts";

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
