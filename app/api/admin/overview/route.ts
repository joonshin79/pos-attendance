import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/auth";
import { calculatePayroll } from "@/lib/payroll";
import { db } from "@/lib/db";
import { getOverviewYears } from "@/lib/overview-years";
import {
  addDays,
  getCalendarGridRange,
  getKstDate,
  getMonthRange,
  getWeekStart,
  kstMidnightString,
} from "@/lib/time";

export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!(await hasAdminSession())) {
    return NextResponse.json({ error: "관리자 로그인이 필요합니다." }, { status: 401 });
  }
  const query = new URL(request.url).searchParams;
  const today = getKstDate();
  const month = query.get("month") ?? today.slice(0, 7);
  const includeInProgress = query.get("includeInProgress") === "true";
  try {
    const range = getMonthRange(month);
    const monthStartWeek = getWeekStart(range.firstDay);
    const monthEndWeek = getWeekStart(addDays(range.nextMonth, -1));
    const grid = getCalendarGridRange(month);
    const recordsStart = grid.start < monthStartWeek ? grid.start : monthStartWeek;
    const payrollEnd = addDays(monthEndWeek, 7);
    const recordsEnd = grid.endExclusive > payrollEnd ? grid.endExclusive : payrollEnd;
    const records = db
      .prepare(
        `SELECT records.id, records.employee_id,
                employees.name AS employee_name,
                records.clock_in, records.clock_out
         FROM attendance_records records
         JOIN employees ON employees.id = records.employee_id
         WHERE records.clock_in < ?
           AND (records.clock_out IS NULL OR records.clock_out > ?)
         ORDER BY records.clock_in`,
      )
      .all(
        kstMidnightString(recordsEnd),
        kstMidnightString(recordsStart),
      ) as Array<{
      id: string;
      employee_id: string;
      employee_name: string;
      clock_in: string;
      clock_out: string | null;
    }>;
    const attendanceStatuses = db
      .prepare(
        `SELECT statuses.id, statuses.employee_id,
                employees.name AS employee_name,
                statuses.work_date, statuses.status
         FROM attendance_day_statuses statuses
         JOIN employees ON employees.id = statuses.employee_id
         WHERE statuses.work_date >= ?
           AND statuses.work_date < ?
         ORDER BY statuses.work_date, employees.name COLLATE NOCASE`,
      )
      .all(recordsStart, recordsEnd) as Array<{
      id: string;
      employee_id: string;
      employee_name: string;
      work_date: string;
      status: "absent" | "late" | "early_leave" | "late_early";
    }>;
    const statusesByEmployee = new Map<
      string,
      Array<{ work_date: string; status: "absent" | "late" | "early_leave" | "late_early" }>
    >();
    for (const attendanceStatus of attendanceStatuses) {
      const entries = statusesByEmployee.get(attendanceStatus.employee_id) ?? [];
      entries.push({
        work_date: attendanceStatus.work_date,
        status: attendanceStatus.status,
      });
      statusesByEmployee.set(attendanceStatus.employee_id, entries);
    }
    const recordsByEmployee = new Map<
      string,
      Array<{ clock_in: string; clock_out: string | null }>
    >();
    for (const record of records) {
      const entries = recordsByEmployee.get(record.employee_id) ?? [];
      entries.push({
        clock_in: record.clock_in,
        clock_out: record.clock_out,
      });
      recordsByEmployee.set(record.employee_id, entries);
    }
    const employees = db
      .prepare(
        `SELECT id, name, employment_type, monthly_salary,
                wage_mode, hourly_wage, weekly_hours,
                daily_break_minutes, active
         FROM employees ORDER BY active DESC, name COLLATE NOCASE`,
      )
      .all() as Array<{
      id: string;
      name: string;
      employment_type: "hourly" | "regular";
      monthly_salary: number | null;
      wage_mode: "fixed" | "minimum";
      hourly_wage: number | null;
      weekly_hours: number;
      daily_break_minutes: number;
      active: number;
    }>;
    const minimumWages = db
      .prepare(
        `SELECT effective_from, amount FROM minimum_wages
         ORDER BY effective_from`,
      )
      .all() as Array<{ effective_from: string; amount: number }>;
    const advances = db
      .prepare(
        `SELECT advances.id, advances.employee_id,
                employees.name AS employee_name,
                advances.advance_date, advances.amount, advances.note
         FROM salary_advances advances
         JOIN employees ON employees.id = advances.employee_id
         WHERE advances.advance_date >= ? AND advances.advance_date < ?
         ORDER BY advances.advance_date DESC, employees.name COLLATE NOCASE`,
      )
      .all(range.firstDay, range.nextMonth) as Array<{
      id: string;
      employee_id: string;
      employee_name: string;
      advance_date: string;
      amount: number;
      note: string;
    }>;
    const advancesByEmployee = new Map<string, number>();
    for (const advance of advances) {
      advancesByEmployee.set(
        advance.employee_id,
        (advancesByEmployee.get(advance.employee_id) ?? 0) + advance.amount,
      );
    }
    const payroll = employees
      .filter((employee) => employee.active === 1)
      .map((employee) =>
        calculatePayroll({
          employee: {
            ...employee,
            weeklyScheduledHours: employee.weekly_hours,
          },
          records: recordsByEmployee.get(employee.id) ?? [],
          attendanceStatuses: statusesByEmployee.get(employee.id) ?? [],
          minimumWages,
          month,
          includeInProgress,
          advanceDeduction: advancesByEmployee.get(employee.id) ?? 0,
        }),
      );
    const currentMinimumWage = minimumWages
      .filter((item) => item.effective_from <= today)
      .at(-1)?.amount;
    return NextResponse.json({
      month,
      today,
      availableYears: getOverviewYears(db, today),
      employees,
      records,
      attendanceStatuses,
      advances,
      payroll,
      minimumWages,
      currentMinimumWage: currentMinimumWage ?? 10320,
      includeInProgress,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "관리자 자료를 불러오지 못했습니다." },
      { status: 400 },
    );
  }
}
