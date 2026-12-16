import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../../chatgpt-auth";
import { getFinanceScope } from "../../../../lib/finance-scope";

type ReceiptBindings = {
  DB: D1Database;
  RECEIPTS?: R2Bucket;
};

function bindings() {
  return env as unknown as ReceiptBindings;
}

function safeFilename(value: string) {
  return value.replace(/[\r\n"\\/]/g, "_").slice(0, 120) || "comprovante";
}

export async function GET(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Sign in required" }, { status: 401 });
  const scope = await getFinanceScope(bindings().DB, user.email);
  const entryId = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(entryId) || entryId <= 0) return Response.json({ error: "Invalid receipt" }, { status: 400 });

  const entry = await bindings().DB.prepare(
    `SELECT receipt_key AS receiptKey, receipt_name AS receiptName, receipt_content_type AS receiptContentType
     FROM telegram_entries WHERE id = ? AND user_email = ? LIMIT 1`,
  ).bind(entryId, scope.financeEmail).first<{ receiptKey: string | null; receiptName: string | null; receiptContentType: string | null }>();
  if (!entry?.receiptKey || !bindings().RECEIPTS) return Response.json({ error: "Receipt not found" }, { status: 404 });

  const object = await bindings().RECEIPTS.get(entry.receiptKey);
  if (!object) return Response.json({ error: "Receipt not found" }, { status: 404 });
  const filename = safeFilename(entry.receiptName ?? "comprovante");
  return new Response(object.body, {
    headers: {
      "content-type": entry.receiptContentType || object.httpMetadata?.contentType || "application/octet-stream",
      "content-disposition": `inline; filename="comprovante"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "cache-control": "private, max-age=300",
    },
  });
}
