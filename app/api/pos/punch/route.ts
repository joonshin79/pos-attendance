import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hasAdminSession } from "@/lib/auth";
import { getKstDateTime } from "@/lib/time";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!(await hasAdminSession())) {
    return NextResponse.json({ error: "대시보드 로그인이 필요합니다." }, { status: 401 });
  }
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "출퇴근 요청을 확인해 주세요." }, { status: 400 });
  }
  const input = body as Record<string, unknown>;
  const employeeId =
    typeof input.employeeId === "string" ? input.employeeId : "";
  const action = input.action;
  if (
    !employeeId ||
    (action !== "clock_in" && action !== "clock_out")
  ) {
    return NextResponse.json(
      { error: "직원 또는 출퇴근 동작을 확인해 주세요." },
      { status: 400 },
    );
  }

  const employee = db
    .prepare(
      "SELECT id, name FROM employees WHERE id = ? AND active = 1",
    )
    .get(employeeId) as
    | { id: string; name: string }
    | undefined;
  if (!employee) {
    return NextResponse.json({ error: "직원을 찾을 수 없습니다." }, { status: 404 });
  }

  const now = getKstDateTime();
  if (action === "clock_in") {
    const openRecord = db
      .prepare(
        "SELECT id FROM attendance_records WHERE employee_id = ? AND clock_out IS NULL",
      )
      .get(employeeId);
    if (openRecord) {
      return NextResponse.json(
        { error: "이미 출근 처리되어 있습니다. 퇴근을 선택해 주세요." },
        { status: 409 },
      );
    }
    const id = randomUUID();
    db.prepare(
      `INSERT INTO attendance_records
       (id, employee_id, clock_in, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(id, employeeId, now, now, now);
  } else {
    const openRecord = db
      .prepare(
        `SELECT id
         FROM attendance_records
         WHERE employee_id = ? AND clock_out IS NULL`,
      )
      .get(employeeId) as
      | { id: string }
      | undefined;
    if (!openRecord) {
      return NextResponse.json(
        { error: "퇴근할 출근 기록이 없습니다." },
        { status: 409 },
      );
    }
    const result = db
      .prepare(
        `UPDATE attendance_records
         SET clock_out = ?, updated_at = ?
         WHERE id = ? AND clock_out IS NULL`,
      )
      .run(now, now, openRecord.id);
    if (result.changes !== 1) {
      return NextResponse.json(
        { error: "출퇴근 기록이 이미 변경되었습니다. 새로고침해 주세요." },
        { status: 409 },
      );
    }
  }

  return NextResponse.json({
    ok: true,
    action,
    clockAt: now,
  });
}
