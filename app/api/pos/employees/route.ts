import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getKstDate } from "@/lib/time";

export const runtime = "nodejs";

export async function GET() {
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
