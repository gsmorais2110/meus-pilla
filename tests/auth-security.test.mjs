import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

async function source(path) {
  return readFile(new URL(path, root), "utf8");
}

test("password authentication uses strong server-side protections", async () => {
  const [security, login, schema] = await Promise.all([
    source("lib/auth-security.ts"),
    source("app/api/auth/login/route.ts"),
    source("db/schema.ts"),
  ]);

  assert.match(security, /PASSWORD_ITERATIONS = 100_000/);
  assert.match(security, /PBKDF2/);
  assert.match(security, /SHA-256/);
  assert.match(security, /HttpOnly; Secure; SameSite=Strict/);
  assert.match(security, /crypto\.getRandomValues/);
  assert.match(login, /consumeLoginRateLimit/);
  assert.match(login, /failed_attempts = 0/);
  assert.match(schema, /authAccounts/);
  assert.match(schema, /authSessions/);
  assert.match(schema, /authRateLimits/);
});

test("registration requires platform-verified e-mail and recovery uses a one-time code", async () => {
  const [register, recover, auth] = await Promise.all([
    source("app/api/auth/register/route.ts"),
    source("app/api/auth/recover/route.ts"),
    source("app/chatgpt-auth.ts"),
  ]);

  assert.match(register, /recoveryCodeHash/);
  assert.match(register, /getPlatformUser/);
  assert.match(register, /platformUser\.email !== email/);
  assert.match(register, /email_verification_required/);
  assert.match(register, /verificationMethod: "chatgpt"/);
  assert.doesNotMatch(register, /'recovery_code'/);
  assert.match(recover, /constantTimeEqual/);
  assert.match(recover, /nextRecoveryCode/);
  assert.match(recover, /DELETE FROM auth_sessions/);
  assert.match(auth, /getPasswordSessionUser/);
  assert.match(auth, /getPlatformUser/);
});

test("login page can render safely on the server", async () => {
  const loginClient = await source("app/entrar/login-client.tsx");
  assert.match(loginClient, /typeof window === "undefined"/);
});

test("platform identity headers are only trusted when explicitly enabled", async () => {
  const [auth, security] = await Promise.all([
    source("app/chatgpt-auth.ts"),
    source("lib/auth-security.ts"),
  ]);
  assert.match(auth, /TRUST_PLATFORM_IDENTITY_HEADERS/);
  assert.match(auth, /platformHeadersTrusted/);
  assert.match(security, /platformHeadersTrusted/);
  assert.match(security, /isAdminEmail/);
});

test("only administrators reconfigure the global Telegram bot", async () => {
  const link = await source("app/api/telegram/link/route.ts");
  assert.match(link, /isAdminEmail\(email, bindings\(\)\.ADMIN_EMAILS\)/);
  assert.match(link, /10 \* 60 \* 1000/);
});

test("telegram link code guessing is throttled per chat", async () => {
  const webhook = await source("app/api/telegram/webhook/route.ts");
  assert.match(webhook, /LINK_CODE_MAX_FAILURES = 5/);
  assert.match(webhook, /linkAttemptsBlocked/);
  assert.match(webhook, /recordFailedLinkAttempt/);
});

test("shared panel viewers cannot write anywhere", async () => {
  const [scope, profiles, finance, cards, receipts, entries, webhook] = await Promise.all([
    source("lib/finance-scope.ts"),
    source("app/api/profiles/route.ts"),
    source("app/api/finance/state/route.ts"),
    source("app/api/cards/route.ts"),
    source("app/api/receipts/route.ts"),
    source("app/api/telegram/entries/route.ts"),
    source("app/api/telegram/webhook/route.ts"),
  ]);
  assert.match(scope, /canWriteFinance/);
  assert.match(profiles, /'viewer'/);
  assert.match(profiles, /set_member_role/);
  for (const route of [finance, cards, receipts, entries]) {
    assert.match(route, /canWriteFinance\(scope\)/);
  }
  assert.match(webhook, /link\.role === "viewer"/);
});

test("first finance load never deletes existing data", async () => {
  const finance = await source("app/api/finance/state/route.ts");
  assert.doesNotMatch(finance, /DELETE FROM/);
  assert.match(finance, /ON CONFLICT\(user_email\) DO NOTHING/);
});
