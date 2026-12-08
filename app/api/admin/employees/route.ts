import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseEmployee, type EmployeeInput } from "@/lib/employee-validation";
import { getKstDateTime } from "@/lib/time";

export const runtime = "nodejs";

export async function GET() {
  if (!(await hasAdminSession())) {
    return NextResponse.json({ error: "관리자 로그인이 필요합니다." }, { status: 401 });
  }
  const employees = db
    .prepare(
      `SELECT id, name, wage_mode AS wageMode, hourly_wage AS hourlyWage,
              employment_type AS employmentType,
              monthly_salary AS monthlySalary,
              weekly_hours AS weeklyHours,
              daily_break_minutes AS dailyBreakMinutes,
              active, created_at AS createdAt
       FROM employees ORDER BY active DESC, name COLLATE NOCASE`,
    )
    .all();
  return NextResponse.json({ employees });
}

export async function POST(request: Request) {
  if (!(await hasAdminSession())) {
    return NextResponse.json({ error: "관리자 로그인이 필요합니다." }, { status: 401 });
  }
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "직원 정보를 확인해 주세요." }, { status: 400 });
  }
  try {
    const employee = parseEmployee(body as EmployeeInput);
    const now = getKstDateTime();
    const id = randomUUID();
    db.prepare(
      `INSERT INTO employees (
         id, name, employment_type, monthly_salary, wage_mode, hourly_wage,
         weekly_hours, daily_break_minutes, active, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    ).run(
      id,
      employee.name,
      employee.employmentType,
      employee.monthlySalary,
      employee.wageMode,
      employee.hourlyWage,
      employee.weeklyHours,
      employee.dailyBreakMinutes,
      now,
      now,
    );
    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "직원을 등록하지 못했습니다.",
      },
      { status: 400 },
    );
  }
}
