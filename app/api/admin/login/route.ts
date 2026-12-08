import { NextResponse } from "next/server";
import { createAdminSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { verifyPin } from "@/lib/security";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const pin =
    body && typeof body === "object"
      ? (body as Record<string, unknown>).pin
      : null;
  if (typeof pin !== "string" || !/^\d{6,12}$/.test(pin)) {
    return NextResponse.json({ error: "관리자 PIN을 확인해 주세요." }, { status: 401 });
  }
  const setting = db
    .prepare("SELECT value FROM settings WHERE key = 'admin_pin_hash'")
    .get() as { value: string } | undefined;
  if (!setting || !verifyPin(pin, setting.value)) {
    return NextResponse.json({ error: "관리자 PIN을 확인해 주세요." }, { status: 401 });
  }
  await createAdminSession();
  return NextResponse.json({ ok: true });
}
