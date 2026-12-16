export type ParsedFinanceEntry = {
  kind: "transaction" | "card_purchase" | "recurring" | "unrecognized";
  description: string;
  amountCents: number;
  transactionType: "income" | "expense" | null;
  category: string;
  installments: number;
  monthlyInterest: number;
  dueDay: number | null;
};

function parseBrazilianNumber(value: string) {
  const normalized = value.includes(",")
    ? value.replaceAll(".", "").replace(",", ".")
    : value;
  return Number(normalized);
}

function inferCategory(message: string) {
  if (/mercado|restaurante|lanche|comida|ifood|alimenta/i.test(message)) return "Alimentação";
  if (/aluguel|condom[ií]nio|energia|luz|[aá]gua|internet|moradia/i.test(message)) return "Moradia";
  if (/uber|combust[ií]vel|gasolina|ônibus|onibus|transporte/i.test(message)) return "Transporte";
  if (/farm[aá]cia|m[eé]dico|consulta|sa[uú]de/i.test(message)) return "Saúde";
  if (/cinema|streaming|viagem|lazer|show/i.test(message)) return "Lazer";
  if (/sal[aá]rio|freela|freelance|pagamento recebido/i.test(message)) return "Renda";
  return "Outros";
}

function cleanDescription(message: string, amountToken: string) {
  return message
    .replace(/^(gastei|paguei|despesa|recebi|receita|entrada|cart[aã]o|compra|recorrente|conta)\s*/i, "")
    .replace(new RegExp(`(?:r\\$\\s*)?${amountToken.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i"), "")
    .replace(/\b(?:em\s+)?\d{1,2}x\b/gi, "")
    .replace(/\bjuros?\s+\d+(?:[.,]\d+)?%?(?=\s|$)/gi, "")
    .replace(/\bdia\s+\d{1,2}\b/gi, "")
    .replace(/\s+/g, " ")
    .replace(/^[,;:\-\s]+|[,;:\-\s]+$/g, "")
    .replace(/^(no|na|de|do|da)\s+/i, "")
    .trim();
}

export function parseFinanceMessage(rawMessage: string): ParsedFinanceEntry {
  const message = rawMessage.trim();
  const amountMatch = message.match(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/i);
  if (!amountMatch) {
    return { kind: "unrecognized", description: message, amountCents: 0, transactionType: null, category: "Outros", installments: 1, monthlyInterest: 0, dueDay: null };
  }

  const amount = parseBrazilianNumber(amountMatch[1]);
  const installmentMatch = message.match(/(?:em\s+)?(\d{1,2})x\b/i);
  const interestMatch = message.match(/juros?\s+(\d+(?:[.,]\d+)?)%?/i);
  const dueDayMatch = message.match(/dia\s+(\d{1,2})\b/i);
  const isRecurring = /^(recorrente|conta)\b/i.test(message);
  const isCardPurchase = /cart[aã]o|\b\d{1,2}x\b/i.test(message);
  const isIncome = /^(recebi|receita|entrada)\b/i.test(message);
  const isExpense = /^(gastei|paguei|despesa|compra)\b/i.test(message);
  const description = cleanDescription(message, amountMatch[1]) || "Lançamento via Telegram";

  if (!isRecurring && !isCardPurchase && !isIncome && !isExpense) {
    return { kind: "unrecognized", description, amountCents: Math.round(amount * 100), transactionType: null, category: inferCategory(message), installments: 1, monthlyInterest: 0, dueDay: null };
  }

  return {
    kind: isRecurring ? "recurring" : isCardPurchase ? "card_purchase" : "transaction",
    description,
    amountCents: Math.round(amount * 100),
    transactionType: isIncome ? "income" : "expense",
    category: inferCategory(message),
    installments: Math.min(24, Math.max(1, Number(installmentMatch?.[1] ?? 1))),
    monthlyInterest: interestMatch ? parseBrazilianNumber(interestMatch[1]) : 0,
    dueDay: dueDayMatch ? Math.min(31, Math.max(1, Number(dueDayMatch[1]))) : null,
  };
}
