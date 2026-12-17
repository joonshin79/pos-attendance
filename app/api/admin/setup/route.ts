import { NextResponse } from "next/server";
import { db, isAdminConfigured } from "@/lib/db";
import { hashPassword } from "@/lib/security";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({ configured: isAdminConfigured() });
}

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "관리자 비밀번호를 입력해 주세요." }, { status: 400 });
  }
  const password = (body as Record<string, unknown>).password;
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    return NextResponse.json(
      { error: "관리자 비밀번호는 8~128자로 설정해 주세요." },
      { status: 400 },
    );
  }
  if (isAdminConfigured()) {
    return NextResponse.json(
      { error: "관리자가 이미 설정되어 있습니다." },
      { status: 409 },
    );
  }

  db.prepare(
    "INSERT INTO settings (key, value) VALUES ('admin_password_hash', ?)",
  ).run(hashPassword(password));
  return NextResponse.json({ ok: true });
}
