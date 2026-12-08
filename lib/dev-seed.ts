import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import {
  addDays,
  getKstDate,
  getKstDateTime,
} from "./time.ts";

const DEMO_SEED_KEY = "development_demo_data_seeded";

type DemoEmployee = {
  name: string;
  wageMode: "fixed" | "minimum";
  hourlyWage: number | null;
  weeklyHours: number;
  dailyBreakMinutes: number;
  weekdays: number[];
  clockIn: string;
  clockOut: string;
};

const DEMO_EMPLOYEES: DemoEmployee[] = [
  {
    name: "테스트 직원 1",
    wageMode: "fixed",
    hourlyWage: 15000,
    weeklyHours: 40,
    dailyBreakMinutes: 60,
    weekdays: [1, 2, 3, 4, 5],
    clockIn: "09:00",
    clockOut: "18:00",
  },
  {
    name: "테스트 직원 2",
    wageMode: "minimum",
    hourlyWage: null,
    weeklyHours: 18,
    dailyBreakMinutes: 0,
    weekdays: [2, 4, 6],
    clockIn: "12:00",
    clockOut: "18:00",
  },
  {
    name: "테스트 직원 3",
    wageMode: "fixed",
    hourlyWage: 13000,
    weeklyHours: 15,
    dailyBreakMinutes: 0,
    weekdays: [1, 3, 5],
    clockIn: "14:00",
    clockOut: "19:00",
  },
];

function getWeekday(date: string) {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

export function seedDevelopmentDatabase(database: DatabaseSync) {
  if (
    database
      .prepare("SELECT value FROM settings WHERE key = ?")
      .get(DEMO_SEED_KEY)
  ) {
    return;
  }

  database.exec("BEGIN IMMEDIATE");
  try {
    if (
      database
        .prepare("SELECT value FROM settings WHERE key = ?")
        .get(DEMO_SEED_KEY)
    ) {
      database.exec("COMMIT");
      return;
    }

    const employeeCount = database
      .prepare("SELECT COUNT(*) AS count FROM employees")
      .get() as { count: number };
    if (employeeCount.count > 0) {
      database.exec("COMMIT");
      return;
    }

    const now = getKstDateTime();
    const employeeInsert = database.prepare(
      `INSERT INTO employees (
         id, name, wage_mode, hourly_wage, weekly_hours,
         daily_break_minutes, active, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    );
    const employees = DEMO_EMPLOYEES.map((employee) => {
      const id = randomUUID();
      employeeInsert.run(
        id,
        employee.name,
        employee.wageMode,
        employee.hourlyWage,
        employee.weeklyHours,
        employee.dailyBreakMinutes,
        now,
        now,
      );
      return { id, ...employee };
    });

    const today = getKstDate();
    const firstDate = addDays(today, -30);
    const lastAttendanceDate = addDays(today, -1);
    const attendanceInsert = database.prepare(
      `INSERT INTO attendance_records (
         id, employee_id, clock_in, clock_out,
         created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?)`,
    );

    for (let date = firstDate; date <= lastAttendanceDate; date = addDays(date, 1)) {
      const weekday = getWeekday(date);
      for (const employee of employees) {
        if (!employee.weekdays.includes(weekday)) {
          continue;
        }

        const clockIn = `${date}T${employee.clockIn}:00+09:00`;
        const clockOut = `${date}T${employee.clockOut}:00+09:00`;
        attendanceInsert.run(
          randomUUID(),
          employee.id,
          clockIn,
          clockOut,
          now,
          now,
        );
      }
    }

    database
      .prepare("INSERT INTO settings (key, value) VALUES (?, ?)")
      .run(DEMO_SEED_KEY, now);
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}
