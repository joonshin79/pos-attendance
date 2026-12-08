import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ advanceId: string }> },
) {
  if (!(await hasAdminSession())) {
    return NextResponse.json({ error: "관리자 로그인이 필요합니다." }, { status: 401 });
  }
  const { advanceId } = await context.params;
  const result = db
    .prepare("DELETE FROM salary_advances WHERE id = ?")
    .run(advanceId);
  if (result.changes !== 1) {
    return NextResponse.json({ error: "선지급 기록을 찾을 수 없습니다." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
