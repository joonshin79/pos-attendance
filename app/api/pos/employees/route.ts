import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hasAdminSession } from "@/lib/auth";
import { getKstDate } from "@/lib/time";

export const runtime = "nodejs";

export async function GET() {
  if (!(await hasAdminSession())) {
    return NextResponse.json({ error: "대시보드 로그인이 필요합니다." }, { status: 401 });
  }
  const today = getKstDate();
  const employees = db
    .prepare(
      `SELECT employees.id, employees.name, records.id AS attendance_id,
              records.clock_in
       FROM employees
       LEFT JOIN attendance_records records
         ON records.employee_id = employees.id AND records.clock_out IS NULL
       WHERE employees.active = 1
       ORDER BY employees.name COLLATE NOCASE`,
    )
    .all();
  return NextResponse.json({ today, employees });
}
