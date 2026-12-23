import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../../chatgpt-auth";
import { canWriteFinance, getFinanceScope } from "../../../../lib/finance-scope";
import { sameOrigin } from "../../../../lib/auth-security";

type TelegramBindings = { DB: D1Database; RECEIPTS?: R2Bucket };

function bindings() {
  return env as unknown as TelegramBindings;
}

function database() {
  return bindings().DB;
}

export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Sign in required" }, { status: 401 });
  const scope = await getFinanceScope(database(), user.email);
  const result = await database().prepare(
    `SELECT id, kind, description, amount_cents AS amountCents, transaction_type AS transactionType,
      category, installments, monthly_interest AS monthlyInterest, due_day AS dueDay,
      card_client_id AS cardClientId, card_name AS cardName, receipt_name AS receiptName, raw_message AS rawMessage,
      source_name AS sourceName, created_at AS createdAt
     FROM telegram_entries
     WHERE user_email = ? AND imported_at IS NULL AND kind != 'unrecognized'
     ORDER BY id ASC LIMIT 50`,
  ).bind(scope.financeEmail).all();
  return Response.json({ entries: result.results });
}

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Sign in required" }, { status: 401 });
  if (!sameOrigin(request)) return Response.json({ error: "Invalid origin" }, { status: 403 });
  const scope = await getFinanceScope(database(), user.email);
  if (!canWriteFinance(scope)) return Response.json({ error: "Read-only member" }, { status: 403 });
  const payload = await request.json() as { ids?: number[] };
  const ids = [...new Set((payload.ids ?? []).filter((id) => Number.isInteger(id) && id > 0))].slice(0, 50);
  if (!ids.length) return Response.json({ imported: 0 });
  const statements = ids.map((id) => database().prepare(
    "UPDATE telegram_entries SET imported_at = CURRENT_TIMESTAMP WHERE id = ? AND user_email = ? AND imported_at IS NULL",
  ).bind(id, scope.financeEmail));
  await database().batch(statements);
  return Response.json({ imported: ids.length });
}

export async function DELETE(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Sign in required" }, { status: 401 });
  if (!sameOrigin(request)) return Response.json({ error: "Invalid origin" }, { status: 403 });
  const scope = await getFinanceScope(database(), user.email);
  if (!canWriteFinance(scope)) return Response.json({ error: "Read-only member" }, { status: 403 });
  const payload = await request.json() as { id?: number };
  const id = Number(payload.id);
  if (!Number.isInteger(id) || id <= 0) return Response.json({ error: "Invalid entry" }, { status: 400 });

  const entry = await database().prepare(
    "SELECT receipt_key AS receiptKey FROM telegram_entries WHERE id = ? AND user_email = ? LIMIT 1",
  ).bind(id, scope.financeEmail).first<{ receiptKey: string | null }>();
  if (!entry) return Response.json({ error: "Entry not found" }, { status: 404 });

  await database().prepare("DELETE FROM telegram_entries WHERE id = ? AND user_email = ?").bind(id, scope.financeEmail).run();
  if (entry.receiptKey && bindings().RECEIPTS) {
    await bindings().RECEIPTS?.delete(entry.receiptKey).catch(() => undefined);
  }
  return Response.json({ deleted: true });
}
