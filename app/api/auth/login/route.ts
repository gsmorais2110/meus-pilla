import {
  hashPassword,
  normalizeEmail,
  parseSmallJson,
  sameOrigin,
  verifyPassword,
} from "../../../../lib/auth-security";
import {
  authBindings,
  authPepper,
  consumeLoginRateLimit,
  createPasswordSession,
  noStore,
  withSessionCookie,
} from "../shared";

type AccountRow = {
  email: string;
  displayName: string;
  passwordHash: string;
  passwordSalt: string;
  passwordIterations: number;
  failedAttempts: number;
  lockedUntil: string | null;
};

const GENERIC_LOGIN_ERROR = "E-mail ou senha inválidos.";
const DUMMY_SALT = "3f1b7bd3df7c1dc07ee13abf914b2951";

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return noStore({ error: "Origem inválida." }, { status: 403 });
  let body: unknown;
  try {
    body = await parseSmallJson(request);
  } catch {
    return noStore({ error: GENERIC_LOGIN_ERROR }, { status: 400 });
  }
  if (!record(body)) return noStore({ error: GENERIC_LOGIN_ERROR }, { status: 400 });

  const email = normalizeEmail(body.email);
  const password = typeof body.password === "string" ? body.password.slice(0, 128) : "";
  if (!email || !password) return noStore({ error: GENERIC_LOGIN_ERROR }, { status: 401 });
  if (!await consumeLoginRateLimit(request, email)) {
    return noStore({ error: "Muitas tentativas. Aguarde alguns minutos e tente novamente." }, { status: 429 });
  }

  let pepper: string;
  try {
    pepper = authPepper();
  } catch {
    return noStore({ error: "O login por senha está temporariamente indisponível." }, { status: 503 });
  }

  const database = authBindings().DB;
  const account = await database.prepare(
    `SELECT email, display_name AS displayName, password_hash AS passwordHash,
      password_salt AS passwordSalt, password_iterations AS passwordIterations,
      failed_attempts AS failedAttempts, locked_until AS lockedUntil
     FROM auth_accounts WHERE email = ? LIMIT 1`,
  ).bind(email).first<AccountRow>();

  const locked = Boolean(account?.lockedUntil && new Date(account.lockedUntil).getTime() > Date.now());
  const validPassword = account
    ? await verifyPassword(password, account.passwordSalt, account.passwordHash, pepper, account.passwordIterations)
    : await hashPassword(password, DUMMY_SALT, pepper).then(() => false);

  if (!account || locked || !validPassword) {
    if (account && !locked) {
      const previousFailures = account.lockedUntil && new Date(account.lockedUntil).getTime() <= Date.now() ? 0 : account.failedAttempts;
      const nextFailures = previousFailures + 1;
      const lockedUntil = nextFailures >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;
      await database.prepare(
        "UPDATE auth_accounts SET failed_attempts = ?, locked_until = ?, updated_at = CURRENT_TIMESTAMP WHERE email = ?",
      ).bind(nextFailures, lockedUntil, email).run();
    }
    return noStore({ error: GENERIC_LOGIN_ERROR }, { status: 401 });
  }

  await database.prepare(
    "UPDATE auth_accounts SET failed_attempts = 0, locked_until = NULL, updated_at = CURRENT_TIMESTAMP WHERE email = ?",
  ).bind(email).run();
  const session = await createPasswordSession(email);
  return withSessionCookie(noStore({
    authenticated: true,
    user: { email: account.email, displayName: account.displayName },
  }), session.cookie);
}
