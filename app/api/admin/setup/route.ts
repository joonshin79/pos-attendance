import { NextResponse } from "next/server";
import { db, isAdminConfigured } from "@/lib/db";
import { hashPin } from "@/lib/security";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({ configured: isAdminConfigured() });
}

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "관리자 PIN을 입력해 주세요." }, { status: 400 });
  }
  const pin = (body as Record<string, unknown>).pin;
  if (typeof pin !== "string" || !/^\d{6,12}$/.test(pin)) {
    return NextResponse.json(
      { error: "관리자 PIN은 숫자 6~12자리로 설정해 주세요." },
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
    "INSERT INTO settings (key, value) VALUES ('admin_pin_hash', ?)",
  ).run(hashPin(pin));
  return NextResponse.json({ ok: true });
}
