import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getKstDateTime, parseDateOnly } from "@/lib/time";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!(await hasAdminSession())) {
    return NextResponse.json({ error: "관리자 로그인이 필요합니다." }, { status: 401 });
  }

  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "급여 선지급 정보를 확인해 주세요." }, { status: 400 });
  }
  const input = body as Record<string, unknown>;
  const employeeId = typeof input.employeeId === "string" ? input.employeeId : "";
  const advanceDate = typeof input.advanceDate === "string" ? input.advanceDate : "";
  const amount = Number(input.amount);
  const note = typeof input.note === "string" ? input.note.trim() : "";
  if (
    !employeeId ||
    !parseDateOnly(advanceDate) ||
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    note.length > 200
  ) {
    return NextResponse.json(
      { error: "직원, 지급일, 금액과 메모를 확인해 주세요." },
      { status: 400 },
    );
  }

  const employee = db
    .prepare("SELECT id FROM employees WHERE id = ?")
    .get(employeeId);
  if (!employee) {
    return NextResponse.json({ error: "직원을 찾을 수 없습니다." }, { status: 404 });
  }

  try {
    db.prepare(
      `INSERT INTO salary_advances (
         id, employee_id, advance_date, amount, note, created_at
       ) VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(randomUUID(), employeeId, advanceDate, amount, note, getKstDateTime());
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "급여 선지급 등록에 실패했습니다.";
    console.error("[salary-advance.create]", { employeeId, advanceDate, message });
    return NextResponse.json(
      { error: "급여 선지급을 등록하지 못했습니다." },
      { status: 500 },
    );
  }
}
