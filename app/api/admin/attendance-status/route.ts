import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { addDays, getKstDateTime, kstMidnightString, parseDateOnly } from "@/lib/time";

export const runtime = "nodejs";

const attendanceStatuses = new Set([
  "absent",
  "late",
  "early_leave",
  "late_early",
]);

export async function POST(request: Request) {
  if (!(await hasAdminSession())) {
    return NextResponse.json({ error: "관리자 로그인이 필요합니다." }, { status: 401 });
  }

  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "근태 상태 정보를 확인해 주세요." }, { status: 400 });
  }

  const input = body as Record<string, unknown>;
  const employeeId = typeof input.employeeId === "string" ? input.employeeId : "";
  const workDate = typeof input.workDate === "string" ? input.workDate : "";
  const status = typeof input.status === "string" ? input.status : "";
  if (
    !employeeId ||
    !parseDateOnly(workDate) ||
    (status !== "none" && !attendanceStatuses.has(status))
  ) {
    return NextResponse.json({ error: "직원, 날짜, 근태 상태를 확인해 주세요." }, { status: 400 });
  }

  const employee = db.prepare("SELECT id FROM employees WHERE id = ?").get(employeeId);
  if (!employee) {
    return NextResponse.json({ error: "직원을 찾을 수 없습니다." }, { status: 404 });
  }

  try {
    if (status === "none") {
      db.prepare(
        "DELETE FROM attendance_day_statuses WHERE employee_id = ? AND work_date = ?",
      ).run(employeeId, workDate);
      return NextResponse.json({ ok: true });
    }

    if (status === "absent") {
      const attendance = db
        .prepare(
          `SELECT id FROM attendance_records
           WHERE employee_id = ?
             AND clock_in < ?
             AND (clock_out IS NULL OR clock_out > ?)
           LIMIT 1`,
        )
        .get(
          employeeId,
          kstMidnightString(addDays(workDate, 1)),
          kstMidnightString(workDate),
        );
      if (attendance) {
        return NextResponse.json(
          { error: "출퇴근 기록이 있는 날짜에는 결근 상태를 등록할 수 없습니다." },
          { status: 409 },
        );
      }
    }

    const now = getKstDateTime();
    db.prepare(
      `INSERT INTO attendance_day_statuses (
         id, employee_id, work_date, status, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(employee_id, work_date) DO UPDATE SET
         status = excluded.status, updated_at = excluded.updated_at`,
    ).run(randomUUID(), employeeId, workDate, status, now, now);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "근태 상태 저장에 실패했습니다.";
    console.error("[attendance-status.save]", { employeeId, workDate, message });
    return NextResponse.json(
      { error: "근태 상태를 저장하지 못했습니다." },
      { status: 500 },
    );
  }
}
