import { env } from "cloudflare:workers";
import {
  randomHex,
  SESSION_TTL_SECONDS,
  sessionCookie,
  sha256Hex,
} from "../../../lib/auth-security";

export type AuthBindings = {
  DB: D1Database;
  AUTH_PEPPER?: string;
};

export function authBindings() {
  return env as unknown as AuthBindings;
}

export function noStore(body: unknown, init: ResponseInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("cache-control", "no-store");
  headers.set("pragma", "no-cache");
  return Response.json(body, { ...init, headers });
}

export function authPepper() {
  const pepper = authBindings().AUTH_PEPPER;
  if (!pepper || pepper.length < 32) throw new Error("AUTH_NOT_CONFIGURED");
  return pepper;
}

export async function createPasswordSession(userEmail: string) {
  const database = authBindings().DB;
  const token = randomHex(32);
  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
  await database.batch([
    database.prepare("DELETE FROM auth_sessions WHERE expires_at <= CURRENT_TIMESTAMP"),
    database.prepare(
      "INSERT INTO auth_sessions (token_hash, user_email, expires_at) VALUES (?, ?, ?)",
    ).bind(tokenHash, userEmail, expiresAt),
  ]);
  return { token, cookie: sessionCookie(token), expiresAt };
}

export async function consumeLoginRateLimit(request: Request, email: string) {
  const database = authBindings().DB;
  const ip = (request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0] || "unknown").trim();
  const keyHash = await sha256Hex(`${email}|${ip}`);
  const now = Math.floor(Date.now() / 1000);
  const windowSeconds = 15 * 60;
  const existing = await database.prepare(
    "SELECT window_started_at AS windowStartedAt, attempts FROM auth_rate_limits WHERE key_hash = ? LIMIT 1",
  ).bind(keyHash).first<{ windowStartedAt: number; attempts: number }>();
  if (!existing || existing.windowStartedAt <= now - windowSeconds) {
    await database.prepare(
      `INSERT INTO auth_rate_limits (key_hash, window_started_at, attempts, updated_at)
       VALUES (?, ?, 1, CURRENT_TIMESTAMP)
       ON CONFLICT(key_hash) DO UPDATE SET window_started_at = excluded.window_started_at, attempts = 1, updated_at = CURRENT_TIMESTAMP`,
    ).bind(keyHash, now).run();
    return true;
  }
  if (existing.attempts >= 10) return false;
  await database.prepare(
    "UPDATE auth_rate_limits SET attempts = attempts + 1, updated_at = CURRENT_TIMESTAMP WHERE key_hash = ?",
  ).bind(keyHash).run();
  return true;
}

export function withSessionCookie(response: Response, cookie: string) {
  response.headers.append("set-cookie", cookie);
  return response;
}
