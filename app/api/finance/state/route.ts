import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../../chatgpt-auth";
import { getFinanceScope } from "../../../../lib/finance-scope";

type FinanceBindings = {
  DB: D1Database;
  RECEIPTS?: R2Bucket;
};

const emptyState = {
  transactions: [],
  goalBox: { name: "Minha meta", target: 0, amount: 0 },
  cards: [],
  cardPurchases: [],
  frequentIncomes: [],
  recurringBills: [],
  ongoingCommitments: [],
  budgets: [],
  categoryOverrides: [],
  customCategories: [],
  readNotificationIds: [],
  tutorialCompleted: false,
};

const expenseCategoryNames = ["Moradia", "Alimentação", "Transporte", "Saúde", "Lazer", "Outros"];
const incomeTransactionCategoryNames = ["Renda", "Renda extra", "Outros"];
const frequentIncomeCategoryNames = ["Salário", "Adiantamento", "Renda extra", "Benefício", "Outros"];
const expenseCategories = new Set(expenseCategoryNames);
const incomeTransactionCategories = new Set(incomeTransactionCategoryNames);
const frequentIncomeCategories = new Set(frequentIncomeCategoryNames);
const baseCategoryDefinitions = [
  ...expenseCategoryNames.map((name) => ({ key: `expense:${name}`, name, type: "expense" as const })),
  ...[...new Set([...incomeTransactionCategoryNames, ...frequentIncomeCategoryNames])]
    .map((name) => ({ key: `income:${name}`, name, type: "income" as const })),
];
const categoryIcons = new Set(["House", "Utensils", "BusFront", "HeartPulse", "Gamepad2", "Shapes", "CircleDollarSign", "Sparkles", "CreditCard", "ReceiptText", "Target", "ChartNoAxesColumnIncreasing", "Send"]);
const defaultCategoryIcons = new Map([
  ["expense:Moradia", "House"],
  ["expense:Alimentação", "Utensils"],
  ["expense:Transporte", "BusFront"],
  ["expense:Saúde", "HeartPulse"],
  ["expense:Lazer", "Gamepad2"],
  ["expense:Outros", "Shapes"],
  ["income:Renda", "CircleDollarSign"],
  ["income:Renda extra", "Sparkles"],
  ["income:Outros", "Shapes"],
  ["income:Salário", "CircleDollarSign"],
  ["income:Adiantamento", "CircleDollarSign"],
  ["income:Benefício", "Sparkles"],
]);
const cardColors = new Set(["violet", "green", "blue", "black", "orange", "red", "yellow", "nubank", "inter", "itau", "bradesco", "santander", "caixa", "bb", "c6", "picpay"]);
const cardThemes = new Set(["classic", "minimal", "aurora", "lines", "geometric"]);

function bindings() {
  return env as unknown as FinanceBindings;
}

function noStore(body: unknown, init: ResponseInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("cache-control", "no-store");
  return Response.json(body, { ...init, headers });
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

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, maxLength: number, fallback = "") {
  return typeof value === "string" ? value.trim().slice(0, maxLength) || fallback : fallback;
}

function number(value: unknown, minimum: number, maximum: number, fallback = minimum) {
  const parsed = typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(parsed) && parsed >= minimum && parsed <= maximum ? parsed : fallback;
}

function integer(value: unknown, minimum: number, maximum: number, fallback = minimum) {
  const parsed = number(value, minimum, maximum, fallback);
  return Number.isSafeInteger(parsed) ? parsed : fallback;
}

function optionalInteger(value: unknown) {
  return Number.isSafeInteger(value) && Number(value) > 0 ? Number(value) : undefined;
}

function date(value: unknown) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : new Date().toISOString().slice(0, 10);
}

function sanitizeState(input: unknown) {
  const source = record(input) ? input : {};
  const baseCategoryByKey = new Map(baseCategoryDefinitions.map((definition) => [definition.key, definition]));
  const seenOverrideKeys = new Set<string>();
  const seenOverrideNames = { expense: new Set<string>(), income: new Set<string>() };
  const categoryOverrides = (Array.isArray(source.categoryOverrides) ? source.categoryOverrides : []).slice(0, baseCategoryDefinitions.length).flatMap((item) => {
    if (!record(item)) return [];
    const key = text(item.key, 80);
    const definition = baseCategoryByKey.get(key);
    if (!definition || seenOverrideKeys.has(key)) return [];
    const name = text(item.name, 40).replace(/\s+/g, " ");
    const normalizedName = name.toLocaleLowerCase("pt-BR");
    const conflictsWithBase = baseCategoryDefinitions.some((candidate) => (
      candidate.type === definition.type
      && candidate.key !== definition.key
      && candidate.name.toLocaleLowerCase("pt-BR") === normalizedName
    ));
    if (!name || conflictsWithBase || seenOverrideNames[definition.type].has(normalizedName)) return [];
    seenOverrideKeys.add(key);
    seenOverrideNames[definition.type].add(normalizedName);
    return [{
      key,
      type: definition.type,
      name,
      color: /^#[0-9a-f]{6}$/i.test(String(item.color ?? "")) ? String(item.color).toUpperCase() : "#6757DF",
      icon: categoryIcons.has(String(item.icon)) ? String(item.icon) : defaultCategoryIcons.get(key) ?? "Shapes",
    }];
  });
  const overrideByKey = new Map(categoryOverrides.map((override) => [override.key, override]));
  const displayedCategoryName = (type: "expense" | "income", name: string) => overrideByKey.get(`${type}:${name}`)?.name ?? name;
  const reservedCategoryNames = new Set([
    ...expenseCategories,
    ...incomeTransactionCategories,
    ...frequentIncomeCategories,
    ...categoryOverrides.map((override) => override.name),
  ].map((name) => name.toLocaleLowerCase("pt-BR")));
  const seenCustomCategoryNames = new Set<string>();
  const customCategories = (Array.isArray(source.customCategories) ? source.customCategories : []).slice(0, 50).flatMap((item) => {
    if (!record(item)) return [];
    const id = integer(item.id, 1, Number.MAX_SAFE_INTEGER, 0);
    const name = text(item.name, 40).replace(/\s+/g, " ");
    const normalizedName = name.toLocaleLowerCase("pt-BR");
    if (!id || !name || reservedCategoryNames.has(normalizedName) || seenCustomCategoryNames.has(normalizedName)) return [];
    seenCustomCategoryNames.add(normalizedName);
    return [{
      id,
      name,
      type: item.type === "income" ? "income" as const : "expense" as const,
      color: /^#[0-9a-f]{6}$/i.test(String(item.color ?? "")) ? String(item.color).toUpperCase() : "#6757DF",
      icon: categoryIcons.has(String(item.icon)) ? String(item.icon) : "Shapes",
    }];
  });
  const allowedExpenseCategories = new Set([
    ...expenseCategories,
    ...expenseCategoryNames.map((name) => displayedCategoryName("expense", name)),
    ...customCategories.filter((item) => item.type === "expense").map((item) => item.name),
  ]);
  const allowedIncomeTransactionCategories = new Set([
    ...incomeTransactionCategories,
    ...incomeTransactionCategoryNames.map((name) => displayedCategoryName("income", name)),
    ...customCategories.filter((item) => item.type === "income").map((item) => item.name),
  ]);
  const allowedFrequentIncomeCategories = new Set([
    ...frequentIncomeCategories,
    ...frequentIncomeCategoryNames.map((name) => displayedCategoryName("income", name)),
    ...customCategories.filter((item) => item.type === "income").map((item) => item.name),
  ]);

  const cards = (Array.isArray(source.cards) ? source.cards : []).slice(0, 50).flatMap((item) => {
    if (!record(item)) return [];
    const id = integer(item.id, 1, Number.MAX_SAFE_INTEGER, 0);
    const name = text(item.name, 80);
    const last4 = text(item.last4, 4).replace(/\D/g, "").slice(-4);
    if (!id || !name || last4.length !== 4) return [];
    const color = cardColors.has(String(item.color)) ? String(item.color) : "violet";
    const theme = cardThemes.has(String(item.theme)) ? String(item.theme) : "classic";
    const customColor = /^#[0-9a-f]{6}$/i.test(String(item.customColor ?? "")) ? String(item.customColor).toUpperCase() : undefined;
    return [{
      id,
      name,
      holderName: text(item.holderName, 100),
      last4,
      limit: number(item.limit, 0, 1_000_000_000, 0),
      closingDay: integer(item.closingDay, 1, 31, 1),
      dueDay: integer(item.dueDay, 1, 31, 1),
      color,
      theme,
      customColor,
    }];
  });
  const cardIds = new Set(cards.map((card) => card.id));

  const transactions = (Array.isArray(source.transactions) ? source.transactions : []).slice(0, 2000).flatMap((item) => {
    if (!record(item)) return [];
    const id = integer(item.id, 1, Number.MAX_SAFE_INTEGER, 0);
    const description = text(item.description, 180);
    const amount = number(item.amount, 0.01, 1_000_000_000, 0);
    if (!id || !description || !amount) return [];
    const type = item.type === "income" ? "income" : "expense";
    const allowedCategories = type === "income" ? allowedIncomeTransactionCategories : allowedExpenseCategories;
    const category = allowedCategories.has(String(item.category)) ? String(item.category) : "Outros";
    return [{
      id,
      description,
      category,
      type,
      amount,
      date: date(item.date),
      installments: type === "expense" ? integer(item.installments, 1, 24, 1) : 1,
      monthlyInterest: type === "expense" ? number(item.monthlyInterest, 0, 100, 0) : 0,
      receiptEntryId: optionalInteger(item.receiptEntryId),
      receiptName: text(item.receiptName, 120) || undefined,
      profileName: text(item.profileName, 120) || undefined,
    }];
  });

  const cardPurchases = (Array.isArray(source.cardPurchases) ? source.cardPurchases : []).slice(0, 2000).flatMap((item) => {
    if (!record(item)) return [];
    const id = integer(item.id, 1, Number.MAX_SAFE_INTEGER, 0);
    const cardId = integer(item.cardId, 1, Number.MAX_SAFE_INTEGER, 0);
    const description = text(item.description, 180);
    const total = number(item.total, 0.01, 1_000_000_000, 0);
    if (!id || !cardIds.has(cardId) || !description || !total) return [];
    return [{
      id,
      description,
      category: allowedExpenseCategories.has(String(item.category)) ? String(item.category) : "Outros",
      cardId,
      total,
      installments: integer(item.installments, 1, 24, 1),
      monthlyInterest: number(item.monthlyInterest, 0, 100, 0),
      date: date(item.date),
      recurring: Boolean(item.recurring),
      receiptEntryId: optionalInteger(item.receiptEntryId),
      receiptName: text(item.receiptName, 120) || undefined,
      profileName: text(item.profileName, 120) || undefined,
    }];
  });

  const recurringBills = (Array.isArray(source.recurringBills) ? source.recurringBills : []).slice(0, 1000).flatMap((item) => {
    if (!record(item)) return [];
    const id = integer(item.id, 1, Number.MAX_SAFE_INTEGER, 0);
    const description = text(item.description, 180);
    const variable = Boolean(item.variable);
    const amount = number(item.amount, variable ? 0 : 0.01, 1_000_000_000, -1);
    if (!id || !description || amount < 0 || (!variable && amount === 0)) return [];
    return [{
      id,
      description,
      amount,
      category: allowedExpenseCategories.has(String(item.category)) ? String(item.category) : "Outros",
      dueDay: integer(item.dueDay, 1, 31, 1),
      active: item.active !== false,
      variable,
      startDate: date(item.startDate),
      profileName: text(item.profileName, 120) || undefined,
    }];
  });

  const frequentIncomes = (Array.isArray(source.frequentIncomes) ? source.frequentIncomes : []).slice(0, 1000).flatMap((item) => {
    if (!record(item)) return [];
    const id = integer(item.id, 1, Number.MAX_SAFE_INTEGER, 0);
    const description = text(item.description, 180);
    const variable = Boolean(item.variable);
    const amount = number(item.amount, variable ? 0 : 0.01, 1_000_000_000, -1);
    if (!id || !description || amount < 0 || (!variable && amount === 0)) return [];
    return [{
      id,
      description,
      amount,
      category: allowedFrequentIncomeCategories.has(String(item.category)) ? String(item.category) : "Outros",
      receiveDay: integer(item.receiveDay, 1, 31, 1),
      active: item.active !== false,
      variable,
      startDate: date(item.startDate),
      profileName: text(item.profileName, 120) || undefined,
    }];
  });

  const ongoingCommitments = (Array.isArray(source.ongoingCommitments) ? source.ongoingCommitments : []).slice(0, 1000).flatMap((item) => {
    if (!record(item)) return [];
    const id = integer(item.id, 1, Number.MAX_SAFE_INTEGER, 0);
    const description = text(item.description, 180);
    const institution = text(item.institution, 120);
    const originalAmount = number(item.originalAmount, 0.01, 1_000_000_000, 0);
    const installmentAmount = number(item.installmentAmount, 0.01, 1_000_000_000, 0);
    const totalInstallments = integer(item.totalInstallments, 1, 600, 0);
    const paidInstallments = Math.min(totalInstallments, integer(item.paidInstallments, 0, 600, 0));
    const linkedCardId = optionalInteger(item.cardId);
    if (!id || !description || !institution || !originalAmount || !installmentAmount || !totalInstallments) return [];
    return [{
      id,
      kind: item.kind === "loan" ? "loan" : "installment",
      cardId: item.kind !== "loan" && linkedCardId && cardIds.has(linkedCardId) ? linkedCardId : null,
      description,
      institution,
      originalAmount,
      installmentAmount,
      totalInstallments,
      paidInstallments,
      monthlyInterest: number(item.monthlyInterest, 0, 100, 0),
      dueDay: integer(item.dueDay, 1, 31, 1),
      startDate: date(item.startDate),
      profileName: text(item.profileName, 120) || undefined,
    }];
  });

  const budgetCategories = new Set<string>();
  const budgets = (Array.isArray(source.budgets) ? source.budgets : []).slice(0, 50).flatMap((item) => {
    if (!record(item)) return [];
    const id = integer(item.id, 1, Number.MAX_SAFE_INTEGER, 0);
    const category = String(item.category);
    const limit = number(item.limit, 0.01, 1_000_000_000, 0);
    if (!id || !allowedExpenseCategories.has(category) || !limit || budgetCategories.has(category)) return [];
    budgetCategories.add(category);
    return [{ id, category, limit }];
  });

  const rawGoal = record(source.goalBox) ? source.goalBox : {};
  const target = number(rawGoal.target, 0, 1_000_000_000, 0);
  const goalBox = {
    name: text(rawGoal.name, 80, "Minha meta"),
    target,
    amount: target > 0 ? Math.min(target, number(rawGoal.amount, 0, 1_000_000_000, 0)) : 0,
  };

  const readNotificationIds = [...new Set((Array.isArray(source.readNotificationIds) ? source.readNotificationIds : [])
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.slice(0, 160))
    .filter(Boolean))].slice(0, 500);
  const tutorialCompleted = source.tutorialCompleted === true;

  return { transactions, goalBox, cards, cardPurchases, frequentIncomes, recurringBills, ongoingCommitments, budgets, categoryOverrides, customCategories, readNotificationIds, tutorialCompleted };
}

export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return noStore({ error: "Sign in required" }, { status: 401 });
  const database = bindings().DB;
  const scope = await getFinanceScope(database, user.email);
  const existing = await database.prepare(
    "SELECT payload FROM finance_states WHERE user_email = ? LIMIT 1",
  ).bind(scope.financeEmail).first<{ payload: string }>();

  let state: ReturnType<typeof sanitizeState> = sanitizeState(emptyState);
  let resetPerformed = false;
  if (existing) {
    try {
      state = sanitizeState(JSON.parse(existing.payload));
    } catch {
      state = emptyState;
    }
  } else {
    resetPerformed = true;
    const telegramReceipts = await database.prepare(
      "SELECT receipt_key AS objectKey FROM telegram_entries WHERE user_email = ? AND receipt_key IS NOT NULL",
    ).bind(scope.financeEmail).all<{ objectKey: string }>();
    const privateReceipts = await database.prepare(
      "SELECT object_key AS objectKey FROM user_receipts WHERE user_email = ?",
    ).bind(scope.financeEmail).all<{ objectKey: string }>();
    await database.batch([
      database.prepare("INSERT INTO finance_states (user_email, payload) VALUES (?, ?)").bind(scope.financeEmail, JSON.stringify(emptyState)),
      database.prepare("DELETE FROM user_cards WHERE user_email = ?").bind(scope.financeEmail),
      database.prepare("DELETE FROM telegram_entries WHERE user_email = ?").bind(scope.financeEmail),
      database.prepare("DELETE FROM telegram_purchase_flows WHERE user_email = ?").bind(scope.financeEmail),
      database.prepare("DELETE FROM whatsapp_entries WHERE user_email = ?").bind(scope.financeEmail),
      database.prepare("DELETE FROM whatsapp_links WHERE user_email = ?").bind(user.email),
      database.prepare("DELETE FROM user_receipts WHERE user_email = ?").bind(scope.financeEmail),
    ]);
    const keys = [...telegramReceipts.results, ...privateReceipts.results].map((item) => item.objectKey);
    if (bindings().RECEIPTS && keys.length) {
      await Promise.allSettled(keys.map((key) => bindings().RECEIPTS?.delete(key)));
    }
  }

  return noStore({ state, user: { displayName: user.displayName }, resetPerformed });
}

export async function PUT(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return noStore({ error: "Sign in required" }, { status: 401 });
  if (!sameOrigin(request)) return noStore({ error: "Invalid origin" }, { status: 403 });
  const scope = await getFinanceScope(bindings().DB, user.email);
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > 1_000_000) return noStore({ error: "Payload too large" }, { status: 413 });

  const raw = await request.text();
  if (raw.length > 1_000_000) return noStore({ error: "Payload too large" }, { status: 413 });
  let input: unknown;
  try {
    input = JSON.parse(raw);
  } catch {
    return noStore({ error: "Invalid JSON" }, { status: 400 });
  }
  const state = sanitizeState(input);
  await bindings().DB.prepare(
    `INSERT INTO finance_states (user_email, payload, schema_version, updated_at)
     VALUES (?, ?, 7, CURRENT_TIMESTAMP)
     ON CONFLICT(user_email) DO UPDATE SET payload = excluded.payload, schema_version = 7, updated_at = CURRENT_TIMESTAMP`,
  ).bind(scope.financeEmail, JSON.stringify(state)).run();
  return noStore({ saved: true });
}
