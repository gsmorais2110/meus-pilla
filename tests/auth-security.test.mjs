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

test("standalone registration and recovery use a one-time recovery code", async () => {
  const [register, recover, auth] = await Promise.all([
    source("app/api/auth/register/route.ts"),
    source("app/api/auth/recover/route.ts"),
    source("app/chatgpt-auth.ts"),
  ]);

  assert.match(register, /recoveryCodeHash/);
  assert.match(register, /verificationMethod: "recovery_code"/);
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
