import {
  clearSessionCookie,
  constantTimeEqual,
  hashPassword,
  normalizeDisplayName,
  normalizeEmail,
  parseSmallJson,
  PASSWORD_ITERATIONS,
  randomHex,
  sameOrigin,
  sha256Hex,
  validatePassword,
} from "../../../../lib/auth-security";
import { authBindings, authPepper, consumeLoginRateLimit, noStore } from "../shared";

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return noStore({ error: "Origem inválida." }, { status: 403 });
  let body: unknown;
  try {
    body = await parseSmallJson(request);
  } catch {
    return noStore({ error: "Solicitação inválida." }, { status: 400 });
  }
  if (!record(body)) return noStore({ error: "Solicitação inválida." }, { status: 400 });

  const email = normalizeEmail(body.email);
  if (!email) return noStore({ error: "Informe um e-mail válido." }, { status: 400 });
  if (!await consumeLoginRateLimit(request, `recover:${email}`)) {
    return noStore({ error: "Muitas tentativas. Aguarde 15 minutos e tente novamente." }, { status: 429 });
  }
  const recoveryCode = typeof body.recoveryCode === "string" ? body.recoveryCode.replace(/[^A-Fa-f0-9]/g, "").toUpperCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const confirmation = typeof body.confirmation === "string" ? body.confirmation : "";
  if (password !== confirmation) return noStore({ error: "As senhas não coincidem." }, { status: 400 });
  const passwordError = validatePassword(password, email);
  if (passwordError) return noStore({ error: passwordError }, { status: 400 });

  let pepper: string;
  try {
    pepper = authPepper();
  } catch {
    return noStore({ error: "A recuperação por senha ainda não foi ativada." }, { status: 503 });
  }
  const database = authBindings().DB;
  const account = await database.prepare(
    "SELECT recovery_code_hash AS recoveryCodeHash, display_name AS displayName FROM auth_accounts WHERE email = ? LIMIT 1",
  ).bind(email).first<{ recoveryCodeHash: string | null; displayName: string }>();
  const suppliedCodeHash = await sha256Hex(`${pepper}|${recoveryCode}`);
  if (!account?.recoveryCodeHash || !constantTimeEqual(account.recoveryCodeHash, suppliedCodeHash)) {
    return noStore({ error: "E-mail ou código de recuperação inválido." }, { status: 400 });
  }
  const salt = randomHex(16);
  const passwordHash = await hashPassword(password, salt, pepper, PASSWORD_ITERATIONS);
  const displayName = normalizeDisplayName(body.displayName, account.displayName);
  const nextRecoveryCode = randomHex(16).toUpperCase().match(/.{1,4}/g)?.join("-") || randomHex(16).toUpperCase();
  const nextRecoveryCodeHash = await sha256Hex(`${pepper}|${nextRecoveryCode.replaceAll("-", "")}`);
  await database.batch([
    database.prepare(
      `UPDATE auth_accounts SET
        display_name = ?,
        password_hash = ?,
        password_salt = ?,
        password_iterations = ?,
        verification_method = 'recovery_code',
        recovery_code_hash = ?,
        failed_attempts = 0,
        locked_until = NULL,
        password_changed_at = CURRENT_TIMESTAMP,
       updated_at = CURRENT_TIMESTAMP
       WHERE email = ?`,
    ).bind(displayName, passwordHash, salt, PASSWORD_ITERATIONS, nextRecoveryCodeHash, email),
    database.prepare("DELETE FROM auth_sessions WHERE user_email = ?").bind(email),
  ]);

  const response = noStore({
    saved: true,
    message: "Senha atualizada. Guarde o novo código e entre novamente.",
    recoveryCode: nextRecoveryCode,
  });
  response.headers.append("set-cookie", clearSessionCookie());
  return response;
}
