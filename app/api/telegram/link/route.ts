import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../../chatgpt-auth";
import { isAdminEmail, sameOrigin } from "../../../../lib/auth-security";

type TelegramBindings = {
  DB: D1Database;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_BOT_USERNAME?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  ADMIN_EMAILS?: string;
};

function bindings() {
  return env as unknown as TelegramBindings;
}

function botUsername() {
  return bindings().TELEGRAM_BOT_USERNAME?.replace(/^@/, "") ?? null;
}

async function configureTelegramBot(requestUrl: string) {
  const config = bindings();
  const token = config.TELEGRAM_BOT_TOKEN;
  const webhookSecret = config.TELEGRAM_WEBHOOK_SECRET;
  if (!token || !webhookSecret) throw new Error("Telegram bot is not configured");
  const call = (method: string, body: Record<string, unknown>) => fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const webhookUrl = new URL("/api/telegram/webhook", requestUrl).toString();
  const responses = await Promise.all([
    call("setWebhook", { url: webhookUrl, secret_token: webhookSecret, allowed_updates: ["message", "callback_query"] }),
    call("setMyName", { name: "Meus Pilla" }),
    call("setMyDescription", { description: "Organize suas finanças pelo Telegram: compras, cartões, parcelas, contas recorrentes e comprovantes, tudo sincronizado com o Meus Pilla." }),
    call("setMyShortDescription", { short_description: "Seu assistente para registrar e organizar as finanças no Meus Pilla." }),
    call("setMyCommands", { commands: [
      { command: "start", description: "Iniciar e vincular sua conta" },
      { command: "compra", description: "Registrar uma nova compra" },
      { command: "ajuda", description: "Ver como usar o Meus Pilla" },
    ] }),
  ]);
  const results = await Promise.all(responses.map((response) => response.json().catch(() => null))) as Array<{ ok?: boolean } | null>;
  if (!responses.every((response) => response.ok) || !results.every((result) => result?.ok)) {
    throw new Error("Telegram rejected the bot configuration");
  }
}

async function requireApiUser() {
  const user = await getChatGPTUser();
  return user?.email ?? null;
}

export async function GET() {
  const email = await requireApiUser();
  if (!email) return Response.json({ error: "Sign in required" }, { status: 401 });
  const config = bindings();
  const link = await config.DB.prepare(
    "SELECT chat_id AS chatId, telegram_username AS telegramUsername, link_code AS linkCode, expires_at AS expiresAt FROM telegram_links WHERE user_email = ? LIMIT 1",
  ).bind(email).first<{ chatId: string | null; telegramUsername: string | null; linkCode: string | null; expiresAt: string | null }>();
  const expiresAt = link?.expiresAt ?? null;
  const linkCode = link?.linkCode && expiresAt && Date.parse(expiresAt) > Date.now()
    ? link.linkCode
    : null;
  return Response.json({
    configured: Boolean(config.TELEGRAM_BOT_TOKEN && config.TELEGRAM_WEBHOOK_SECRET && botUsername()),
    botUsername: botUsername(),
    linkedChatId: link?.chatId ?? null,
    linkedUsername: link?.telegramUsername ?? null,
    linkCode,
    expiresAt: linkCode ? expiresAt : null,
  });
}

export async function POST(request: Request) {
  const email = await requireApiUser();
  if (!email) return Response.json({ error: "Sign in required" }, { status: 401 });
  if (!sameOrigin(request)) return Response.json({ error: "Invalid origin" }, { status: 403 });
  if (!bindings().TELEGRAM_BOT_TOKEN || !bindings().TELEGRAM_WEBHOOK_SECRET || !botUsername()) {
    return Response.json({ error: "Telegram bot is not configured" }, { status: 503 });
  }
  // The bot is global: reconfiguring its webhook, name and commands is an
  // administrator action (ADMIN_EMAILS). Regular users only generate their
  // own link code against the already-configured bot.
  if (isAdminEmail(email, bindings().ADMIN_EMAILS)) {
    try {
      await configureTelegramBot(request.url);
    } catch {
      return Response.json({ error: "Não foi possível ativar o bot do Telegram. Tente novamente." }, { status: 502 });
    }
  }
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  let code = "";
  for (let attempt = 0; attempt < 10 && !code; attempt += 1) {
    const random = new Uint32Array(1);
    crypto.getRandomValues(random);
    const candidate = String(100000 + (random[0] % 900000));
    const clash = await bindings().DB.prepare(
      "SELECT user_email AS userEmail FROM telegram_links WHERE link_code = ? AND expires_at > ? AND user_email != ? LIMIT 1",
    ).bind(candidate, new Date().toISOString(), email).first<{ userEmail: string }>();
    if (!clash) code = candidate;
  }
  if (!code) return Response.json({ error: "Não foi possível gerar o código. Tente novamente." }, { status: 503 });
  await bindings().DB.prepare(
    `INSERT INTO telegram_links (user_email, link_code, expires_at)
     VALUES (?, ?, ?)
     ON CONFLICT(user_email) DO UPDATE SET link_code = excluded.link_code, expires_at = excluded.expires_at, updated_at = CURRENT_TIMESTAMP`,
  ).bind(email, code, expiresAt).run();
  return Response.json({ code, expiresAt, botUsername: botUsername() });
}

export async function DELETE(request: Request) {
  const email = await requireApiUser();
  if (!email) return Response.json({ error: "Sign in required" }, { status: 401 });
  if (!sameOrigin(request)) return Response.json({ error: "Invalid origin" }, { status: 403 });
  await bindings().DB.prepare(
    "UPDATE telegram_links SET chat_id = NULL, telegram_username = NULL, link_code = NULL, expires_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE user_email = ?",
  ).bind(email).run();
  return Response.json({ unlinked: true });
}
