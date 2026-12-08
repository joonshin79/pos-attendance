import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/auth";
import { isAdminConfigured } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    configured: isAdminConfigured(),
    authenticated: await hasAdminSession(),
  });
}
