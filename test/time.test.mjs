import assert from "node:assert/strict";
import test from "node:test";
import {
  addDays,
  addMonths,
  getCalendarGridRange,
  getKstDate,
  getMonthRange,
  getWeekDates,
  getWeekStart,
  isSupportedMonth,
} from "../lib/time.ts";

test("KST date formatting uses Seoul time rather than the host timezone", () => {
  assert.equal(getKstDate(new Date("2026-12-31T15:30:00.000Z")), "2027-01-01");
});

test("month input rejects extended years and preserves leading zeroes", () => {
  assert.equal(isSupportedMonth("10000-12"), false);
  assert.equal(isSupportedMonth("0000-01"), false);
  assert.equal(isSupportedMonth("2026-13"), false);
  assert.equal(isSupportedMonth("2026-12"), true);
  assert.throws(() => getMonthRange("10000-12"), /월 형식/);
  assert.equal(getMonthRange("0099-11").nextMonth, "0099-12-01");
  assert.equal(getMonthRange("0099-12").nextMonth, "0100-01-01");
  const range = getMonthRange("0099-02");
  assert.equal(addDays(range.nextMonth, -1), "0099-02-28");
  assert.doesNotThrow(() => getWeekStart(addDays(range.nextMonth, -1)));
  for (const month of ["0001-01", "0099-12", "2026-12", "9998-12"]) {
    const { firstDay, nextMonth } = getMonthRange(month);
    assert.doesNotThrow(() => {
      getWeekStart(firstDay);
      addDays(getWeekStart(addDays(nextMonth, -1)), 6);
    });
  }
});

test("month navigation crosses years and respects supported limits", () => {
  assert.equal(addMonths("2026-12", 1), "2027-01");
  assert.equal(addMonths("2026-01", -1), "2025-12");
  assert.equal(addMonths("0099-12", 1), "0100-01");
  assert.throws(() => addMonths("0001-01", -1), /월 형식/);
  assert.throws(() => addMonths("9998-12", 1), /월 형식/);
});

test("weekly dates always start on Monday and cross month boundaries correctly", () => {
  assert.equal(getWeekStart("2026-12-06"), "2026-11-30");
  assert.deepEqual(getWeekDates("2026-11-30"), [
    "2026-11-30",
    "2026-12-01",
    "2026-12-02",
    "2026-12-03",
    "2026-12-04",
    "2026-12-05",
    "2026-12-06",
  ]);
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});

test("calendar grid starts on Sunday and ends after Saturday across month boundaries", () => {
  assert.deepEqual(getCalendarGridRange("2026-03"), {
    start: "2026-03-01",
    endExclusive: "2026-04-05",
  });
  assert.deepEqual(getCalendarGridRange("2026-05"), {
    start: "2026-04-26",
    endExclusive: "2026-06-07",
  });
  assert.deepEqual(getCalendarGridRange("2026-08"), {
    start: "2026-07-26",
    endExclusive: "2026-09-06",
  });
  assert.equal(getWeekStart("2026-03-01"), "2026-02-23");
});
