import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
import { canWriteFinance, getFinanceScope } from "../../../lib/finance-scope";

type ReceiptBindings = {
  DB: D1Database;
  RECEIPTS?: R2Bucket;
};

function bindings() {
  return env as unknown as ReceiptBindings;
}

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function clientId(value: unknown) {
  const id = typeof value === "string" && /^\d{1,16}$/.test(value) ? Number(value) : Number.NaN;
  return Number.isSafeInteger(id) && id > 0 ? String(id) : null;
}

function safeFilename(value: string) {
  return value.replace(/[\r\n"\\/]/g, "_").slice(0, 120) || "comprovante";
}

function json(body: unknown, init: ResponseInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("cache-control", "no-store");
  return Response.json(body, { ...init, headers });
}

export async function GET(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return json({ error: "Sign in required" }, { status: 401 });
  const scope = await getFinanceScope(bindings().DB, user.email);
  const id = clientId(new URL(request.url).searchParams.get("id"));

  if (!id) {
    const result = await bindings().DB.prepare(
      "SELECT client_id AS clientId, name FROM user_receipts WHERE user_email = ? ORDER BY updated_at DESC LIMIT 500",
    ).bind(scope.financeEmail).all<{ clientId: string; name: string }>();
    return json({ receipts: result.results });
  }

  const receipt = await bindings().DB.prepare(
    `SELECT object_key AS objectKey, name, content_type AS contentType
     FROM user_receipts WHERE user_email = ? AND client_id = ? LIMIT 1`,
  ).bind(scope.financeEmail, id).first<{ objectKey: string; name: string; contentType: string }>();
  if (!receipt || !bindings().RECEIPTS) return json({ error: "Receipt not found" }, { status: 404 });
  const object = await bindings().RECEIPTS?.get(receipt.objectKey);
  if (!object) return json({ error: "Receipt not found" }, { status: 404 });
  const filename = safeFilename(receipt.name);
  return new Response(object.body, {
    headers: {
      "content-type": receipt.contentType || object.httpMetadata?.contentType || "application/octet-stream",
      "content-disposition": `inline; filename="comprovante"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
    },
  });
}

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return json({ error: "Sign in required" }, { status: 401 });
  if (!sameOrigin(request)) return json({ error: "Invalid origin" }, { status: 403 });
  const scope = await getFinanceScope(bindings().DB, user.email);
  if (!canWriteFinance(scope)) return json({ error: "Read-only member" }, { status: 403 });
  if (!bindings().RECEIPTS) return json({ error: "Receipt storage unavailable" }, { status: 503 });
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > 9 * 1024 * 1024) return json({ error: "File too large" }, { status: 413 });

  const form = await request.formData();
  const id = clientId(form.get("id"));
  const file = form.get("file");
  if (!id || !(file instanceof File) || file.size <= 0) return json({ error: "Invalid receipt" }, { status: 400 });
  if (file.size > 8 * 1024 * 1024) return json({ error: "File too large" }, { status: 413 });
  if (file.type !== "application/pdf" && !file.type.startsWith("image/")) return json({ error: "Unsupported file type" }, { status: 415 });

  const previous = await bindings().DB.prepare(
    "SELECT object_key AS objectKey FROM user_receipts WHERE user_email = ? AND client_id = ? LIMIT 1",
  ).bind(scope.financeEmail, id).first<{ objectKey: string }>();
  const objectKey = `receipts/${crypto.randomUUID()}`;
  await bindings().RECEIPTS?.put(objectKey, await file.arrayBuffer(), { httpMetadata: { contentType: file.type } });
  try {
    await bindings().DB.prepare(
      `INSERT INTO user_receipts (user_email, client_id, object_key, name, content_type, size_bytes)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_email, client_id) DO UPDATE SET object_key = excluded.object_key, name = excluded.name,
         content_type = excluded.content_type, size_bytes = excluded.size_bytes, updated_at = CURRENT_TIMESTAMP`,
    ).bind(scope.financeEmail, id, objectKey, safeFilename(file.name), file.type, file.size).run();
  } catch (error) {
    await bindings().RECEIPTS?.delete(objectKey).catch(() => undefined);
    throw error;
  }
  if (previous?.objectKey && previous.objectKey !== objectKey) {
    await bindings().RECEIPTS?.delete(previous.objectKey).catch(() => undefined);
  }
  return json({ saved: true, name: safeFilename(file.name) });
}

export async function DELETE(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return json({ error: "Sign in required" }, { status: 401 });
  if (!sameOrigin(request)) return json({ error: "Invalid origin" }, { status: 403 });
  const scope = await getFinanceScope(bindings().DB, user.email);
  if (!canWriteFinance(scope)) return json({ error: "Read-only member" }, { status: 403 });
  const payload = await request.json().catch(() => null) as { id?: number } | null;
  const id = clientId(payload?.id === undefined ? null : String(payload.id));
  if (!id) return json({ error: "Invalid receipt" }, { status: 400 });

  const receipt = await bindings().DB.prepare(
    "SELECT object_key AS objectKey FROM user_receipts WHERE user_email = ? AND client_id = ? LIMIT 1",
  ).bind(scope.financeEmail, id).first<{ objectKey: string }>();
  await bindings().DB.prepare("DELETE FROM user_receipts WHERE user_email = ? AND client_id = ?").bind(scope.financeEmail, id).run();
  if (receipt?.objectKey && bindings().RECEIPTS) {
    await bindings().RECEIPTS?.delete(receipt.objectKey).catch(() => undefined);
  }
  return json({ deleted: true });
}
