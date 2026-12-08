import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/auth";
import { AttendanceCreateError, createCalendarAttendance } from "@/lib/attendance-create";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!(await hasAdminSession())) {
    return NextResponse.json({ error: "관리자 로그인이 필요합니다." }, { status: 401 });
  }
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "근태 정보를 확인해 주세요." }, { status: 400 });
  }
  const input = body as Record<string, unknown>;
  const status = input.status;
  if (
    status !== "present" &&
    status !== "absent" &&
    status !== "late" &&
    status !== "early_leave" &&
    status !== "late_early"
  ) {
    return NextResponse.json({ error: "근태 상태를 확인해 주세요." }, { status: 400 });
  }
  if (
    typeof input.employeeId !== "string" ||
    typeof input.workDate !== "string" ||
    typeof input.clockIn !== "string" ||
    (input.clockOut !== null && typeof input.clockOut !== "string") ||
    (input.expectedAbsentStatusId !== undefined &&
      typeof input.expectedAbsentStatusId !== "string")
  ) {
    return NextResponse.json({ error: "근태 정보를 확인해 주세요." }, { status: 400 });
  }

  try {
    createCalendarAttendance(db, {
      employeeId: input.employeeId,
      workDate: input.workDate,
      status,
      clockIn: input.clockIn,
      clockOut: input.clockOut,
      expectedAbsentStatusId: input.expectedAbsentStatusId,
    });
  } catch (error) {
    if (error instanceof AttendanceCreateError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("[attendance.create]", error);
    return NextResponse.json({ error: "근태 기록을 저장하지 못했습니다." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
