import { env } from "cloudflare:workers";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  isValidEmail,
  normalizeEmail,
  platformHeadersTrusted,
  readCookie,
  SESSION_COOKIE,
  sha256Hex,
} from "../lib/auth-security";

export type ChatGPTUser = {
  displayName: string;
  email: string;
  fullName: string | null;
  authMethod?: "password" | "chatgpt";
};

const USER_EMAIL_HEADER = "oai-authenticated-user-email";
const USER_FULL_NAME_HEADER = "oai-authenticated-user-full-name";
const USER_FULL_NAME_ENCODING_HEADER =
  "oai-authenticated-user-full-name-encoding";
const PERCENT_ENCODED_UTF8 = "percent-encoded-utf-8";
const SIGN_IN_PATH = "/signin-with-chatgpt";
const SIGN_OUT_PATH = "/signout-with-chatgpt";
const CALLBACK_PATH = "/callback";

export async function getPlatformUser(): Promise<ChatGPTUser | null> {
  // The oai-authenticated-* headers carry no signature. They are only safe
  // when the platform dispatch is the sole entry point and overwrites any
  // client-supplied copy, so trust is opt-in via
  // TRUST_PLATFORM_IDENTITY_HEADERS=true in the deployment secrets.
  // Without it, identity comes only from the app's own password session.
  const bindings = env as unknown as { TRUST_PLATFORM_IDENTITY_HEADERS?: string };
  if (!platformHeadersTrusted(bindings.TRUST_PLATFORM_IDENTITY_HEADERS)) return null;
  const requestHeaders = await headers();
  const email = normalizeEmail(requestHeaders.get(USER_EMAIL_HEADER));
  if (!isValidEmail(email)) return null;

  const encodedFullName = requestHeaders.get(USER_FULL_NAME_HEADER);
  const fullName =
    encodedFullName &&
    requestHeaders.get(USER_FULL_NAME_ENCODING_HEADER) === PERCENT_ENCODED_UTF8
      ? safeDecodeURIComponent(encodedFullName)
      : null;

  return {
    displayName: fullName ?? email,
    email,
    fullName,
    authMethod: "chatgpt",
  };
}

export async function getPasswordSessionUser(): Promise<ChatGPTUser | null> {
  const requestHeaders = await headers();
  const token = readCookie(requestHeaders.get("cookie"), SESSION_COOKIE);
  if (!token || !/^[0-9a-f]{64}$/i.test(token)) return null;
  const tokenHash = await sha256Hex(token);
  const database = (env as unknown as { DB: D1Database }).DB;
  const session = await database.prepare(
    `SELECT a.email, a.display_name AS displayName
     FROM auth_sessions s
     INNER JOIN auth_accounts a ON a.email = s.user_email
     WHERE s.token_hash = ? AND s.expires_at > CURRENT_TIMESTAMP
     LIMIT 1`,
  ).bind(tokenHash).first<{ email: string; displayName: string }>();
  if (!session) return null;
  return {
    displayName: session.displayName || session.email,
    email: session.email,
    fullName: session.displayName || null,
    authMethod: "password",
  };
}

export async function getChatGPTUser(): Promise<ChatGPTUser | null> {
  return await getPasswordSessionUser() ?? await getPlatformUser();
}

export async function requireChatGPTUser(
  returnTo: string,
): Promise<ChatGPTUser> {
  const user = await getChatGPTUser();
  if (user) return user;

  redirect(`/entrar?return_to=${encodeURIComponent(safeRelativeReturnPath(returnTo))}`);
}

export function chatGPTSignInPath(returnTo: string): string {
  const safeReturnTo = safeRelativeReturnPath(returnTo);
  return `${SIGN_IN_PATH}?return_to=${encodeURIComponent(safeReturnTo)}`;
}

export function chatGPTSignOutPath(returnTo = "/"): string {
  const safeReturnTo = safeRelativeReturnPath(returnTo);
  return `${SIGN_OUT_PATH}?return_to=${encodeURIComponent(safeReturnTo)}`;
}

function safeRelativeReturnPath(value: string): string {
  if (!value.startsWith("/") || value.startsWith("//")) return "/";

  let url: URL;
  try {
    url = new URL(value, "https://app.local");
  } catch {
    return "/";
  }
  if (url.origin !== "https://app.local") return "/";
  if (isReservedAuthPath(url.pathname)) return "/";

  return `${url.pathname}${url.search}${url.hash}`;
}

function isReservedAuthPath(pathname: string): boolean {
  return (
    pathname === SIGN_IN_PATH ||
    pathname === SIGN_OUT_PATH ||
    pathname === CALLBACK_PATH
  );
}

function safeDecodeURIComponent(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}
