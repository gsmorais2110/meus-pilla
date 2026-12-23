import {
  hashPassword,
  isValidEmail,
  normalizeDisplayName,
  normalizeEmail,
  parseSmallJson,
  PASSWORD_ITERATIONS,
  randomHex,
  sameOrigin,
  sha256Hex,
  validatePassword,
} from "../../../../lib/auth-security";
import { getPlatformUser } from "../../../chatgpt-auth";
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
  if (!isValidEmail(email)) return noStore({ error: "Informe um e-mail válido." }, { status: 400 });
  const password = typeof body.password === "string" ? body.password : "";
  const passwordError = validatePassword(password, email);
  if (passwordError) return noStore({ error: passwordError }, { status: 400 });
  if (!await consumeLoginRateLimit(request, `register:${email}`)) {
    return noStore({ error: "Muitas tentativas. Aguarde alguns minutos e tente novamente." }, { status: 429 });
  }

  // Financial data is keyed by e-mail, so a password account may only be
  // created for an e-mail whose ownership was just proven through the
  // platform sign-in (ChatGPT). Without this, whoever registered someone
  // else's e-mail first would gain password access to that person's data.
  // Existing accounts are unaffected: they keep logging in as before.
  const platformUser = await getPlatformUser();
  if (!platformUser || platformUser.email !== email) {
    return noStore({
      error: "Confirme que o e-mail é seu continuando com o ChatGPT e depois crie a senha para o mesmo e-mail.",
      code: "email_verification_required",
    }, { status: 403 });
  }

  const database = authBindings().DB;
  const existing = await database.prepare(
    "SELECT email FROM auth_accounts WHERE email = ? LIMIT 1",
  ).bind(email).first<{ email: string }>();
  if (existing) {
    return noStore({ error: "Esta conta já possui senha. Use a recuperação para alterá-la." }, { status: 409 });
  }

  let pepper: string;
  try {
    pepper = authPepper();
  } catch {
    return noStore({ error: "O login por senha ainda não foi ativado pelo administrador." }, { status: 503 });
  }
  const salt = randomHex(16);
  const passwordHash = await hashPassword(password, salt, pepper, PASSWORD_ITERATIONS);
  const displayName = normalizeDisplayName(body.displayName, platformUser.fullName ?? email.split("@")[0]);
  const recoveryCode = randomHex(16).toUpperCase().match(/.{1,4}/g)?.join("-") || randomHex(16).toUpperCase();
  const recoveryCodeHash = await sha256Hex(`${pepper}|${recoveryCode.replaceAll("-", "")}`);
  try {
    await database.prepare(
      `INSERT INTO auth_accounts (
        email, display_name, password_hash, password_salt, password_iterations,
        email_verified_at, verification_method, recovery_code_hash, failed_attempts, password_changed_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, 'chatgpt', ?, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
    ).bind(email, displayName, passwordHash, salt, PASSWORD_ITERATIONS, recoveryCodeHash).run();
  } catch {
    return noStore({ error: "Esta conta já possui senha. Use a recuperação para alterá-la." }, { status: 409 });
  }

  return noStore({
    saved: true,
    user: { email, displayName },
    verificationMethod: "chatgpt",
    recoveryCode,
  });
}
