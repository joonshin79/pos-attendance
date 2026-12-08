import assert from "node:assert/strict";
import test from "node:test";
import { getWorkedMinutesByKstDay } from "../lib/attendance-hours.ts";

test("daily break is deducted once across multiple shifts", () => {
  const result = getWorkedMinutesByKstDay(
    [
      {
        clock_in: "2026-12-08T09:00:00+09:00",
        clock_out: "2026-12-08T12:00:00+09:00",
      },
      {
        clock_in: "2026-12-08T13:00:00+09:00",
        clock_out: "2026-12-08T17:00:00+09:00",
      },
    ],
    60,
    { now: new Date("2026-12-08T18:00:00+09:00") },
  );

  assert.equal(result.get("2026-12-08"), 360);
});

test("overnight work is split by Korean local date", () => {
  const result = getWorkedMinutesByKstDay(
    [
      {
        clock_in: "2026-12-07T22:00:00+09:00",
        clock_out: "2026-12-08T02:00:00+09:00",
      },
    ],
    30,
    { now: new Date("2026-12-08T10:00:00+09:00") },
  );

  assert.equal(result.get("2026-12-07"), 90);
  assert.equal(result.get("2026-12-08"), 90);
});

test("open shifts are excluded when requested", () => {
  const result = getWorkedMinutesByKstDay(
    [{ clock_in: "2026-12-08T09:00:00+09:00", clock_out: null }],
    0,
    {
      now: new Date("2026-12-08T12:00:00+09:00"),
      includeInProgress: false,
    },
  );

  assert.equal(result.size, 0);
});
