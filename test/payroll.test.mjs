import assert from "node:assert/strict";
import test from "node:test";
import { calculatePayroll } from "../lib/payroll.ts";

const employee = {
  id: "staff-1",
  name: "민지",
  employment_type: "hourly",
  monthly_salary: null,
  wage_mode: "fixed",
  hourly_wage: 12000,
  weeklyScheduledHours: 20,
  daily_break_minutes: 60,
};

const wages = [
  { effective_from: "2026-01-01", amount: 10320 },
  { effective_from: "2027-01-01", amount: 10800 },
];

test("payroll deducts the daily break once and only includes completed attendance time", () => {
  const result = calculatePayroll({
    employee,
    month: "2026-12",
    now: new Date("2026-12-09T12:00:00+09:00"),
    includeInProgress: false,
    minimumWages: wages,
    records: [
      {
        clock_in: "2026-12-08T09:00:00+09:00",
        clock_out: "2026-12-08T17:00:00+09:00",
      },
      {
        clock_in: "2026-12-09T09:00:00+09:00",
        clock_out: null,
      },
    ],
  });

  assert.equal(result.workedMinutes, 420);
  assert.equal(result.basePay, 84000);
  assert.equal(result.totalPay, 84000);
});

test("weekly holiday pay uses actual hours, requires 15 hours, and is capped at 8 hours", () => {
  const employeeWithNoBreak = { ...employee, weeklyScheduledHours: 40, daily_break_minutes: 0 };
  const makeRecords = (hoursPerDay, days) =>
    Array.from({ length: days }, (_, index) => {
      const date = `2026-12-${String(index + 1).padStart(2, "0")}`;
      return {
        clock_in: `${date}T09:00:00+09:00`,
        clock_out: `${date}T${String(9 + hoursPerDay).padStart(2, "0")}:00:00+09:00`,
      };
    });
  const calculateFor = (records) =>
    calculatePayroll({
      employee: employeeWithNoBreak,
      month: "2026-12",
      now: new Date("2026-12-09T23:00:00+09:00"),
      includeInProgress: false,
      minimumWages: wages,
      records,
    });

  const exactlyFifteenHours = calculateFor(makeRecords(5, 3));
  assert.equal(exactlyFifteenHours.confirmedHolidayWeeks, 1);
  assert.equal(exactlyFifteenHours.holidayPay, 36000);

  const belowThreshold = calculateFor(makeRecords(4, 3));
  assert.equal(belowThreshold.holidayPay, 0);

  const cappedAtEightHours = calculateFor(makeRecords(8, 5));
  assert.equal(cappedAtEightHours.holidayPay, 96000);
});

test("current-week holiday pay is marked estimated and unfinished shifts are optional", () => {
  const records = [
    {
      clock_in: "2026-12-07T09:00:00+09:00",
      clock_out: "2026-12-07T18:00:00+09:00",
    },
    {
      clock_in: "2026-12-08T09:00:00+09:00",
      clock_out: "2026-12-08T15:00:00+09:00",
    },
    {
      clock_in: "2026-12-09T09:00:00+09:00",
      clock_out: null,
    },
  ];
  const included = calculatePayroll({
    employee: { ...employee, weeklyScheduledHours: 20, daily_break_minutes: 0 },
    month: "2026-12",
    now: new Date("2026-12-09T12:00:00+09:00"),
    includeInProgress: true,
    minimumWages: wages,
    records,
  });
  assert.equal(included.estimatedHolidayWeeks, 1);
  assert.equal(included.holidayPay, 43200);

  const excluded = calculatePayroll({
    employee: { ...employee, weeklyScheduledHours: 20, daily_break_minutes: 0 },
    month: "2026-12",
    now: new Date("2026-12-09T12:00:00+09:00"),
    includeInProgress: false,
    minimumWages: wages,
    records,
  });
  assert.equal(excluded.workedMinutes, 900);
  assert.equal(excluded.holidayPay, 36000);
});

test("regular employees receive the monthly salary without separate holiday pay", () => {
  const result = calculatePayroll({
    employee: {
      ...employee,
      employment_type: "regular",
      monthly_salary: 3200000,
      weeklyScheduledHours: 40,
    },
    month: "2026-12",
    now: new Date("2026-12-09T12:00:00+09:00"),
    includeInProgress: true,
    minimumWages: wages,
    records: [
      {
        clock_in: "2026-12-07T09:00:00+09:00",
        clock_out: "2026-12-07T18:00:00+09:00",
      },
    ],
  });

  assert.equal(result.employmentType, "regular");
  assert.equal(result.basePay, 3200000);
  assert.equal(result.holidayPay, 0);
  assert.equal(result.totalPay, 3200000);
  assert.equal(result.confirmedHolidayWeeks, 0);
});

test("minimum wage rates use the effective date even when wage rows are unordered", () => {
  const result = calculatePayroll({
    employee: {
      ...employee,
      wage_mode: "minimum",
      hourly_wage: null,
      daily_break_minutes: 0,
    },
    month: "2026-12",
    now: new Date("2026-12-10T12:00:00+09:00"),
    includeInProgress: true,
    minimumWages: [
      { effective_from: "2026-12-09", amount: 12000 },
      { effective_from: "2026-01-01", amount: 10000 },
    ],
    records: [
      {
        clock_in: "2026-12-08T09:00:00+09:00",
        clock_out: "2026-12-08T10:00:00+09:00",
      },
      {
        clock_in: "2026-12-09T09:00:00+09:00",
        clock_out: "2026-12-09T10:00:00+09:00",
      },
    ],
  });

  assert.equal(result.basePay, 22000);
});

test("following month's attendance does not add pay to a closed month", () => {
  const result = calculatePayroll({
    employee,
    month: "2026-12",
    now: new Date("2027-01-15T12:00:00+09:00"),
    includeInProgress: true,
    minimumWages: wages,
    records: [
      {
        clock_in: "2027-01-01T09:00:00+09:00",
        clock_out: "2027-01-01T14:00:00+09:00",
      },
    ],
  });

  assert.equal(result.workedMinutes, 0);
  assert.equal(result.holidayPay, 0);
});

test("a full following-month week is not included in the selected month's holiday pay", () => {
  const records = Array.from({ length: 5 }, (_, index) => {
    const day = String(index + 4).padStart(2, "0");
    return {
      clock_in: `2027-01-${day}T09:00:00+09:00`,
      clock_out: `2027-01-${day}T17:00:00+09:00`,
    };
  });
  const result = calculatePayroll({
    employee: { ...employee, daily_break_minutes: 0 },
    month: "2026-12",
    now: new Date("2027-01-20T12:00:00+09:00"),
    includeInProgress: false,
    minimumWages: wages,
    records,
  });

  assert.equal(result.holidayPay, 0);
  assert.equal(result.holidayPayEstimate.weeks.at(-1)?.weekStart, "2026-12-28");
});

test("weekly holiday pay requires both scheduled and actual 15-hour thresholds", () => {
  const result = calculatePayroll({
    employee: { ...employee, weeklyScheduledHours: 14, daily_break_minutes: 0 },
    month: "2026-12",
    now: new Date("2026-12-10T12:00:00+09:00"),
    includeInProgress: false,
    minimumWages: wages,
    records: [
      {
        clock_in: "2026-12-07T09:00:00+09:00",
        clock_out: "2026-12-07T14:00:00+09:00",
      },
      {
        clock_in: "2026-12-08T09:00:00+09:00",
        clock_out: "2026-12-08T14:00:00+09:00",
      },
      {
        clock_in: "2026-12-09T09:00:00+09:00",
        clock_out: "2026-12-09T14:00:00+09:00",
      },
    ],
  });

  assert.equal(result.holidayPay, 0);
  assert.equal(result.holidayPayEstimate.label, "참고용 추정치");
  assert.equal(result.holidayPayEstimate.weeks[1].workedMinutes, 900);
  assert.equal(
    result.holidayPayEstimate.weeks[1].eligibility,
    "scheduled_hours_below_15",
  );
  assert.equal(result.holidayPayEstimate.weeks[1].recognizedHolidayMinutes, 0);
});

test("an absence removes that week's holiday pay while lateness and early leave remain distinct", () => {
  const records = [
    {
      clock_in: "2026-12-07T09:00:00+09:00",
      clock_out: "2026-12-07T14:00:00+09:00",
    },
    {
      clock_in: "2026-12-08T09:00:00+09:00",
      clock_out: "2026-12-08T14:00:00+09:00",
    },
    {
      clock_in: "2026-12-09T09:00:00+09:00",
      clock_out: "2026-12-09T14:00:00+09:00",
    },
  ];
  const baseInput = {
    employee: { ...employee, weeklyScheduledHours: 20, daily_break_minutes: 0 },
    month: "2026-12",
    now: new Date("2026-12-10T12:00:00+09:00"),
    includeInProgress: false,
    minimumWages: wages,
    records,
  };
  const absent = calculatePayroll({
    ...baseInput,
    attendanceStatuses: [
      { work_date: "2026-12-10", status: "absent" },
      { work_date: "2026-12-08", status: "late" },
    ],
  });
  const week = absent.holidayPayEstimate.weeks.find(
    (item) => item.weekStart === "2026-12-07",
  );
  assert.ok(week);
  assert.equal(week.eligibility, "absent");
  assert.equal(week.holidayPay, 0);
  assert.deepEqual(
    week.attendanceStatuses.map((status) => status.status),
    ["absent", "late"],
  );

  const lateAndEarly = calculatePayroll({
    ...baseInput,
    attendanceStatuses: [
      { work_date: "2026-12-08", status: "late_early" },
    ],
  });
  const eligibleWeek = lateAndEarly.holidayPayEstimate.weeks.find(
    (item) => item.weekStart === "2026-12-07",
  );
  assert.ok(eligibleWeek);
  assert.equal(eligibleWeek.eligibility, "eligible");
  assert.equal(eligibleWeek.recognizedHolidayMinutes, 180);
  assert.deepEqual(eligibleWeek.attendanceStatuses, [
    { workDate: "2026-12-08", status: "late_early" },
  ]);
});

test("salary advances are deducted from the estimated pay total", () => {
  const result = calculatePayroll({
    employee: { ...employee, daily_break_minutes: 0 },
    month: "2026-12",
    now: new Date("2026-12-09T12:00:00+09:00"),
    includeInProgress: false,
    minimumWages: wages,
    advanceDeduction: 15000,
    records: [
      {
        clock_in: "2026-12-08T09:00:00+09:00",
        clock_out: "2026-12-08T17:00:00+09:00",
      },
    ],
  });

  assert.equal(result.basePay, 96000);
  assert.equal(result.advanceDeduction, 15000);
  assert.equal(result.totalPay, 81000);
});
