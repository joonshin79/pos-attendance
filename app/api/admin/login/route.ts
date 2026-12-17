import { NextResponse } from "next/server";
import { createAdminSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { verifyPassword } from "@/lib/security";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const password =
    body && typeof body === "object"
      ? (body as Record<string, unknown>).password
      : null;
  const remember =
    body && typeof body === "object"
      ? (body as Record<string, unknown>).remember
      : undefined;
  if (remember !== undefined && typeof remember !== "boolean") {
    return NextResponse.json({ error: "자동 로그인 설정을 확인해 주세요." }, { status: 400 });
  }
  if (typeof password !== "string" || password.length < 6 || password.length > 128) {
    return NextResponse.json({ error: "관리자 비밀번호를 확인해 주세요." }, { status: 401 });
  }
  const setting = db
    .prepare("SELECT value FROM settings WHERE key = 'admin_password_hash'")
    .get() as { value: string } | undefined;
  if (!setting || !verifyPassword(password, setting.value)) {
    return NextResponse.json({ error: "관리자 비밀번호를 확인해 주세요." }, { status: 401 });
  }
  await createAdminSession(remember === true);
  return NextResponse.json({ ok: true });
}
