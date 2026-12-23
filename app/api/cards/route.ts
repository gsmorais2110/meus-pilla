import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
import { canWriteFinance, getFinanceScope } from "../../../lib/finance-scope";
import { sameOrigin } from "../../../lib/auth-security";

type CardBindings = { DB: D1Database };

function database() {
  return (env as unknown as CardBindings).DB;
}

type CardInput = {
  id?: number | string;
  name?: string;
  holderName?: string;
  last4?: string;
  color?: string;
};

const cardThemes = new Set([
  "violet", "blue", "black", "green", "orange", "red", "yellow",
  "nubank", "inter", "itau", "bradesco", "santander", "caixa", "bb", "c6", "picpay",
]);

export async function PUT(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Sign in required" }, { status: 401 });
  if (!sameOrigin(request)) return Response.json({ error: "Invalid origin" }, { status: 403 });
  const scope = await getFinanceScope(database(), user.email);
  if (!canWriteFinance(scope)) return Response.json({ error: "Read-only member" }, { status: 403 });

  const payload = await request.json() as { cards?: CardInput[] };
  const cards = (payload.cards ?? []).slice(0, 20).flatMap((card) => {
    const clientId = String(card.id ?? "").trim();
    const name = String(card.name ?? "").trim().slice(0, 80);
    const holderName = String(card.holderName ?? "").trim().slice(0, 100);
    const last4 = String(card.last4 ?? "").replace(/\D/g, "").slice(-4);
    const requestedColor = String(card.color ?? "violet").trim().toLocaleLowerCase("pt-BR");
    const color = cardThemes.has(requestedColor) ? requestedColor : "violet";
    return clientId && name && last4.length === 4 ? [{ clientId, name, holderName, last4, color }] : [];
  });

  const statements = [
    database().prepare("DELETE FROM user_cards WHERE user_email = ?").bind(scope.financeEmail),
    ...cards.map((card) => database().prepare(
      "INSERT INTO user_cards (user_email, client_id, name, holder_name, last4, color) VALUES (?, ?, ?, ?, ?, ?)",
    ).bind(scope.financeEmail, card.clientId, card.name, card.holderName, card.last4, card.color)),
  ];
  await database().batch(statements);
  return Response.json({ synced: cards.length });
}
