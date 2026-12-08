import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseEmployee } from "@/lib/employee-validation";
import { getKstDateTime } from "@/lib/time";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ employeeId: string }> },
) {
  if (!(await hasAdminSession())) {
    return NextResponse.json({ error: "관리자 로그인이 필요합니다." }, { status: 401 });
  }
  const { employeeId } = await context.params;
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "직원 정보를 확인해 주세요." }, { status: 400 });
  }
  const current = db
    .prepare("SELECT id FROM employees WHERE id = ?")
    .get(employeeId);
  if (!current) {
    return NextResponse.json({ error: "직원을 찾을 수 없습니다." }, { status: 404 });
  }
  try {
    const employee = parseEmployee(body as Parameters<typeof parseEmployee>[0]);
    const active = (body as Record<string, unknown>).active === false ? 0 : 1;
    const result = db.prepare(
      `UPDATE employees
       SET name = ?, employment_type = ?, monthly_salary = ?,
           wage_mode = ?, hourly_wage = ?,
           weekly_hours = ?, daily_break_minutes = ?, active = ?, updated_at = ?
       WHERE id = ?`,
    ).run(
      employee.name,
      employee.employmentType,
      employee.monthlySalary,
      employee.wageMode,
      employee.hourlyWage,
      employee.weeklyHours,
      employee.dailyBreakMinutes,
      active,
      getKstDateTime(),
      employeeId,
    );
    if (result.changes !== 1) {
      return NextResponse.json({ error: "직원을 찾을 수 없습니다." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "직원 정보를 저장하지 못했습니다.",
      },
      { status: 400 },
    );
  }
}
