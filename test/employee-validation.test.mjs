import assert from "node:assert/strict";
import test from "node:test";
import { parseEmployee } from "../lib/employee-validation.ts";

test("employee data can be registered without a PIN", () => {
  assert.deepEqual(
    parseEmployee({
      name: "민지",
      employmentType: "hourly",
      monthlySalary: null,
      wageMode: "minimum",
      hourlyWage: null,
      weeklyHours: 20,
      dailyBreakMinutes: 60,
    }),
    {
      name: "민지",
      employmentType: "hourly",
      monthlySalary: null,
      wageMode: "minimum",
      hourlyWage: null,
      weeklyHours: 20,
      dailyBreakMinutes: 60,
    },
  );
});

test("regular employees require a positive integer monthly salary", () => {
  assert.deepEqual(
    parseEmployee({
      name: "정규 직원",
      employmentType: "regular",
      monthlySalary: 3200000,
      weeklyHours: 40,
      dailyBreakMinutes: 60,
    }),
    {
      name: "정규 직원",
      employmentType: "regular",
      monthlySalary: 3200000,
      wageMode: "fixed",
      hourlyWage: null,
      weeklyHours: 40,
      dailyBreakMinutes: 60,
    },
  );
  assert.throws(
    () =>
      parseEmployee({
        name: "정규 직원",
        employmentType: "regular",
        monthlySalary: 0,
        weeklyHours: 40,
        dailyBreakMinutes: 60,
      }),
    /월급은 1원 이상 정수/,
  );
});
