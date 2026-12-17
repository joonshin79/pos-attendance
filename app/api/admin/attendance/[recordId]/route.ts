import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseAttendanceTimes } from "@/lib/attendance-validation";
import { getKstDateTime } from "@/lib/time";

export const runtime = "nodejs";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ recordId: string }> },
) {
  if (!(await hasAdminSession())) {
    return NextResponse.json({ error: "관리자 로그인이 필요합니다." }, { status: 401 });
  }
  const { recordId } = await context.params;
  try {
    const result = db.prepare("DELETE FROM attendance_records WHERE id = ?").run(recordId);
    if (result.changes !== 1) {
      return NextResponse.json({ error: "근태 기록을 찾을 수 없습니다." }, { status: 404 });
    }
  } catch (error) {
    console.error("[attendance.delete]", { recordId, error });
    return NextResponse.json({ error: "출퇴근 기록을 삭제하지 못했습니다." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ recordId: string }> },
) {
  if (!(await hasAdminSession())) {
    return NextResponse.json({ error: "관리자 로그인이 필요합니다." }, { status: 401 });
  }
  const { recordId } = await context.params;
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "출퇴근 시각을 확인해 주세요." }, { status: 400 });
  }

  let times: ReturnType<typeof parseAttendanceTimes>;
  try {
    const input = body as Record<string, unknown>;
    times = parseAttendanceTimes(input.clockIn, input.clockOut);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "출퇴근 시각을 확인해 주세요." },
      { status: 400 },
    );
  }

  let record:
    | {
        id: string;
        employee_id: string;
      }
    | undefined;
  const now = getKstDateTime();
  try {
    db.exec("BEGIN IMMEDIATE");
    try {
      record = db
        .prepare(
          `SELECT records.id, records.employee_id
           FROM attendance_records records
           WHERE records.id = ?`,
        )
        .get(recordId) as typeof record;
      if (!record) {
        db.exec("ROLLBACK");
        return NextResponse.json({ error: "근태 기록을 찾을 수 없습니다." }, { status: 404 });
      }

      if (times.clockOut === null) {
        const otherOpenRecord = db
          .prepare(
            `SELECT id FROM attendance_records
             WHERE employee_id = ? AND clock_out IS NULL AND id != ?`,
          )
          .get(record.employee_id, record.id);
        if (otherOpenRecord) {
          db.exec("ROLLBACK");
          return NextResponse.json(
            { error: "이 직원에게 이미 진행 중인 출근 기록이 있습니다." },
            { status: 409 },
          );
        }
      }

      const result = db
        .prepare(
          `UPDATE attendance_records
           SET clock_in = ?, clock_out = ?, updated_at = ?
           WHERE id = ?`,
        )
        .run(
          times.clockIn,
          times.clockOut,
          now,
          record.id,
        );
      if (result.changes !== 1) {
        db.exec("ROLLBACK");
        return NextResponse.json(
          { error: "근태 기록이 변경되었습니다. 새로고침해 주세요." },
          { status: 409 },
        );
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "근태 기록을 수정하지 못했습니다.";
    console.error("[attendance.update]", { recordId, message });
    return NextResponse.json(
      { error: "근태 기록을 수정하지 못했습니다." },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true });
}
