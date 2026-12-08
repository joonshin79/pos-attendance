import assert from "node:assert/strict";
import test from "node:test";
import { parseAttendanceTimes } from "../lib/attendance-validation.ts";

test("attendance edits parse local datetime inputs as KST", () => {
  assert.deepEqual(
    parseAttendanceTimes("2026-12-08T09:30", "2026-12-08T18:15"),
    {
      clockIn: "2026-12-08T09:30:00+09:00",
      clockOut: "2026-12-08T18:15:00+09:00",
    },
  );
});

test("attendance edits allow an open shift and reject invalid or reversed times", () => {
  assert.equal(
    parseAttendanceTimes("2026-12-08T09:30", "").clockOut,
    null,
  );
  assert.throws(
    () => parseAttendanceTimes("2026-02-31T09:30", "2026-02-31T18:15"),
    /날짜와 시각/,
  );
  assert.throws(
    () => parseAttendanceTimes("2026-12-08T18:15", "2026-12-08T09:30"),
    /퇴근 시각은 출근 시각보다 늦어야/,
  );
});
