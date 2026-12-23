import { env } from "cloudflare:workers";
import { parseFinanceMessage } from "../../../../lib/finance-message-parser";

type TelegramBindings = {
  DB: D1Database;
  RECEIPTS?: R2Bucket;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
};

type TelegramMessage = {
  message_id: number;
  text?: string;
  caption?: string;
  chat: { id: number; type: string; username?: string };
  from?: { username?: string };
  photo?: Array<{ file_id: string; file_size?: number; width: number; height: number }>;
  document?: { file_id: string; file_name?: string; mime_type?: string; file_size?: number };
};

type TelegramCallbackQuery = {
  id: string;
  data?: string;
  from?: { username?: string };
  message?: TelegramMessage;
};

type InlineButton = {
  text: string;
  callback_data: string;
};

type FlowState =
  | "awaiting_payment_method"
  | "awaiting_card"
  | "awaiting_value"
  | "awaiting_installments"
  | "awaiting_interest"
  | "awaiting_description"
  | "awaiting_content"
  | "awaiting_receipt"
  | "processing_receipt"
  | "awaiting_confirmation"
  | "processing_confirmation";

type PurchaseFlow = {
  state: FlowState;
  isCard: number | null;
  cardClientId: string | null;
  cardName: string | null;
  amountCents: number | null;
  description: string | null;
  installments: number | null;
  monthlyInterest: number | null;
  receiptKey: string | null;
  receiptName: string | null;
  receiptContentType: string | null;
};

type UserCard = {
  clientId: string;
  name: string;
  holderName: string;
  last4: string;
  color: string;
};

type ReceiptAttachment = {
  fileId: string;
  fileName: string;
  contentType: string;
  fileSize: number | null;
};

function bindings() {
  return env as unknown as TelegramBindings;
}

function safeEqual(left: string, right: string) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
}

function normalize(value: string) {
  return value.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
}

const LINK_CODE_MAX_FAILURES = 5;
const LINK_CODE_WINDOW_SECONDS = 15 * 60;

async function linkAttemptKeyHash(chatId: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`telegram-link:${chatId}`));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

// The 6-digit link code is short, so guessing must be throttled per chat:
// after a few failures the chat is refused for the rest of the window,
// even if it later sends the right code.
async function linkAttemptsBlocked(database: D1Database, chatId: string) {
  const keyHash = await linkAttemptKeyHash(chatId);
  const now = Math.floor(Date.now() / 1000);
  const existing = await database.prepare(
    "SELECT window_started_at AS windowStartedAt, attempts FROM auth_rate_limits WHERE key_hash = ? LIMIT 1",
  ).bind(keyHash).first<{ windowStartedAt: number; attempts: number }>();
  return Boolean(existing && existing.windowStartedAt > now - LINK_CODE_WINDOW_SECONDS && existing.attempts >= LINK_CODE_MAX_FAILURES);
}

async function recordFailedLinkAttempt(database: D1Database, chatId: string) {
  const keyHash = await linkAttemptKeyHash(chatId);
  const now = Math.floor(Date.now() / 1000);
  const existing = await database.prepare(
    "SELECT window_started_at AS windowStartedAt FROM auth_rate_limits WHERE key_hash = ? LIMIT 1",
  ).bind(keyHash).first<{ windowStartedAt: number }>();
  if (!existing || existing.windowStartedAt <= now - LINK_CODE_WINDOW_SECONDS) {
    await database.prepare(
      `INSERT INTO auth_rate_limits (key_hash, window_started_at, attempts, updated_at)
       VALUES (?, ?, 1, CURRENT_TIMESTAMP)
       ON CONFLICT(key_hash) DO UPDATE SET window_started_at = excluded.window_started_at, attempts = 1, updated_at = CURRENT_TIMESTAMP`,
    ).bind(keyHash, now).run();
    return;
  }
  await database.prepare(
    "UPDATE auth_rate_limits SET attempts = attempts + 1, updated_at = CURRENT_TIMESTAMP WHERE key_hash = ?",
  ).bind(keyHash).run();
}

async function clearLinkAttempts(database: D1Database, chatId: string) {
  await database.prepare("DELETE FROM auth_rate_limits WHERE key_hash = ?").bind(await linkAttemptKeyHash(chatId)).run();
}

async function claimTelegramUpdate(database: D1Database, chatId: string, updateId: number | undefined) {
  if (!Number.isSafeInteger(updateId)) return true;
  const result = await database.prepare(
    `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
     WHERE CAST(app_settings.value AS INTEGER) < CAST(excluded.value AS INTEGER)`,
  ).bind(`telegram_last_update:${chatId}`, String(updateId)).run();
  return Number(result.meta?.changes ?? 0) > 0;
}

async function advanceFlow(statement: { run(): Promise<{ meta?: { changes?: number } }> }) {
  const result = await statement.run();
  return Number(result.meta?.changes ?? 0) > 0;
}

async function sendMessage(
  chatId: string,
  text: string,
  options: { keyboard?: string[][]; inlineKeyboard?: InlineButton[][]; removeKeyboard?: boolean; html?: boolean } = {},
) {
  const token = bindings().TELEGRAM_BOT_TOKEN;
  if (!token) return;
  const replyMarkup = options.inlineKeyboard
    ? { inline_keyboard: options.inlineKeyboard }
    : options.keyboard
      ? { keyboard: options.keyboard, resize_keyboard: true, one_time_keyboard: true }
      : options.removeKeyboard ? { remove_keyboard: true } : undefined;
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      reply_markup: replyMarkup,
      ...(options.html ? { parse_mode: "HTML" } : {}),
    }),
  }).catch(() => undefined);
}

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

async function sendCard(chatId: string, title: string, lines: string[], inlineKeyboard?: InlineButton[][]) {
  const text = [`<b>${escapeHtml(title)}</b>`, "", ...lines.map(escapeHtml)].join("\n");
  await sendMessage(chatId, text, { html: true, inlineKeyboard });
}

async function sendCardPhoto(chatId: string, requestUrl: string, card: UserCard, selected = false) {
  const token = bindings().TELEGRAM_BOT_TOKEN;
  if (!token) return false;
  const theme = encodeURIComponent(card.color || "violet");
  const photo = new URL(`/api/telegram/card-cover?theme=${theme}`, requestUrl).toString();
  const caption = [
    `<b>${escapeHtml(card.name)}</b>`,
    card.holderName ? `Titular: ${escapeHtml(card.holderName)}` : "",
    `Final •••• ${escapeHtml(card.last4)}`,
    selected ? "Cartão selecionado. Agora digite apenas o valor da compra." : "Toque abaixo para usar este cartão.",
  ].filter(Boolean).join("\n");
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        photo,
        caption,
        parse_mode: "HTML",
        ...(selected ? {} : { reply_markup: { inline_keyboard: [[{ text: "Selecionar este cartão", callback_data: `pcard:${card.clientId}` }]] } }),
      }),
    });
    const result = await response.json().catch(() => null) as { ok?: boolean } | null;
    return response.ok && Boolean(result?.ok);
  } catch {
    return false;
  }
}

async function answerCallbackQuery(callbackQueryId: string) {
  const token = bindings().TELEGRAM_BOT_TOKEN;
  if (!token) return;
  await fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ callback_query_id: callbackQueryId }),
  }).catch(() => undefined);
}

async function clearInlineKeyboard(chatId: string, messageId: number) {
  const token = bindings().TELEGRAM_BOT_TOKEN;
  if (!token) return;
  await fetch(`https://api.telegram.org/bot${token}/editMessageReplyMarkup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, message_id: messageId, reply_markup: { inline_keyboard: [] } }),
  }).catch(() => undefined);
}

function confirmationText(parsed: ReturnType<typeof parseFinanceMessage>) {
  const amount = formatCurrency(parsed.amountCents);
  if (parsed.kind === "recurring") return `Conta recorrente registrada: ${parsed.description} — ${amount}, vencimento dia ${parsed.dueDay ?? 10}.`;
  if (parsed.kind === "card_purchase") return `Compra no cartão registrada: ${parsed.description} — ${amount} em ${parsed.installments}x.`;
  return `${parsed.transactionType === "income" ? "Receita" : "Despesa"} registrada: ${parsed.description} — ${amount}.`;
}

function isPurchaseIntent(message: string) {
  return /\b(?:compra|comprei|comprar|gastei|pedido)\b/i.test(message);
}

function parsePurchaseAmount(message: string) {
  const match = message.trim().match(/^(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)$/i);
  if (!match) return null;
  const hasThousandsSeparator = /^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(match[1]);
  const normalized = hasThousandsSeparator || match[1].includes(",")
    ? match[1].replaceAll(".", "").replace(",", ".")
    : match[1];
  const amount = Number(normalized);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return Math.round(amount * 100);
}

function parseInstallments(message: string) {
  const match = normalize(message).match(/^(?:em\s*)?(\d{1,2})\s*x?$/);
  const installments = Number(match?.[1]);
  return Number.isInteger(installments) && installments >= 1 && installments <= 24 ? installments : null;
}

function parseInterest(message: string) {
  const value = normalize(message);
  if (/^(?:sem juros|nao|nenhum)$/.test(value)) return 0;
  const match = value.match(/^(\d+(?:[.,]\d+)?)\s*%?$/);
  if (!match) return null;
  const interest = Number(match[1].replace(",", "."));
  return Number.isFinite(interest) && interest >= 0 && interest <= 100 ? interest : null;
}

function formatCurrency(amountCents: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(amountCents / 100);
}

function isYes(message: string) {
  return /^(?:sim|s|confirmar|confirmo|prosseguir|pode|cartao|credito)$/.test(normalize(message));
}

function isNo(message: string) {
  return /^(?:nao|n|cancelar|cancela|pix|dinheiro|debito)$/.test(normalize(message));
}

function isSkip(message: string) {
  return /^(?:pular|nao|n|sem comprovante|prosseguir)$/.test(normalize(message));
}

async function getUserCards(database: D1Database, userEmail: string) {
  const result = await database.prepare(
    "SELECT client_id AS clientId, name, holder_name AS holderName, last4, color FROM user_cards WHERE user_email = ? ORDER BY id ASC",
  ).bind(userEmail).all<UserCard>();
  return result.results;
}

function cardThemeEmoji(color: string) {
  if (["nubank", "violet"].includes(color)) return "🟪";
  if (["inter", "itau", "orange"].includes(color)) return "🟧";
  if (["bradesco", "santander", "red"].includes(color)) return "🟥";
  if (["caixa", "blue"].includes(color)) return "🟦";
  if (["bb", "yellow"].includes(color)) return "🟨";
  if (["c6", "black"].includes(color)) return "⬛";
  if (["picpay", "green"].includes(color)) return "🟩";
  return "💳";
}

async function askForCard(chatId: string, cards: UserCard[]) {
  if (!cards.length) {
    await sendCard(chatId, "⚠️ Nenhum cartão cadastrado", [
      "Cadastre um cartão no painel do Meus Pilla e depois responda aqui novamente.",
    ]);
    return;
  }
  const lines = cards.map((card, index) => `${index + 1}. ${cardThemeEmoji(card.color)} ${card.name} •••• ${card.last4}${card.holderName ? ` — ${card.holderName}` : ""}`);
  const buttons = cards.map((card) => [{
    text: `${cardThemeEmoji(card.color)} ${card.name} •••• ${card.last4}`,
    callback_data: `pcard:${card.clientId}`,
  }]);
  await sendCard(chatId, "💳 Escolha o cartão", [...lines, "Toque no cartão que deseja usar."], buttons);
}

function selectCard(message: string, cards: UserCard[]) {
  if (message.startsWith("__card:")) return cards.find((card) => card.clientId === message.slice(7)) ?? null;
  const numberMatch = message.trim().match(/^(\d{1,2})(?:\.|\s|$)/);
  if (numberMatch) return cards[Number(numberMatch[1]) - 1] ?? null;
  const normalized = normalize(message);
  return cards.find((card) => normalize(card.name) === normalized || card.last4 === normalized) ?? null;
}

function pickReceipt(message: TelegramMessage): ReceiptAttachment | null {
  if (message.document) {
    const contentType = message.document.mime_type ?? "application/octet-stream";
    if (contentType !== "application/pdf" && !contentType.startsWith("image/")) return null;
    return {
      fileId: message.document.file_id,
      fileName: message.document.file_name ?? (contentType === "application/pdf" ? "comprovante.pdf" : "comprovante.jpg"),
      contentType,
      fileSize: message.document.file_size ?? null,
    };
  }
  const photo = message.photo?.at(-1);
  return photo ? {
    fileId: photo.file_id,
    fileName: `comprovante-${Date.now()}.jpg`,
    contentType: "image/jpeg",
    fileSize: photo.file_size ?? null,
  } : null;
}

async function storeReceipt(chatId: string, attachment: ReceiptAttachment) {
  const token = bindings().TELEGRAM_BOT_TOKEN;
  const bucket = bindings().RECEIPTS;
  if (!token || !bucket) throw new Error("Receipt storage unavailable");
  if (attachment.fileSize && attachment.fileSize > 8 * 1024 * 1024) throw new Error("Receipt too large");

  const fileInfoResponse = await fetch(`https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(attachment.fileId)}`);
  const fileInfo = await fileInfoResponse.json() as { ok?: boolean; result?: { file_path?: string } };
  if (!fileInfo.ok || !fileInfo.result?.file_path) throw new Error("Telegram file unavailable");
  const fileResponse = await fetch(`https://api.telegram.org/file/bot${token}/${fileInfo.result.file_path}`);
  if (!fileResponse.ok) throw new Error("Telegram file download failed");
  const bytes = await fileResponse.arrayBuffer();
  if (bytes.byteLength > 8 * 1024 * 1024) throw new Error("Receipt too large");

  const key = `telegram/${chatId}/${crypto.randomUUID()}`;
  await bucket.put(key, bytes, { httpMetadata: { contentType: attachment.contentType } });
  return { key, name: attachment.fileName.slice(0, 120), contentType: attachment.contentType };
}

async function deletePendingReceipt(flow: PurchaseFlow | null) {
  if (flow?.receiptKey && bindings().RECEIPTS) await bindings().RECEIPTS.delete(flow.receiptKey).catch(() => undefined);
}

async function sendPurchaseSummary(chatId: string, flow: PurchaseFlow) {
  const lines = [
    `Pagamento: ${flow.isCard ? `Cartão — ${flow.cardName ?? "cartão selecionado"}` : "Fora do cartão"}`,
    `Valor: ${formatCurrency(flow.amountCents ?? 0)}`,
  ];
  if (flow.isCard) {
    lines.push(`Parcelas: ${flow.installments ?? 1}x`);
    lines.push(`Juros: ${flow.monthlyInterest ? `${flow.monthlyInterest}% ao mês` : "sem juros"}`);
  }
  lines.push(`Motivo: ${flow.description ?? "Compra"}`);
  lines.push(`Comprovante: ${flow.receiptName ?? "não adicionado"}`);
  lines.push("Confira os dados antes de confirmar.");
  await sendCard(chatId, "🧾 Resumo da compra", lines, [[
    { text: "✅ Confirmar", callback_data: "pconfirm:yes" },
    { text: "❌ Cancelar", callback_data: "pconfirm:no" },
  ]]);
}

export async function POST(request: Request) {
  const secret = bindings().TELEGRAM_WEBHOOK_SECRET;
  const receivedSecret = request.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!secret || !safeEqual(secret, receivedSecret)) return Response.json({ error: "Invalid secret" }, { status: 401 });
  const database = bindings().DB;
  const update = await request.json() as { update_id?: number; message?: TelegramMessage; callback_query?: TelegramCallbackQuery };
  const callbackQuery = update.callback_query;
  const message = update.message ?? callbackQuery?.message;
  if (!message || message.chat.type !== "private") return Response.json({ received: true });
  const chatId = String(message.chat.id);
  if (!await claimTelegramUpdate(database, chatId, update.update_id)) return Response.json({ received: true, duplicate: true });
  let body = (message.text ?? message.caption ?? "").trim();
  let callbackCleanup: Promise<unknown> = Promise.resolve();
  if (callbackQuery?.data) {
    const callbackData = callbackQuery.data;
    if (callbackData === "ppay:card") body = "sim";
    else if (callbackData === "ppay:other") body = "não";
    else if (callbackData.startsWith("pcard:")) body = `__card:${callbackData.slice(6)}`;
    else if (callbackData.startsWith("pinst:")) body = callbackData.slice(6);
    else if (callbackData === "pinterest:0") body = "sem juros";
    else if (callbackData === "preceipt:skip") body = "pular";
    else if (callbackData === "pconfirm:yes") body = "sim";
    else if (callbackData === "pconfirm:no") body = "não";
    callbackCleanup = Promise.all([
      answerCallbackQuery(callbackQuery.id),
      clearInlineKeyboard(String(message.chat.id), message.message_id),
    ]);
  }

  const telegramUsername = callbackQuery?.from?.username ?? message.from?.username ?? message.chat.username ?? null;
  const now = new Date().toISOString();
  const linkMatch = body.match(/^(?:vincular\s+|\/start(?:@\w+)?\s+)(\d{6})$/i);

  if (linkMatch) {
    if (await linkAttemptsBlocked(database, chatId)) {
      await sendCard(chatId, "⚠️ Muitas tentativas", ["Aguarde 15 minutos, gere um novo código no Meus Pilla e tente de novo."]);
      return Response.json({ received: true });
    }
    const link = await database.prepare(
      "SELECT user_email AS userEmail FROM telegram_links WHERE link_code = ? AND expires_at > ? LIMIT 1",
    ).bind(linkMatch[1], now).first<{ userEmail: string }>();
    if (!link) {
      await recordFailedLinkAttempt(database, chatId);
      await sendCard(chatId, "⚠️ Código inválido", ["Este código expirou ou não é válido.", "Gere um novo código no Meus Pilla."]);
      return Response.json({ received: true });
    }
    await clearLinkAttempts(database, chatId);
    await database.batch([
      database.prepare("UPDATE telegram_links SET chat_id = NULL, telegram_username = NULL, updated_at = CURRENT_TIMESTAMP WHERE chat_id = ? AND user_email != ?").bind(chatId, link.userEmail),
      database.prepare("UPDATE telegram_links SET chat_id = ?, telegram_username = ?, link_code = NULL, expires_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE user_email = ?").bind(chatId, telegramUsername, link.userEmail),
    ]);
    await sendCard(chatId, "✅ Telegram conectado", [
      "Esta conversa agora está vinculada ao Meus Pilla.",
      "Para registrar uma compra passo a passo, envie: compra, comprei, gastei, quero comprar ou vou comprar.",
    ]);
    return Response.json({ received: true });
  }

  if (/^\/(?:start|ajuda)(?:@\w+)?$/i.test(body)) {
    await sendCard(chatId, "👋 Bem-vindo ao Meus Pilla", [
      "Abra Integrações no Meus Pilla para conectar esta conversa.",
      "Depois, envie: compra, comprei, gastei, quero comprar ou vou comprar.",
    ]);
    return Response.json({ received: true });
  }

  const link = await database.prepare(
    `SELECT COALESCE(g.owner_email, tl.user_email) AS userEmail,
      tl.user_email AS sourceUserEmail,
      m.role AS role,
      COALESCE(NULLIF(tl.telegram_username, ''), m.display_name, 'Telegram') AS sourceName
     FROM telegram_links tl
     LEFT JOIN finance_group_members m ON m.user_email = tl.user_email
     LEFT JOIN finance_groups g ON g.id = m.group_id
     WHERE tl.chat_id = ? LIMIT 1`,
  ).bind(chatId).first<{ userEmail: string; sourceUserEmail: string; sourceName: string; role: string | null }>();
  if (!link) {
    await callbackCleanup;
    await sendCard(chatId, "🔗 Conversa não vinculada", ["Gere o código em Integrações no Meus Pilla e envie-o aqui."]);
    return Response.json({ received: true });
  }
  if (link.role === "viewer") {
    await callbackCleanup;
    await sendCard(chatId, "👀 Somente leitura", ["Você participa do painel compartilhado como somente leitura.", "Peça ao responsável para liberar a edição em Integrações."]);
    return Response.json({ received: true });
  }

  const purchaseFlow = await database.prepare(
    `SELECT state, is_card AS isCard, card_client_id AS cardClientId, card_name AS cardName,
      amount_cents AS amountCents, description, installments, monthly_interest AS monthlyInterest,
      receipt_key AS receiptKey, receipt_name AS receiptName, receipt_content_type AS receiptContentType
     FROM telegram_purchase_flows WHERE chat_id = ? LIMIT 1`,
  ).bind(chatId).first<PurchaseFlow>();
  await callbackCleanup;

  if (purchaseFlow && /^\/(?:cancelar|cancel)(?:@\w+)?$/i.test(body)) {
    await deletePendingReceipt(purchaseFlow);
    await database.prepare("DELETE FROM telegram_purchase_flows WHERE chat_id = ?").bind(chatId).run();
    await sendCard(chatId, "❌ Compra cancelada", ["Quando quiser começar novamente, envie: compra."]);
    return Response.json({ received: true });
  }

  if (purchaseFlow?.state === "processing_receipt" || purchaseFlow?.state === "processing_confirmation") {
    await sendCard(chatId, "⏳ Só um instante", [
      purchaseFlow.state === "processing_receipt" ? "Ainda estou salvando o comprovante anterior." : "Ainda estou concluindo a compra anterior.",
      "Não é necessário enviar a informação novamente.",
    ]);
    return Response.json({ received: true, processing: true });
  }

  if (purchaseFlow?.state === "awaiting_payment_method") {
    if (isYes(body)) {
      const advanced = await advanceFlow(database.prepare(
        "UPDATE telegram_purchase_flows SET state = 'awaiting_card', is_card = 1, updated_at = CURRENT_TIMESTAMP WHERE chat_id = ? AND state = 'awaiting_payment_method'",
      ).bind(chatId));
      if (!advanced) return Response.json({ received: true, stale: true });
      const cards = await getUserCards(database, link.userEmail);
      await askForCard(chatId, cards);
      return Response.json({ received: true });
    }
    if (isNo(body)) {
      const advanced = await advanceFlow(database.prepare(
        "UPDATE telegram_purchase_flows SET state = 'awaiting_value', is_card = 0, updated_at = CURRENT_TIMESTAMP WHERE chat_id = ? AND state = 'awaiting_payment_method'",
      ).bind(chatId));
      if (!advanced) return Response.json({ received: true, stale: true });
      await sendCard(chatId, "💰 Valor da compra", ["Digite apenas o valor.", "Exemplo: 89,90"]);
      return Response.json({ received: true });
    }
    await sendCard(chatId, "💳 Forma de pagamento", ["A compra foi no cartão?"], [[
      { text: "💳 Sim, no cartão", callback_data: "ppay:card" },
      { text: "💵 Não", callback_data: "ppay:other" },
    ]]);
    return Response.json({ received: true });
  }

  if (purchaseFlow?.state === "awaiting_card") {
    const cards = await getUserCards(database, link.userEmail);
    const selectedCard = selectCard(body, cards);
    if (!selectedCard) {
      await askForCard(chatId, cards);
      return Response.json({ received: true });
    }
    const advanced = await advanceFlow(database.prepare(
      "UPDATE telegram_purchase_flows SET state = 'awaiting_value', card_client_id = ?, card_name = ?, updated_at = CURRENT_TIMESTAMP WHERE chat_id = ? AND state = 'awaiting_card'",
    ).bind(selectedCard.clientId, selectedCard.name, chatId));
    if (!advanced) return Response.json({ received: true, stale: true });
    const photoSent = await sendCardPhoto(chatId, request.url, selectedCard, true);
    if (!photoSent) {
      await sendCard(chatId, "💰 Valor da compra", [`Cartão: ${selectedCard.name} •••• ${selectedCard.last4}`, selectedCard.holderName ? `Titular: ${selectedCard.holderName}` : "", "Digite apenas o valor.", "Exemplo: 89,90"].filter(Boolean));
    }
    return Response.json({ received: true });
  }

  if (purchaseFlow?.state === "awaiting_value") {
    const amountCents = parsePurchaseAmount(body);
    if (amountCents === null) {
      await sendCard(chatId, "⚠️ Valor inválido", ["Informe apenas um valor válido.", "Exemplo: 89,90"]);
      return Response.json({ received: true });
    }
    const nextState = purchaseFlow.isCard ? "awaiting_installments" : "awaiting_description";
    const advanced = await advanceFlow(database.prepare(
      "UPDATE telegram_purchase_flows SET state = ?, amount_cents = ?, updated_at = CURRENT_TIMESTAMP WHERE chat_id = ? AND state = 'awaiting_value'",
    ).bind(nextState, amountCents, chatId));
    if (!advanced) return Response.json({ received: true, stale: true });
    if (purchaseFlow.isCard) {
      await sendCard(chatId, "🔢 Parcelamento", ["Em quantas vezes?", "Escolha uma opção ou digite um número de 1 a 24."], [
        [
          { text: "1x", callback_data: "pinst:1" },
          { text: "2x", callback_data: "pinst:2" },
          { text: "3x", callback_data: "pinst:3" },
        ],
        [
          { text: "6x", callback_data: "pinst:6" },
          { text: "12x", callback_data: "pinst:12" },
          { text: "24x", callback_data: "pinst:24" },
        ],
      ]);
    } else {
      await sendCard(chatId, "📝 Motivo da compra", ["Descreva o que foi comprado."]);
    }
    return Response.json({ received: true });
  }

  if (purchaseFlow?.state === "awaiting_installments") {
    const installments = parseInstallments(body);
    if (installments === null) {
      await sendCard(chatId, "⚠️ Parcelamento inválido", ["Informe somente a quantidade de parcelas, de 1 a 24.", "Exemplo: 10"]);
      return Response.json({ received: true });
    }
    const advanced = await advanceFlow(database.prepare(
      "UPDATE telegram_purchase_flows SET state = 'awaiting_interest', installments = ?, updated_at = CURRENT_TIMESTAMP WHERE chat_id = ? AND state = 'awaiting_installments'",
    ).bind(installments, chatId));
    if (!advanced) return Response.json({ received: true, stale: true });
    await sendCard(chatId, "📈 Juros mensais", ["Digite a porcentagem mensal ou escolha sem juros.", "Exemplo: 1,49%"], [[
      { text: "✨ Sem juros", callback_data: "pinterest:0" },
    ]]);
    return Response.json({ received: true });
  }

  if (purchaseFlow?.state === "awaiting_interest") {
    const interest = parseInterest(body);
    if (interest === null) {
      await sendCard(chatId, "⚠️ Juros inválidos", ["Informe somente o juros mensal.", "Exemplo: 1,5% ou sem juros."], [[
        { text: "✨ Sem juros", callback_data: "pinterest:0" },
      ]]);
      return Response.json({ received: true });
    }
    const advanced = await advanceFlow(database.prepare(
      "UPDATE telegram_purchase_flows SET state = 'awaiting_description', monthly_interest = ?, updated_at = CURRENT_TIMESTAMP WHERE chat_id = ? AND state = 'awaiting_interest'",
    ).bind(interest, chatId));
    if (!advanced) return Response.json({ received: true, stale: true });
    await sendCard(chatId, "📝 Motivo da compra", ["Descreva o que foi comprado."]);
    return Response.json({ received: true });
  }

  if (purchaseFlow?.state === "awaiting_description" || purchaseFlow?.state === "awaiting_content") {
    if (!body) {
      await sendCard(chatId, "📝 Motivo da compra", ["Descreva o que foi comprado."]);
      return Response.json({ received: true });
    }
    const advanced = await advanceFlow(database.prepare(
      "UPDATE telegram_purchase_flows SET state = 'awaiting_receipt', description = ?, updated_at = CURRENT_TIMESTAMP WHERE chat_id = ? AND state IN ('awaiting_description', 'awaiting_content')",
    ).bind(body.slice(0, 180), chatId));
    if (!advanced) return Response.json({ received: true, stale: true });
    await sendCard(chatId, "📎 Comprovante opcional", [
      "Envie uma foto ou PDF do comprovante.",
      "O arquivo pode ter até 8 MB.",
    ], [[{ text: "Pular comprovante", callback_data: "preceipt:skip" }]]);
    return Response.json({ received: true });
  }

  if (purchaseFlow?.state === "awaiting_receipt") {
    const attachment = pickReceipt(message);
    if (attachment) {
      const claimed = await advanceFlow(database.prepare(
        "UPDATE telegram_purchase_flows SET state = 'processing_receipt', updated_at = CURRENT_TIMESTAMP WHERE chat_id = ? AND state = 'awaiting_receipt'",
      ).bind(chatId));
      if (!claimed) return Response.json({ received: true, stale: true });
      try {
        const receipt = await storeReceipt(chatId, attachment);
        await database.prepare(
          `UPDATE telegram_purchase_flows SET state = 'awaiting_confirmation', receipt_key = ?, receipt_name = ?,
            receipt_content_type = ?, updated_at = CURRENT_TIMESTAMP WHERE chat_id = ? AND state = 'processing_receipt'`,
        ).bind(receipt.key, receipt.name, receipt.contentType, chatId).run();
        await sendPurchaseSummary(chatId, { ...purchaseFlow, receiptKey: receipt.key, receiptName: receipt.name, receiptContentType: receipt.contentType });
      } catch (error) {
        await database.prepare(
          "UPDATE telegram_purchase_flows SET state = 'awaiting_receipt', updated_at = CURRENT_TIMESTAMP WHERE chat_id = ? AND state = 'processing_receipt'",
        ).bind(chatId).run();
        const tooLarge = error instanceof Error && error.message === "Receipt too large";
        await sendCard(chatId, tooLarge ? "⚠️ Arquivo muito grande" : "⚠️ Não consegui salvar", [
          tooLarge ? "O comprovante deve ter no máximo 8 MB." : "Tente enviar o comprovante novamente.",
          "Você também pode continuar sem o arquivo.",
        ], [[{ text: "Pular comprovante", callback_data: "preceipt:skip" }]]);
      }
      return Response.json({ received: true });
    }
    if (isSkip(body)) {
      const advanced = await advanceFlow(database.prepare(
        "UPDATE telegram_purchase_flows SET state = 'awaiting_confirmation', updated_at = CURRENT_TIMESTAMP WHERE chat_id = ? AND state = 'awaiting_receipt'",
      ).bind(chatId));
      if (!advanced) return Response.json({ received: true, stale: true });
      await sendPurchaseSummary(chatId, purchaseFlow);
      return Response.json({ received: true });
    }
    await sendCard(chatId, "📎 Comprovante opcional", ["Envie uma foto ou PDF.", "Para continuar sem arquivo, use o botão abaixo."], [[
      { text: "Pular comprovante", callback_data: "preceipt:skip" },
    ]]);
    return Response.json({ received: true });
  }

  if (purchaseFlow?.state === "awaiting_confirmation") {
    if (isNo(body)) {
      const claimed = await advanceFlow(database.prepare(
        "UPDATE telegram_purchase_flows SET state = 'processing_confirmation', updated_at = CURRENT_TIMESTAMP WHERE chat_id = ? AND state = 'awaiting_confirmation'",
      ).bind(chatId));
      if (!claimed) return Response.json({ received: true, stale: true });
      await deletePendingReceipt(purchaseFlow);
      await database.prepare("DELETE FROM telegram_purchase_flows WHERE chat_id = ? AND state = 'processing_confirmation'").bind(chatId).run();
      await sendCard(chatId, "❌ Compra cancelada", ["Nenhum lançamento foi criado."]);
      return Response.json({ received: true });
    }
    if (!isYes(body)) {
      await sendCard(chatId, "🧾 Confirmar compra", ["Deseja prosseguir com este lançamento?"], [[
        { text: "✅ Confirmar", callback_data: "pconfirm:yes" },
        { text: "❌ Cancelar", callback_data: "pconfirm:no" },
      ]]);
      return Response.json({ received: true });
    }

    const claimed = await advanceFlow(database.prepare(
      "UPDATE telegram_purchase_flows SET state = 'processing_confirmation', updated_at = CURRENT_TIMESTAMP WHERE chat_id = ? AND state = 'awaiting_confirmation'",
    ).bind(chatId));
    if (!claimed) return Response.json({ received: true, stale: true });
    const amountCents = purchaseFlow.amountCents ?? 0;
    const description = purchaseFlow.description ?? "Compra via Telegram";
    const parsedPurchase = parseFinanceMessage(`Gastei ${(amountCents / 100).toFixed(2).replace(".", ",")} ${description}`);
    const kind = purchaseFlow.isCard ? "card_purchase" : "transaction";
    await database.batch([
      database.prepare(
        `INSERT OR IGNORE INTO telegram_entries
          (user_email, chat_id, message_id, kind, description, amount_cents, transaction_type, category,
           installments, monthly_interest, due_day, card_client_id, card_name, receipt_key, receipt_name,
           receipt_content_type, source_user_email, source_name, raw_message)
         VALUES (?, ?, ?, ?, ?, ?, 'expense', ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        link.userEmail,
        chatId,
        String(message.message_id),
        kind,
        description,
        amountCents,
        parsedPurchase.category,
        purchaseFlow.isCard ? purchaseFlow.installments ?? 1 : 1,
        purchaseFlow.isCard ? purchaseFlow.monthlyInterest ?? 0 : 0,
        purchaseFlow.cardClientId,
        purchaseFlow.cardName,
        purchaseFlow.receiptKey,
        purchaseFlow.receiptName,
        purchaseFlow.receiptContentType,
        link.sourceUserEmail,
        link.sourceName,
        `Compra: ${description}`,
      ),
      database.prepare("DELETE FROM telegram_purchase_flows WHERE chat_id = ? AND state = 'processing_confirmation'").bind(chatId),
    ]);
    const confirmation = purchaseFlow.isCard
      ? `Compra registrada no cartão ${purchaseFlow.cardName}: ${description} — ${formatCurrency(amountCents)} em ${purchaseFlow.installments ?? 1}x.`
      : `Compra registrada: ${description} — ${formatCurrency(amountCents)}.`;
    await sendCard(chatId, "✅ Compra registrada", [confirmation, purchaseFlow.receiptName ? `Comprovante: ${purchaseFlow.receiptName}` : "Sem comprovante."]);
    return Response.json({ received: true });
  }

  if (body && isPurchaseIntent(body)) {
    await database.prepare(
      `INSERT INTO telegram_purchase_flows
        (chat_id, user_email, state, is_card, card_client_id, card_name, amount_cents, description,
         installments, monthly_interest, receipt_key, receipt_name, receipt_content_type)
       VALUES (?, ?, 'awaiting_payment_method', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL)
       ON CONFLICT(chat_id) DO UPDATE SET user_email = excluded.user_email, state = 'awaiting_payment_method',
         is_card = NULL, card_client_id = NULL, card_name = NULL, amount_cents = NULL, description = NULL,
         installments = NULL, monthly_interest = NULL, receipt_key = NULL, receipt_name = NULL,
         receipt_content_type = NULL, updated_at = CURRENT_TIMESTAMP`,
    ).bind(chatId, link.userEmail).run();
    await sendCard(chatId, "🛍️ Nova compra", ["A compra foi no cartão?"], [[
      { text: "💳 Sim, no cartão", callback_data: "ppay:card" },
      { text: "💵 Não", callback_data: "ppay:other" },
    ]]);
    return Response.json({ received: true });
  }

  if (!body) {
    await sendCard(chatId, "💬 Como começar", ["Envie: compra, comprei, gastei, quero comprar ou vou comprar."]);
    return Response.json({ received: true });
  }

  const parsed = parseFinanceMessage(body);
  if (parsed.kind === "unrecognized") {
    await sendCard(chatId, "🤔 Não entendi", [
      "Para uma compra guiada, envie: compra.",
      "Para outros registros, comece com: Recebi, Cartão ou Recorrente.",
    ]);
    return Response.json({ received: true });
  }

  const inserted = await database.prepare(
    `INSERT OR IGNORE INTO telegram_entries
      (user_email, chat_id, message_id, kind, description, amount_cents, transaction_type, category,
       installments, monthly_interest, due_day, source_user_email, source_name, raw_message)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(
    link.userEmail,
    chatId,
    String(message.message_id),
    parsed.kind,
    parsed.description,
    parsed.amountCents,
    parsed.transactionType,
    parsed.category,
    parsed.installments,
    parsed.monthlyInterest,
    parsed.dueDay,
    link.sourceUserEmail,
    link.sourceName,
    body,
  ).run();
  if (Number(inserted.meta?.changes ?? 0) === 0) return Response.json({ received: true, duplicate: true });
  await sendCard(chatId, "✅ Lançamento registrado", [confirmationText(parsed)]);
  return Response.json({ received: true });
}
