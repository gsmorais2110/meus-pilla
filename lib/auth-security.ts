const encoder = new TextEncoder();

// Cloudflare Workers currently caps a single PBKDF2 operation at 100,000 rounds.
// Passwords also use a per-account salt, a server-only pepper, and strong
// composition requirements.
export const PASSWORD_ITERATIONS = 100_000;
export const SESSION_COOKIE = "__Host-meus_pilla_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 12;

export function normalizeEmail(value: unknown) {
  return typeof value === "string" ? value.trim().toLocaleLowerCase("en-US").slice(0, 254) : "";
}

export function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

// Platform identity headers (oai-authenticated-*) are only trustworthy when
// the app is reachable exclusively through the platform dispatch, which
// overwrites any client-supplied copy. That deployment fact cannot be
// detected from inside the app, so it must be opted into explicitly.
export function platformHeadersTrusted(value: unknown) {
  return typeof value === "string" && value.trim().toLocaleLowerCase("en-US") === "true";
}

// Comma-separated allowlist of administrator e-mails (ADMIN_EMAILS).
// Empty or unset means nobody is an administrator.
export function isAdminEmail(email: string, adminEmails: unknown) {
  if (typeof adminEmails !== "string") return false;
  const normalized = normalizeEmail(email);
  if (!normalized) return false;
  return adminEmails
    .split(",")
    .map((candidate) => normalizeEmail(candidate))
    .includes(normalized);
}

export function normalizeDisplayName(value: unknown, fallback: string) {
  if (typeof value !== "string") return fallback;
  return value.trim().replace(/\s+/g, " ").slice(0, 100) || fallback;
}

export function validatePassword(password: unknown, email = "") {
  if (typeof password !== "string") return "Informe uma senha.";
  if (password.length < 12) return "Use pelo menos 12 caracteres.";
  if (password.length > 128) return "A senha deve ter no máximo 128 caracteres.";
  if (!/[a-z]/.test(password)) return "Inclua uma letra minúscula.";
  if (!/[A-Z]/.test(password)) return "Inclua uma letra maiúscula.";
  if (!/\d/.test(password)) return "Inclua um número.";
  if (!/[^A-Za-z0-9]/.test(password)) return "Inclua um símbolo.";
  const localPart = normalizeEmail(email).split("@")[0];
  if (localPart.length >= 4 && password.toLocaleLowerCase("en-US").includes(localPart)) {
    return "A senha não deve conter seu e-mail.";
  }
  return null;
}

export async function hashPassword(password: string, saltHex: string, pepper: string, iterations = PASSWORD_ITERATIONS) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(`${password}\u0000${pepper}`),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: hexToBytes(saltHex), iterations },
    key,
    256,
  );
  return bytesToHex(new Uint8Array(bits));
}

export async function verifyPassword(password: string, saltHex: string, expectedHash: string, pepper: string, iterations: number) {
  const actualHash = await hashPassword(password, saltHex, pepper, iterations);
  return constantTimeEqual(actualHash, expectedHash);
}

export function randomHex(byteLength: number) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

export async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return bytesToHex(new Uint8Array(digest));
}

export function readCookie(cookieHeader: string | null, name: string) {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === name) return decodeURIComponent(part.slice(separator + 1).trim());
  }
  return null;
}

export function sessionCookie(token: string, maxAge = SESSION_TTL_SECONDS) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

export function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
}

export function sameOrigin(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export async function parseSmallJson(request: Request, limit = 16_384) {
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > limit) throw new Error("PAYLOAD_TOO_LARGE");
  const raw = await request.text();
  if (raw.length > limit) throw new Error("PAYLOAD_TOO_LARGE");
  return JSON.parse(raw) as unknown;
}

export function constantTimeEqual(left: string, right: string) {
  const maxLength = Math.max(left.length, right.length);
  let difference = left.length ^ right.length;
  for (let index = 0; index < maxLength; index += 1) {
    difference |= (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0);
  }
  return difference === 0;
}

function bytesToHex(bytes: Uint8Array) {
  return [...bytes].map((value) => value.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(value: string) {
  if (!/^[0-9a-f]+$/i.test(value) || value.length % 2 !== 0) throw new Error("Invalid hexadecimal value");
  const bytes = new Uint8Array(value.length / 2);
  for (let index = 0; index < value.length; index += 2) bytes[index / 2] = Number.parseInt(value.slice(index, index + 2), 16);
  return bytes;
}
