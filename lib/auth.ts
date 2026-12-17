import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "@/lib/db";

const COOKIE_NAME = "pos_admin_session";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const REMEMBERED_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function cookieOptions(expiresAt: Date, remember: boolean) {
  return {
    httpOnly: true,
    secure:
      process.env.SESSION_COOKIE_SECURE === undefined
        ? process.env.NODE_ENV === "production"
        : process.env.SESSION_COOKIE_SECURE === "true",
    sameSite: "strict" as const,
    path: "/",
    ...(remember
      ? {
          expires: expiresAt,
          maxAge: Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000)),
        }
      : {}),
  };
}

export async function createAdminSession(remember: boolean) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = Date.now() + (remember ? REMEMBERED_SESSION_TTL_MS : SESSION_TTL_MS);
  db.prepare("DELETE FROM admin_sessions WHERE expires_at <= ?").run(Date.now());
  db.prepare(
    "INSERT INTO admin_sessions (token_hash, expires_at) VALUES (?, ?)",
  ).run(hashToken(token), expiresAt);
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, cookieOptions(new Date(expiresAt), remember));
}

export async function hasAdminSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return false;
  const session = db
    .prepare("SELECT expires_at FROM admin_sessions WHERE token_hash = ?")
    .get(hashToken(token)) as { expires_at: number } | undefined;
  if (!session || session.expires_at <= Date.now()) {
    if (session) {
      db.prepare("DELETE FROM admin_sessions WHERE token_hash = ?").run(
        hashToken(token),
      );
    }
    return false;
  }
  return true;
}

export async function clearAdminSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (token) {
    db.prepare("DELETE FROM admin_sessions WHERE token_hash = ?").run(
      hashToken(token),
    );
  }
  cookieStore.delete(COOKIE_NAME);
}
