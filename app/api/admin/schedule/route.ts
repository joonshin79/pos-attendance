import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { addDays, getWeekStart, kstMidnightString } from "@/lib/time";

export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!(await hasAdminSession())) {
    return NextResponse.json({ error: "관리자 로그인이 필요합니다." }, { status: 401 });
  }
  const requested = new URL(request.url).searchParams.get("weekStart") ?? "";
  try {
    const weekStart = getWeekStart(requested);
    if (weekStart !== requested) {
      return NextResponse.json(
        { error: "weekStart는 월요일 날짜여야 합니다." },
        { status: 400 },
      );
    }

    const weekEnd = addDays(weekStart, 7);
    const start = kstMidnightString(weekStart);
    const end = kstMidnightString(weekEnd);
    const records = db
      .prepare(
        `SELECT records.id, records.employee_id,
                employees.name AS employee_name,
                records.clock_in, records.clock_out
         FROM attendance_records records
         JOIN employees ON employees.id = records.employee_id
         WHERE records.clock_in < ?
           AND (records.clock_out IS NULL OR records.clock_out > ?)
         ORDER BY records.clock_in, employees.name COLLATE NOCASE`,
      )
      .all(end, start);
    const attendanceStatuses = db
      .prepare(
        `SELECT employee_id, work_date, status
         FROM attendance_day_statuses
         WHERE work_date >= ? AND work_date < ?
         ORDER BY work_date, employee_id`,
      )
      .all(weekStart, weekEnd);
    const employees = db
      .prepare(
        `SELECT id, name, daily_break_minutes, active
         FROM employees
         WHERE active = 1 OR id IN (
           SELECT employee_id FROM attendance_records
           WHERE clock_in < ?
             AND (clock_out IS NULL OR clock_out > ?)
         ) OR id IN (
           SELECT employee_id FROM attendance_day_statuses
           WHERE work_date >= ? AND work_date < ?
         )
         ORDER BY active DESC, name COLLATE NOCASE`,
      )
      .all(end, start, weekStart, weekEnd);

    return NextResponse.json({ weekStart, employees, records, attendanceStatuses });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "근무 기록을 불러오지 못했습니다." },
      { status: 400 },
    );
  }
}
