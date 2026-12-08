import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getKstDateTime, parseDateOnly } from "@/lib/time";

export const runtime = "nodejs";

export async function GET() {
  if (!(await hasAdminSession())) {
    return NextResponse.json({ error: "관리자 로그인이 필요합니다." }, { status: 401 });
  }
  const minimumWages = db
    .prepare(
      `SELECT id, amount, effective_from AS effectiveFrom
       FROM minimum_wages ORDER BY effective_from DESC`,
    )
    .all();
  return NextResponse.json({ minimumWages });
}

export async function POST(request: Request) {
  if (!(await hasAdminSession())) {
    return NextResponse.json({ error: "관리자 로그인이 필요합니다." }, { status: 401 });
  }
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "최저시급 정보를 확인해 주세요." }, { status: 400 });
  }
  const input = body as Record<string, unknown>;
  const amount = Number(input.amount);
  const effectiveFrom =
    typeof input.effectiveFrom === "string" ? input.effectiveFrom : "";
  if (!Number.isInteger(amount) || amount <= 0 || !parseDateOnly(effectiveFrom)) {
    return NextResponse.json(
      { error: "최저시급 금액과 적용 기준일을 확인해 주세요." },
      { status: 400 },
    );
  }
  db.prepare(
    `INSERT INTO minimum_wages (id, amount, effective_from, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(effective_from) DO UPDATE SET amount = excluded.amount`,
  ).run(randomUUID(), amount, effectiveFrom, getKstDateTime());
  return NextResponse.json({ ok: true });
}
