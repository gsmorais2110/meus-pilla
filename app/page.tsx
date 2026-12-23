"use client";

import { ChangeEvent, type CSSProperties, FormEvent, type MouseEvent as ReactMouseEvent, useEffect, useMemo, useRef, useState } from "react";
import { Icon, type IconName } from "./icons";
import { MonthFlowCharts, type FlowSlice } from "./dashboard-charts";
import { GoalLiquid } from "./goal-liquid";
import { MagneticButton } from "./magnetic-button";
import { RollingNumber } from "./rolling-number";
import { SuccessCheck } from "./success-check";
import { SaveButtonContent, shakeField, wait, type SavePhase } from "./button-feedback";

type TransactionType = "income" | "expense";
export type AppView = "overview" | "transactions" | "incomes" | "cards" | "recurring" | "ongoing" | "budgets" | "goals";

type Transaction = {
  id: number;
  description: string;
  category: string;
  type: TransactionType;
  amount: number;
  date: string;
  installments?: number;
  monthlyInterest?: number;
  receiptEntryId?: number;
  receiptName?: string;
  profileName?: string;
};

type CreditCard = {
  id: number;
  name: string;
  holderName: string;
  last4: string;
  limit: number;
  closingDay: number;
  dueDay: number;
  color: string;
  theme?: string;
  customColor?: string;
};

type CardPurchase = {
  id: number;
  description: string;
  category: string;
  cardId: number;
  total: number;
  installments: number;
  monthlyInterest: number;
  date: string;
  recurring?: boolean;
  receiptEntryId?: number;
  receiptName?: string;
  profileName?: string;
};

type RecurringBill = {
  id: number;
  description: string;
  amount: number;
  category: string;
  dueDay: number;
  active: boolean;
  variable?: boolean;
  startDate?: string;
  profileName?: string;
};

type FrequentIncome = {
  id: number;
  description: string;
  amount: number;
  category: string;
  receiveDay: number;
  active: boolean;
  variable?: boolean;
  startDate?: string;
  profileName?: string;
};

type CashflowMonth = {
  key: string;
  label: string;
  longLabel: string;
  income: number;
  expense: number;
  balance: number;
};

type OngoingCommitment = {
  id: number;
  kind: "installment" | "loan";
  cardId: number | null;
  description: string;
  institution: string;
  originalAmount: number;
  installmentAmount: number;
  totalInstallments: number;
  paidInstallments: number;
  monthlyInterest: number;
  dueDay: number;
  startDate: string;
  profileName?: string;
};

type GoalBox = {
  name: string;
  target: number;
  amount: number;
};

type Budget = {
  id: number;
  category: string;
  limit: number;
};

type CustomCategory = {
  id: number;
  name: string;
  type: "expense" | "income";
  color: string;
  icon: IconName;
};

type CategoryOverride = {
  key: string;
  name: string;
  type: "expense" | "income";
  color: string;
  icon: IconName;
};

type SystemCategoryDefinition = {
  key: string;
  name: string;
  type: "expense" | "income";
};

type CategorySpending = {
  transactions: number;
  recurring: number;
  cards: number;
  total: number;
};

type ReceiptScanDraft = {
  description: string;
  amount: string;
  date: string;
  category: string;
};

type TesseractProgress = {
  status?: string;
  progress?: number;
};

type TesseractWorker = {
  recognize: (image: File) => Promise<{ data: { text: string; confidence?: number } }>;
  setParameters: (parameters: Record<string, string>) => Promise<void>;
  terminate: () => Promise<void>;
};

type TesseractApi = {
  createWorker: (languages: string, engineMode?: number, options?: { logger?: (message: TesseractProgress) => void }) => Promise<TesseractWorker>;
};

type TelegramEntry = {
  id: number;
  kind: "transaction" | "card_purchase" | "recurring";
  description: string;
  amountCents: number;
  transactionType: "income" | "expense" | null;
  category: string;
  installments: number;
  monthlyInterest: number;
  dueDay: number | null;
  cardClientId: string | null;
  cardName: string | null;
  receiptName: string | null;
  sourceName: string | null;
  createdAt: string;
};

type FinanceNotification = {
  id: string;
  title: string;
  description: string;
  tone: "warning" | "info" | "success";
};

type FinanceStatePayload = {
  transactions: Transaction[];
  goalBox: GoalBox;
  cards: CreditCard[];
  cardPurchases: CardPurchase[];
  frequentIncomes: FrequentIncome[];
  recurringBills: RecurringBill[];
  ongoingCommitments: OngoingCommitment[];
  budgets: Budget[];
  categoryOverrides: CategoryOverride[];
  customCategories: CustomCategory[];
  readNotificationIds: string[];
  tutorialCompleted: boolean;
};

type BackendStatus = "loading" | "ready" | "unauthenticated" | "error";

const viewByHash: Record<string, AppView> = {
  "#inicio": "overview",
  "#movimentacoes": "transactions",
  "#receitas-frequentes": "incomes",
  "#cartoes": "cards",
  "#recorrentes": "recurring",
  "#andamento": "ongoing",
  "#orcamentos": "budgets",
  "#metas": "goals",
};

const viewByPath: Record<string, AppView> = {
  "/": "overview",
  "/movimentacoes": "transactions",
  "/receitas": "incomes",
  "/cartoes": "cards",
  "/recorrentes": "recurring",
  "/em-andamento": "ongoing",
  "/orcamentos": "budgets",
  "/metas": "goals",
};

const pathByView: Record<AppView, string> = {
  overview: "/",
  transactions: "/movimentacoes",
  incomes: "/receitas",
  cards: "/cartoes",
  recurring: "/recorrentes",
  ongoing: "/em-andamento",
  budgets: "/orcamentos",
  goals: "/metas",
};

const viewCopy: Record<AppView, { title: string; description: string }> = {
  overview: { title: "Visão geral", description: "O retrato atualizado das suas finanças neste mês." },
  transactions: { title: "Movimentações", description: "Consulte despesas e receitas sem misturar com outras áreas." },
  incomes: { title: "Receitas frequentes", description: "Organize salários, adiantamentos e outras entradas previstas." },
  cards: { title: "Cartões", description: "Acompanhe limites, faturas, parcelas e compras por cartão." },
  recurring: { title: "Contas recorrentes", description: "Controle contas fixas e valores variáveis de cada mês." },
  ongoing: { title: "Compromissos em andamento", description: "Veja empréstimos e parcelamentos que ainda estão ativos." },
  budgets: { title: "Orçamentos", description: "Defina limites e acompanhe os gastos de cada categoria." },
  goals: { title: "Metas e caixinha", description: "Guarde valores e acompanhe o progresso das suas metas." },
};

type TutorialTopic = {
  id: string;
  icon: IconName;
  title: string;
  summary: string;
  steps: Array<{ title: string; description: string }>;
  tip?: string;
};

const tutorialTopics: TutorialTopic[] = [
  { id: "overview", icon: "Sparkles", title: "Visão geral", summary: "Entenda saldo, receitas, despesas, alertas e fluxo de caixa.", steps: [
    { title: "Confira o saldo disponível", description: "O cartão principal desconta das receitas todos os compromissos considerados no mês." },
    { title: "Compare receitas e despesas", description: "Os totais incluem movimentações, contas recorrentes, faturas e compromissos em andamento." },
    { title: "Use o fluxo de caixa", description: "Selecione o período e abra o histórico para comparar os meses em detalhes." },
    { title: "Acompanhe os alertas", description: "O sino mostra vencimentos, limites e outros avisos importantes." },
  ] },
  { id: "transactions", icon: "ArrowUpDown", title: "Movimentações", summary: "Cadastre receitas, despesas, parcelas, categorias e comprovantes.", steps: [
    { title: "Toque em Nova movimentação", description: "Escolha entre despesa ou receita e informe descrição, valor e data." },
    { title: "Defina parcelas e juros", description: "Selecione a quantidade e a taxa mensal. O sistema calcula o impacto automaticamente." },
    { title: "Organize por categoria", description: "Escolha uma categoria ou abra o gerenciador para criar, editar, colorir e trocar ícones." },
    { title: "Consulte o histórico", description: "Na tela Movimentações você pode buscar, filtrar e exportar os registros." },
  ] },
  { id: "receipts", icon: "ReceiptText", title: "Nota fiscal e comprovantes", summary: "Digitalize uma nota e revise os dados antes de salvar.", steps: [
    { title: "Abra Escanear nota", description: "Use uma foto nítida ou selecione uma imagem já salva no aparelho." },
    { title: "Aguarde a leitura", description: "O sistema tenta identificar estabelecimento, data e valor automaticamente." },
    { title: "Revise tudo", description: "Corrija as informações e escolha se a compra foi comum ou feita no cartão." },
    { title: "Guarde o comprovante", description: "O arquivo fica vinculado ao lançamento e protegido na sua conta." },
  ], tip: "Fotografe a nota inteira, sem sombras e com boa iluminação." },
  { id: "incomes", icon: "CircleDollarSign", title: "Receitas frequentes", summary: "Organize salário, adiantamento e outras entradas previstas.", steps: [
    { title: "Crie uma receita frequente", description: "Informe nome, categoria, dia de recebimento e responsável." },
    { title: "Escolha o tipo de valor", description: "Use valor fixo para salário ou variável quando o recebimento muda a cada mês." },
    { title: "Atualize valores variáveis", description: "Use Atualizar valor para informar apenas a nova quantia do mês." },
    { title: "Pause sem excluir", description: "Desative temporariamente uma receita quando ela não deve entrar na projeção." },
  ] },
  { id: "cards", icon: "CreditCard", title: "Cartões e faturas", summary: "Cadastre cartões, personalize capas e acompanhe cada fatura.", steps: [
    { title: "Cadastre o cartão", description: "Informe banco, titular, quatro últimos dígitos, limite, fechamento e vencimento." },
    { title: "Personalize a aparência", description: "Escolha uma cor livre ou um tema predefinido para reconhecer o cartão." },
    { title: "Adicione compras", description: "Selecione cartão, valor, parcelas, juros, motivo e comprovante opcional." },
    { title: "Revise a fatura", description: "As compras ficam separadas por cartão e podem ser editadas ou excluídas." },
  ], tip: "Nunca informe a senha ou o número completo do cartão." },
  { id: "recurring", icon: "RefreshCw", title: "Contas recorrentes", summary: "Controle aluguel, água, luz, internet e outras contas mensais.", steps: [
    { title: "Crie a conta", description: "Informe descrição, categoria, vencimento e responsável." },
    { title: "Escolha valor fixo ou variável", description: "Use variável para água e luz; atualize o valor quando a conta chegar." },
    { title: "Edite ou exclua", description: "Atualize os dados quando o contrato mudar ou remova a conta quando encerrar." },
    { title: "Ative ou pause", description: "O botão lateral decide se a conta entra nos cálculos do mês." },
  ] },
  { id: "ongoing", icon: "CircleDollarSign", title: "Compromissos em andamento", summary: "Inclua empréstimos e compras parceladas que já começaram.", steps: [
    { title: "Escolha o tipo", description: "Cadastre uma compra parcelada ou um empréstimo já existente." },
    { title: "Informe o progresso", description: "Preencha o total de parcelas e quantas já foram pagas." },
    { title: "Vincule ao cartão", description: "Se a compra foi no crédito, selecione o cartão para incluir a parcela na fatura." },
    { title: "Registre pagamentos", description: "Marque parcelas pagas para atualizar saldo devedor e progresso." },
  ] },
  { id: "planning", icon: "Target", title: "Orçamentos e metas", summary: "Defina limites por categoria e guarde dinheiro na sua caixinha.", steps: [
    { title: "Crie um orçamento", description: "Escolha a categoria e defina quanto pode ser gasto no mês." },
    { title: "Acompanhe automaticamente", description: "Movimentações, recorrências e compras no cartão alimentam o gasto da categoria." },
    { title: "Configure a caixinha", description: "Defina nome, valor da meta e quanto já foi guardado." },
    { title: "Guarde ou resgate", description: "Movimente valores e acompanhe o percentual concluído." },
  ] },
  { id: "telegram", icon: "Send", title: "Telegram e perfis", summary: "Registre lançamentos pelo chat e centralize perfis autorizados.", steps: [
    { title: "Abra Configurações", description: "Acesse a integração e gere um código de vínculo." },
    { title: "Vincule no bot", description: "Envie o código em conversa privada com o Meuspillabot." },
    { title: "Use frases naturais", description: "Envie “gastei 89,90 no mercado” e confirme os cards apresentados." },
    { title: "Centralize perfis", description: "Convide outro usuário e escolha o perfil usado em cada registro." },
  ] },
  { id: "iphone", icon: "Download", title: "Usar como app no iPhone", summary: "Instale pela tela inicial, sem precisar da App Store.", steps: [
    { title: "Abra no Safari", description: "No iPhone, acesse meuspilla.online usando o navegador Safari." },
    { title: "Toque em Compartilhar", description: "Use o botão com um quadrado e uma seta para cima na barra do Safari." },
    { title: "Escolha Adicionar à Tela de Início", description: "Se a opção não aparecer, role a lista de ações para baixo." },
    { title: "Confirme em Adicionar", description: "Mantenha o nome Meus Pilla e confirme no canto superior direito." },
    { title: "Abra pelo novo ícone", description: "O aplicativo aparecerá na tela inicial e abrirá em uma janela própria." },
  ], tip: "Faça a instalação pelo Safari. Outros navegadores podem não mostrar essa opção." },
  { id: "security", icon: "Settings", title: "Conta e segurança", summary: "Proteja o acesso e mantenha suas informações sincronizadas.", steps: [
    { title: "Use uma senha forte", description: "Crie uma senha exclusiva e não compartilhe seu código de recuperação." },
    { title: "Atualize os dados", description: "Use o botão de atualização para confirmar a sincronização imediatamente." },
    { title: "Saia em aparelhos compartilhados", description: "Use Sair ao terminar e não salve a senha em dispositivos de terceiros." },
    { title: "Acesse os guias novamente", description: "O botão de ajuda permanece disponível depois de ocultar o tutorial inicial." },
  ] },
];

const initialTransactions: Transaction[] = [];
const initialCards: CreditCard[] = [];
const initialPurchases: CardPurchase[] = [];
const initialFrequentIncomes: FrequentIncome[] = [];
const initialRecurringBills: RecurringBill[] = [];
const initialOngoingCommitments: OngoingCommitment[] = [];
const initialBudgets: Budget[] = [];

const cardCoverOptions = [
  { value: "violet", label: "Violeta" },
  { value: "green", label: "Verde" },
  { value: "blue", label: "Azul" },
  { value: "nubank", label: "Nubank" },
  { value: "inter", label: "Inter" },
  { value: "itau", label: "Itaú" },
  { value: "bradesco", label: "Bradesco" },
  { value: "santander", label: "Santander" },
  { value: "caixa", label: "Caixa" },
  { value: "bb", label: "Banco do Brasil" },
  { value: "c6", label: "C6 Bank" },
  { value: "picpay", label: "PicPay" },
];

const cardThemeOptions = [
  { value: "classic", label: "Clássico" },
  { value: "minimal", label: "Minimalista" },
  { value: "aurora", label: "Aurora" },
  { value: "lines", label: "Linhas" },
  { value: "geometric", label: "Geométrico" },
];

const categoryStyle: Record<string, { icon: IconName; color: string; soft: string }> = {
  Renda: { icon: "CircleDollarSign", color: "#267b5a", soft: "#e7f4ed" },
  "Renda extra": { icon: "Sparkles", color: "#267b5a", soft: "#e7f4ed" },
  Salário: { icon: "CircleDollarSign", color: "#267b5a", soft: "#e7f4ed" },
  Adiantamento: { icon: "CircleDollarSign", color: "#267b5a", soft: "#e7f4ed" },
  Benefício: { icon: "Sparkles", color: "#267b5a", soft: "#e7f4ed" },
  Moradia: { icon: "House", color: "#7d5b34", soft: "#f5eee4" },
  "Alimentação": { icon: "Utensils", color: "#bc5b43", soft: "#f9e9e5" },
  Transporte: { icon: "BusFront", color: "#4e6a9a", soft: "#e9eef7" },
  "Saúde": { icon: "HeartPulse", color: "#9b5270", soft: "#f5eaf0" },
  Lazer: { icon: "Gamepad2", color: "#7661a8", soft: "#efebf8" },
  Outros: { icon: "Shapes", color: "#5f675f", soft: "#edf0ed" },
};

const defaultExpenseCategories = ["Alimentação", "Moradia", "Transporte", "Saúde", "Lazer", "Outros"];
const defaultIncomeTransactionCategories = ["Renda", "Renda extra", "Outros"];
const defaultFrequentIncomeCategories = ["Salário", "Adiantamento", "Renda extra", "Benefício", "Outros"];
const systemCategoryDefinitions: SystemCategoryDefinition[] = [
  ...defaultExpenseCategories.map((name) => ({ key: `expense:${name}`, name, type: "expense" as const })),
  ...[...new Set([...defaultIncomeTransactionCategories, ...defaultFrequentIncomeCategories])]
    .map((name) => ({ key: `income:${name}`, name, type: "income" as const })),
];
const categoryIconOptions: { value: IconName; label: string }[] = [
  { value: "House", label: "Casa" },
  { value: "Utensils", label: "Alimentação" },
  { value: "BusFront", label: "Transporte" },
  { value: "HeartPulse", label: "Saúde" },
  { value: "Gamepad2", label: "Lazer" },
  { value: "CircleDollarSign", label: "Dinheiro" },
  { value: "Sparkles", label: "Extras" },
  { value: "CreditCard", label: "Cartão" },
  { value: "ReceiptText", label: "Conta" },
  { value: "Target", label: "Meta" },
  { value: "ChartNoAxesColumnIncreasing", label: "Crescimento" },
  { value: "Send", label: "Envio" },
  { value: "Shapes", label: "Diversos" },
];

function defaultSystemCategoryColor(category: SystemCategoryDefinition) {
  if (categoryStyle[category.name]) return categoryStyle[category.name].color;
  return category.type === "income" ? "#267B5A" : "#6757DF";
}

function defaultSystemCategoryIcon(category: SystemCategoryDefinition): IconName {
  if (categoryStyle[category.name]) return categoryStyle[category.name].icon;
  return category.type === "income" ? "CircleDollarSign" : "Shapes";
}

const money = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
});

function formatDate(date: string) {
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" })
    .format(new Date(`${date}T12:00:00`))
    .replace(".", "");
}

function getCategoryStyle(category: string) {
  return categoryStyle[category] ?? categoryStyle.Outros;
}

type CardAppearance = Pick<CreditCard, "color" | "theme" | "customColor">;

function validHexColor(value?: string) {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toUpperCase() : "";
}

function shadeHexColor(value: string, amount: number) {
  const hex = validHexColor(value).slice(1);
  if (!hex) return "#352D78";
  const channel = (start: number) => Math.max(0, Math.min(255, parseInt(hex.slice(start, start + 2), 16) + amount));
  return `#${[channel(0), channel(2), channel(4)].map((part) => part.toString(16).padStart(2, "0")).join("")}`;
}

function isLightCardColor(value?: string) {
  const hex = validHexColor(value).slice(1);
  if (!hex) return false;
  const red = parseInt(hex.slice(0, 2), 16);
  const green = parseInt(hex.slice(2, 4), 16);
  const blue = parseInt(hex.slice(4, 6), 16);
  return (red * 299 + green * 587 + blue * 114) / 1000 > 178;
}

function cardAppearanceClass(appearance: CardAppearance) {
  const customColor = validHexColor(appearance.customColor);
  return [
    appearance.color || "violet",
    `theme-${appearance.theme || "classic"}`,
    customColor ? "custom-card-color" : "",
    customColor && isLightCardColor(customColor) ? "dark-card-text" : "",
  ].filter(Boolean).join(" ");
}

function cardAppearanceStyle(appearance: CardAppearance) {
  const customColor = validHexColor(appearance.customColor);
  if (!customColor) return undefined;
  return {
    "--card-custom-color": customColor,
    "--card-custom-dark": shadeHexColor(customColor, -54),
  } as CSSProperties;
}

function calculateInstallment(total: number, installments: number, monthlyInterest: number) {
  if (!total || !installments) return { installment: 0, financedTotal: 0, interestTotal: 0 };
  const rate = monthlyInterest / 100;
  const installment = rate > 0
    ? (total * rate * Math.pow(1 + rate, installments)) / (Math.pow(1 + rate, installments) - 1)
    : total / installments;
  const financedTotal = installment * installments;
  return { installment, financedTotal, interestTotal: financedTotal - total };
}

function monthlyCardPurchaseAmount(purchase: CardPurchase) {
  return purchase.recurring
    ? purchase.total
    : calculateInstallment(purchase.total, purchase.installments, purchase.monthlyInterest).installment;
}

function transactionInstallmentCount(transaction: Transaction) {
  return transaction.type === "expense" ? Math.max(1, transaction.installments ?? 1) : 1;
}

function monthlyTransactionAmount(transaction: Transaction) {
  return calculateInstallment(
    transaction.amount,
    transactionInstallmentCount(transaction),
    transaction.monthlyInterest ?? 0,
  ).installment;
}

function monthKeyFromDate(value?: string) {
  return value && /^\d{4}-\d{2}/.test(value) ? value.slice(0, 7) : "";
}

function monthDistance(from: string, to: string) {
  const [fromYear, fromMonth] = from.split("-").map(Number);
  const [toYear, toMonth] = to.split("-").map(Number);
  return (toYear - fromYear) * 12 + (toMonth - fromMonth);
}

function createCashflowMonths(count: number): CashflowMonth[] {
  const now = new Date();
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (count - 1 - index), 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    return {
      key,
      label: new Intl.DateTimeFormat("pt-BR", { month: "short" }).format(date).replace(".", "").toUpperCase(),
      longLabel: new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(date),
      income: 0,
      expense: 0,
      balance: 0,
    };
  });
}

function cashflowScaleMax(value: number) {
  if (value <= 1000) return Math.max(100, Math.ceil(value / 100) * 100);
  return Math.ceil(value / 1000) * 1000;
}

function cashflowAxisLabel(value: number) {
  if (value >= 1000) return `R$ ${(value / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  return money.format(value).replace(",00", "");
}

let tesseractLoader: Promise<TesseractApi> | null = null;

function loadTesseract() {
  if (typeof window === "undefined") return Promise.reject(new Error("OCR unavailable"));
  const browserWindow = window as unknown as { Tesseract?: TesseractApi };
  if (browserWindow.Tesseract) return Promise.resolve(browserWindow.Tesseract);
  if (tesseractLoader) return tesseractLoader;
  tesseractLoader = new Promise<TesseractApi>((resolve, reject) => {
    const existing = document.getElementById("meus-pilla-tesseract") as HTMLScriptElement | null;
    const script = existing ?? document.createElement("script");
    const fail = () => { script.remove(); tesseractLoader = null; reject(new Error("OCR unavailable")); };
    const finish = () => browserWindow.Tesseract ? resolve(browserWindow.Tesseract) : fail();
    script.addEventListener("load", finish, { once: true });
    script.addEventListener("error", fail, { once: true });
    if (!existing) {
      script.id = "meus-pilla-tesseract";
      script.src = "https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js";
      script.crossOrigin = "anonymous";
      document.head.appendChild(script);
    }
  });
  return tesseractLoader;
}

function receiptCurrencyValue(value: string) {
  const cleaned = value.toUpperCase().replace(/O/g, "0").replace(/\s/g, "").replace(/[^\d.,]/g, "");
  if (!cleaned) return Number.NaN;
  if (cleaned.includes(",")) return Number(cleaned.replace(/\./g, "").replace(",", "."));
  const lastDot = cleaned.lastIndexOf(".");
  if (lastDot >= 0 && cleaned.length - lastDot === 3) return Number(`${cleaned.slice(0, lastDot).replace(/\./g, "")}.${cleaned.slice(lastDot + 1)}`);
  return Number(cleaned.replace(/\./g, ""));
}

function normalizeReceiptLine(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
}

function extractReceiptAmount(text: string, lines: string[]) {
  const amountPattern = /(?:R\$\s*)?\d{1,6}(?:(?:\.|\s)\d{3})*[,.]\s?\d{2}/gi;
  const candidates = lines.flatMap((line, index) => {
    const normalized = normalizeReceiptLine(line);
    return (line.match(amountPattern) ?? []).map((raw) => {
      const value = receiptCurrencyValue(raw);
      let score = index / Math.max(lines.length, 1) * 12;
      if (/VALOR\s*(TOTAL|A PAGAR|PAGO)|TOTAL\s*(A PAGAR|GERAL|DA NOTA|DO CUPOM|R\$)|VL\.?\s*TOTAL|TOTALIZADOR/.test(normalized)) score += 180;
      else if (/\bTOTAL\b/.test(normalized) && !/SUBTOTAL/.test(normalized)) score += 115;
      else if (/SUBTOTAL/.test(normalized)) score += 35;
      if (/R\$/.test(normalized)) score += 14;
      if (/TRIBUT|IMPOST|ICMS|ISS\b|IBPT|DESCONTO|TROCO|ECONOMIA|CNPJ|CPF|CHAVE|QTD|QTDE|UNITARIO|PRECO UN/.test(normalized)) score -= 190;
      if (/DINHEIRO|RECEBIDO|FORMA DE PAGAMENTO/.test(normalized) && !/VALOR PAGO/.test(normalized)) score -= 80;
      return { value, score, index };
    });
  }).filter((candidate) => Number.isFinite(candidate.value) && candidate.value > 0 && candidate.value < 1_000_000);

  if (!candidates.length) {
    const fallback = (text.match(amountPattern) ?? []).map(receiptCurrencyValue)
      .filter((value) => Number.isFinite(value) && value > 0 && value < 1_000_000);
    return fallback.length ? Math.max(...fallback) : 0;
  }
  candidates.sort((left, right) => right.score - left.score || right.index - left.index || right.value - left.value);
  if (candidates[0].score >= 90) return candidates[0].value;
  return Math.max(...candidates.filter((candidate) => candidate.score > -80).map((candidate) => candidate.value), 0);
}

function extractReceiptDate(lines: string[]) {
  const datePattern = /\b(\d{2})[\/.\-](\d{2})[\/.\-](\d{2}|\d{4})\b/g;
  const candidates = lines.flatMap((line, index) => {
    const normalized = normalizeReceiptLine(line);
    return Array.from(line.matchAll(datePattern)).map((match) => {
      const year = Number(match[3].length === 2 ? `20${match[3]}` : match[3]);
      const month = Number(match[2]);
      const day = Number(match[1]);
      const date = new Date(year, month - 1, day);
      const valid = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
      let score = index / Math.max(lines.length, 1) * 6;
      if (/EMISSAO|EMITIDA|DATA\s*(DA COMPRA|DE EMISSAO)?|DATA\/HORA/.test(normalized)) score += 100;
      if (/AUTORIZACAO|PROTOCOLO|CHAVE|CNPJ|CADASTRO/.test(normalized)) score -= 60;
      return { date: valid ? `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}` : "", score };
    });
  }).filter((candidate) => candidate.date);
  candidates.sort((left, right) => right.score - left.score);
  return candidates[0]?.date ?? new Date().toISOString().slice(0, 10);
}

function extractReceiptDescription(lines: string[]) {
  const headerLines = lines.slice(0, 24);
  const labelledIndex = headerLines.findIndex((line) => /NOME\s+FANTASIA|RAZAO\s+SOCIAL|ESTABELECIMENTO/.test(normalizeReceiptLine(line)));
  if (labelledIndex >= 0) {
    const labelled = headerLines[labelledIndex].split(/[:\-]/).slice(1).join(" ").trim();
    const following = headerLines[labelledIndex + 1]?.trim() ?? "";
    const value = labelled.length >= 3 ? labelled : following;
    if (/[\p{L}]{3}/u.test(value)) return value;
  }

  const ignored = /DANFE|NFC-?E|SAT\b|CUPOM|NOTA\s+FISCAL|DOCUMENTO|CNPJ|CPF|INSCR|\bIE\b|ENDERE|RUA\b|AVENIDA|AV\.|RODOVIA|CEP\b|EXTRATO|CONSUMIDOR|SECRETARIA|PREFEITURA|FAZENDA|SEFAZ|WWW\.|HTTP|CHAVE|AUTORIZACAO|PROTOCOLO|ITEM|CODIGO|DESCRICAO|QTDE|UNITARIO|TOTAL/;
  const ranked = headerLines.map((line, index) => {
    const normalized = normalizeReceiptLine(line);
    const letters = (line.match(/[\p{L}]/gu) ?? []).length;
    let score = 35 - index;
    if (letters >= 5) score += 18;
    if (letters / Math.max(line.length, 1) > .55) score += 12;
    if (/LTDA|ME\b|EIRELI|MERCADO|SUPERMERC|RESTAUR|FARMAC|COMERCIO|LOJA/.test(normalized)) score += 28;
    if (ignored.test(normalized)) score -= 120;
    if (/^\d|\d{5,}|R\$|[|_]{2,}/.test(normalized)) score -= 45;
    return { line, score };
  }).filter(({ line }) => line.length >= 3 && line.length <= 80 && /[\p{L}]{3}/u.test(line));
  ranked.sort((left, right) => right.score - left.score);
  return ranked[0]?.line ?? "Compra da nota fiscal";
}

function suggestReceiptCategory(text: string) {
  const normalized = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  if (/MERCADO|SUPERMERC|ATACAD|PADARIA|RESTAUR|LANCHON|ALIMENTO|HORTIFRUT|ACOUGUE/.test(normalized)) return "Alimentação";
  if (/POSTO|COMBUST|GASOLINA|ETANOL|UBER|99APP|TAXI|ESTACION|PEDAGIO|TRANSPORTE/.test(normalized)) return "Transporte";
  if (/FARMAC|DROGARIA|HOSPITAL|CLINICA|LABORATOR|MEDIC/.test(normalized)) return "Saúde";
  if (/ENERGIA|ELETRIC|SANEAMENTO|AGUA|ALUGUEL|CONDOMIN|MATERIAL DE CONSTRU/.test(normalized)) return "Moradia";
  if (/CINEMA|TEATRO|SHOW|PARQUE|BAR |PIZZARIA|STREAMING|VIAGEM/.test(normalized)) return "Lazer";
  return "Outros";
}

function parseReceiptText(text: string): ReceiptScanDraft {
  const lines = text.split(/\r?\n/).map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean);
  const amount = extractReceiptAmount(text, lines);
  const description = extractReceiptDescription(lines);
  return {
    description: description.replace(/[^\p{L}\p{N}\s.&'\-/]/gu, "").trim() || "Compra da nota fiscal",
    amount: amount ? amount.toFixed(2).replace(".", ",") : "",
    date: extractReceiptDate(lines),
    category: suggestReceiptCategory(`${description}\n${text}`),
  };
}

function normalizeReceiptImage(file: File) {
  return new Promise<File>((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maximumSide = 3200;
      const targetShortSide = 1800;
      const upscale = targetShortSide / Math.min(image.naturalWidth, image.naturalHeight);
      const scale = Math.min(maximumSide / Math.max(image.naturalWidth, image.naturalHeight), Math.max(1, upscale));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) return reject(new Error("Image unavailable"));
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.filter = "grayscale(1) contrast(1.32) brightness(1.08)";
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => blob
        ? resolve(new File([blob], `${file.name.replace(/\.[^.]+$/, "") || "nota-fiscal"}.jpg`, { type: "image/jpeg" }))
        : reject(new Error("Image unavailable")), "image/jpeg", .94);
    };
    image.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error("Image unavailable")); };
    image.src = objectUrl;
  });
}

export function FinanceDashboard({ initialView = "overview" }: { initialView?: AppView }) {
  const [activeView, setActiveView] = useState<AppView>(initialView);
  const [transactions, setTransactions] = useState<Transaction[]>(initialTransactions);
  const [ready, setReady] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [transactionType, setTransactionType] = useState<TransactionType>("expense");
  const [transactionTotal, setTransactionTotal] = useState("");
  const [transactionInstallments, setTransactionInstallments] = useState(1);
  const [transactionInterest, setTransactionInterest] = useState(0);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | TransactionType>("all");
  const [goalBox, setGoalBox] = useState<GoalBox>({ name: "Minha meta", target: 0, amount: 0 });
  const [goalInput, setGoalInput] = useState("");
  const [showGoalInput, setShowGoalInput] = useState(false);
  const [goalAction, setGoalAction] = useState<"deposit" | "withdraw">("deposit");
  const [isGoalSettingsOpen, setIsGoalSettingsOpen] = useState(false);
  const [cards, setCards] = useState<CreditCard[]>(initialCards);
  const [cardPurchases, setCardPurchases] = useState<CardPurchase[]>(initialPurchases);
  const [frequentIncomes, setFrequentIncomes] = useState<FrequentIncome[]>(initialFrequentIncomes);
  const [recurringBills, setRecurringBills] = useState<RecurringBill[]>(initialRecurringBills);
  const [ongoingCommitments, setOngoingCommitments] = useState<OngoingCommitment[]>(initialOngoingCommitments);
  const [budgets, setBudgets] = useState<Budget[]>(initialBudgets);
  const [isCardModalOpen, setIsCardModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<CreditCard | null>(null);
  const [cardColorPreset, setCardColorPreset] = useState("violet");
  const [cardTheme, setCardTheme] = useState("classic");
  const [cardUsesCustomColor, setCardUsesCustomColor] = useState(false);
  const [cardCustomColor, setCardCustomColor] = useState("#6D5CE7");
  const [isPurchaseModalOpen, setIsPurchaseModalOpen] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState<CardPurchase | null>(null);
  const [purchaseToDelete, setPurchaseToDelete] = useState<CardPurchase | null>(null);
  const [isDeletingPurchase, setIsDeletingPurchase] = useState(false);
  const [isFrequentIncomeModalOpen, setIsFrequentIncomeModalOpen] = useState(false);
  const [editingFrequentIncome, setEditingFrequentIncome] = useState<FrequentIncome | null>(null);
  const [frequentIncomeValueType, setFrequentIncomeValueType] = useState<"fixed" | "variable">("fixed");
  const [variableIncomeToUpdate, setVariableIncomeToUpdate] = useState<FrequentIncome | null>(null);
  const [frequentIncomeToDelete, setFrequentIncomeToDelete] = useState<FrequentIncome | null>(null);
  const [isRecurringModalOpen, setIsRecurringModalOpen] = useState(false);
  const [editingRecurringBill, setEditingRecurringBill] = useState<RecurringBill | null>(null);
  const [recurringValueType, setRecurringValueType] = useState<"fixed" | "variable">("fixed");
  const [variableBillToUpdate, setVariableBillToUpdate] = useState<RecurringBill | null>(null);
  const [recurringBillToDelete, setRecurringBillToDelete] = useState<RecurringBill | null>(null);
  const [isDeletingRecurringBill, setIsDeletingRecurringBill] = useState(false);
  const [isOngoingModalOpen, setIsOngoingModalOpen] = useState(false);
  const [editingOngoingCommitment, setEditingOngoingCommitment] = useState<OngoingCommitment | null>(null);
  const [ongoingCommitmentToDelete, setOngoingCommitmentToDelete] = useState<OngoingCommitment | null>(null);
  const [ongoingKind, setOngoingKind] = useState<OngoingCommitment["kind"]>("installment");
  const [ongoingUsesCard, setOngoingUsesCard] = useState(false);
  const [ongoingCardId, setOngoingCardId] = useState<number | null>(null);
  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);
  const [budgetToDelete, setBudgetToDelete] = useState<Budget | null>(null);
  const [newBudgetCategory, setNewBudgetCategory] = useState("");
  const [categoryOverrides, setCategoryOverrides] = useState<CategoryOverride[]>([]);
  const [customCategories, setCustomCategories] = useState<CustomCategory[]>([]);
  const [isCategoryManagerOpen, setIsCategoryManagerOpen] = useState(false);
  const [editingSystemCategory, setEditingSystemCategory] = useState<SystemCategoryDefinition | null>(null);
  const [editingCustomCategory, setEditingCustomCategory] = useState<CustomCategory | null>(null);
  const [isReceiptScannerOpen, setIsReceiptScannerOpen] = useState(false);
  const [receiptScanFile, setReceiptScanFile] = useState<File | null>(null);
  const [receiptScanPreview, setReceiptScanPreview] = useState("");
  const [receiptScanStatus, setReceiptScanStatus] = useState<"idle" | "preparing" | "reading" | "review" | "error">("idle");
  const [receiptScanProgress, setReceiptScanProgress] = useState(0);
  const [receiptScanMessage, setReceiptScanMessage] = useState("");
  const [receiptScanDraft, setReceiptScanDraft] = useState<ReceiptScanDraft>({ description: "", amount: "", date: new Date().toISOString().slice(0, 10), category: "Outros" });
  const [receiptScanCardId, setReceiptScanCardId] = useState<number | null>(null);
  const [receiptScanInstallments, setReceiptScanInstallments] = useState(1);
  const [receiptScanInterest, setReceiptScanInterest] = useState(0);
  const [isSavingScannedReceipt, setIsSavingScannedReceipt] = useState(false);
  const [purchaseTotal, setPurchaseTotal] = useState("");
  const [purchaseInstallments, setPurchaseInstallments] = useState(1);
  const [purchaseInterest, setPurchaseInterest] = useState(0);
  const [purchaseRecurring, setPurchaseRecurring] = useState(false);
  const [receiptNames, setReceiptNames] = useState<Record<number, string>>({});
  const [backendStatus, setBackendStatus] = useState<BackendStatus>("loading");
  const [canWrite, setCanWrite] = useState(true);
  const [userDisplayName, setUserDisplayName] = useState("Usuário");
  const [telegramImports, setTelegramImports] = useState(0);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isHeaderActionsOpen, setIsHeaderActionsOpen] = useState(false);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>([]);
  const [tutorialCompleted, setTutorialCompleted] = useState(false);
  const [isTutorialOpen, setIsTutorialOpen] = useState(false);
  const [selectedTutorialTopicId, setSelectedTutorialTopicId] = useState<string | null>(null);
  const [doNotShowTutorialAgain, setDoNotShowTutorialAgain] = useState(false);
  const [cashflowRange, setCashflowRange] = useState<3 | 6 | 12>(6);
  const [isCashflowHistoryOpen, setIsCashflowHistoryOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [valuesHidden, setValuesHidden] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [toast, setToast] = useState("");
  const [transactionSavePhase, setTransactionSavePhase] = useState<SavePhase>("idle");
  const [transactionFormError, setTransactionFormError] = useState("");
  const [recurringSavePhase, setRecurringSavePhase] = useState<SavePhase>("idle");
  const [recurringFormError, setRecurringFormError] = useState("");
  const [frequentIncomeFormError, setFrequentIncomeFormError] = useState("");
  const [quickValueFormError, setQuickValueFormError] = useState("");
  const [movementCheck, setMovementCheck] = useState<{ message: string; key: number } | null>(null);
  const displayedSystemCategoryName = (type: "expense" | "income", name: string) => (
    categoryOverrides.find((category) => category.key === `${type}:${name}`)?.name ?? name
  );
  const expenseCategories = useMemo(() => [
    ...defaultExpenseCategories.map((name) => categoryOverrides.find((category) => category.key === `expense:${name}`)?.name ?? name),
    ...customCategories.filter((category) => category.type === "expense").map((category) => category.name),
  ], [categoryOverrides, customCategories]);
  const incomeTransactionCategories = useMemo(() => [
    ...defaultIncomeTransactionCategories.map((name) => categoryOverrides.find((category) => category.key === `income:${name}`)?.name ?? name),
    ...customCategories.filter((category) => category.type === "income").map((category) => category.name),
  ], [categoryOverrides, customCategories]);
  const frequentIncomeCategories = useMemo(() => [
    ...defaultFrequentIncomeCategories.map((name) => categoryOverrides.find((category) => category.key === `income:${name}`)?.name ?? name),
    ...customCategories.filter((category) => category.type === "income").map((category) => category.name),
  ], [categoryOverrides, customCategories]);
  const financeStateRef = useRef<FinanceStatePayload>({ transactions: [], goalBox: { name: "Minha meta", target: 0, amount: 0 }, cards: [], cardPurchases: [], frequentIncomes: [], recurringBills: [], ongoingCommitments: [], budgets: [], categoryOverrides: [], customCategories: [], readNotificationIds: [], tutorialCompleted: false });
  const applyingRemoteStateRef = useRef(false);
  const pendingLocalChangesRef = useRef(false);
  const savingStateRef = useRef(false);
  const localChangeVersionRef = useRef(0);
  const telegramSyncingRef = useRef(false);

  const currentFinanceState: FinanceStatePayload = { transactions, goalBox, cards, cardPurchases, frequentIncomes, recurringBills, ongoingCommitments, budgets, categoryOverrides, customCategories, readNotificationIds, tutorialCompleted };
  financeStateRef.current = currentFinanceState;

  function applyFinanceState(state: FinanceStatePayload) {
    setTransactions(state.transactions ?? []);
    setGoalBox(state.goalBox ?? { name: "Minha meta", target: 0, amount: 0 });
    setCards(state.cards ?? []);
    setCardPurchases(state.cardPurchases ?? []);
    setFrequentIncomes(state.frequentIncomes ?? []);
    setRecurringBills(state.recurringBills ?? []);
    setOngoingCommitments(state.ongoingCommitments ?? []);
    setBudgets(state.budgets ?? []);
    setCategoryOverrides(state.categoryOverrides ?? []);
    setCustomCategories(state.customCategories ?? []);
    setReadNotificationIds(state.readNotificationIds ?? []);
    setTutorialCompleted(state.tutorialCompleted ?? false);
    const requestedTutorial = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("tutorial") : null;
    setSelectedTutorialTopicId(tutorialTopics.some((topic) => topic.id === requestedTutorial) ? requestedTutorial : null);
    setIsTutorialOpen(Boolean(requestedTutorial) || !(state.tutorialCompleted ?? false));
  }

  function displayCategoryStyle(category: string) {
    const systemCategory = categoryOverrides.find((item) => item.name === category);
    if (systemCategory) {
      const color = validHexColor(systemCategory.color) || defaultSystemCategoryColor(systemCategoryDefinitions.find((item) => item.key === systemCategory.key) ?? systemCategory);
      const originalCategory = systemCategoryDefinitions.find((item) => item.key === systemCategory.key)?.name ?? category;
      return { icon: systemCategory.icon ?? getCategoryStyle(originalCategory).icon, color, soft: `${color}18` };
    }
    const customCategory = customCategories.find((item) => item.name === category);
    if (!customCategory) return getCategoryStyle(category);
    const color = validHexColor(customCategory.color) || "#6757DF";
    return { icon: customCategory.icon ?? "Shapes" as IconName, color, soft: `${color}18` };
  }

  function navigateToView(event: ReactMouseEvent<HTMLAnchorElement>, view: AppView) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const nextPath = pathByView[view];
    if (window.location.pathname !== nextPath) window.history.pushState(null, "", nextPath);
    setActiveView(view);
    setIsMobileMenuOpen(false);
    setIsHeaderActionsOpen(false);
    setIsNotificationsOpen(false);
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  async function refreshFinanceData(showFeedback = false) {
    if (pendingLocalChangesRef.current || savingStateRef.current) {
      if (showFeedback) setToast("Salvando suas alterações antes de atualizar.");
      return;
    }
    setIsSyncing(true);
    try {
      const [stateResponse, receiptsResponse] = await Promise.all([
        fetch("/api/finance/state", { cache: "no-store" }),
        fetch("/api/receipts", { cache: "no-store" }),
      ]);
      if (stateResponse.status === 401) {
        setBackendStatus("unauthenticated");
        return;
      }
      if (!stateResponse.ok) throw new Error("Unable to refresh secure state");
      const payload = await stateResponse.json() as { state: FinanceStatePayload; user?: { displayName?: string }; canWrite?: boolean };
      if (JSON.stringify(payload.state) !== JSON.stringify(financeStateRef.current)) {
        applyingRemoteStateRef.current = true;
        applyFinanceState(payload.state);
      }
      if (payload.user?.displayName) setUserDisplayName(payload.user.displayName);
      if (typeof payload.canWrite === "boolean") setCanWrite(payload.canWrite);
      if (receiptsResponse.ok) {
        const receiptsPayload = await receiptsResponse.json() as { receipts?: Array<{ clientId: string; name: string }> };
        setReceiptNames(Object.fromEntries((receiptsPayload.receipts ?? []).map((receipt) => [Number(receipt.clientId), receipt.name])));
      }
      setLastSyncedAt(new Date());
      if (showFeedback) setToast("Dados atualizados com segurança.");
    } catch {
      if (showFeedback) setToast("Não foi possível atualizar agora. Tentaremos novamente automaticamente.");
    } finally {
      setIsSyncing(false);
    }
  }

  useEffect(() => {
    const syncViewFromLocation = () => setActiveView(viewByPath[window.location.pathname] ?? viewByHash[window.location.hash] ?? initialView);
    syncViewFromLocation();
    window.addEventListener("hashchange", syncViewFromLocation);
    window.addEventListener("popstate", syncViewFromLocation);
    return () => {
      window.removeEventListener("hashchange", syncViewFromLocation);
      window.removeEventListener("popstate", syncViewFromLocation);
    };
  }, [initialView]);

  useEffect(() => {
    let cancelled = false;
    async function loadSecureState() {
      try {
        const [response, receiptsResponse] = await Promise.all([
          fetch("/api/finance/state", { cache: "no-store" }),
          fetch("/api/receipts", { cache: "no-store" }),
        ]);
        if (response.status === 401) {
          if (!cancelled) setBackendStatus("unauthenticated");
          return;
        }
        if (!response.ok) throw new Error("Unable to load secure state");
        const payload = await response.json() as {
          state: FinanceStatePayload;
          user?: { displayName?: string };
          canWrite?: boolean;
          resetPerformed?: boolean;
        };
        if (cancelled) return;
        applyingRemoteStateRef.current = true;
        applyFinanceState(payload.state);
        setUserDisplayName(payload.user?.displayName || "Usuário");

        if (receiptsResponse.ok) {
          const receiptsPayload = await receiptsResponse.json() as { receipts?: Array<{ clientId: string; name: string }> };
          setReceiptNames(Object.fromEntries((receiptsPayload.receipts ?? []).map((receipt) => [Number(receipt.clientId), receipt.name])));
        }

        ["meus-pilla-transactions", "meus-pilla-goal", "meus-pilla-goal-box", "meus-pilla-cards", "meus-pilla-card-purchases", "meus-pilla-recurring-bills", "meus-pilla-read-notifications"]
          .forEach((key) => window.localStorage.removeItem(key));
        window.indexedDB?.deleteDatabase("meus-pilla-receipts");
        setCanWrite(payload.canWrite !== false);
        setBackendStatus("ready");
        setReady(true);
        if (payload.canWrite === false) setToast("Você está como somente leitura neste painel compartilhado.");
        setLastSyncedAt(new Date());
        if (payload.resetPerformed) setToast("Ambiente seguro criado. Seus dados financeiros começaram do zero.");
      } catch {
        if (!cancelled) setBackendStatus("error");
      }
    }
    loadSecureState();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!ready || backendStatus !== "ready") return;
    const refresh = () => {
      if (document.visibilityState === "visible") refreshFinanceData(false).catch(() => undefined);
    };
    const interval = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [ready, backendStatus]);

  useEffect(() => {
    if (!ready || !canWrite) return;
    fetch("/api/cards", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ cards: cards.map(({ id, name, holderName, last4, color }) => ({ id, name, holderName, last4, color })) }),
    }).catch(() => undefined);
  }, [cards, ready, canWrite]);

  useEffect(() => {
    if (!ready || !canWrite) return;
    async function syncTelegram() {
      if (telegramSyncingRef.current) return;
      telegramSyncingRef.current = true;
      try {
      const response = await fetch("/api/telegram/entries", { cache: "no-store" });
      if (!response.ok) return;
      const payload = await response.json() as { entries?: TelegramEntry[] };
      const entries = payload.entries ?? [];
      if (!entries.length) return;
      pendingLocalChangesRef.current = true;

      const date = new Date().toISOString().slice(0, 10);
      const transactionEntries = entries.filter((entry) => entry.kind === "transaction");
      const recurringEntries = entries.filter((entry) => entry.kind === "recurring");
      const cardEntries = entries.filter((entry) => entry.kind === "card_purchase");

      if (transactionEntries.length) setTransactions((current) => [
        ...transactionEntries.map((entry) => ({
          id: 2_000_000_000 + entry.id,
          description: entry.description,
          category: entry.category,
          type: entry.transactionType ?? "expense" as TransactionType,
           amount: entry.amountCents / 100,
           date,
           receiptEntryId: entry.receiptName ? entry.id : undefined,
           receiptName: entry.receiptName ?? undefined,
           profileName: entry.sourceName ?? undefined,
         })),
        ...current.filter((item) => !transactionEntries.some((entry) => item.id === 2_000_000_000 + entry.id)),
      ]);

      if (recurringEntries.length) setRecurringBills((current) => [
        ...current.filter((item) => !recurringEntries.some((entry) => item.id === 3_000_000_000 + entry.id)),
        ...recurringEntries.map((entry) => ({ id: 3_000_000_000 + entry.id, description: entry.description, amount: entry.amountCents / 100, category: entry.category, dueDay: entry.dueDay ?? 10, active: true, startDate: date, profileName: entry.sourceName ?? undefined })),
      ].sort((a, b) => a.dueDay - b.dueDay));

      if (cardEntries.length) setCardPurchases((current) => [
        ...cardEntries.map((entry) => ({
          id: 4_000_000_000 + entry.id,
          description: entry.description,
          category: expenseCategories.includes(entry.category) ? entry.category : "Outros",
          cardId: cards.find((card) => String(card.id) === entry.cardClientId)?.id
            ?? cards.find((card) => card.name === entry.cardName)?.id
            ?? cards[0]?.id
            ?? 1,
          total: entry.amountCents / 100,
          installments: entry.installments,
          monthlyInterest: entry.monthlyInterest,
          date,
          receiptEntryId: entry.receiptName ? entry.id : undefined,
          receiptName: entry.receiptName ?? undefined,
          profileName: entry.sourceName ?? undefined,
        })),
        ...current.filter((item) => !cardEntries.some((entry) => item.id === 4_000_000_000 + entry.id)),
      ]);

      await fetch("/api/telegram/entries", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids: entries.map((entry) => entry.id) }) });
      setTelegramImports(entries.length);
      setToast(`${entries.length} lançamento${entries.length > 1 ? "s" : ""} importado${entries.length > 1 ? "s" : ""} do Telegram.`);
      } finally {
        telegramSyncingRef.current = false;
      }
    }
    const syncWhenVisible = () => {
      if (document.visibilityState === "visible") syncTelegram().catch(() => undefined);
    };
    syncWhenVisible();
    const interval = window.setInterval(syncWhenVisible, 30_000);
    window.addEventListener("focus", syncWhenVisible);
    return () => { window.clearInterval(interval); window.removeEventListener("focus", syncWhenVisible); };
  }, [cards, ready, canWrite, expenseCategories]);

  useEffect(() => {
    if (!ready || backendStatus !== "ready" || !canWrite) return;
    if (applyingRemoteStateRef.current) {
      applyingRemoteStateRef.current = false;
      pendingLocalChangesRef.current = false;
      return;
    }
    const state = currentFinanceState;
    const version = ++localChangeVersionRef.current;
    pendingLocalChangesRef.current = true;
    let cancelled = false;
    const save = async (attempt = 0) => {
      if (cancelled) return;
      savingStateRef.current = true;
      try {
        const response = await fetch("/api/finance/state", {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(state),
        });
        if (response.status === 401) setBackendStatus("unauthenticated");
        else if (!response.ok) setToast("Não foi possível salvar as alterações com segurança.");
        else if (localChangeVersionRef.current === version) {
          pendingLocalChangesRef.current = false;
          setLastSyncedAt(new Date());
        }
      } catch {
        if (!cancelled && attempt < 2) {
          window.setTimeout(() => save(attempt + 1), 3_000);
          return;
        }
        if (!cancelled) setToast("Sem conexão. Tentaremos salvar novamente quando você alterar algum dado.");
      } finally {
        savingStateRef.current = false;
      }
    };
    const timer = window.setTimeout(() => save(), 450);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [transactions, goalBox, cards, cardPurchases, frequentIncomes, recurringBills, ongoingCommitments, budgets, categoryOverrides, customCategories, readNotificationIds, tutorialCompleted, ready, backendStatus, canWrite]);

  useEffect(() => {
    setValuesHidden(window.localStorage.getItem("meus-pilla-hide-values") === "true");
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!isMobileMenuOpen) return;

    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsMobileMenuOpen(false);
    };

    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isMobileMenuOpen]);

  const filteredTransactions = useMemo(() => {
    const normalizedQuery = query.toLocaleLowerCase("pt-BR");
    return transactions
      .filter((item) => filter === "all" || item.type === filter)
      .filter((item) => `${item.description} ${item.category}`.toLocaleLowerCase("pt-BR").includes(normalizedQuery))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, filter, query]);

  const spendingByCategory = useMemo<Record<string, CategorySpending>>(() => {
    const currentMonthKey = createCashflowMonths(1)[0]?.key ?? "";
    const result: Record<string, CategorySpending> = {};
    const addSpending = (category: string, source: "transactions" | "recurring" | "cards", amount: number) => {
      const normalizedCategory = expenseCategories.includes(category) ? category : "Outros";
      const current = result[normalizedCategory] ?? { transactions: 0, recurring: 0, cards: 0, total: 0 };
      current[source] += amount;
      current.total += amount;
      result[normalizedCategory] = current;
    };

    transactions.filter((item) => item.type === "expense").forEach((item) => {
      const distance = monthDistance(monthKeyFromDate(item.date) || currentMonthKey, currentMonthKey);
      if (distance >= 0 && distance < transactionInstallmentCount(item)) {
        addSpending(item.category, "transactions", monthlyTransactionAmount(item));
      }
    });

    recurringBills
      .filter((bill) => bill.active && monthDistance(monthKeyFromDate(bill.startDate) || currentMonthKey, currentMonthKey) >= 0)
      .forEach((bill) => addSpending(bill.category, "recurring", bill.amount));

    cardPurchases.forEach((purchase) => {
      const distance = monthDistance(monthKeyFromDate(purchase.date) || currentMonthKey, currentMonthKey);
      if (distance >= 0 && (purchase.recurring || distance < purchase.installments)) {
        addSpending(purchase.category || "Outros", "cards", monthlyCardPurchaseAmount(purchase));
      }
    });

    return result;
  }, [transactions, recurringBills, cardPurchases, expenseCategories]);
  const budgetCategoriesToDisplay = useMemo(() => expenseCategories.filter((category) => (
    budgets.some((budget) => budget.category === category) || (spendingByCategory[category]?.total ?? 0) > 0
  )), [budgets, spendingByCategory, expenseCategories]);

  const activeCardCommitments = useMemo(() => ongoingCommitments.filter((commitment) => (
    commitment.kind === "installment"
    && typeof commitment.cardId === "number"
    && commitment.paidInstallments < commitment.totalInstallments
  )), [ongoingCommitments]);

  const cardPurchaseInvoiceTotal = useMemo(() => (
    cardPurchases.reduce((sum, purchase) => sum + monthlyCardPurchaseAmount(purchase), 0)
  ), [cardPurchases]);

  const cardInvoiceTotal = useMemo(() => {
    const commitmentsTotal = activeCardCommitments.reduce((sum, commitment) => sum + commitment.installmentAmount, 0);
    return cardPurchaseInvoiceTotal + commitmentsTotal;
  }, [cardPurchaseInvoiceTotal, activeCardCommitments]);

  const recurringTotal = useMemo(() => recurringBills.filter((bill) => bill.active).reduce((sum, bill) => sum + bill.amount, 0), [recurringBills]);
  const frequentIncomeTotal = useMemo(() => frequentIncomes.filter((income) => income.active).reduce((sum, income) => sum + income.amount, 0), [frequentIncomes]);
  const ongoingSummary = useMemo(() => {
    const active = ongoingCommitments.filter((item) => item.paidInstallments < item.totalInstallments);
    const monthly = active.reduce((sum, item) => sum + item.installmentAmount, 0);
    const remaining = active.reduce((sum, item) => sum + item.installmentAmount * (item.totalInstallments - item.paidInstallments), 0);
    const paid = ongoingCommitments.reduce((sum, item) => sum + item.paidInstallments, 0);
    const total = ongoingCommitments.reduce((sum, item) => sum + item.totalInstallments, 0);
    return { active: active.length, monthly, remaining, progress: total ? Math.round((paid / total) * 100) : 0 };
  }, [ongoingCommitments]);
  const cashflowHistory = useMemo(() => {
    const months = createCashflowMonths(12);
    const monthMap = new Map(months.map((month) => [month.key, month]));
    const currentMonthKey = months.at(-1)?.key ?? "";

    transactions.forEach((transaction) => {
      const startMonth = monthKeyFromDate(transaction.date);
      if (transaction.type === "income") {
        const month = monthMap.get(startMonth);
        if (month) month.income += transaction.amount;
        return;
      }
      months.forEach((month) => {
        const distance = monthDistance(startMonth || currentMonthKey, month.key);
        if (distance >= 0 && distance < transactionInstallmentCount(transaction)) {
          month.expense += monthlyTransactionAmount(transaction);
        }
      });
    });

    frequentIncomes.forEach((income) => {
      const startMonth = monthKeyFromDate(income.startDate) || currentMonthKey;
      months.forEach((month) => {
        const distance = monthDistance(startMonth, month.key);
        if (distance >= 0 && (income.active || month.key !== currentMonthKey)) month.income += income.amount;
      });
    });

    recurringBills.forEach((bill) => {
      const startMonth = monthKeyFromDate(bill.startDate) || currentMonthKey;
      months.forEach((month) => {
        const distance = monthDistance(startMonth, month.key);
        if (distance >= 0 && (bill.active || month.key !== currentMonthKey)) month.expense += bill.amount;
      });
    });

    cardPurchases.forEach((purchase) => {
      const startMonth = monthKeyFromDate(purchase.date) || currentMonthKey;
      months.forEach((month) => {
        const distance = monthDistance(startMonth, month.key);
        if (distance < 0) return;
        if (purchase.recurring || distance < purchase.installments) month.expense += monthlyCardPurchaseAmount(purchase);
      });
    });

    ongoingCommitments.forEach((commitment) => {
      const startMonth = monthKeyFromDate(commitment.startDate) || currentMonthKey;
      months.forEach((month) => {
        const distance = monthDistance(startMonth, month.key);
        const isCurrentOpenInstallment = month.key === currentMonthKey && commitment.paidInstallments < commitment.totalInstallments;
        if ((distance >= 0 && distance < commitment.totalInstallments) || isCurrentOpenInstallment) {
          month.expense += commitment.installmentAmount;
        }
      });
    });

    return months.map((month) => ({ ...month, balance: month.income - month.expense }));
  }, [transactions, frequentIncomes, recurringBills, cardPurchases, ongoingCommitments]);
  const cashflowData = cashflowHistory.slice(-cashflowRange);
  const currentCashflow = cashflowHistory.at(-1) ?? { income: 0, expense: 0, balance: 0 };
  const maximumCashflowValue = cashflowScaleMax(Math.max(0, ...cashflowData.flatMap((month) => [month.income, month.expense])));
  const cashflowAxisValues = [1, 0.75, 0.5, 0.25, 0].map((ratio) => maximumCashflowValue * ratio);
  const totals = { income: currentCashflow.income, expense: currentCashflow.expense, balance: currentCashflow.balance };

  // Quebra do mês atual para cascata/Sankey/treemap, nas mesmas regras do
  // fluxo de caixa: a soma das fatias fecha com totals.income/totals.expense.
  const monthFlow = useMemo(() => {
    const currentMonthKey = createCashflowMonths(1)[0]?.key ?? "";
    const incomeMap = new Map<string, number>();
    const addIncome = (category: string, amount: number) => {
      if (amount > 0) incomeMap.set(category, (incomeMap.get(category) ?? 0) + amount);
    };
    transactions
      .filter((item) => item.type === "income" && monthKeyFromDate(item.date) === currentMonthKey)
      .forEach((item) => addIncome(item.category || "Outros", item.amount));
    frequentIncomes
      .filter((income) => income.active
        && monthDistance(monthKeyFromDate(income.startDate) || currentMonthKey, currentMonthKey) >= 0)
      .forEach((income) => addIncome(income.category || "Outros", income.amount));

    const expenseMap = new Map<string, number>();
    Object.entries(spendingByCategory).forEach(([category, spending]) => {
      if (spending.total > 0) expenseMap.set(category, spending.total);
    });
    // Compromissos em andamento não têm categoria própria; entram como um
    // bloco só, com a mesma regra de inclusão do fluxo de caixa do mês.
    let commitmentsTotal = 0;
    ongoingCommitments.forEach((commitment) => {
      const distance = monthDistance(monthKeyFromDate(commitment.startDate) || currentMonthKey, currentMonthKey);
      const isCurrentOpenInstallment = commitment.paidInstallments < commitment.totalInstallments;
      if ((distance >= 0 && distance < commitment.totalInstallments) || isCurrentOpenInstallment) {
        commitmentsTotal += commitment.installmentAmount;
      }
    });
    if (commitmentsTotal > 0) {
      expenseMap.set("Compromissos", (expenseMap.get("Compromissos") ?? 0) + commitmentsTotal);
    }

    const toSlices = (map: Map<string, number>): Array<{ label: string; value: number }> => (
      [...map.entries()]
        .map(([label, value]) => ({ label, value }))
        .sort((a, b) => b.value - a.value)
    );
    return { income: toSlices(incomeMap), expense: toSlices(expenseMap) };
  }, [transactions, frequentIncomes, spendingByCategory, ongoingCommitments]);
  const monthFlowIncome: FlowSlice[] = monthFlow.income.map((slice) => ({
    ...slice,
    color: displayCategoryStyle(slice.label).color,
  }));
  const monthFlowExpense: FlowSlice[] = monthFlow.expense.map((slice) => ({
    ...slice,
    color: slice.label === "Compromissos" ? "#6757df" : displayCategoryStyle(slice.label).color,
  }));
  const committedPercentage = totals.income > 0
    ? Math.round((totals.expense / totals.income) * 100)
    : totals.expense > 0 ? 100 : 0;
  const isOvercommitted = totals.balance < 0;
  const totalDebt = ongoingSummary.remaining + cardPurchaseInvoiceTotal;
  const goalProgress = goalBox.target > 0 ? Math.min(100, Math.round((goalBox.amount / goalBox.target) * 100)) : 0;

  const financeNotifications = useMemo<FinanceNotification[]>(() => {
    if (!ready) return [];
    const items: FinanceNotification[] = [];
    const now = new Date();
    const currentDay = now.getDate();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const daysUntil = (day: number) => day >= currentDay ? day - currentDay : daysInMonth - currentDay + day;

    frequentIncomes.filter((income) => income.active && income.variable && income.amount <= 0).forEach((income) => {
      const remainingDays = daysUntil(income.receiveDay);
      if (remainingDays <= 7) {
        items.push({
          id: `frequent-income-${income.id}-${income.receiveDay}`,
          title: `Informe o valor de ${income.description}`,
          description: `${remainingDays === 0 ? "Recebimento previsto para hoje" : `Recebimento em ${remainingDays} dia${remainingDays > 1 ? "s" : ""}`} · receita variável`,
          tone: remainingDays === 0 ? "warning" : "info",
        });
      }
    });

    recurringBills.filter((bill) => bill.active).forEach((bill) => {
      const remainingDays = daysUntil(bill.dueDay);
      if (remainingDays <= 7) {
        const awaitingVariableAmount = Boolean(bill.variable && bill.amount <= 0);
        items.push({
          id: `recurring-${bill.id}-${bill.dueDay}`,
          title: awaitingVariableAmount
            ? `Informe o valor de ${bill.description}`
            : remainingDays === 0 ? `${bill.description} vence hoje` : `${bill.description} vence em ${remainingDays} dia${remainingDays > 1 ? "s" : ""}`,
          description: awaitingVariableAmount
            ? `${remainingDays === 0 ? "Vence hoje" : `Vence em ${remainingDays} dia${remainingDays > 1 ? "s" : ""}`} · valor variável`
            : `${money.format(bill.amount)} · ${bill.category}`,
          tone: remainingDays <= 2 ? "warning" : "info",
        });
      }
    });

    ongoingCommitments.filter((item) => item.paidInstallments < item.totalInstallments).forEach((item) => {
      const remainingDays = daysUntil(item.dueDay);
      if (remainingDays <= 7) {
        items.push({
          id: `ongoing-${item.id}-${item.dueDay}-${item.paidInstallments}`,
          title: remainingDays === 0 ? `${item.description} vence hoje` : `${item.description} vence em ${remainingDays} dia${remainingDays > 1 ? "s" : ""}`,
          description: `${money.format(item.installmentAmount)} · parcela ${item.paidInstallments + 1} de ${item.totalInstallments}`,
          tone: remainingDays <= 2 ? "warning" : "info",
        });
      }
    });

    const cardsNearClosing = cards.filter((card) => daysUntil(card.closingDay) <= 7);
    if (cardsNearClosing.length) {
      const remainingDays = Math.min(...cardsNearClosing.map((card) => daysUntil(card.closingDay)));
      items.push({
        id: `cards-closing-${cardsNearClosing.map((card) => card.id).join("-")}-${currentDay}`,
        title: remainingDays === 0 ? "A fatura fecha hoje" : `A fatura fecha em ${remainingDays} dia${remainingDays > 1 ? "s" : ""}`,
        description: `Valor estimado de ${money.format(cardInvoiceTotal)} neste mês.`,
        tone: remainingDays <= 2 ? "warning" : "info",
      });
    }

    budgets.forEach((budget) => {
      const spent = spendingByCategory[budget.category]?.total ?? 0;
      const usage = budget.limit ? spent / budget.limit : 0;
      if (usage >= 0.8) {
        items.push({
          id: `budget-${budget.category}-${Math.floor(usage * 10)}`,
          title: usage >= 1 ? `${budget.category} ultrapassou o orçamento` : `${budget.category} está perto do limite`,
          description: `${money.format(spent)} de ${money.format(budget.limit)} utilizados.`,
          tone: usage >= 1 ? "warning" : "info",
        });
      }
    });

    if (goalBox.target > 0 && goalBox.amount >= goalBox.target) {
      items.push({ id: "goal-completed", title: "Meta alcançada", description: `${goalBox.name} chegou a ${money.format(goalBox.target)}.`, tone: "success" });
    }
    if (telegramImports > 0) {
      items.push({ id: `telegram-${telegramImports}`, title: "Telegram sincronizado", description: `${telegramImports} lançamento${telegramImports > 1 ? "s foram importados" : " foi importado"}.`, tone: "success" });
    }
    return items;
  }, [ready, frequentIncomes, recurringBills, ongoingCommitments, cards, cardInvoiceTotal, spendingByCategory, budgets, goalBox, telegramImports]);

  const unreadNotificationCount = financeNotifications.filter((notification) => !readNotificationIds.includes(notification.id)).length;

  useEffect(() => {
    if (!ready || backendStatus !== "ready" || !("Notification" in window) || Notification.permission !== "granted") return;
    if (window.localStorage.getItem("meus-pilla-device-notifications") !== "true" || !("serviceWorker" in navigator)) return;
    let savedNotificationIds: string[] = [];
    try {
      const storedIds = JSON.parse(window.localStorage.getItem("meus-pilla-notified-ids") || "[]");
      if (Array.isArray(storedIds)) savedNotificationIds = storedIds.filter((item): item is string => typeof item === "string");
    } catch {
      window.localStorage.removeItem("meus-pilla-notified-ids");
    }
    const notifiedIds = new Set(savedNotificationIds);
    const pending = financeNotifications.filter((notification) => !readNotificationIds.includes(notification.id) && !notifiedIds.has(notification.id));
    if (!pending.length) return;
    navigator.serviceWorker.register("/notification-sw.js")
      .then(() => navigator.serviceWorker.ready)
      .then(async (registration) => {
        for (const notification of pending.slice(0, 3)) {
          await registration.showNotification(notification.title, {
            body: notification.description,
            icon: "/meus-pilla-icon-192.png",
            badge: "/favicon.png",
            tag: notification.id,
            data: { url: "/" },
          });
          notifiedIds.add(notification.id);
        }
        window.localStorage.setItem("meus-pilla-notified-ids", JSON.stringify([...notifiedIds].slice(-100)));
      })
      .catch(() => undefined);
  }, [financeNotifications, readNotificationIds, ready, backendStatus]);

  function markNotificationAsRead(id: string) {
    setReadNotificationIds((current) => current.includes(id) ? current : [...current, id]);
  }

  function markAllNotificationsAsRead() {
    setReadNotificationIds((current) => Array.from(new Set([...current, ...financeNotifications.map((notification) => notification.id)])));
  }

  const purchasePreview = calculateInstallment(
    Number(purchaseTotal.replace(",", ".")) || 0,
    purchaseInstallments,
    purchaseInterest,
  );
  const transactionPreview = calculateInstallment(
    receiptCurrencyValue(transactionTotal) || 0,
    transactionType === "expense" ? transactionInstallments : 1,
    transactionType === "expense" ? transactionInterest : 0,
  );
  const receiptFinancePreview = calculateInstallment(
    receiptCurrencyValue(receiptScanDraft.amount) || 0,
    receiptScanInstallments,
    receiptScanInterest,
  );
  const cardFormAppearance: CardAppearance = {
    color: cardColorPreset,
    theme: cardTheme,
    customColor: cardUsesCustomColor ? cardCustomColor : undefined,
  };

  function openTransactionModal() {
    setTransactionType("expense");
    setTransactionTotal("");
    setTransactionInstallments(1);
    setTransactionInterest(0);
    setIsModalOpen(true);
  }

  function closeTransactionModal(force = false) {
    if (!force && transactionSavePhase !== "idle") return;
    setTransactionFormError("");
    setIsModalOpen(false);
    setTransactionTotal("");
    setTransactionInstallments(1);
    setTransactionInterest(0);
  }

  function chooseTransactionInstallments(value: number) {
    const nextValue = Math.max(1, Math.min(24, Math.round(value)));
    setTransactionInstallments(nextValue);
    if (nextValue === 1) setTransactionInterest(0);
  }

  function openReceiptScanner() {
    setReceiptScanFile(null);
    if (receiptScanPreview) URL.revokeObjectURL(receiptScanPreview);
    setReceiptScanPreview("");
    setReceiptScanStatus("idle");
    setReceiptScanProgress(0);
    setReceiptScanMessage("");
    setReceiptScanDraft({ description: "", amount: "", date: new Date().toISOString().slice(0, 10), category: "Outros" });
    setReceiptScanCardId(null);
    setReceiptScanInstallments(1);
    setReceiptScanInterest(0);
    setIsReceiptScannerOpen(true);
  }

  function closeReceiptScanner() {
    if (receiptScanStatus === "reading" || receiptScanStatus === "preparing" || isSavingScannedReceipt) return;
    if (receiptScanPreview) URL.revokeObjectURL(receiptScanPreview);
    setIsReceiptScannerOpen(false);
    setReceiptScanFile(null);
    setReceiptScanPreview("");
    setReceiptScanStatus("idle");
    setReceiptScanProgress(0);
    setReceiptScanMessage("");
  }

  async function handleReceiptScanFile(event: ChangeEvent<HTMLInputElement>) {
    const selectedFile = event.target.files?.[0];
    event.target.value = "";
    if (!selectedFile) return;
    if (!selectedFile.type.startsWith("image/")) {
      setReceiptScanStatus("error");
      setReceiptScanMessage("Escolha uma foto da nota fiscal em formato de imagem.");
      return;
    }
    setReceiptScanStatus("preparing");
    setReceiptScanMessage("Preparando a imagem para leitura...");
    try {
      const normalizedFile = await normalizeReceiptImage(selectedFile);
      if (normalizedFile.size > 8 * 1024 * 1024) throw new Error("Receipt too large");
      if (receiptScanPreview) URL.revokeObjectURL(receiptScanPreview);
      setReceiptScanFile(normalizedFile);
      setReceiptScanPreview(URL.createObjectURL(normalizedFile));
      setReceiptScanStatus("idle");
      setReceiptScanProgress(0);
      setReceiptScanMessage("Imagem pronta. Toque em “Ler nota fiscal”.");
    } catch {
      setReceiptScanStatus("error");
      setReceiptScanMessage("Não foi possível preparar essa imagem. Tire outra foto com boa iluminação.");
    }
  }

  async function scanReceipt() {
    if (!receiptScanFile || receiptScanStatus === "reading") return;
    setReceiptScanStatus("reading");
    setReceiptScanProgress(0);
    setReceiptScanMessage("Carregando o leitor seguro...");
    let worker: TesseractWorker | null = null;
    try {
      const tesseract = await loadTesseract();
      worker = await tesseract.createWorker("por", 1, {
        logger: (message) => {
          if (typeof message.progress === "number") setReceiptScanProgress(Math.round(message.progress * 100));
          if (message.status === "recognizing text") setReceiptScanMessage("Lendo os dados da nota fiscal...");
          else if (message.status?.includes("language")) setReceiptScanMessage("Preparando a leitura em português...");
        },
      });
      await worker.setParameters({ tessedit_pageseg_mode: "6", preserve_interword_spaces: "1", user_defined_dpi: "300" });
      let { data } = await worker.recognize(receiptScanFile);
      let draft = parseReceiptText(data.text);
      if (!draft.amount || draft.description === "Compra da nota fiscal" || (data.confidence ?? 100) < 48) {
        setReceiptScanProgress(70);
        setReceiptScanMessage("Refinando os números e o estabelecimento...");
        await worker.setParameters({ tessedit_pageseg_mode: "11", preserve_interword_spaces: "1", user_defined_dpi: "300" });
        const refined = await worker.recognize(receiptScanFile);
        data = { text: `${data.text}\n${refined.data.text}`, confidence: Math.max(data.confidence ?? 0, refined.data.confidence ?? 0) };
        draft = parseReceiptText(data.text);
      }
      setReceiptScanDraft(draft);
      setReceiptScanStatus("review");
      setReceiptScanProgress(100);
      setReceiptScanMessage("Confira os dados antes de adicionar a movimentação.");
    } catch {
      setReceiptScanStatus("error");
      setReceiptScanMessage("A leitura automática não terminou. Você pode tentar outra foto ou preencher os dados manualmente.");
    } finally {
      await worker?.terminate().catch(() => undefined);
    }
  }

  async function confirmScannedReceipt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!receiptScanFile || isSavingScannedReceipt) return;
    const amount = receiptCurrencyValue(receiptScanDraft.amount);
    if (!receiptScanDraft.description.trim() || !Number.isFinite(amount) || amount <= 0 || !expenseCategories.includes(receiptScanDraft.category)) return;
    setIsSavingScannedReceipt(true);
    const id = Date.now();
    let receiptSaved = false;
    try {
      const savedName = await uploadPrivateReceipt(id, receiptScanFile);
      setReceiptNames((current) => ({ ...current, [id]: savedName }));
      receiptSaved = true;
    } catch {
      receiptSaved = false;
    }

    if (receiptScanCardId && cards.some((card) => card.id === receiptScanCardId)) {
      const purchase: CardPurchase = {
        id,
        description: receiptScanDraft.description.trim(),
        category: receiptScanDraft.category,
        cardId: receiptScanCardId,
        total: amount,
        installments: receiptScanInstallments,
        monthlyInterest: receiptScanInstallments > 1 ? receiptScanInterest : 0,
        date: receiptScanDraft.date,
        profileName: userDisplayName,
      };
      setCardPurchases((current) => [purchase, ...current]);
    } else {
      const transaction: Transaction = {
        id,
        description: receiptScanDraft.description.trim(),
        category: receiptScanDraft.category,
        type: "expense",
        amount,
        date: receiptScanDraft.date,
        installments: receiptScanInstallments,
        monthlyInterest: receiptScanInstallments > 1 ? receiptScanInterest : 0,
        profileName: userDisplayName,
      };
      setTransactions((current) => [transaction, ...current]);
    }

    setIsSavingScannedReceipt(false);
    if (receiptScanPreview) URL.revokeObjectURL(receiptScanPreview);
    setReceiptScanPreview("");
    setReceiptScanFile(null);
    setIsReceiptScannerOpen(false);
    setReceiptScanStatus("idle");
    const message = receiptSaved ? "Nota lida e movimentação adicionada com o comprovante." : "Movimentação adicionada, mas o comprovante não pôde ser salvo.";
    setMovementCheck({ message, key: Date.now() });
    setToast(message);
  }

  async function uploadPrivateReceipt(id: number, file: File) {
    const form = new FormData();
    form.set("id", String(id));
    form.set("file", file);
    const response = await fetch("/api/receipts", { method: "POST", body: form });
    if (!response.ok) throw new Error("Receipt upload failed");
    const payload = await response.json() as { name?: string };
    return payload.name ?? file.name;
  }

  async function deletePrivateReceipt(id: number) {
    await fetch("/api/receipts", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id }),
    }).catch(() => undefined);
  }

  async function addTransaction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (transactionSavePhase !== "idle") return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const fail = (field: string, message: string) => {
      setTransactionFormError(message);
      shakeField(formElement, field);
    };
    if (!String(form.get("description") ?? "").trim()) {
      fail("description", "Falta a descrição do lançamento pra salvar.");
      return;
    }
    const amount = receiptCurrencyValue(String(form.get("amount")));
    if (!amount || amount <= 0) {
      fail("amount", "Informe um valor maior que zero pra salvar o lançamento.");
      return;
    }
    const date = String(form.get("date") ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
      fail("date", "Escolha a data do lançamento pra salvar.");
      return;
    }
    setTransactionFormError("");
    setTransactionSavePhase("saving");
    const installments = transactionType === "expense" ? transactionInstallments : 1;
    const monthlyInterest = installments > 1 ? transactionInterest : 0;

    const newTransaction: Transaction = {
      id: Date.now(),
      description: String(form.get("description")),
      category: String(form.get("category")),
      type: transactionType,
      amount,
      date: String(form.get("date")),
      installments,
      monthlyInterest,
      profileName: userDisplayName,
    };

    setTransactions((current) => [newTransaction, ...current]);
    // O spinner cobre a janela do salvamento automático (debounce de
    // 450ms do efeito que grava o estado); depois o certinho no botão.
    await wait(450);
    setTransactionSavePhase("saved");
    await wait(650);
    const message = transactionType === "income"
      ? "Receita adicionada ao seu mês."
      : installments > 1
        ? `Despesa parcelada em ${installments} vezes.`
        : "Despesa registrada com sucesso.";
    setTransactionSavePhase("idle");
    closeTransactionModal(true);
    setMovementCheck({ message, key: Date.now() });
    setToast(message);
    formElement.reset();
  }

  async function deleteTransaction(id: number) {
    const telegramEntryId = id >= 2_000_000_000 && id < 3_000_000_000 ? id - 2_000_000_000 : null;
    if (telegramEntryId) {
      await fetch("/api/telegram/entries", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: telegramEntryId }),
      }).catch(() => undefined);
    }
    await deletePrivateReceipt(id);
    setTransactions((current) => current.filter((item) => item.id !== id));
    setReceiptNames((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
    setToast("Movimentação removida.");
  }

  function addToGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(goalInput.replace(",", "."));
    if (!amount || amount <= 0) return;
    setGoalBox((current) => ({
      ...current,
      amount: goalAction === "deposit"
        ? Math.min(current.target, current.amount + amount)
        : Math.max(0, current.amount - amount),
    }));
    setGoalInput("");
    setShowGoalInput(false);
    setToast(goalAction === "deposit" ? "Valor guardado na sua caixinha." : "Resgate realizado da caixinha.");
  }

  function updateGoalSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const target = Number(String(form.get("target")).replace(",", "."));
    const amount = Number(String(form.get("current")).replace(",", "."));
    if (!target || target <= 0 || amount < 0) return;
    setGoalBox({ name: String(form.get("name")), target, amount: Math.min(target, amount) });
    setIsGoalSettingsOpen(false);
    setToast("Sua caixinha foi atualizada.");
  }

  function addCard(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const limit = Number(String(form.get("limit")).replace(",", "."));
    if (!limit || limit <= 0) return;
    const card: CreditCard = {
      id: editingCard?.id ?? Date.now(),
      name: String(form.get("name")),
      holderName: String(form.get("holderName") ?? "").trim(),
      last4: String(form.get("last4")).slice(-4),
      limit,
      closingDay: Number(form.get("closingDay")),
      dueDay: Number(form.get("dueDay")),
      color: cardColorPreset,
      theme: cardTheme,
      customColor: cardUsesCustomColor ? validHexColor(cardCustomColor) : undefined,
    };
    setCards((current) => editingCard
      ? current.map((item) => item.id === editingCard.id ? card : item)
      : [...current, card]);
    const wasEditing = Boolean(editingCard);
    closeCardModal();
    setToast(wasEditing ? "Cartão atualizado com sucesso." : "Cartão adicionado com sucesso.");
  }

  function editCard(card: CreditCard) {
    setEditingCard(card);
    setCardColorPreset(card.color || "violet");
    setCardTheme(card.theme || "classic");
    setCardUsesCustomColor(Boolean(validHexColor(card.customColor)));
    setCardCustomColor(validHexColor(card.customColor) || "#6D5CE7");
    setIsCardModalOpen(true);
  }

  function openNewCard() {
    setEditingCard(null);
    setCardColorPreset("violet");
    setCardTheme("classic");
    setCardUsesCustomColor(false);
    setCardCustomColor("#6D5CE7");
    setIsCardModalOpen(true);
  }

  function closeCardModal() {
    setIsCardModalOpen(false);
    setEditingCard(null);
  }

  function openNewPurchase() {
    setEditingPurchase(null);
    setPurchaseTotal("");
    setPurchaseInstallments(1);
    setPurchaseInterest(0);
    setPurchaseRecurring(false);
    setIsPurchaseModalOpen(true);
  }

  function editCardPurchase(purchase: CardPurchase) {
    setEditingPurchase(purchase);
    setPurchaseTotal(purchase.total.toFixed(2).replace(".", ","));
    setPurchaseInstallments(purchase.installments);
    setPurchaseInterest(purchase.monthlyInterest);
    setPurchaseRecurring(Boolean(purchase.recurring));
    setIsPurchaseModalOpen(true);
  }

  async function confirmDeleteCardPurchase() {
    if (!purchaseToDelete || isDeletingPurchase) return;
    setIsDeletingPurchase(true);
    const purchase = purchaseToDelete;
    const telegramEntryId = purchase.id >= 4_000_000_000 && purchase.id < 5_000_000_000
      ? purchase.id - 4_000_000_000
      : null;

    try {
      if (telegramEntryId) {
        await fetch("/api/telegram/entries", {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id: telegramEntryId }),
        });
      }
      await deletePrivateReceipt(purchase.id);
      setCardPurchases((current) => current.filter((item) => item.id !== purchase.id));
      setReceiptNames((current) => {
        const next = { ...current };
        delete next[purchase.id];
        return next;
      });
      if (editingPurchase?.id === purchase.id) closePurchaseModal();
      setPurchaseToDelete(null);
      setToast(`${purchase.recurring ? "Compra recorrente" : "Compra"} excluída da fatura.`);
    } finally {
      setIsDeletingPurchase(false);
    }
  }

  function closePurchaseModal() {
    setIsPurchaseModalOpen(false);
    setEditingPurchase(null);
    setPurchaseTotal("");
    setPurchaseInstallments(1);
    setPurchaseInterest(0);
    setPurchaseRecurring(false);
  }

  async function addCardPurchase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const total = Number(purchaseTotal.replace(",", "."));
    const category = String(form.get("category"));
    if (!total || total <= 0 || !cards.length || !expenseCategories.includes(category)) return;
    const purchaseId = editingPurchase?.id ?? Date.now();
    const receipt = form.get("receipt");
    if (receipt instanceof File && receipt.size > 8 * 1024 * 1024) {
      setToast("O comprovante deve ter no máximo 8 MB.");
      return;
    }
    let receiptSaved = false;
    if (receipt instanceof File && receipt.size > 0) {
      try {
        const savedName = await uploadPrivateReceipt(purchaseId, receipt);
        setReceiptNames((current) => ({ ...current, [purchaseId]: savedName }));
        receiptSaved = true;
      } catch {
        receiptSaved = false;
      }
    }
    const purchase: CardPurchase = {
      id: purchaseId,
      description: String(form.get("description")),
      category,
      cardId: Number(form.get("cardId")),
      total,
      installments: purchaseRecurring ? 1 : purchaseInstallments,
      monthlyInterest: purchaseRecurring ? 0 : purchaseInterest,
      date: String(form.get("date")),
      recurring: purchaseRecurring,
      receiptEntryId: editingPurchase?.receiptEntryId,
      receiptName: editingPurchase?.receiptName,
      profileName: editingPurchase?.profileName ?? userDisplayName,
    };
    const wasEditing = Boolean(editingPurchase);
    setCardPurchases((current) => wasEditing
      ? current.map((item) => item.id === purchaseId ? purchase : item)
      : [purchase, ...current]);
    closePurchaseModal();
    setToast(receipt instanceof File && receipt.size > 0 && !receiptSaved
      ? `Compra ${wasEditing ? "atualizada" : "adicionada"}, mas não foi possível salvar o comprovante.`
      : receiptSaved
        ? `Compra ${wasEditing ? "atualizada" : "adicionada"} com o comprovante.`
        : wasEditing ? "Compra atualizada com sucesso." : "Compra parcelada adicionada à fatura.");
  }

  function openNewFrequentIncome() {
    setEditingFrequentIncome(null);
    setFrequentIncomeValueType("fixed");
    setIsFrequentIncomeModalOpen(true);
  }

  function editFrequentIncome(income: FrequentIncome) {
    setEditingFrequentIncome(income);
    setFrequentIncomeValueType(income.variable ? "variable" : "fixed");
    setIsFrequentIncomeModalOpen(true);
  }

  function closeFrequentIncomeModal() {
    setIsFrequentIncomeModalOpen(false);
    setEditingFrequentIncome(null);
    setFrequentIncomeValueType("fixed");
  }

  function saveFrequentIncome(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const variable = frequentIncomeValueType === "variable";
    const rawAmount = String(form.get("amount") ?? "").trim();
    const amount = rawAmount ? Number(rawAmount.replace(",", ".")) : 0;
    if (!String(form.get("description") ?? "").trim()) {
      setFrequentIncomeFormError("Falta a descrição da receita pra salvar.");
      shakeField(formElement, "description");
      return;
    }
    if (!Number.isFinite(amount) || amount < 0 || (!variable && amount <= 0)) {
      setFrequentIncomeFormError(variable ? "O valor informado não é válido. Confira e tente de novo." : "Informe um valor maior que zero pra salvar a receita.");
      shakeField(formElement, "amount");
      return;
    }
    const receiveDay = Number(form.get("receiveDay"));
    if (!Number.isInteger(receiveDay) || receiveDay < 1 || receiveDay > 31) {
      setFrequentIncomeFormError("Informe o dia do recebimento, entre 1 e 31.");
      shakeField(formElement, "receiveDay");
      return;
    }
    setFrequentIncomeFormError("");
    const income: FrequentIncome = {
      id: editingFrequentIncome?.id ?? Date.now(),
      description: String(form.get("description")),
      amount,
      category: String(form.get("category")),
      receiveDay: Number(form.get("receiveDay")),
      active: editingFrequentIncome?.active ?? true,
      variable,
      startDate: editingFrequentIncome?.startDate ?? new Date().toISOString().slice(0, 10),
      profileName: editingFrequentIncome?.profileName ?? userDisplayName,
    };
    setFrequentIncomes((current) => (editingFrequentIncome
      ? current.map((item) => item.id === editingFrequentIncome.id ? income : item)
      : [...current, income]
    ).sort((a, b) => a.receiveDay - b.receiveDay));
    const wasEditing = Boolean(editingFrequentIncome);
    closeFrequentIncomeModal();
    setToast(wasEditing && variable ? "Receita variável atualizada." : wasEditing ? "Receita frequente atualizada." : "Receita frequente cadastrada.");
  }

  function toggleFrequentIncome(id: number) {
    setFrequentIncomes((current) => current.map((income) => income.id === id ? { ...income, active: !income.active } : income));
  }

  function updateVariableIncomeAmount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!variableIncomeToUpdate) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const amount = Number(String(form.get("amount") ?? "").replace(",", "."));
    if (!Number.isFinite(amount) || amount <= 0) {
      setQuickValueFormError("Informe um valor maior que zero pra salvar.");
      shakeField(formElement, "amount");
      return;
    }
    setQuickValueFormError("");
    setFrequentIncomes((current) => current.map((income) => income.id === variableIncomeToUpdate.id ? { ...income, amount } : income));
    setToast(`Valor de ${variableIncomeToUpdate.description} atualizado.`);
    setVariableIncomeToUpdate(null);
  }

  function confirmDeleteFrequentIncome() {
    if (!frequentIncomeToDelete) return;
    setFrequentIncomes((current) => current.filter((income) => income.id !== frequentIncomeToDelete.id));
    if (editingFrequentIncome?.id === frequentIncomeToDelete.id) closeFrequentIncomeModal();
    setFrequentIncomeToDelete(null);
    setToast("Receita frequente excluída.");
  }

  function openNewRecurringBill() {
    setEditingRecurringBill(null);
    setRecurringValueType("fixed");
    setIsRecurringModalOpen(true);
  }

  function editRecurringBill(bill: RecurringBill) {
    setEditingRecurringBill(bill);
    setRecurringValueType(bill.variable ? "variable" : "fixed");
    setIsRecurringModalOpen(true);
  }

  function closeRecurringModal(force = false) {
    if (!force && recurringSavePhase !== "idle") return;
    setRecurringFormError("");
    setIsRecurringModalOpen(false);
    setEditingRecurringBill(null);
    setRecurringValueType("fixed");
  }

  async function addRecurringBill(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (recurringSavePhase !== "idle") return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const variable = recurringValueType === "variable";
    const rawAmount = String(form.get("amount") ?? "").trim();
    const amount = rawAmount ? Number(rawAmount.replace(",", ".")) : 0;
    const fail = (field: string, message: string) => {
      setRecurringFormError(message);
      shakeField(formElement, field);
    };
    if (!String(form.get("description") ?? "").trim()) {
      fail("description", "Falta a descrição da conta pra salvar.");
      return;
    }
    if (!Number.isFinite(amount) || amount < 0 || (!variable && amount <= 0)) {
      fail("amount", variable ? "O valor informado não é válido. Confira e tente de novo." : "Informe um valor maior que zero pra salvar a conta.");
      return;
    }
    const dueDay = Number(form.get("dueDay"));
    if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) {
      fail("dueDay", "Informe o dia do vencimento, entre 1 e 31.");
      return;
    }
    setRecurringFormError("");
    setRecurringSavePhase("saving");
    const bill: RecurringBill = {
      id: editingRecurringBill?.id ?? Date.now(),
      description: String(form.get("description")),
      amount,
      category: String(form.get("category")),
      dueDay: Number(form.get("dueDay")),
      active: editingRecurringBill?.active ?? true,
      variable,
      startDate: editingRecurringBill?.startDate ?? new Date().toISOString().slice(0, 10),
      profileName: editingRecurringBill?.profileName ?? userDisplayName,
    };
    setRecurringBills((current) => (editingRecurringBill
      ? current.map((item) => item.id === editingRecurringBill.id ? bill : item)
      : [...current, bill]
    ).sort((a, b) => a.dueDay - b.dueDay));
    const wasEditing = Boolean(editingRecurringBill);
    // Spinner na janela do salvamento automático, certinho e fecha.
    await wait(450);
    setRecurringSavePhase("saved");
    await wait(650);
    setRecurringSavePhase("idle");
    closeRecurringModal(true);
    const message = wasEditing && variable ? "Valor da conta variável atualizado." : wasEditing ? "Conta recorrente atualizada." : "Conta recorrente cadastrada.";
    setMovementCheck({ message, key: Date.now() });
    setToast(message);
  }

  function toggleRecurringBill(id: number) {
    setRecurringBills((current) => current.map((bill) => bill.id === id ? { ...bill, active: !bill.active } : bill));
  }

  function updateVariableBillAmount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!variableBillToUpdate) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const amount = Number(String(form.get("amount") ?? "").replace(",", "."));
    if (!Number.isFinite(amount) || amount <= 0) {
      setQuickValueFormError("Informe um valor maior que zero pra salvar.");
      shakeField(formElement, "amount");
      return;
    }
    setQuickValueFormError("");
    setRecurringBills((current) => current.map((bill) => bill.id === variableBillToUpdate.id ? { ...bill, amount } : bill));
    setToast(`Valor de ${variableBillToUpdate.description} atualizado.`);
    setVariableBillToUpdate(null);
  }

  async function confirmDeleteRecurringBill() {
    if (!recurringBillToDelete || isDeletingRecurringBill) return;
    setIsDeletingRecurringBill(true);
    const bill = recurringBillToDelete;
    const telegramEntryId = bill.id >= 3_000_000_000 && bill.id < 4_000_000_000
      ? bill.id - 3_000_000_000
      : null;

    try {
      if (telegramEntryId) {
        await fetch("/api/telegram/entries", {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id: telegramEntryId }),
        });
      }
      setRecurringBills((current) => current.filter((item) => item.id !== bill.id));
      if (editingRecurringBill?.id === bill.id) closeRecurringModal();
      setRecurringBillToDelete(null);
      setToast("Conta recorrente excluída.");
    } finally {
      setIsDeletingRecurringBill(false);
    }
  }

  function openNewOngoingCommitment() {
    setEditingOngoingCommitment(null);
    setOngoingKind("installment");
    setOngoingUsesCard(false);
    setOngoingCardId(cards[0]?.id ?? null);
    setIsOngoingModalOpen(true);
  }

  function editOngoingCommitment(commitment: OngoingCommitment) {
    setEditingOngoingCommitment(commitment);
    setOngoingKind(commitment.kind);
    const hasRegisteredCard = commitment.cardId !== null && cards.some((card) => card.id === commitment.cardId);
    setOngoingUsesCard(hasRegisteredCard);
    setOngoingCardId(hasRegisteredCard ? commitment.cardId : (cards[0]?.id ?? null));
    setIsOngoingModalOpen(true);
  }

  function closeOngoingModal() {
    setIsOngoingModalOpen(false);
    setEditingOngoingCommitment(null);
    setOngoingKind("installment");
    setOngoingUsesCard(false);
    setOngoingCardId(null);
  }

  function saveOngoingCommitment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const originalAmount = Number(String(form.get("originalAmount")).replace(",", "."));
    const installmentAmount = Number(String(form.get("installmentAmount")).replace(",", "."));
    const totalInstallments = Number(form.get("totalInstallments"));
    const paidInstallments = Math.min(totalInstallments, Number(form.get("paidInstallments")));
    const monthlyInterest = Number(String(form.get("monthlyInterest")).replace(",", "."));
    if (!originalAmount || !installmentAmount || !totalInstallments || paidInstallments < 0 || monthlyInterest < 0) return;
    const linkedCardId = ongoingKind === "installment" && ongoingUsesCard ? ongoingCardId : null;
    if (ongoingUsesCard && (!linkedCardId || !cards.some((card) => card.id === linkedCardId))) {
      setToast("Selecione um cartão cadastrado para adicionar a parcela à fatura.");
      return;
    }

    const commitment: OngoingCommitment = {
      id: editingOngoingCommitment?.id ?? Date.now(),
      kind: ongoingKind,
      cardId: linkedCardId,
      description: String(form.get("description")),
      institution: String(form.get("institution")),
      originalAmount,
      installmentAmount,
      totalInstallments,
      paidInstallments,
      monthlyInterest,
      dueDay: Number(form.get("dueDay")),
      startDate: String(form.get("startDate")),
      profileName: editingOngoingCommitment?.profileName ?? userDisplayName,
    };
    const wasEditing = Boolean(editingOngoingCommitment);
    setOngoingCommitments((current) => wasEditing
      ? current.map((item) => item.id === commitment.id ? commitment : item)
      : [commitment, ...current]);
    closeOngoingModal();
    setToast(wasEditing ? "Compromisso atualizado." : "Compromisso em andamento adicionado.");
  }

  function markOngoingInstallmentPaid(commitment: OngoingCommitment) {
    if (commitment.paidInstallments >= commitment.totalInstallments) return;
    const nextPaid = commitment.paidInstallments + 1;
    setOngoingCommitments((current) => current.map((item) => item.id === commitment.id
      ? { ...item, paidInstallments: nextPaid }
      : item));
    setToast(nextPaid === commitment.totalInstallments ? "Compromisso concluído. Parabéns!" : `Parcela ${nextPaid} de ${commitment.totalInstallments} marcada como paga.`);
  }

  function confirmDeleteOngoingCommitment() {
    if (!ongoingCommitmentToDelete) return;
    setOngoingCommitments((current) => current.filter((item) => item.id !== ongoingCommitmentToDelete.id));
    setOngoingCommitmentToDelete(null);
    setToast("Compromisso excluído.");
  }

  function openCategoryManager() {
    setEditingSystemCategory(null);
    setEditingCustomCategory(null);
    setIsCategoryManagerOpen(true);
  }

  function closeCategoryManager() {
    setEditingSystemCategory(null);
    setEditingCustomCategory(null);
    setIsCategoryManagerOpen(false);
  }

  function editSystemCategory(category: SystemCategoryDefinition) {
    setEditingCustomCategory(null);
    setEditingSystemCategory(category);
  }

  function editCustomCategory(category: CustomCategory) {
    setEditingSystemCategory(null);
    setEditingCustomCategory(category);
  }

  function saveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
    const type = editingSystemCategory?.type ?? editingCustomCategory?.type ?? (form.get("type") === "income" ? "income" : "expense");
    const color = validHexColor(String(form.get("color") ?? "")) || "#6757DF";
    const requestedIcon = String(form.get("icon") ?? "");
    const icon = categoryIconOptions.some((option) => option.value === requestedIcon) ? requestedIcon as IconName : "Shapes";
    if (!name) return;
    const normalizedName = name.toLocaleLowerCase("pt-BR");
    const previousSystemName = editingSystemCategory ? displayedSystemCategoryName(editingSystemCategory.type, editingSystemCategory.name) : "";
    const previousSystemNormalizedName = previousSystemName.toLocaleLowerCase("pt-BR");
    const displayedSystemCategories = systemCategoryDefinitions.map((category) => ({
      ...category,
      displayedName: displayedSystemCategoryName(category.type, category.name),
    }));
    const conflictsWithSystemCategory = displayedSystemCategories.some((category) => (
      category.key !== editingSystemCategory?.key
      && category.displayedName.toLocaleLowerCase("pt-BR") === normalizedName
    ));
    const reservedNames = [
      ...defaultExpenseCategories,
      ...defaultIncomeTransactionCategories,
      ...defaultFrequentIncomeCategories,
      ...displayedSystemCategories.map((category) => category.displayedName),
    ]
      .map((category) => category.toLocaleLowerCase("pt-BR"));
    const duplicateCustomCategory = customCategories.some((category) => (
      category.id !== editingCustomCategory?.id && category.name.toLocaleLowerCase("pt-BR") === normalizedName
    ));
    const duplicate = editingSystemCategory
      ? (normalizedName !== previousSystemNormalizedName && conflictsWithSystemCategory) || duplicateCustomCategory
      : reservedNames.includes(normalizedName) || duplicateCustomCategory;
    if (duplicate) {
      setToast("Já existe uma categoria com esse nome.");
      return;
    }

    if (editingSystemCategory) {
      const nextOverride: CategoryOverride = { key: editingSystemCategory.key, type: editingSystemCategory.type, name, color, icon };
      setCategoryOverrides((current) => current.some((category) => category.key === editingSystemCategory.key)
        ? current.map((category) => category.key === editingSystemCategory.key ? nextOverride : category)
        : [...current, nextOverride]);
      if (previousSystemName !== name) {
        if (editingSystemCategory.type === "expense") {
          setTransactions((current) => current.map((item) => item.type === "expense" && item.category === previousSystemName ? { ...item, category: name } : item));
          setCardPurchases((current) => current.map((item) => item.category === previousSystemName ? { ...item, category: name } : item));
          setRecurringBills((current) => current.map((item) => item.category === previousSystemName ? { ...item, category: name } : item));
          setBudgets((current) => current.map((item) => item.category === previousSystemName ? { ...item, category: name } : item));
        } else {
          setTransactions((current) => current.map((item) => item.type === "income" && item.category === previousSystemName ? { ...item, category: name } : item));
          setFrequentIncomes((current) => current.map((item) => item.category === previousSystemName ? { ...item, category: name } : item));
        }
      }
      setEditingSystemCategory(null);
      setToast("Categoria padrão atualizada em todos os lançamentos.");
      return;
    }

    if (editingCustomCategory) {
      const previousName = editingCustomCategory.name;
      setCustomCategories((current) => current.map((category) => category.id === editingCustomCategory.id ? { ...category, name, color, icon } : category));
      if (previousName !== name) {
        setTransactions((current) => current.map((item) => item.category === previousName ? { ...item, category: name } : item));
        setCardPurchases((current) => current.map((item) => item.category === previousName ? { ...item, category: name } : item));
        setRecurringBills((current) => current.map((item) => item.category === previousName ? { ...item, category: name } : item));
        setFrequentIncomes((current) => current.map((item) => item.category === previousName ? { ...item, category: name } : item));
        setBudgets((current) => current.map((item) => item.category === previousName ? { ...item, category: name } : item));
      }
      setEditingCustomCategory(null);
      setToast("Categoria atualizada em todos os lançamentos.");
      return;
    }

    if (customCategories.length >= 50) {
      setToast("Você atingiu o limite de 50 categorias personalizadas.");
      return;
    }
    setCustomCategories((current) => [...current, { id: Date.now(), name, type, color, icon }]);
    event.currentTarget.reset();
    setToast("Nova categoria criada e pronta para uso.");
  }

  function deleteCustomCategory(category: CustomCategory) {
    const inUse = transactions.some((item) => item.category === category.name)
      || cardPurchases.some((item) => item.category === category.name)
      || recurringBills.some((item) => item.category === category.name)
      || frequentIncomes.some((item) => item.category === category.name)
      || budgets.some((item) => item.category === category.name);
    if (inUse) {
      setToast("Essa categoria está em uso. Renomeie-a ou altere os lançamentos antes de excluir.");
      return;
    }
    setCustomCategories((current) => current.filter((item) => item.id !== category.id));
    if (editingCustomCategory?.id === category.id) setEditingCustomCategory(null);
    setToast("Categoria excluída.");
  }

  function openNewBudget(category = "") {
    setEditingBudget(null);
    setNewBudgetCategory(category);
    setIsBudgetModalOpen(true);
  }

  function editBudget(budget: Budget) {
    setEditingBudget(budget);
    setNewBudgetCategory("");
    setIsBudgetModalOpen(true);
  }

  function closeBudgetModal() {
    setIsBudgetModalOpen(false);
    setEditingBudget(null);
    setNewBudgetCategory("");
  }

  function saveBudget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const category = String(form.get("category"));
    const limit = Number(String(form.get("limit") ?? "").replace(",", "."));
    if (!expenseCategories.includes(category) || !Number.isFinite(limit) || limit <= 0) return;
    if (budgets.some((budget) => budget.category === category && budget.id !== editingBudget?.id)) {
      setToast(`Já existe um orçamento para ${category}. Edite o limite atual.`);
      return;
    }
    const budget: Budget = { id: editingBudget?.id ?? Date.now(), category, limit };
    setBudgets((current) => (editingBudget
      ? current.map((item) => item.id === editingBudget.id ? budget : item)
      : [...current, budget]
    ).sort((a, b) => expenseCategories.indexOf(a.category) - expenseCategories.indexOf(b.category)));
    const wasEditing = Boolean(editingBudget);
    closeBudgetModal();
    setToast(wasEditing ? "Orçamento atualizado." : "Orçamento mensal criado.");
  }

  function confirmDeleteBudget() {
    if (!budgetToDelete) return;
    setBudgets((current) => current.filter((budget) => budget.id !== budgetToDelete.id));
    if (editingBudget?.id === budgetToDelete.id) closeBudgetModal();
    setBudgetToDelete(null);
    setToast("Orçamento excluído.");
  }

  async function handleReceiptUpload(transactionId: number, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setToast("O comprovante deve ter no máximo 8 MB.");
      return;
    }
    try {
      const savedName = await uploadPrivateReceipt(transactionId, file);
      setReceiptNames((current) => ({ ...current, [transactionId]: savedName }));
      setToast("Comprovante anexado à movimentação.");
    } catch {
      setToast("Não foi possível salvar o comprovante.");
    }
  }

  function openReceiptPreview(transactionId: number) {
    window.open(`/api/receipts?id=${transactionId}`, "_blank", "noopener,noreferrer");
  }

  function openTelegramReceipt(entryId: number) {
    window.open(`/api/telegram/receipt?id=${entryId}`, "_blank", "noopener,noreferrer");
  }

  function reportEntries() {
    const currentMonthKey = createCashflowMonths(1)[0]?.key ?? "";
    const reportDate = (day: number) => `${currentMonthKey}-${String(Math.min(28, Math.max(1, day))).padStart(2, "0")}`;
    return [
      ...transactions.flatMap((item) => {
        const distance = monthDistance(monthKeyFromDate(item.date) || currentMonthKey, currentMonthKey);
        if (distance < 0 || distance >= transactionInstallmentCount(item)) return [];
        return [{ date: item.date, description: item.description, category: item.category, source: "Movimentação", type: item.type, amount: item.type === "expense" ? monthlyTransactionAmount(item) : item.amount }];
      }),
      ...frequentIncomes.filter((item) => item.active && item.amount > 0).map((item) => ({ date: reportDate(item.receiveDay), description: item.description, category: item.category, source: "Receita frequente", type: "income" as const, amount: item.amount })),
      ...recurringBills.filter((item) => item.active && item.amount > 0).map((item) => ({ date: reportDate(item.dueDay), description: item.description, category: item.category, source: "Conta recorrente", type: "expense" as const, amount: item.amount })),
      ...cardPurchases.flatMap((item) => {
        const distance = monthDistance(monthKeyFromDate(item.date) || currentMonthKey, currentMonthKey);
        if (distance < 0 || (!item.recurring && distance >= item.installments)) return [];
        return [{ date: item.date, description: item.description, category: item.category || "Outros", source: cards.find((card) => card.id === item.cardId)?.name || "Cartão", type: "expense" as const, amount: monthlyCardPurchaseAmount(item) }];
      }),
      ...ongoingCommitments.filter((item) => item.paidInstallments < item.totalInstallments).map((item) => ({ date: reportDate(item.dueDay), description: item.description, category: item.kind === "loan" ? "Empréstimo" : "Compra parcelada", source: "Em andamento", type: "expense" as const, amount: item.installmentAmount })),
    ].sort((a, b) => a.date.localeCompare(b.date));
  }

  function exportCsv() {
    const rows = [
      ["MEUS PILLA", "Relatório financeiro mensal"],
      ["Titular", userDisplayName],
      ["Período", currentMonthLabel],
      ["Receitas", totals.income.toFixed(2)],
      ["Despesas", totals.expense.toFixed(2)],
      ["Saldo", totals.balance.toFixed(2)],
      [],
      ["Data", "Descrição", "Categoria", "Origem", "Tipo", "Valor"],
      ...reportEntries().map((item) => [item.date, item.description, item.category, item.source, item.type === "income" ? "Receita" : "Despesa", item.amount.toFixed(2)]),
    ];
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(";")).join("\n");
    const blob = new Blob([`\ufeff${csv}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `meus-pilla-relatorio-${new Date().toISOString().slice(0, 7)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setToast("Planilha exportada com sucesso.");
  }

  function exportPdf() {
    const escapeHtml = (value: unknown) => String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[character] ?? character);
    const entries = reportEntries();
    const reportWindow = window.open("", "_blank");
    if (!reportWindow) {
      setToast("Permita a abertura da janela para gerar o PDF.");
      return;
    }
    reportWindow.opener = null;
    const rows = entries.map((item) => `<tr><td>${escapeHtml(new Intl.DateTimeFormat("pt-BR").format(new Date(`${item.date}T12:00:00`)))}</td><td><strong>${escapeHtml(item.description)}</strong><small>${escapeHtml(item.source)}</small></td><td>${escapeHtml(item.category)}</td><td class="${item.type}">${item.type === "income" ? "+" : "−"} ${escapeHtml(money.format(item.amount))}</td></tr>`).join("");
    reportWindow.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório Meus Pilla — ${escapeHtml(currentMonthLabel)}</title><style>
      @page{size:A4;margin:15mm}*{box-sizing:border-box}body{margin:0;color:#172033;font:12px Arial,sans-serif}header{display:flex;align-items:center;justify-content:space-between;padding:22px 24px;border-radius:18px;background:linear-gradient(135deg,#171f37,#6757e8);color:white}header div:first-child{display:flex;align-items:center;gap:13px}header img{width:54px;height:54px;object-fit:contain;border-radius:15px}h1{margin:0;font-size:23px}header p{margin:4px 0 0;color:#d8d4ff}.period{text-align:right}.period strong{display:block;font-size:15px}.meta{display:flex;justify-content:space-between;margin:16px 2px;color:#687670}.summary{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:18px 0}.summary div{padding:15px;border:1px solid #e5e2f3;border-radius:13px;background:#faf9ff}.summary span{display:block;color:#75817d;font-size:10px}.summary strong{display:block;margin-top:6px;font-size:18px}.summary .income strong{color:#1d9a73}.summary .expense strong{color:#bc5a4e}.summary .balance{background:#eeeaff;color:#5544c9}h2{margin:25px 0 10px;font-size:16px}table{width:100%;border-collapse:collapse}th{padding:9px 8px;background:#f0eef9;color:#5f6966;text-align:left;font-size:9px;text-transform:uppercase}td{padding:9px 8px;border-bottom:1px solid #eceaf1}td strong{display:block}td small{display:block;margin-top:3px;color:#89928f}.income{color:#188c69;font-weight:bold}.expense{color:#ad5148;font-weight:bold;text-align:right}th:last-child{text-align:right}footer{display:flex;justify-content:space-between;margin-top:24px;padding-top:12px;border-top:1px solid #ddd9eb;color:#818b87;font-size:9px}.empty{padding:28px;text-align:center;color:#7f8985}@media print{button{display:none}}button{position:fixed;right:22px;bottom:22px;padding:12px 18px;border:0;border-radius:10px;background:#6757e8;color:white;font-weight:bold;box-shadow:0 8px 24px #6757e855}
    </style></head><body><header><div><img src="${window.location.origin}/meus-pilla-logo.png" alt=""><div><h1>Meus Pilla</h1><p>Relatório financeiro pessoal</p></div></div><div class="period"><span>PERÍODO</span><strong>${escapeHtml(currentMonthLabel)}</strong></div></header><div class="meta"><span>Titular: <strong>${escapeHtml(userDisplayName)}</strong></span><span>Gerado em ${escapeHtml(new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeStyle: "short" }).format(new Date()))}</span></div><section class="summary"><div class="income"><span>Receitas</span><strong>${escapeHtml(money.format(totals.income))}</strong></div><div class="expense"><span>Despesas</span><strong>${escapeHtml(money.format(totals.expense))}</strong></div><div class="balance"><span>Saldo do mês</span><strong>${escapeHtml(money.format(totals.balance))}</strong></div></section><h2>Movimentações consolidadas</h2>${rows ? `<table><thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Valor</th></tr></thead><tbody>${rows}</tbody></table>` : '<div class="empty">Nenhum lançamento encontrado neste período.</div>'}<footer><span>Meus Pilla · Seu dinheiro, do seu jeito</span><span>Documento de uso pessoal e confidencial</span></footer><button onclick="window.print()">Salvar como PDF</button><script>window.addEventListener('load',()=>setTimeout(()=>window.print(),400))<\/script></body></html>`);
    reportWindow.document.close();
    setToast("Relatório pronto para salvar em PDF.");
  }

  function renderCardPurchase(purchase: CardPurchase) {
    const monthlyAmount = monthlyCardPurchaseAmount(purchase);
    const purchaseDetails = `${purchase.recurring
      ? `Recorrente mensal · todo dia ${String(new Date(`${purchase.date}T12:00:00`).getDate()).padStart(2, "0")}`
      : `${purchase.installments}x · ${purchase.monthlyInterest ? `${purchase.monthlyInterest}% a.m.` : "sem juros"}`} · ${purchase.category || "Outros"}`;
    return (
      <div className="purchase-row" key={purchase.id}>
        <span className="purchase-icon"><Icon name={purchase.recurring ? "RefreshCw" : "CreditCard"} size={14} /></span>
        <div>
          <strong>{purchase.description}</strong>
          <small>{purchaseDetails}</small>
          {purchase.profileName && <span className="profile-source-badge">{purchase.profileName}</span>}
          {purchase.recurring && <span className="recurring-purchase-badge">Cobrança recorrente</span>}
          {receiptNames[purchase.id] ? (
            <button className="receipt-button attached" type="button" onClick={() => openReceiptPreview(purchase.id)} title={receiptNames[purchase.id]}><Icon name="ReceiptText" size={12} /> Ver comprovante</button>
          ) : purchase.receiptEntryId ? (
            <button className="receipt-button attached" type="button" onClick={() => openTelegramReceipt(purchase.receiptEntryId!)} title={purchase.receiptName}><Icon name="ReceiptText" size={12} /> Ver comprovante</button>
          ) : null}
        </div>
        <span className="purchase-amount">
          <strong>{money.format(monthlyAmount)}</strong>
          <small>{purchase.recurring ? "mensal" : "por mês"}</small>
          <span className="purchase-actions">
            <button className="purchase-edit-button" type="button" onClick={() => editCardPurchase(purchase)} aria-label={`Editar compra ${purchase.description}`}><Icon name="Pencil" size={11} /> Editar</button>
            <button className="purchase-delete-button" type="button" onClick={() => setPurchaseToDelete(purchase)} aria-label={`Excluir compra ${purchase.description}`}><Icon name="Trash2" size={11} /> Excluir</button>
          </span>
        </span>
      </div>
    );
  }

  function renderOngoingCardInstallment(commitment: OngoingCommitment) {
    return (
      <div className="purchase-row ongoing-invoice-row" key={`ongoing-${commitment.id}`}>
        <span className="purchase-icon"><Icon name="RefreshCw" size={14} /></span>
        <div>
          <strong>{commitment.description}</strong>
          <small>Parcela {commitment.paidInstallments + 1} de {commitment.totalInstallments} · compromisso em andamento</small>
          {commitment.profileName && <span className="profile-source-badge">{commitment.profileName}</span>}
          <span className="ongoing-invoice-badge">Já assumido</span>
        </div>
        <span className="purchase-amount">
          <strong>{money.format(commitment.installmentAmount)}</strong>
          <small>nesta fatura</small>
          <span className="purchase-actions">
            <button className="purchase-edit-button" type="button" onClick={() => editOngoingCommitment(commitment)}><Icon name="Pencil" size={11} /> Editar</button>
          </span>
        </span>
      </div>
    );
  }

  const firstName = userDisplayName.includes("@") ? userDisplayName.split("@")[0] : userDisplayName.split(/\s+/)[0];
  const userInitials = userDisplayName.includes("@")
    ? userDisplayName.slice(0, 2).toUpperCase()
    : userDisplayName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "MP";
  const todayLabel = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "2-digit", month: "long" })
    .format(new Date()).toLocaleUpperCase("pt-BR");
  const today = new Date();
  const currentMonthLabel = new Intl.DateTimeFormat("pt-BR", { month: "long" }).format(today).replace(/^./, (letter) => letter.toUpperCase());
  const currentMonthShort = new Intl.DateTimeFormat("pt-BR", { month: "short" }).format(today).replace(".", "").toUpperCase();
  const daysInCurrentMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const monthProgress = Math.round((today.getDate() / daysInCurrentMonth) * 100);

  if (backendStatus !== "ready") {
    return (
      <main className="secure-gate secure-gate-animated">
        <section>
          <div className="secure-loader" aria-hidden="true"><span className="secure-gate-mark"><img src="/meus-pilla-logo.png" alt="" /></span><i /><i /><i /></div>
          <h1>{backendStatus === "unauthenticated" ? "Entre para acessar suas finanças" : backendStatus === "error" ? "Não foi possível abrir seus dados" : "Protegendo seus dados..."}</h1>
          <p>{backendStatus === "unauthenticated"
            ? "Seus registros são privados e ficam vinculados à sua conta."
            : backendStatus === "error"
              ? "Tente novamente. Nenhuma informação foi exibida ou alterada."
              : "Estamos confirmando sua identidade e carregando o cofre financeiro."}</p>
          {backendStatus === "unauthenticated" && <a className="primary-button secure-signin" href="/entrar?return_to=%2F">Entrar com segurança</a>}
          {backendStatus === "error" && <button className="primary-button secure-signin" type="button" onClick={() => window.location.reload()}>Tentar novamente</button>}
          {backendStatus === "loading" && <div className="secure-progress" aria-label="Carregando"><span /></div>}
          <small><Icon name="LockKeyhole" size={12} /> Dados separados por usuário e comprovantes privados</small>
        </section>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Navegação principal">
        <a className="brand" href="/" aria-label="Meus Pilla — início" onClick={(event) => navigateToView(event, "overview")}>
          <span className="brand-mark"><img src="/meus-pilla-logo.png" alt="" /></span>
          <span>Meus <span>Pilla</span></span>
        </a>

        <nav className="side-nav">
          <a className={activeView === "overview" ? "active" : ""} href="/" onClick={(event) => navigateToView(event, "overview")}><span><Icon name="House" /></span> Visão geral</a>
          <a className={activeView === "transactions" ? "active" : ""} href="/movimentacoes" onClick={(event) => navigateToView(event, "transactions")}><span><Icon name="ArrowUpDown" /></span> Movimentações</a>
          <a className={activeView === "incomes" ? "active" : ""} href="/receitas" onClick={(event) => navigateToView(event, "incomes")}><span><Icon name="CircleDollarSign" /></span> Receitas</a>
          <a className={activeView === "cards" ? "active" : ""} href="/cartoes" onClick={(event) => navigateToView(event, "cards")}><span><Icon name="CreditCard" /></span> Cartões</a>
          <a className={activeView === "recurring" ? "active" : ""} href="/recorrentes" onClick={(event) => navigateToView(event, "recurring")}><span><Icon name="RefreshCw" /></span> Recorrentes</a>
          <a className={activeView === "ongoing" ? "active" : ""} href="/em-andamento" onClick={(event) => navigateToView(event, "ongoing")}><span><Icon name="CircleDollarSign" /></span> Em andamento</a>
          <a href="/integracoes"><span><Icon name="Settings" /></span> Configurações</a>
          <a className={activeView === "budgets" ? "active" : ""} href="/orcamentos" onClick={(event) => navigateToView(event, "budgets")}><span><Icon name="ChartNoAxesColumnIncreasing" /></span> Orçamentos</a>
          <a className={activeView === "goals" ? "active" : ""} href="/metas" onClick={(event) => navigateToView(event, "goals")}><span><Icon name="Target" /></span> Metas</a>
        </nav>

        <div className="sidebar-bottom">
          <div className="month-progress">
            <div><span>{currentMonthLabel}</span><strong>{today.getDate()} de {daysInCurrentMonth} dias</strong></div>
            <div className="mini-track"><span style={{ width: `${monthProgress}%` }} /></div>
          </div>
          <a className="profile" href="/sair" aria-label="Sair da conta">
            <span className="avatar">{userInitials}</span>
            <span><strong>{firstName}</strong><small>Conta protegida</small></span>
            <b>Sair</b>
          </a>
        </div>
      </aside>

      <main className={`main-content ${valuesHidden ? "values-hidden" : ""}`} id="inicio" data-view={activeView}>
        <header className="topbar">
          <div>
            {activeView === "overview" && <p className="eyebrow">{todayLabel}</p>}
            <h1>{activeView === "overview" ? <>Olá, {firstName} <span><Icon name="Sparkles" size={21} /></span></> : viewCopy[activeView].title}</h1>
            <p>{viewCopy[activeView].description}</p>
          </div>
          <div className={`top-actions ${isHeaderActionsOpen ? "open" : ""}`}>
            <button className="mobile-actions-toggle" type="button" aria-label={isHeaderActionsOpen ? "Fechar ações rápidas" : "Abrir ações rápidas"} aria-expanded={isHeaderActionsOpen} aria-controls="header-actions-tray" onClick={() => { setIsHeaderActionsOpen((current) => !current); setIsMobileMenuOpen(false); setIsNotificationsOpen(false); }}><Icon name={isHeaderActionsOpen ? "X" : "Sparkles"} size={18} /><span>Ações rápidas</span></button>
            <div className="top-actions-tray" id="header-actions-tray">
              <button className={`sync-status-button ${isSyncing ? "syncing" : ""}`} type="button" onClick={() => refreshFinanceData(true)} disabled={isSyncing} title="Atualizar dados agora"><span><Icon name="RefreshCw" size={14} /></span><b>{isSyncing ? "Atualizando" : lastSyncedAt ? `Atualizado ${lastSyncedAt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "Atualização automática"}</b></button>
              <button className="secondary-button scan-receipt-button" type="button" onClick={openReceiptScanner}><Icon name="ReceiptText" size={16} /><span>Escanear nota</span></button>
              <button className="icon-button tutorial-help-button" type="button" aria-label="Abrir tutoriais" title="Ajuda e tutoriais" onClick={() => { setSelectedTutorialTopicId(null); setDoNotShowTutorialAgain(false); setIsTutorialOpen(true); }}><Icon name="Info" size={20} /></button>
              <button className="secondary-button report-open-button" type="button" onClick={() => setIsReportModalOpen(true)}><Icon name="Download" size={16} /><span>Relatório</span></button>
              <MagneticButton className="primary-button new-transaction-button" onClick={openTransactionModal}><span><Icon name="Plus" size={17} /></span> Nova movimentação</MagneticButton>
            </div>
            <div className="notification-center">
              <button
                className="icon-button"
                type="button"
                aria-label="Notificações"
                aria-expanded={isNotificationsOpen}
                aria-controls="notifications-panel"
                onClick={() => { setIsNotificationsOpen((current) => !current); setIsHeaderActionsOpen(false); setIsMobileMenuOpen(false); }}
              >
                <Icon name="Bell" size={20} />
                {unreadNotificationCount > 0 && <b className="notification-count">{Math.min(9, unreadNotificationCount)}</b>}
                <span className="sr-only" aria-live="polite">{unreadNotificationCount ? `${unreadNotificationCount} notificações não lidas` : "Nenhuma notificação não lida"}</span>
              </button>
              {isNotificationsOpen && (
                <aside className="notification-popover" id="notifications-panel" aria-labelledby="notifications-title">
                  <div className="notification-header">
                    <div><h2 id="notifications-title">Notificações</h2><span>{unreadNotificationCount ? `${unreadNotificationCount} nova${unreadNotificationCount > 1 ? "s" : ""}` : "Tudo em dia"}</span></div>
                    <button type="button" onClick={() => setIsNotificationsOpen(false)} aria-label="Fechar notificações"><Icon name="X" size={16} /></button>
                  </div>
                  {financeNotifications.length ? (
                    <>
                      <div className="notification-list">
                        {financeNotifications.map((notification) => {
                          const isRead = readNotificationIds.includes(notification.id);
                          return (
                            <button className={`notification-item ${isRead ? "read" : "unread"}`} type="button" key={notification.id} onClick={() => markNotificationAsRead(notification.id)}>
                              <span className={`notification-item-icon ${notification.tone}`} aria-hidden="true"><Icon name={notification.tone === "warning" ? "TriangleAlert" : notification.tone === "success" ? "Check" : "Info"} size={15} /></span>
                              <span><strong>{notification.title}</strong><small>{notification.description}</small></span>
                              {!isRead && <i aria-label="Não lida" />}
                            </button>
                          );
                        })}
                      </div>
                      <button className="mark-read-button" type="button" onClick={markAllNotificationsAsRead} disabled={!unreadNotificationCount}>Marcar todas como lidas</button>
                    </>
                  ) : (
                    <div className="notification-empty"><span><Icon name="Check" size={18} /></span><strong>Nenhum aviso agora</strong><p>Seus próximos compromissos aparecerão aqui.</p></div>
                  )}
                </aside>
              )}
            </div>
          </div>
        </header>

        <section className="summary-grid view-screen view-overview" aria-label="Resumo financeiro">
          <article className="balance-card">
            <div className="balance-top">
              <span>Saldo disponível</span>
              <span className="trend-pill">
                Projeção mensal
                <button
                  className={`balance-privacy-button ${valuesHidden ? "active" : ""}`}
                  type="button"
                  aria-label={valuesHidden ? "Mostrar valores" : "Esconder valores"}
                  aria-pressed={valuesHidden}
                  title={valuesHidden ? "Mostrar valores" : "Esconder valores"}
                  onClick={() => setValuesHidden((current) => {
                    const next = !current;
                    window.localStorage.setItem("meus-pilla-hide-values", String(next));
                    return next;
                  })}
                ><Icon name={valuesHidden ? "EyeOff" : "Eye"} size={14} /></button>
              </span>
            </div>
            <strong><RollingNumber value={totals.balance} hidden={valuesHidden} /></strong>
            <div className="balance-details">
              <div><span className="dot income" /><span>Receitas</span><b>{money.format(totals.income)}</b></div>
              <div><span className="dot expense" /><span>Despesas</span><b>{money.format(totals.expense)}</b></div>
            </div>
            <small className="balance-calculation-note">Inclui receitas frequentes, movimentações, faturas, contas e parcelas do mês.</small>
          </article>

          <article className="insight-card">
            <div className="card-heading">
              <div className="heading-icon"><Icon name="Sparkles" size={18} /></div>
              <div><span>Leitura do mês</span><strong>{isOvercommitted ? "Despesas acima das receitas" : "Você está no caminho certo"}</strong></div>
            </div>
            <p>{isOvercommitted ? <>Seus compromissos mensais superam as receitas em <b>{money.format(Math.abs(totals.balance))}</b>.</> : <>Depois de todos os compromissos do mês, você tem <b>{money.format(totals.balance)}</b> livres.</>}</p>
            <div className="insight-metric">
              <div><span>Comprometido</span><strong>{committedPercentage}% da renda</strong></div>
              <div className="metric-track"><span style={{ width: `${Math.min(100, committedPercentage)}%` }} /></div>
            </div>
          </article>
        </section>

        <section className="dashboard-grid view-screen view-overview-goals">
          <article className="panel cashflow-panel">
            <div className="panel-header">
              <div><h2>Fluxo de caixa</h2></div>
              <div className="cashflow-controls">
                <select
                  className="select-button cashflow-select"
                  value={cashflowRange}
                  onChange={(event) => setCashflowRange(Number(event.target.value) as 3 | 6 | 12)}
                  aria-label="Período do fluxo de caixa"
                >
                  <option value={3}>Últimos 3 meses</option>
                  <option value={6}>Últimos 6 meses</option>
                  <option value={12}>Últimos 12 meses</option>
                </select>
                <button className="select-button cashflow-history-button" type="button" onClick={() => setIsCashflowHistoryOpen(true)}>
                  <Icon name="ChartNoAxesColumnIncreasing" size={13} /> Histórico mensal
                </button>
              </div>
            </div>
            <div className="chart-legend"><span><i className="legend-income" /> Receitas</span><span><i className="legend-expense" /> Despesas</span></div>
            <div className={`chart range-${cashflowRange}`} aria-label={`Gráfico de receitas e despesas dos últimos ${cashflowRange} meses`}>
              <div className="axis-labels">{cashflowAxisValues.map((value, index) => <span key={`${value}-${index}`}>{cashflowAxisLabel(value)}</span>)}</div>
              <div className="grid-lines"><i /><i /><i /><i /><i /></div>
              {cashflowData.map((item) => (
                <div className="bar-group" key={item.key} title={`${item.longLabel}: receitas ${money.format(item.income)}, despesas ${money.format(item.expense)}`}>
                  <div className="bars">
                    <i className="income-bar" style={{ height: `${(item.income / maximumCashflowValue) * 100}%` }} />
                    <i className="expense-bar" style={{ height: `${(item.expense / maximumCashflowValue) * 100}%` }} />
                  </div>
                  <span>{item.label}</span>
                </div>
              ))}
            </div>
          </article>

          <article className="panel goal-panel" id="metas">
            <div className="panel-header">
              <div><p className="section-kicker">SUA CAIXINHA</p><h2>{goalBox.name}</h2></div>
              <button className="goal-icon" type="button" onClick={() => setIsGoalSettingsOpen(true)} aria-label="Configurar caixinha"><Icon name="Settings" size={16} /></button>
            </div>
            <p>Guarde e resgate valores enquanto acompanha sua meta.</p>
            {goalBox.target > 0 ? (
              <div className="goal-body">
                <GoalLiquid name={goalBox.name} amount={goalBox.amount} target={goalBox.target} valuesHidden={valuesHidden} onConfigure={() => setIsGoalSettingsOpen(true)} />
                <div className="goal-body-main">
                  <div className="goal-number"><strong><RollingNumber value={goalBox.amount} hidden={valuesHidden} /></strong><span>de {money.format(goalBox.target)}</span></div>
                  <div className="goal-track"><span style={{ width: `${goalProgress}%` }} /></div>
                  <div className="goal-footer"><span><RollingNumber value={goalProgress} hidden={valuesHidden} format="percent" /> concluído</span><span>Faltam {money.format(Math.max(0, goalBox.target - goalBox.amount))}</span></div>
                  {showGoalInput ? (
                    <form className="goal-form" onSubmit={addToGoal}>
                      <label><span>R$</span><input autoFocus inputMode="decimal" value={goalInput} onChange={(event) => setGoalInput(event.target.value)} placeholder="0,00" aria-label="Valor da movimentação da caixinha" /></label>
                      <button type="submit">{goalAction === "deposit" ? "Guardar" : "Resgatar"}</button>
                    </form>
                  ) : (
                    <div className="goal-actions">
                      <button className="secondary-button" type="button" onClick={() => { setGoalAction("deposit"); setShowGoalInput(true); }}><Icon name="Plus" size={14} /> Guardar</button>
                      <button className="ghost-button" type="button" onClick={() => { setGoalAction("withdraw"); setShowGoalInput(true); }}>Resgatar</button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <GoalLiquid name={goalBox.name} amount={goalBox.amount} target={goalBox.target} valuesHidden={valuesHidden} onConfigure={() => setIsGoalSettingsOpen(true)} />
            )}
          </article>
        </section>

        <section className="flow-charts view-screen view-overview" aria-label="Gráficos do mês">
          <MonthFlowCharts
            monthLabel={currentMonthLabel}
            incomeTotal={totals.income}
            expenseTotal={totals.expense}
            incomeByCategory={monthFlowIncome}
            expenseByCategory={monthFlowExpense}
            ready={ready}
            valuesHidden={valuesHidden}
          />
        </section>

        <section className="cards-section view-screen view-cards" id="cartoes">
          <div className="section-title-row">
            <div><h2>Cartões e parcelamentos</h2></div>
            <div className="section-actions">
              <button className="secondary-button" type="button" onClick={openNewCard}><Icon name="Plus" size={14} /> Novo cartão</button>
              <button className="primary-button" type="button" onClick={openNewPurchase} disabled={!cards.length}><Icon name="Plus" size={14} /> Nova compra</button>
            </div>
          </div>

          <div className="cards-layout">
            <div className="credit-card-stack">
              {cards.map((card) => {
                const cardPurchasesTotal = cardPurchases.filter((purchase) => purchase.cardId === card.id).reduce((sum, purchase) => sum + purchase.total, 0);
                const linkedCommitmentsTotal = activeCardCommitments
                  .filter((commitment) => commitment.cardId === card.id)
                  .reduce((sum, commitment) => sum + commitment.installmentAmount * (commitment.totalInstallments - commitment.paidInstallments), 0);
                const available = Math.max(0, card.limit - cardPurchasesTotal - linkedCommitmentsTotal);
                return (
                  <article className={`credit-card ${cardAppearanceClass(card)}`} style={cardAppearanceStyle(card)} key={card.id}>
                    <div className="credit-card-top"><span>Meus Pilla crédito</span><div className="card-top-actions"><Icon name="CreditCard" size={19} /><button type="button" onClick={() => editCard(card)}><Icon name="Pencil" size={11} /> Editar</button></div></div>
                    <strong>{card.name}</strong>
                    <p>•••• •••• •••• {card.last4}</p>
                    <div className="credit-card-holder"><span>Titular</span><b>{card.holderName || "Não informado"}</b></div>
                    <div className="credit-card-footer"><span>Limite disponível<b>{money.format(available)}</b></span><span>Vence dia<b>{card.dueDay}</b></span></div>
                  </article>
                );
              })}
              {!cards.length && <button className="empty-card" type="button" onClick={openNewCard}><Icon name="Plus" size={16} /> Cadastre seu primeiro cartão</button>}
            </div>

            <article className="panel invoice-panel">
              <div className="invoice-heading">
                <div><p className="section-kicker">FATURA ESTIMADA</p><h3>{currentMonthLabel}</h3></div>
                <strong>{money.format(cardInvoiceTotal)}</strong>
              </div>
              <div className="invoice-stats">
                <span><small>Compras no cartão</small><b>{cardPurchases.length + activeCardCommitments.length}</b></span>
                <span><small>Cobranças recorrentes</small><b>{cardPurchases.filter((purchase) => purchase.recurring).length}</b></span>
                <span><small>Limite total</small><b>{money.format(cards.reduce((sum, card) => sum + card.limit, 0))}</b></span>
              </div>
              <div className="purchase-list">
                {cards.map((card) => {
                  const purchases = cardPurchases.filter((purchase) => purchase.cardId === card.id);
                  const linkedCommitments = activeCardCommitments.filter((commitment) => commitment.cardId === card.id);
                  const monthlySubtotal = purchases.reduce((sum, purchase) => sum + monthlyCardPurchaseAmount(purchase), 0)
                    + linkedCommitments.reduce((sum, commitment) => sum + commitment.installmentAmount, 0);
                  return (
                    <section className="purchase-card-group" key={card.id}>
                      <header>
                        <span className={`card-group-cover ${cardAppearanceClass(card)}`} style={cardAppearanceStyle(card)}><Icon name="CreditCard" size={14} /></span>
                        <div><strong>{card.name}</strong><small>Final {card.last4}{card.holderName ? ` · ${card.holderName}` : ""} · vence dia {card.dueDay}</small></div>
                        <span><small>Fatura do cartão</small><b>{money.format(monthlySubtotal)}</b></span>
                      </header>
                      <div>{purchases.length || linkedCommitments.length ? <>{purchases.map(renderCardPurchase)}{linkedCommitments.map(renderOngoingCardInstallment)}</> : <div className="compact-empty">Nenhuma compra neste cartão.</div>}</div>
                    </section>
                  );
                })}
                {!cards.length && <div className="compact-empty">Cadastre um cartão para organizar suas compras.</div>}
              </div>
            </article>
          </div>
        </section>

        <section className="panel recurring-panel frequent-income-panel view-screen view-incomes" id="receitas-frequentes">
          <div className="panel-header recurring-header">
            <div><h2>Receitas frequentes</h2><span className="panel-subtitle">{money.format(frequentIncomeTotal)} previstos por mês</span></div>
            <button className="secondary-button income-button" type="button" onClick={openNewFrequentIncome}><Icon name="Plus" size={14} /> Nova receita frequente</button>
          </div>
          <div className="recurring-grid">
            {frequentIncomes.map((income) => (
              <article className={`recurring-item frequent-income-item ${income.active ? "" : "inactive"}`} key={income.id}>
                <div className="recurring-date frequent-income-date"><small>RECEBE</small><strong>{String(income.receiveDay).padStart(2, "0")}</strong><span>{currentMonthShort}</span></div>
                <span className="category-symbol frequent-income-symbol"><Icon name="CircleDollarSign" size={14} /></span>
                <div className="recurring-copy">
                  <strong>{income.description}</strong><small>{income.category} · {income.variable ? "valor variável" : "valor fixo"}{income.profileName ? ` · ${income.profileName}` : ""}</small>
                  <span className="recurring-inline-actions">
                    {income.variable && <button type="button" onClick={() => setVariableIncomeToUpdate(income)} aria-label={`Atualizar valor da receita frequente ${income.description}`}><Icon name="CircleDollarSign" size={10} /> Atualizar valor</button>}
                    <button type="button" onClick={() => editFrequentIncome(income)} aria-label={`Editar receita frequente ${income.description}`}><Icon name="Pencil" size={10} /> Editar</button>
                    <button className="delete" type="button" onClick={() => setFrequentIncomeToDelete(income)} aria-label={`Excluir receita frequente ${income.description}`}><Icon name="Trash2" size={10} /> Excluir</button>
                  </span>
                </div>
                <span className="recurring-amount frequent-income-amount"><small>{income.variable ? "VALOR ATUAL" : "MENSAL"}</small><b>{income.variable && income.amount === 0 ? "A informar" : money.format(income.amount)}</b></span>
                <button className={`status-toggle ${income.active ? "on" : ""}`} type="button" role="switch" aria-checked={income.active} onClick={() => toggleFrequentIncome(income.id)} aria-label={`${income.active ? "Pausar" : "Ativar"} ${income.description}`}><i /></button>
              </article>
            ))}
            {!frequentIncomes.length && <button className="frequent-income-empty" type="button" onClick={openNewFrequentIncome}><span><Icon name="CircleDollarSign" size={18} /></span><strong>Cadastre seu salário ou adiantamento</strong><small>A receita ativa entra automaticamente na previsão mensal.</small></button>}
          </div>
        </section>

        <section className="panel recurring-panel view-screen view-recurring" id="recorrentes">
          <div className="panel-header recurring-header">
            <div><h2>Contas recorrentes</h2><span className="panel-subtitle">{money.format(recurringTotal)} previstos por mês</span></div>
            <button className="secondary-button" type="button" onClick={openNewRecurringBill}><Icon name="Plus" size={14} /> Nova conta recorrente</button>
          </div>
          <div className="recurring-grid">
            {recurringBills.map((bill) => {
              const style = displayCategoryStyle(bill.category);
              return (
                <article className={`recurring-item ${bill.active ? "" : "inactive"}`} key={bill.id}>
                  <div className="recurring-date"><small>VENCE</small><strong>{String(bill.dueDay).padStart(2, "0")}</strong><span>{currentMonthShort}</span></div>
                  <span className="category-symbol" style={{ color: style.color, background: style.soft }}><Icon name={style.icon} size={14} /></span>
                  <div className="recurring-copy">
                    <strong>{bill.description}</strong><small>{bill.category} · {bill.variable ? "valor variável" : "valor fixo"}{bill.profileName ? ` · ${bill.profileName}` : ""}</small>
                    <span className="recurring-inline-actions">
                      {bill.variable && <button type="button" onClick={() => setVariableBillToUpdate(bill)} aria-label={`Atualizar valor da conta recorrente ${bill.description}`}><Icon name="CircleDollarSign" size={10} /> Atualizar valor</button>}
                      <button type="button" onClick={() => editRecurringBill(bill)} aria-label={`Editar conta recorrente ${bill.description}`}><Icon name="Pencil" size={10} /> Editar</button>
                      <button className="delete" type="button" onClick={() => setRecurringBillToDelete(bill)} aria-label={`Excluir conta recorrente ${bill.description}`}><Icon name="Trash2" size={10} /> Excluir</button>
                    </span>
                  </div>
                  <span className="recurring-amount"><small>{bill.variable ? "VALOR ATUAL" : "MENSAL"}</small><b>{bill.variable && bill.amount === 0 ? "A informar" : money.format(bill.amount)}</b></span>
                  <button className={`status-toggle ${bill.active ? "on" : ""}`} type="button" role="switch" aria-checked={bill.active} onClick={() => toggleRecurringBill(bill.id)} aria-label={`${bill.active ? "Pausar" : "Ativar"} ${bill.description}`}><i /></button>
                </article>
              );
            })}
          </div>
        </section>

        <section className="panel ongoing-panel view-screen view-ongoing" id="andamento">
          <div className="panel-header ongoing-header">
            <div>
              <h2>Contas em andamento</h2>
              <span className="panel-subtitle">Parcelamentos e empréstimos que começaram antes de entrar no Meus Pilla</span>
            </div>
            <button className="primary-button" type="button" onClick={openNewOngoingCommitment}><Icon name="Plus" size={14} /> Adicionar compromisso</button>
          </div>

          <div className="ongoing-summary">
            <span><small>Compromissos ativos</small><strong>{ongoingSummary.active}</strong></span>
            <span><small>Impacto mensal</small><strong>{money.format(ongoingSummary.monthly)}</strong></span>
            <span className="debt-summary"><small>Saldo devedor total</small><strong>{money.format(totalDebt)}</strong><em>Cartões {money.format(cardPurchaseInvoiceTotal)} + compromissos {money.format(ongoingSummary.remaining)}</em></span>
            <span><small>Progresso geral</small><strong>{ongoingSummary.progress}%</strong></span>
          </div>

          <div className="ongoing-grid">
            {ongoingCommitments.map((commitment) => {
              const completed = commitment.paidInstallments >= commitment.totalInstallments;
              const remainingInstallments = Math.max(0, commitment.totalInstallments - commitment.paidInstallments);
              const progress = Math.round((commitment.paidInstallments / commitment.totalInstallments) * 100);
              const linkedCard = commitment.cardId === null ? null : cards.find((card) => card.id === commitment.cardId);
              return (
                <article className={`ongoing-item ${completed ? "completed" : ""}`} key={commitment.id}>
                  <header>
                    <span className={`ongoing-kind ${commitment.kind}`}><Icon name={commitment.kind === "loan" ? "CircleDollarSign" : "CreditCard"} size={13} /> {commitment.kind === "loan" ? "Empréstimo" : "Compra parcelada"}</span>
                    <span className={`ongoing-status ${completed ? "done" : ""}`}>{completed ? "Quitado" : "Em andamento"}</span>
                  </header>
                  <div className="ongoing-title"><h3>{commitment.description}</h3><span>{commitment.institution}</span></div>
                  <div className="ongoing-values">
                    <span><small>Parcela mensal</small><strong>{money.format(commitment.installmentAmount)}</strong></span>
                    <span><small>Restante</small><strong>{money.format(commitment.installmentAmount * remainingInstallments)}</strong></span>
                  </div>
                  <div className="ongoing-progress-copy"><span>{commitment.paidInstallments} de {commitment.totalInstallments} pagas</span><b>{progress}%</b></div>
                  <div className="ongoing-track"><span style={{ width: `${progress}%` }} /></div>
                  <div className="ongoing-meta">
                    <span>Vence dia {commitment.dueDay}</span>
                    <span>{commitment.monthlyInterest ? `${commitment.monthlyInterest}% a.m.` : "Sem juros"}</span>
                    <span>Valor inicial {money.format(commitment.originalAmount)}</span>
                    {linkedCard && <span className="ongoing-card-link"><Icon name="CreditCard" size={9} /> Fatura {linkedCard.name} · {linkedCard.last4}</span>}
                  </div>
                  <footer>
                    <div className="ongoing-actions">
                      <button type="button" onClick={() => editOngoingCommitment(commitment)}><Icon name="Pencil" size={11} /> Editar</button>
                      <button className="delete" type="button" onClick={() => setOngoingCommitmentToDelete(commitment)}><Icon name="Trash2" size={11} /> Excluir</button>
                    </div>
                    {!completed && <button className="paid-button" type="button" onClick={() => markOngoingInstallmentPaid(commitment)}><Icon name="Check" size={12} /> Marcar parcela paga</button>}
                  </footer>
                </article>
              );
            })}
            {!ongoingCommitments.length && (
              <button className="ongoing-empty" type="button" onClick={openNewOngoingCommitment}>
                <span><Icon name="CircleDollarSign" size={20} /></span>
                <strong>Adicione uma conta que já está em andamento</strong>
                <small>Informe quantas parcelas já foram pagas e acompanhe somente o que falta.</small>
              </button>
            )}
          </div>
        </section>

        <section className="panel transactions-panel view-screen view-transactions" id="movimentacoes">
          <div className="panel-header transaction-header">
            <div><h2>Movimentações recentes</h2></div>
            <div className="transaction-tools">
              <button className="export-button category-manager-button" type="button" onClick={openCategoryManager}><Icon name="Shapes" size={13} /> Categorias</button>
              <label className="search-field"><span><Icon name="Search" size={14} /></span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar" aria-label="Buscar movimentação" /></label>
              <select value={filter} onChange={(event) => setFilter(event.target.value as "all" | TransactionType)} aria-label="Filtrar movimentações">
                <option value="all">Todas</option>
                <option value="income">Receitas</option>
                <option value="expense">Despesas</option>
              </select>
              <button className="export-button" type="button" onClick={() => setIsReportModalOpen(true)}><Icon name="Download" size={13} /> Relatório</button>
            </div>
          </div>

          <div className="transaction-table" role="table" aria-label="Movimentações financeiras">
            <div className="table-row table-head" role="row">
              <span role="columnheader">Descrição</span><span role="columnheader">Categoria</span><span role="columnheader">Data</span><span role="columnheader">Valor</span><span role="columnheader">Comprovante</span>
            </div>
            {filteredTransactions.length ? filteredTransactions.slice(0, 8).map((item) => {
              const style = displayCategoryStyle(item.category);
              const installments = transactionInstallmentCount(item);
              const displayedAmount = item.type === "expense" ? monthlyTransactionAmount(item) : item.amount;
              const installmentSummary = installments > 1
                ? `${installments}x de ${money.format(displayedAmount)}${item.monthlyInterest ? ` · ${item.monthlyInterest}% a.m.` : " · sem juros"}`
                : "";
              const itemMetadata = [item.profileName, installmentSummary].filter(Boolean).join(" · ");
              return (
                <div className="table-row" role="row" key={item.id}>
                  <div className="transaction-name" role="cell"><span className="category-symbol" style={{ color: style.color, background: style.soft }}><Icon name={style.icon} size={14} /></span><span><strong>{item.description}</strong>{itemMetadata && <small>{itemMetadata}</small>}</span></div>
                  <span className="category-chip" role="cell">{item.category}</span>
                  <span className="transaction-date" role="cell">{formatDate(item.date)}</span>
                  <strong className={item.type === "income" ? "amount-positive" : "amount-negative"} role="cell" title={installments > 1 ? `Valor total original: ${money.format(item.amount)}` : undefined}>{item.type === "income" ? "+" : "−"} {money.format(displayedAmount)}</strong>
                  <div className="row-actions" role="cell">
                    {receiptNames[item.id] ? (
                      <button className="receipt-button attached" type="button" onClick={() => openReceiptPreview(item.id)} title={receiptNames[item.id]}><Icon name="ReceiptText" size={12} /> Ver arquivo</button>
                    ) : item.receiptEntryId ? (
                      <button className="receipt-button attached" type="button" onClick={() => openTelegramReceipt(item.receiptEntryId!)} title={item.receiptName}><Icon name="ReceiptText" size={12} /> Ver arquivo</button>
                    ) : (
                      <label className="receipt-button"><Icon name="Paperclip" size={12} /> Anexar<input type="file" accept="image/*,application/pdf" onChange={(event) => handleReceiptUpload(item.id, event)} /></label>
                    )}
                    <button className="delete-button" type="button" onClick={() => deleteTransaction(item.id)} aria-label={`Excluir ${item.description}`}><Icon name="Trash2" size={13} /></button>
                  </div>
                </div>
              );
            }) : <div className="empty-state">Nenhuma movimentação encontrada.</div>}
          </div>
        </section>

        <section className="panel budget-panel view-screen view-budgets" id="orcamentos">
          <div className="panel-header">
            <div><h2>Orçamento por categoria</h2><span className="panel-subtitle">Movimentações, contas recorrentes e cartão reunidos por categoria</span></div>
            <div className="section-actions">
              <button className="secondary-button" type="button" onClick={openCategoryManager}><Icon name="Shapes" size={14} /> Categorias</button>
              <button className="secondary-button" type="button" onClick={() => openNewBudget()} disabled={budgets.length >= expenseCategories.length} title={budgets.length >= expenseCategories.length ? "Todas as categorias já possuem orçamento" : undefined}><Icon name="Plus" size={14} /> Novo orçamento</button>
            </div>
          </div>
          <div className="budget-grid">
            {budgetCategoriesToDisplay.map((category) => {
              const budget = budgets.find((item) => item.category === category);
              const spending = spendingByCategory[category] ?? { transactions: 0, recurring: 0, cards: 0, total: 0 };
              const spent = spending.total;
              const usage = budget ? (spent / budget.limit) * 100 : 0;
              const percent = Math.min(100, usage);
              const remaining = budget ? budget.limit - spent : 0;
              const style = displayCategoryStyle(category);
              return (
                <article className={`budget-item ${budget ? "" : "without-limit"} ${budget && remaining < 0 ? "over-limit" : ""}`} key={category}>
                  <div><span className="category-symbol small" style={{ color: style.color, background: style.soft }}><Icon name={style.icon} size={12} /></span><strong>{category}</strong><span>{budget ? `${Math.round(usage)}%` : "Sem limite"}</span></div>
                  <p>{budget ? <><strong>{money.format(spent)}</strong> de {money.format(budget.limit)}</> : <><strong>{money.format(spent)}</strong> gastos neste mês</>}</p>
                  {budget && <div className="budget-track"><span style={{ width: `${percent}%`, background: remaining < 0 ? "#bb4f47" : style.color }} /></div>}
                  <div className="budget-source-list" aria-label={`Origem dos gastos de ${category}`}>
                    <span><small>Movimentações</small><b>{money.format(spending.transactions)}</b></span>
                    <span><small>Recorrentes</small><b>{money.format(spending.recurring)}</b></span>
                    <span><small>Cartão</small><b>{money.format(spending.cards)}</b></span>
                  </div>
                  <footer>
                    {budget ? <><span className={remaining < 0 ? "budget-over" : ""}>{remaining < 0 ? `${money.format(Math.abs(remaining))} acima` : `${money.format(remaining)} disponíveis`}</span><div><button type="button" onClick={() => editBudget(budget)} aria-label={`Editar orçamento de ${category}`}><Icon name="Pencil" size={12} /></button><button className="budget-delete-button" type="button" onClick={() => setBudgetToDelete(budget)} aria-label={`Excluir orçamento de ${category}`}><Icon name="Trash2" size={12} /></button></div></> : <><span>Defina um limite mensal</span><div><button className="budget-create-inline" type="button" onClick={() => openNewBudget(category)}><Icon name="Plus" size={12} /> Limite</button></div></>}
                  </footer>
                </article>
              );
            })}
            {!budgetCategoriesToDisplay.length && <div className="budget-empty"><span><Icon name="ChartNoAxesColumnIncreasing" size={20} /></span><strong>Crie seu primeiro limite mensal</strong><p>Escolha uma categoria e acompanhe automaticamente quanto ainda pode gastar.</p><button className="secondary-button" type="button" onClick={() => openNewBudget()}><Icon name="Plus" size={14} /> Criar orçamento</button></div>}
          </div>
        </section>
      </main>

      <nav className="mobile-nav" aria-label="Navegação móvel">
        <a className={activeView === "overview" ? "active" : ""} href="/" onClick={(event) => navigateToView(event, "overview")}><span><Icon name="House" size={20} /></span>Início</a>
        <a className={activeView === "transactions" ? "active" : ""} href="/movimentacoes" onClick={(event) => navigateToView(event, "transactions")}><span><Icon name="ArrowUpDown" size={20} /></span>Movimentos</a>
        <button className="mobile-add-button" type="button" onClick={openTransactionModal} aria-label="Nova movimentação"><Icon name="Plus" size={22} /></button>
        <a className={activeView === "cards" ? "active" : ""} href="/cartoes" onClick={(event) => navigateToView(event, "cards")}><span><Icon name="CreditCard" size={20} /></span>Cartões</a>
        <button
          className={`mobile-more-button ${["incomes", "recurring", "ongoing", "budgets", "goals"].includes(activeView) ? "active" : ""}`}
          type="button"
          aria-label={isMobileMenuOpen ? "Recolher menu" : "Mostrar mais opções"}
          aria-expanded={isMobileMenuOpen}
          aria-controls="mobile-more-menu"
          onClick={() => {
            setIsMobileMenuOpen((current) => !current);
            setIsHeaderActionsOpen(false);
            setIsNotificationsOpen(false);
          }}
        ><span><Icon name={isMobileMenuOpen ? "X" : "Menu"} size={20} /></span>{isMobileMenuOpen ? "Fechar" : "Menu"}</button>
      </nav>

      {isMobileMenuOpen && (
        <div className="mobile-menu-backdrop" role="presentation" onMouseDown={() => setIsMobileMenuOpen(false)}>
          <section className="mobile-menu-sheet" id="mobile-more-menu" role="dialog" aria-modal="true" aria-labelledby="mobile-menu-title" onMouseDown={(event) => event.stopPropagation()}>
            <header><div><h2 id="mobile-menu-title">Outras funções</h2></div><button type="button" onClick={() => setIsMobileMenuOpen(false)} aria-label="Fechar menu lateral"><Icon name="X" size={18} /></button></header>
            <nav aria-label="Outras opções de navegação">
              <a className={activeView === "incomes" ? "active" : ""} href="/receitas" onClick={(event) => navigateToView(event, "incomes")}><span><Icon name="CircleDollarSign" size={18} /></span><strong>Receitas</strong><small>Salários e entradas</small></a>
              <a className={activeView === "recurring" ? "active" : ""} href="/recorrentes" onClick={(event) => navigateToView(event, "recurring")}><span><Icon name="RefreshCw" size={18} /></span><strong>Recorrentes</strong><small>Contas mensais</small></a>
              <a className={activeView === "ongoing" ? "active" : ""} href="/em-andamento" onClick={(event) => navigateToView(event, "ongoing")}><span><Icon name="CircleDollarSign" size={18} /></span><strong>Em andamento</strong><small>Dívidas assumidas</small></a>
              <a className={activeView === "budgets" ? "active" : ""} href="/orcamentos" onClick={(event) => navigateToView(event, "budgets")}><span><Icon name="ChartNoAxesColumnIncreasing" size={18} /></span><strong>Orçamentos</strong><small>Limites por categoria</small></a>
              <a className={activeView === "goals" ? "active" : ""} href="/metas" onClick={(event) => navigateToView(event, "goals")}><span><Icon name="Target" size={18} /></span><strong>Caixinha</strong><small>Metas e reservas</small></a>
              <a href="/integracoes"><span><Icon name="Settings" size={18} /></span><strong>Configurações</strong><small>Perfis e Telegram</small></a>
              <a className="mobile-signout" href="/sair"><span><Icon name="LockKeyhole" size={18} /></span><strong>Sair</strong><small>Encerrar sessão</small></a>
            </nav>
          </section>
        </div>
      )}

      {isReceiptScannerOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={closeReceiptScanner}>
          <div className="modal receipt-scanner-modal" role="dialog" aria-modal="true" aria-labelledby="receipt-scanner-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div><h2 id="receipt-scanner-title">Escanear nota fiscal</h2><span className="panel-subtitle">Fotografe a nota e confira os dados antes de lançar.</span></div>
              <button type="button" disabled={receiptScanStatus === "reading" || receiptScanStatus === "preparing" || isSavingScannedReceipt} onClick={closeReceiptScanner} aria-label="Fechar leitor"><Icon name="X" size={17} /></button>
            </div>

            {receiptScanStatus !== "review" ? (
              <div className="receipt-scan-workspace">
                {receiptScanPreview ? <div className="receipt-scan-preview"><img src={receiptScanPreview} alt="Prévia da nota fiscal selecionada" /></div> : <div className="receipt-scan-placeholder"><span><Icon name="ReceiptText" size={27} /></span><strong>Enquadre toda a nota fiscal</strong><p>Use boa iluminação e evite sombras ou partes cortadas.</p></div>}
                <div className="receipt-scan-file-actions">
                  <label><Icon name="ReceiptText" size={14} /> Tirar foto<input type="file" accept="image/*" capture="environment" onChange={handleReceiptScanFile} disabled={receiptScanStatus === "reading" || receiptScanStatus === "preparing"} /></label>
                  <label><Icon name="Paperclip" size={14} /> Escolher imagem<input type="file" accept="image/*" onChange={handleReceiptScanFile} disabled={receiptScanStatus === "reading" || receiptScanStatus === "preparing"} /></label>
                </div>
                {(receiptScanStatus === "preparing" || receiptScanStatus === "reading") && <div className="receipt-scan-progress" role="status"><div><span>{receiptScanMessage}</span><b>{receiptScanStatus === "reading" ? `${receiptScanProgress}%` : ""}</b></div><i><span style={{ width: `${receiptScanStatus === "preparing" ? 18 : Math.max(5, receiptScanProgress)}%` }} /></i><small>A leitura acontece no seu aparelho e pode levar alguns segundos.</small></div>}
                {receiptScanStatus === "error" && <div className="receipt-scan-error" role="alert"><Icon name="TriangleAlert" size={16} /><span>{receiptScanMessage}</span></div>}
                {receiptScanStatus === "idle" && receiptScanMessage && <p className="receipt-scan-ready"><Icon name="Check" size={14} /> {receiptScanMessage}</p>}
                <div className="modal-actions receipt-scan-actions">
                  <button className="cancel-button" type="button" onClick={closeReceiptScanner} disabled={receiptScanStatus === "reading" || receiptScanStatus === "preparing"}>Cancelar</button>
                  {receiptScanStatus === "error" && receiptScanFile && <button className="secondary-button" type="button" onClick={() => { setReceiptScanDraft({ description: "", amount: "", date: new Date().toISOString().slice(0, 10), category: "Outros" }); setReceiptScanStatus("review"); setReceiptScanMessage("Preencha os dados e confirme o lançamento."); }}>Preencher manualmente</button>}
                  <button className="primary-button" type="button" disabled={!receiptScanFile || receiptScanStatus === "reading" || receiptScanStatus === "preparing"} onClick={scanReceipt}>{receiptScanStatus === "error" ? "Tentar novamente" : "Ler nota fiscal"}</button>
                </div>
              </div>
            ) : (
              <form className="receipt-review-form" onSubmit={confirmScannedReceipt}>
                <div className="receipt-review-layout">
                  <div className="receipt-review-image"><img src={receiptScanPreview} alt="Nota fiscal analisada" /><button type="button" onClick={() => setReceiptScanStatus("idle")}><Icon name="RefreshCw" size={13} /> Ler novamente</button></div>
                  <div>
                    <label className="form-field"><span>Estabelecimento ou descrição</span><input required autoFocus value={receiptScanDraft.description} onChange={(event) => setReceiptScanDraft((current) => ({ ...current, description: event.target.value }))} placeholder="Ex.: Supermercado" /></label>
                    <div className="form-grid">
                      <label className="form-field"><span>Valor total</span><div className="money-input"><b>R$</b><input required inputMode="decimal" value={receiptScanDraft.amount} onChange={(event) => setReceiptScanDraft((current) => ({ ...current, amount: event.target.value }))} placeholder="0,00" /></div></label>
                      <label className="form-field"><span>Data</span><input required type="date" value={receiptScanDraft.date} onChange={(event) => setReceiptScanDraft((current) => ({ ...current, date: event.target.value }))} /></label>
                    </div>
                    <label className="form-field"><span>Categoria sugerida</span><select required value={receiptScanDraft.category} onChange={(event) => setReceiptScanDraft((current) => ({ ...current, category: event.target.value }))}>{expenseCategories.map((category) => <option key={category}>{category}</option>)}</select></label>
                    <label className="form-field"><span>Forma de lançamento</span><select value={receiptScanCardId ?? ""} onChange={(event) => setReceiptScanCardId(event.target.value ? Number(event.target.value) : null)}><option value="">Movimentação comum</option>{cards.map((card) => <option value={card.id} key={card.id}>Cartão {card.name} · final {card.last4}</option>)}</select><small className="field-hint">Ao escolher um cartão, a compra entra diretamente na fatura.</small></label>
                    <div className="form-grid">
                      <label className="form-field"><span>{receiptScanCardId ? "Parcelas no cartão" : "Parcelas da movimentação"}</span><select value={receiptScanInstallments} onChange={(event) => { const value = Number(event.target.value); setReceiptScanInstallments(value); if (value === 1) setReceiptScanInterest(0); }}>{Array.from({ length: 24 }, (_, index) => index + 1).map((number) => <option value={number} key={number}>{number === 1 ? "1x · à vista" : `${number}x`}</option>)}</select></label>
                      <label className="form-field"><span>Juros ao mês</span><div className="rate-input"><input type="number" min="0" max="100" step="0.01" disabled={receiptScanInstallments === 1} value={receiptScanInterest} onChange={(event) => setReceiptScanInterest(Number(event.target.value))} /><b>%</b></div></label>
                    </div>
                    {receiptScanInstallments > 1 && <small className="field-hint">{receiptScanInstallments} parcelas de {money.format(receiptFinancePreview.installment)} · total de {money.format(receiptFinancePreview.financedTotal)}.</small>}
                  </div>
                </div>
                <div className="receipt-review-warning"><Icon name="Info" size={15} /><span>A leitura pode cometer erros. Confira principalmente o valor total e a data antes de confirmar.</span></div>
                <div className="modal-actions"><button className="cancel-button" type="button" disabled={isSavingScannedReceipt} onClick={closeReceiptScanner}>Cancelar</button><button className="primary-button" type="submit" disabled={isSavingScannedReceipt}>{isSavingScannedReceipt ? "Salvando..." : "Confirmar movimentação"}</button></div>
              </form>
            )}
          </div>
        </div>
      )}

      {isBudgetModalOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={closeBudgetModal}>
          <div className="modal budget-modal" role="dialog" aria-modal="true" aria-labelledby="budget-modal-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div><h2 id="budget-modal-title">{editingBudget ? "Editar orçamento" : "Novo orçamento"}</h2></div>
              <button type="button" onClick={closeBudgetModal} aria-label="Fechar"><Icon name="X" size={17} /></button>
            </div>
            <form key={editingBudget?.id ?? "new-budget"} onSubmit={saveBudget}>
              <label className="form-field"><span>Categoria</span><select name="category" required defaultValue={editingBudget?.category || newBudgetCategory || expenseCategories.find((category) => !budgets.some((budget) => budget.category === category)) || expenseCategories[0]}>{expenseCategories.map((category) => <option key={category} disabled={budgets.some((budget) => budget.category === category && budget.id !== editingBudget?.id)}>{category}</option>)}</select><small className="field-hint">Cada categoria pode ter um limite mensal.</small></label>
              <label className="form-field"><span>Limite mensal</span><div className="money-input"><b>R$</b><input name="limit" required autoFocus inputMode="decimal" defaultValue={editingBudget?.limit.toFixed(2).replace(".", ",")} placeholder="0,00" /></div></label>
              <div className="budget-modal-preview"><Icon name="Info" size={14} /><span>Os gastos registrados em Movimentações serão somados automaticamente durante o mês.</span></div>
              <div className="modal-actions"><button className="cancel-button" type="button" onClick={closeBudgetModal}>Cancelar</button><button className="primary-button" type="submit">{editingBudget ? "Salvar alterações" : "Criar orçamento"}</button></div>
            </form>
          </div>
        </div>
      )}

      {isCategoryManagerOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={closeCategoryManager}>
          <div className="modal category-manager-modal" role="dialog" aria-modal="true" aria-labelledby="category-manager-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div><h2 id="category-manager-title">Minhas categorias</h2><span className="panel-subtitle">Edite as categorias existentes ou crie novas para usar em todo o sistema.</span></div>
              <button type="button" onClick={closeCategoryManager} aria-label="Fechar categorias"><Icon name="X" size={17} /></button>
            </div>
            <form className="category-manager-form" key={editingSystemCategory?.key ?? editingCustomCategory?.id ?? "new-category"} onSubmit={saveCategory}>
              <label className="form-field"><span>Nome da categoria</span><input name="name" required autoFocus maxLength={40} defaultValue={editingSystemCategory ? displayedSystemCategoryName(editingSystemCategory.type, editingSystemCategory.name) : editingCustomCategory?.name} placeholder="Ex.: Pets" /></label>
              <label className="form-field"><span>Tipo</span><select name="type" defaultValue={editingSystemCategory?.type ?? editingCustomCategory?.type ?? "expense"} disabled={Boolean(editingSystemCategory || editingCustomCategory)}><option value="expense">Despesa</option><option value="income">Receita</option></select><small className="field-hint">O tipo fica protegido para manter seus cálculos corretos.</small></label>
              <label className="form-field category-color-field"><span>Cor</span><input name="color" type="color" defaultValue={editingSystemCategory ? categoryOverrides.find((category) => category.key === editingSystemCategory.key)?.color ?? defaultSystemCategoryColor(editingSystemCategory) : editingCustomCategory?.color ?? "#6757DF"} aria-label="Cor da categoria" /></label>
              <fieldset className="category-icon-field">
                <legend>Ícone</legend>
                <div className="category-icon-picker">
                  {categoryIconOptions.map((option) => {
                    const selectedIcon = editingSystemCategory
                      ? categoryOverrides.find((category) => category.key === editingSystemCategory.key)?.icon ?? defaultSystemCategoryIcon(editingSystemCategory)
                      : editingCustomCategory?.icon ?? "Shapes";
                    return (
                      <label key={option.value} title={option.label}>
                        <input type="radio" name="icon" value={option.value} defaultChecked={selectedIcon === option.value} />
                        <span><Icon name={option.value} size={16} /></span>
                        <small>{option.label}</small>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              <div className="category-form-actions">
                {(editingSystemCategory || editingCustomCategory) && <button className="cancel-button" type="button" onClick={() => { setEditingSystemCategory(null); setEditingCustomCategory(null); }}>Cancelar edição</button>}
                <button className="primary-button" type="submit"><Icon name={editingSystemCategory || editingCustomCategory ? "Check" : "Plus"} size={14} /> {editingSystemCategory || editingCustomCategory ? "Salvar categoria" : "Criar categoria"}</button>
              </div>
            </form>
            <div className="category-manager-list">
              <div className="category-list-heading"><strong>Categorias existentes</strong><span>Nome, cor e ícone editáveis</span></div>
              <div className="category-system-grid">
                {systemCategoryDefinitions.map((category) => {
                  const override = categoryOverrides.find((item) => item.key === category.key);
                  const color = override?.color ?? defaultSystemCategoryColor(category);
                  const originalStyle = getCategoryStyle(category.name);
                  return (
                    <article className="category-manager-item" key={category.key}>
                      <span className="category-symbol" style={{ color, background: `${color}18` }}><Icon name={override?.icon ?? originalStyle.icon} size={14} /></span>
                      <span><strong>{override?.name ?? category.name}</strong><small>{category.type === "expense" ? "Despesa" : "Receita"} · categoria padrão</small></span>
                      <div><button type="button" onClick={() => editSystemCategory(category)} aria-label={`Editar categoria ${override?.name ?? category.name}`}><Icon name="Pencil" size={12} /> Editar</button></div>
                    </article>
                  );
                })}
              </div>
              <div className="category-list-heading"><strong>Categorias personalizadas</strong><span>{customCategories.length} de 50</span></div>
              {customCategories.length ? customCategories.map((category) => (
                <article className="category-manager-item" key={category.id}>
                  <span className="category-symbol" style={{ color: category.color, background: `${category.color}18` }}><Icon name={category.icon ?? "Shapes"} size={14} /></span>
                  <span><strong>{category.name}</strong><small>{category.type === "expense" ? "Despesa" : "Receita"}</small></span>
                  <div>
                    <button type="button" onClick={() => editCustomCategory(category)} aria-label={`Editar categoria ${category.name}`}><Icon name="Pencil" size={12} /> Editar</button>
                    <button className="delete" type="button" onClick={() => deleteCustomCategory(category)} aria-label={`Excluir categoria ${category.name}`}><Icon name="Trash2" size={12} /> Excluir</button>
                  </div>
                </article>
              )) : <div className="category-manager-empty"><span><Icon name="Shapes" size={18} /></span><strong>Nenhuma categoria personalizada</strong><small>Crie a primeira usando o formulário acima.</small></div>}
            </div>
          </div>
        </div>
      )}

      {budgetToDelete && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setBudgetToDelete(null)}>
          <div className="modal delete-purchase-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-budget-title" aria-describedby="delete-budget-description" onMouseDown={(event) => event.stopPropagation()}>
            <span className="delete-purchase-icon"><Icon name="Trash2" size={21} /></span>
            <h2 id="delete-budget-title">Excluir limite de {budgetToDelete.category}?</h2>
            <p id="delete-budget-description">As movimentações não serão excluídas. Apenas o limite mensal de {money.format(budgetToDelete.limit)} será removido.</p>
            <div className="modal-actions"><button className="cancel-button" type="button" onClick={() => setBudgetToDelete(null)}>Manter orçamento</button><button className="danger-button" type="button" onClick={confirmDeleteBudget}><Icon name="Trash2" size={15} /> Excluir orçamento</button></div>
          </div>
        </div>
      )}

      {isCashflowHistoryOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setIsCashflowHistoryOpen(false)}>
          <div className="modal cashflow-history-modal" role="dialog" aria-modal="true" aria-labelledby="cashflow-history-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div><h2 id="cashflow-history-title">Histórico mensal</h2><span className="panel-subtitle">Receitas, despesas e saldo dos últimos {cashflowRange} meses</span></div>
              <button type="button" onClick={() => setIsCashflowHistoryOpen(false)} aria-label="Fechar histórico"><Icon name="X" size={17} /></button>
            </div>
            <div className="cashflow-history-totals" aria-label="Totais do período">
              <div><span>Receitas no período</span><strong className="amount-positive">{money.format(cashflowData.reduce((sum, month) => sum + month.income, 0))}</strong></div>
              <div><span>Despesas no período</span><strong className="amount-negative">{money.format(cashflowData.reduce((sum, month) => sum + month.expense, 0))}</strong></div>
              <div><span>Resultado</span><strong className={cashflowData.reduce((sum, month) => sum + month.balance, 0) >= 0 ? "amount-positive" : "amount-negative"}>{money.format(cashflowData.reduce((sum, month) => sum + month.balance, 0))}</strong></div>
            </div>
            <div className="cashflow-history-table" role="table" aria-label="Histórico do fluxo de caixa por mês">
              <div className="cashflow-history-row cashflow-history-head" role="row">
                <span role="columnheader">Mês</span><span role="columnheader">Receitas</span><span role="columnheader">Despesas</span><span role="columnheader">Saldo</span>
              </div>
              {[...cashflowData].reverse().map((month) => (
                <div className="cashflow-history-row" role="row" key={month.key}>
                  <strong role="cell">{month.longLabel}</strong>
                  <span role="cell"><small>Receitas</small><b className="amount-positive">{money.format(month.income)}</b></span>
                  <span role="cell"><small>Despesas</small><b className="amount-negative">{money.format(month.expense)}</b></span>
                  <span role="cell"><small>Saldo</small><b className={month.balance >= 0 ? "amount-positive" : "amount-negative"}>{money.format(month.balance)}</b></span>
                </div>
              ))}
            </div>
            <div className="modal-actions"><button className="primary-button" type="button" onClick={() => setIsCashflowHistoryOpen(false)}>Fechar histórico</button></div>
          </div>
        </div>
      )}

      {isModalOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => closeTransactionModal()}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-header"><div><h2 id="modal-title">Adicionar movimentação</h2></div><button type="button" onClick={() => closeTransactionModal()} aria-label="Fechar"><Icon name="X" size={17} /></button></div>
            <form onSubmit={addTransaction} noValidate>
              <div className="type-switch" role="group" aria-label="Tipo de movimentação">
                <button className={transactionType === "expense" ? "active" : ""} type="button" onClick={() => setTransactionType("expense")}>Despesa</button>
                <button className={transactionType === "income" ? "active income-active" : ""} type="button" onClick={() => { setTransactionType("income"); setTransactionInstallments(1); setTransactionInterest(0); }}>Receita</button>
              </div>
              <label className="form-field"><span>Descrição</span><input name="description" required autoFocus placeholder="Ex.: Compra do mês" /></label>
              <div className="form-grid">
                <label className="form-field"><span>{transactionType === "expense" ? "Valor total" : "Valor"}</span><div className="money-input"><b>R$</b><input name="amount" required inputMode="decimal" value={transactionTotal} onChange={(event) => setTransactionTotal(event.target.value)} placeholder="0,00" /></div></label>
                <label className="form-field"><span>Data</span><input name="date" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} /></label>
              </div>
              {transactionType === "expense" && <div className="form-grid transaction-installment-row">
                <div className="form-field installment-field"><span>Parcelas</span>
                  <div className="installment-stepper" role="group" aria-label="Quantidade de parcelas">
                    <button type="button" onClick={() => chooseTransactionInstallments(transactionInstallments - 1)} disabled={transactionInstallments === 1} aria-label="Diminuir parcelas">−</button>
                    <output aria-live="polite"><strong>{transactionInstallments}x</strong><small>{transactionInstallments === 1 ? "À vista" : transactionPreview.installment > 0 ? `${money.format(transactionPreview.installment)} por mês` : "Parcelas mensais"}</small></output>
                    <button type="button" onClick={() => chooseTransactionInstallments(transactionInstallments + 1)} disabled={transactionInstallments === 24} aria-label="Aumentar parcelas">+</button>
                  </div>
                  <div className="installment-quick-picks" aria-label="Atalhos de parcelamento">{[1, 3, 6, 10, 12, 18, 24].map((number) => <button className={transactionInstallments === number ? "active" : ""} type="button" key={number} onClick={() => chooseTransactionInstallments(number)}>{number}x</button>)}</div>
                </div>
                <label className="form-field"><span>Juros ao mês</span><div className="rate-input"><input type="number" min="0" max="100" step="0.01" disabled={transactionInstallments === 1} value={transactionInterest} onChange={(event) => setTransactionInterest(Number(event.target.value))} /><b>%</b></div></label>
              </div>}
              <label className="form-field"><span>Categoria</span><select key={transactionType} name="category" required defaultValue={transactionType === "income" ? "Renda" : "Alimentação"}>{(transactionType === "income" ? incomeTransactionCategories : expenseCategories).map((category) => <option key={category}>{category}</option>)}</select></label>
              {transactionType === "expense" && transactionInstallments > 1 && <div className="financing-preview transaction-financing-preview">
                <div><span>Valor da parcela</span><strong>{money.format(transactionPreview.installment)}</strong></div>
                <div><span>Total com juros</span><strong>{money.format(transactionPreview.financedTotal)}</strong></div>
                <div><span>Juros totais</span><strong>{money.format(transactionPreview.interestTotal)}</strong></div>
                <p>As parcelas serão lançadas mensalmente no fluxo de caixa, sem entrar na fatura de cartão.</p>
              </div>}
              {transactionFormError && <p className="form-error" role="alert">{transactionFormError}</p>}
              <div className="modal-actions"><button className="cancel-button" type="button" onClick={() => closeTransactionModal()} disabled={transactionSavePhase !== "idle"}>Cancelar</button><button className={`primary-button ${transactionSavePhase === "saving" ? "is-saving" : transactionSavePhase === "saved" ? "is-saved" : ""}`} type="submit" disabled={transactionSavePhase !== "idle"} aria-live="polite"><SaveButtonContent phase={transactionSavePhase} idle="Adicionar movimentação" /></button></div>
            </form>
          </div>
        </div>
      )}

      {isPurchaseModalOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={closePurchaseModal}>
          <div className="modal purchase-modal" role="dialog" aria-modal="true" aria-labelledby="purchase-modal-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-header"><div><h2 id="purchase-modal-title">{editingPurchase ? "Alterar compra do cartão" : "Nova compra no cartão"}</h2></div><button type="button" onClick={closePurchaseModal} aria-label="Fechar"><Icon name="X" size={17} /></button></div>
            <form key={editingPurchase?.id ?? "new-purchase"} onSubmit={addCardPurchase}>
              <label className="form-field"><span>Descrição da compra</span><input name="description" required autoFocus defaultValue={editingPurchase?.description} placeholder="Ex.: Celular novo" /></label>
              <div className="form-grid thirds">
                <label className="form-field"><span>Cartão</span><select name="cardId" required defaultValue={editingPurchase?.cardId}>{cards.map((card) => <option key={card.id} value={card.id}>{card.name} · {card.last4}</option>)}</select></label>
                <label className="form-field"><span>Categoria</span><select name="category" required defaultValue={editingPurchase?.category ?? "Alimentação"}>{expenseCategories.map((category) => <option key={category}>{category}</option>)}</select></label>
                <label className="form-field"><span>Data da compra</span><input name="date" type="date" required defaultValue={editingPurchase?.date ?? new Date().toISOString().slice(0, 10)} /></label>
              </div>
              <label className="recurring-purchase-toggle">
                <input type="checkbox" checked={purchaseRecurring} onChange={(event) => setPurchaseRecurring(event.target.checked)} />
                <span><Icon name="RefreshCw" size={15} /></span>
                <div><strong>Compra recorrente</strong><small>Repete esta cobrança todo mês no cartão selecionado.</small></div>
              </label>
              <div className={`form-grid ${purchaseRecurring ? "recurring-value-grid" : "thirds"}`}>
                <label className="form-field"><span>{purchaseRecurring ? "Valor mensal" : "Valor total"}</span><div className="money-input"><b>R$</b><input required inputMode="decimal" value={purchaseTotal} onChange={(event) => setPurchaseTotal(event.target.value)} placeholder="0,00" /></div></label>
                {!purchaseRecurring && <label className="form-field"><span>Parcelas</span><select value={purchaseInstallments} onChange={(event) => setPurchaseInstallments(Number(event.target.value))}>{Array.from({ length: 24 }, (_, index) => index + 1).map((number) => <option key={number} value={number}>{number}x</option>)}</select></label>}
                {!purchaseRecurring && <label className="form-field"><span>Juros ao mês</span><div className="rate-input"><input type="number" min="0" step="0.01" value={purchaseInterest} onChange={(event) => setPurchaseInterest(Number(event.target.value))} /><b>%</b></div></label>}
              </div>
              <label className="form-field"><span>{editingPurchase && (receiptNames[editingPurchase.id] || editingPurchase.receiptEntryId) ? "Substituir comprovante" : "Comprovante"} <small>(opcional)</small></span><input name="receipt" type="file" accept="image/*,application/pdf" /></label>
              {purchaseRecurring ? (
                <div className="financing-preview recurring-preview">
                  <div><span>Valor mensal</span><strong>{money.format(Number(purchaseTotal.replace(",", ".")) || 0)}</strong></div>
                  <div><span>Frequência</span><strong>Mensal</strong></div>
                  <div><span>Duração</span><strong>Até cancelar</strong></div>
                  <p>A cobrança será incluída automaticamente na estimativa mensal desse cartão.</p>
                </div>
              ) : (
                <div className="financing-preview">
                  <div><span>Valor da parcela</span><strong>{money.format(purchasePreview.installment)}</strong></div>
                  <div><span>Total com juros</span><strong>{money.format(purchasePreview.financedTotal)}</strong></div>
                  <div><span>Juros totais</span><strong>{money.format(purchasePreview.interestTotal)}</strong></div>
                  <p>Cálculo pela Tabela Price, com parcelas fixas mensais.</p>
                </div>
              )}
              <div className="modal-actions"><button className="cancel-button" type="button" onClick={closePurchaseModal}>Cancelar</button><button className="primary-button" type="submit">{editingPurchase ? "Salvar alterações" : "Adicionar à fatura"}</button></div>
            </form>
          </div>
        </div>
      )}

      {purchaseToDelete && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => !isDeletingPurchase && setPurchaseToDelete(null)}>
          <div className="modal delete-purchase-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-purchase-title" aria-describedby="delete-purchase-description" onMouseDown={(event) => event.stopPropagation()}>
            <span className="delete-purchase-icon"><Icon name="Trash2" size={21} /></span>
            <h2 id="delete-purchase-title">Excluir “{purchaseToDelete.description}”?</h2>
            <p id="delete-purchase-description">
              {purchaseToDelete.recurring
                ? "A cobrança recorrente deixará de aparecer nas próximas faturas."
                : `A compra e suas ${purchaseToDelete.installments} parcela${purchaseToDelete.installments > 1 ? "s" : ""} serão removidas da fatura.`}
              {receiptNames[purchaseToDelete.id] || purchaseToDelete.receiptEntryId ? " O comprovante vinculado também será excluído." : ""}
            </p>
            <div className="modal-actions">
              <button className="cancel-button" type="button" disabled={isDeletingPurchase} onClick={() => setPurchaseToDelete(null)}>Manter compra</button>
              <button className="danger-button" type="button" disabled={isDeletingPurchase} onClick={confirmDeleteCardPurchase}><Icon name="Trash2" size={15} /> {isDeletingPurchase ? "Excluindo..." : "Excluir compra"}</button>
            </div>
          </div>
        </div>
      )}

      {isCardModalOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={closeCardModal}>
          <div className="modal card-modal" role="dialog" aria-modal="true" aria-labelledby="card-modal-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-header"><div><h2 id="card-modal-title">{editingCard ? "Alterar cartão" : "Cadastrar cartão"}</h2></div><button type="button" onClick={closeCardModal} aria-label="Fechar"><Icon name="X" size={17} /></button></div>
            <form key={editingCard?.id ?? "new-card"} onSubmit={addCard}>
              <div className="form-grid">
                <label className="form-field"><span>Banco ou instituição</span><input name="name" required autoFocus defaultValue={editingCard?.name} placeholder="Ex.: Nubank" /></label>
                <label className="form-field"><span>Nome da pessoa no cartão <small>(opcional)</small></span><input name="holderName" defaultValue={editingCard?.holderName} placeholder="Ex.: Guilherme Morais" /></label>
              </div>
              <div className="form-grid">
                <label className="form-field"><span>Últimos 4 números</span><input name="last4" required inputMode="numeric" minLength={4} maxLength={4} defaultValue={editingCard?.last4} placeholder="0000" /></label>
                <label className="form-field"><span>Limite total</span><div className="money-input"><b>R$</b><input name="limit" required inputMode="decimal" defaultValue={editingCard?.limit.toFixed(2)} placeholder="0,00" /></div></label>
              </div>
              <div className="form-grid">
                <label className="form-field"><span>Fecha dia</span><input name="closingDay" type="number" min="1" max="31" required defaultValue={editingCard?.closingDay ?? 24} /></label>
                <label className="form-field"><span>Vence dia</span><input name="dueDay" type="number" min="1" max="31" required defaultValue={editingCard?.dueDay ?? 2} /></label>
              </div>
              <div className={`card-appearance-preview ${cardAppearanceClass(cardFormAppearance)}`} style={cardAppearanceStyle(cardFormAppearance)} aria-label="Prévia da aparência do cartão">
                <span>Prévia do cartão</span><strong>{editingCard?.name || "Seu banco"}</strong><small>•••• •••• •••• {editingCard?.last4 || "0000"}</small>
              </div>
              <fieldset className="card-theme-picker">
                <legend>Tema predefinido</legend>
                <div>{cardThemeOptions.map((option) => {
                  const appearance = { ...cardFormAppearance, theme: option.value };
                  return <label key={option.value}>
                    <input type="radio" name="theme" value={option.value} checked={cardTheme === option.value} onChange={() => setCardTheme(option.value)} />
                    <span className={`card-theme-swatch ${cardAppearanceClass(appearance)}`} style={cardAppearanceStyle(appearance)}><Icon name="CreditCard" size={14} /></span>
                    <strong>{option.label}</strong>
                  </label>;
                })}</div>
              </fieldset>
              <fieldset className="card-cover-picker">
                <legend>Cores e bancos predefinidos</legend>
                <div>{cardCoverOptions.map((option) => (
                  <label key={option.value}>
                    <input type="radio" name="color" value={option.value} checked={!cardUsesCustomColor && cardColorPreset === option.value} onChange={() => { setCardColorPreset(option.value); setCardUsesCustomColor(false); }} />
                    <span className={`card-cover-swatch ${option.value}`}><Icon name="CreditCard" size={14} /></span>
                    <strong>{option.label}</strong>
                  </label>
                ))}</div>
              </fieldset>
              <div className={`custom-card-color-control ${cardUsesCustomColor ? "active" : ""}`}>
                <label><input type="checkbox" checked={cardUsesCustomColor} onChange={(event) => setCardUsesCustomColor(event.target.checked)} /><span><strong>Usar uma cor personalizada</strong><small>Escolha livremente qualquer cor para combinar com o seu cartão.</small></span></label>
                <label className="custom-color-input"><input type="color" value={cardCustomColor} disabled={!cardUsesCustomColor} onChange={(event) => { setCardCustomColor(event.target.value.toUpperCase()); setCardUsesCustomColor(true); }} aria-label="Escolher cor personalizada do cartão" /><code>{cardCustomColor}</code></label>
              </div>
              <div className="modal-actions"><button className="cancel-button" type="button" onClick={closeCardModal}>Cancelar</button><button className="primary-button" type="submit">{editingCard ? "Salvar alterações" : "Cadastrar cartão"}</button></div>
            </form>
          </div>
        </div>
      )}

      {isFrequentIncomeModalOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={closeFrequentIncomeModal}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="frequent-income-modal-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-header"><div><h2 id="frequent-income-modal-title">{editingFrequentIncome ? "Editar receita frequente" : "Nova receita frequente"}</h2></div><button type="button" onClick={closeFrequentIncomeModal} aria-label="Fechar"><Icon name="X" size={17} /></button></div>
            <form key={editingFrequentIncome?.id ?? "new-frequent-income"} onSubmit={saveFrequentIncome} noValidate>
              <div className="type-switch recurring-value-switch" role="group" aria-label="Tipo de valor da receita">
                <button className={frequentIncomeValueType === "fixed" ? "active income-active" : ""} type="button" onClick={() => setFrequentIncomeValueType("fixed")}><Icon name="LockKeyhole" size={13} /> Valor fixo</button>
                <button className={frequentIncomeValueType === "variable" ? "active variable-active" : ""} type="button" onClick={() => setFrequentIncomeValueType("variable")}><Icon name="RefreshCw" size={13} /> Valor variável</button>
              </div>
              <label className="form-field"><span>Descrição</span><input name="description" required autoFocus defaultValue={editingFrequentIncome?.description} placeholder="Ex.: Salário" /></label>
              <div className="form-grid">
                <label className="form-field"><span>{frequentIncomeValueType === "variable" ? "Valor deste mês ou estimativa" : "Valor mensal"}</span><div className="money-input"><b>R$</b><input name="amount" required={frequentIncomeValueType === "fixed"} inputMode="decimal" defaultValue={editingFrequentIncome && editingFrequentIncome.amount > 0 ? editingFrequentIncome.amount.toFixed(2).replace(".", ",") : ""} placeholder={frequentIncomeValueType === "variable" ? "Pode informar depois" : "0,00"} /></div>{frequentIncomeValueType === "variable" && <small className="field-hint">Atualize este valor quando souber quanto receberá. Ele será usado no saldo do mês.</small>}</label>
                <label className="form-field"><span>Dia do recebimento</span><input name="receiveDay" type="number" min="1" max="31" required defaultValue={editingFrequentIncome?.receiveDay ?? 5} /></label>
              </div>
              <label className="form-field"><span>Tipo de receita</span><select name="category" required defaultValue={editingFrequentIncome?.category ?? "Salário"}>{frequentIncomeCategories.map((category) => <option key={category}>{category}</option>)}</select></label>
              {frequentIncomeFormError && <p className="form-error" role="alert">{frequentIncomeFormError}</p>}
              <div className="modal-actions"><button className="cancel-button" type="button" onClick={closeFrequentIncomeModal}>Cancelar</button><button className="primary-button" type="submit">{editingFrequentIncome ? "Salvar alterações" : "Cadastrar receita"}</button></div>
            </form>
          </div>
        </div>
      )}

      {frequentIncomeToDelete && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setFrequentIncomeToDelete(null)}>
          <div className="modal delete-purchase-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-income-title" aria-describedby="delete-income-description" onMouseDown={(event) => event.stopPropagation()}>
            <span className="delete-purchase-icon"><Icon name="Trash2" size={21} /></span>
            <h2 id="delete-income-title">Excluir “{frequentIncomeToDelete.description}”?</h2>
            <p id="delete-income-description">A entrada de {money.format(frequentIncomeToDelete.amount)} deixará de compor as previsões mensais.</p>
            <div className="modal-actions"><button className="cancel-button" type="button" onClick={() => setFrequentIncomeToDelete(null)}>Manter receita</button><button className="danger-button" type="button" onClick={confirmDeleteFrequentIncome}><Icon name="Trash2" size={15} /> Excluir receita</button></div>
          </div>
        </div>
      )}

      {variableIncomeToUpdate && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setVariableIncomeToUpdate(null)}>
          <div className="modal quick-value-modal" role="dialog" aria-modal="true" aria-labelledby="quick-income-value-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-header"><div><p className="section-kicker">RECEITA VARIÁVEL</p><h2 id="quick-income-value-title">Atualizar valor</h2><span className="quick-value-account">{variableIncomeToUpdate.description}</span></div><button type="button" onClick={() => setVariableIncomeToUpdate(null)} aria-label="Fechar"><Icon name="X" size={17} /></button></div>
            <form key={variableIncomeToUpdate.id} onSubmit={updateVariableIncomeAmount} noValidate>
              <label className="form-field"><span>Novo valor</span><div className="money-input"><b>R$</b><input name="amount" required autoFocus inputMode="decimal" defaultValue={variableIncomeToUpdate.amount > 0 ? variableIncomeToUpdate.amount.toFixed(2).replace(".", ",") : ""} placeholder="0,00" /></div></label>
              {quickValueFormError && <p className="form-error" role="alert">{quickValueFormError}</p>}
              <div className="modal-actions"><button className="cancel-button" type="button" onClick={() => { setQuickValueFormError(""); setVariableIncomeToUpdate(null); }}>Cancelar</button><button className="primary-button" type="submit">Salvar valor</button></div>
            </form>
          </div>
        </div>
      )}

      {isRecurringModalOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => closeRecurringModal()}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="recurring-modal-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-header"><div><h2 id="recurring-modal-title">{editingRecurringBill ? "Editar conta recorrente" : "Nova conta recorrente"}</h2></div><button type="button" onClick={() => closeRecurringModal()} aria-label="Fechar"><Icon name="X" size={17} /></button></div>
            <form key={editingRecurringBill?.id ?? "new-recurring"} onSubmit={addRecurringBill} noValidate>
              <div className="type-switch recurring-value-switch" role="group" aria-label="Tipo de valor da conta">
                <button className={recurringValueType === "fixed" ? "active" : ""} type="button" onClick={() => setRecurringValueType("fixed")}><Icon name="LockKeyhole" size={13} /> Valor fixo</button>
                <button className={recurringValueType === "variable" ? "active variable-active" : ""} type="button" onClick={() => setRecurringValueType("variable")}><Icon name="RefreshCw" size={13} /> Valor variável</button>
              </div>
              <label className="form-field"><span>Descrição</span><input name="description" required autoFocus defaultValue={editingRecurringBill?.description} placeholder="Ex.: Academia" /></label>
              <div className="form-grid">
                <label className="form-field"><span>{recurringValueType === "variable" ? "Valor deste mês ou estimativa" : "Valor mensal"}</span><div className="money-input"><b>R$</b><input name="amount" required={recurringValueType === "fixed"} inputMode="decimal" defaultValue={editingRecurringBill && editingRecurringBill.amount > 0 ? editingRecurringBill.amount.toFixed(2).replace(".", ",") : ""} placeholder={recurringValueType === "variable" ? "Pode informar depois" : "0,00"} /></div>{recurringValueType === "variable" && <small className="field-hint">Atualize este valor quando a conta chegar. Ele será usado no saldo do mês.</small>}</label>
                <label className="form-field"><span>Dia do vencimento</span><input name="dueDay" type="number" min="1" max="31" required defaultValue={editingRecurringBill?.dueDay ?? 10} /></label>
              </div>
              <label className="form-field"><span>Categoria</span><select name="category" required defaultValue={editingRecurringBill?.category ?? "Moradia"}>{expenseCategories.map((category) => <option key={category}>{category}</option>)}</select></label>
              {recurringFormError && <p className="form-error" role="alert">{recurringFormError}</p>}
              <div className="modal-actions"><button className="cancel-button" type="button" onClick={() => closeRecurringModal()} disabled={recurringSavePhase !== "idle"}>Cancelar</button><button className={`primary-button ${recurringSavePhase === "saving" ? "is-saving" : recurringSavePhase === "saved" ? "is-saved" : ""}`} type="submit" disabled={recurringSavePhase !== "idle"} aria-live="polite"><SaveButtonContent phase={recurringSavePhase} idle={editingRecurringBill ? "Salvar alterações" : "Cadastrar recorrência"} /></button></div>
            </form>
          </div>
        </div>
      )}

      {recurringBillToDelete && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => !isDeletingRecurringBill && setRecurringBillToDelete(null)}>
          <div className="modal delete-purchase-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-recurring-title" aria-describedby="delete-recurring-description" onMouseDown={(event) => event.stopPropagation()}>
            <span className="delete-purchase-icon"><Icon name="Trash2" size={21} /></span>
            <h2 id="delete-recurring-title">Excluir “{recurringBillToDelete.description}”?</h2>
            <p id="delete-recurring-description">A cobrança de {money.format(recurringBillToDelete.amount)} deixará de entrar nas previsões dos próximos meses.</p>
            <div className="modal-actions">
              <button className="cancel-button" type="button" disabled={isDeletingRecurringBill} onClick={() => setRecurringBillToDelete(null)}>Manter conta</button>
              <button className="danger-button" type="button" disabled={isDeletingRecurringBill} onClick={confirmDeleteRecurringBill}><Icon name="Trash2" size={15} /> {isDeletingRecurringBill ? "Excluindo..." : "Excluir recorrência"}</button>
            </div>
          </div>
        </div>
      )}

      {variableBillToUpdate && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setVariableBillToUpdate(null)}>
          <div className="modal quick-value-modal" role="dialog" aria-modal="true" aria-labelledby="quick-value-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-header"><div><p className="section-kicker">CONTA VARIÁVEL</p><h2 id="quick-value-title">Atualizar valor</h2><span className="quick-value-account">{variableBillToUpdate.description}</span></div><button type="button" onClick={() => setVariableBillToUpdate(null)} aria-label="Fechar"><Icon name="X" size={17} /></button></div>
            <form key={variableBillToUpdate.id} onSubmit={updateVariableBillAmount} noValidate>
              <label className="form-field"><span>Novo valor</span><div className="money-input"><b>R$</b><input name="amount" required autoFocus inputMode="decimal" defaultValue={variableBillToUpdate.amount > 0 ? variableBillToUpdate.amount.toFixed(2).replace(".", ",") : ""} placeholder="0,00" /></div></label>
              {quickValueFormError && <p className="form-error" role="alert">{quickValueFormError}</p>}
              <div className="modal-actions"><button className="cancel-button" type="button" onClick={() => { setQuickValueFormError(""); setVariableBillToUpdate(null); }}>Cancelar</button><button className="primary-button" type="submit">Salvar valor</button></div>
            </form>
          </div>
        </div>
      )}

      {isOngoingModalOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={closeOngoingModal}>
          <div className="modal ongoing-modal" role="dialog" aria-modal="true" aria-labelledby="ongoing-modal-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div><h2 id="ongoing-modal-title">{editingOngoingCommitment ? "Editar compromisso" : "Adicionar compromisso"}</h2></div>
              <button type="button" onClick={closeOngoingModal} aria-label="Fechar"><Icon name="X" size={17} /></button>
            </div>
            <form key={editingOngoingCommitment?.id ?? "new-ongoing"} onSubmit={saveOngoingCommitment}>
              <div className="type-switch ongoing-type-switch" role="group" aria-label="Tipo de compromisso">
                <button className={ongoingKind === "installment" ? "active" : ""} type="button" onClick={() => setOngoingKind("installment")}><Icon name="CreditCard" size={13} /> Compra parcelada</button>
                <button className={ongoingKind === "loan" ? "active" : ""} type="button" onClick={() => { setOngoingKind("loan"); setOngoingUsesCard(false); }}><Icon name="CircleDollarSign" size={13} /> Empréstimo</button>
              </div>
              <label className="form-field"><span>Descrição</span><input name="description" required autoFocus defaultValue={editingOngoingCommitment?.description} placeholder={ongoingKind === "loan" ? "Ex.: Empréstimo pessoal" : "Ex.: Geladeira"} /></label>
              <label className="form-field"><span>{ongoingKind === "loan" ? "Banco ou instituição" : "Loja, cartão ou instituição"}</span><input name="institution" required defaultValue={editingOngoingCommitment?.institution} placeholder={ongoingKind === "loan" ? "Ex.: Banco do Brasil" : "Ex.: Cartão Nubank"} /></label>
              {ongoingKind === "installment" && (
                <>
                  <label className={`ongoing-card-toggle ${ongoingUsesCard ? "active" : ""}`}>
                    <input type="checkbox" checked={ongoingUsesCard} disabled={!cards.length} onChange={(event) => { setOngoingUsesCard(event.target.checked); if (event.target.checked && !ongoingCardId) setOngoingCardId(cards[0]?.id ?? null); }} />
                    <span><Icon name="CreditCard" size={15} /></span>
                    <div><strong>Compra feita no cartão de crédito</strong><small>{cards.length ? "Inclua a parcela atual na fatura do cartão selecionado." : "Cadastre um cartão antes de ativar esta opção."}</small></div>
                  </label>
                  {ongoingUsesCard && (
                    <label className="form-field ongoing-card-select"><span>Cartão da compra</span><select required value={ongoingCardId ?? ""} onChange={(event) => setOngoingCardId(Number(event.target.value))}><option value="" disabled>Selecione um cartão</option>{cards.map((card) => <option key={card.id} value={card.id}>{card.name} · final {card.last4}{card.holderName ? ` · ${card.holderName}` : ""}</option>)}</select><small>A parcela deixa a fatura automaticamente quando o compromisso for quitado.</small></label>
                  )}
                </>
              )}
              <div className="form-grid">
                <label className="form-field"><span>Valor original</span><div className="money-input"><b>R$</b><input name="originalAmount" required inputMode="decimal" defaultValue={editingOngoingCommitment?.originalAmount.toFixed(2).replace(".", ",")} placeholder="0,00" /></div></label>
                <label className="form-field"><span>Valor da parcela</span><div className="money-input"><b>R$</b><input name="installmentAmount" required inputMode="decimal" defaultValue={editingOngoingCommitment?.installmentAmount.toFixed(2).replace(".", ",")} placeholder="0,00" /></div></label>
              </div>
              <div className="form-grid thirds">
                <label className="form-field"><span>Total de parcelas</span><input name="totalInstallments" type="number" min="1" max="600" required defaultValue={editingOngoingCommitment?.totalInstallments ?? 12} /></label>
                <label className="form-field"><span>Parcelas já pagas</span><input name="paidInstallments" type="number" min="0" max="600" required defaultValue={editingOngoingCommitment?.paidInstallments ?? 0} /></label>
                <label className="form-field"><span>Juros ao mês</span><div className="rate-input"><input name="monthlyInterest" type="number" min="0" max="100" step="0.01" defaultValue={editingOngoingCommitment?.monthlyInterest ?? 0} /><b>%</b></div></label>
              </div>
              <div className="form-grid">
                <label className="form-field"><span>Dia do vencimento</span><input name="dueDay" type="number" min="1" max="31" required defaultValue={editingOngoingCommitment?.dueDay ?? 10} /></label>
                <label className="form-field"><span>Início do contrato</span><input name="startDate" type="date" required defaultValue={editingOngoingCommitment?.startDate ?? new Date().toISOString().slice(0, 10)} /></label>
              </div>
              <div className="ongoing-form-note"><Icon name="Info" size={14} /><span>O Meus Pilla começa a acompanhar a partir da quantidade já paga. As parcelas anteriores não serão lançadas novamente.</span></div>
              <div className="modal-actions"><button className="cancel-button" type="button" onClick={closeOngoingModal}>Cancelar</button><button className="primary-button" type="submit">{editingOngoingCommitment ? "Salvar alterações" : "Adicionar em andamento"}</button></div>
            </form>
          </div>
        </div>
      )}

      {ongoingCommitmentToDelete && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setOngoingCommitmentToDelete(null)}>
          <div className="modal delete-purchase-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-ongoing-title" aria-describedby="delete-ongoing-description" onMouseDown={(event) => event.stopPropagation()}>
            <span className="delete-purchase-icon"><Icon name="Trash2" size={21} /></span>
            <h2 id="delete-ongoing-title">Excluir “{ongoingCommitmentToDelete.description}”?</h2>
            <p id="delete-ongoing-description">O histórico de {ongoingCommitmentToDelete.paidInstallments} parcela{ongoingCommitmentToDelete.paidInstallments === 1 ? " paga" : "s pagas"} será removido do acompanhamento.</p>
            <div className="modal-actions">
              <button className="cancel-button" type="button" onClick={() => setOngoingCommitmentToDelete(null)}>Manter compromisso</button>
              <button className="danger-button" type="button" onClick={confirmDeleteOngoingCommitment}><Icon name="Trash2" size={15} /> Excluir compromisso</button>
            </div>
          </div>
        </div>
      )}

      {isGoalSettingsOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setIsGoalSettingsOpen(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="goal-modal-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-header"><div><h2 id="goal-modal-title">Defina sua meta</h2></div><button type="button" onClick={() => setIsGoalSettingsOpen(false)} aria-label="Fechar"><Icon name="X" size={17} /></button></div>
            <form onSubmit={updateGoalSettings}>
              <label className="form-field"><span>Nome da meta</span><input name="name" required autoFocus defaultValue={goalBox.name} placeholder="Ex.: Minha casa" /></label>
              <div className="form-grid">
                <label className="form-field"><span>Valor da meta</span><div className="money-input"><b>R$</b><input name="target" required inputMode="decimal" defaultValue={goalBox.target.toFixed(2)} /></div></label>
                <label className="form-field"><span>Valor já guardado</span><div className="money-input"><b>R$</b><input name="current" required inputMode="decimal" defaultValue={goalBox.amount.toFixed(2)} /></div></label>
              </div>
              <div className="modal-actions"><button className="cancel-button" type="button" onClick={() => setIsGoalSettingsOpen(false)}>Cancelar</button><button className="primary-button" type="submit">Salvar caixinha</button></div>
            </form>
          </div>
        </div>
      )}

      {isReportModalOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setIsReportModalOpen(false)}>
          <section className="modal report-modal" role="dialog" aria-modal="true" aria-labelledby="report-modal-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-header"><div><h2 id="report-modal-title">Seu mês em um documento</h2></div><button type="button" onClick={() => setIsReportModalOpen(false)} aria-label="Fechar"><Icon name="X" size={17} /></button></div>
            <div className="report-brand-preview">
              <span><img src="/meus-pilla-logo.png" alt="" /></span>
              <div><strong>Meus Pilla</strong><small>Relatório financeiro pessoal · {currentMonthLabel}</small></div>
              <b>CONFIDENCIAL</b>
            </div>
            <div className="report-summary-preview">
              <span><small>Receitas</small><strong className="amount-positive">{money.format(totals.income)}</strong></span>
              <span><small>Despesas</small><strong className="amount-negative">{money.format(totals.expense)}</strong></span>
              <span><small>Saldo</small><strong>{money.format(totals.balance)}</strong></span>
            </div>
            <div className="report-content-note"><Icon name="Info" size={15} /><span><strong>O que será incluído</strong><small>Resumo do mês e lançamentos de movimentações, receitas frequentes, contas recorrentes, cartões e compromissos em andamento.</small></span></div>
            <div className="report-format-grid">
              <button type="button" onClick={exportCsv}><span><Icon name="Download" size={22} /></span><div><strong>Exportar CSV</strong><small>Ideal para Excel, planilhas e análises.</small></div></button>
              <button type="button" onClick={exportPdf}><span><Icon name="ReceiptText" size={22} /></span><div><strong>Gerar PDF</strong><small>Documento visual pronto para salvar ou imprimir.</small></div></button>
            </div>
            <p className="report-privacy-note"><Icon name="ShieldCheck" size={13} /> O relatório é criado somente no seu aparelho e não é compartilhado automaticamente.</p>
          </section>
        </div>
      )}

      {isTutorialOpen && (
        <div className="modal-backdrop tutorial-backdrop" role="presentation">
          <section className={`modal tutorial-modal ${selectedTutorialTopicId ? "tutorial-detail" : "tutorial-library"}`} role="dialog" aria-modal="true" aria-labelledby="tutorial-title">
            <button className="tutorial-close" type="button" onClick={() => {
              if (doNotShowTutorialAgain) setTutorialCompleted(true);
              setIsTutorialOpen(false);
            }} aria-label="Fechar tutorial"><Icon name="X" size={18} /></button>
            {selectedTutorialTopicId ? (() => {
              const topic = tutorialTopics.find((item) => item.id === selectedTutorialTopicId) ?? tutorialTopics[0];
              return (
                <>
                  <button className="tutorial-back" type="button" onClick={() => setSelectedTutorialTopicId(null)}><span aria-hidden="true">←</span> Todos os tutoriais</button>
                  <div className="tutorial-detail-heading">
                    <span><Icon name={topic.icon} size={25} /></span>
                    <div><h2 id="tutorial-title">{topic.title}</h2><p>{topic.summary}</p></div>
                  </div>
                  <ol className="tutorial-step-list">
                    {topic.steps.map((step, index) => <li key={step.title}><span>{index + 1}</span><div><strong>{step.title}</strong><p>{step.description}</p></div></li>)}
                  </ol>
                  {topic.tip && <div className="tutorial-tip"><Icon name="Info" size={15} /><span><strong>Dica</strong>{topic.tip}</span></div>}
                  <div className="tutorial-actions"><button className="cancel-button" type="button" onClick={() => setSelectedTutorialTopicId(null)}>Ver outros guias</button><button className="primary-button" type="button" onClick={() => setIsTutorialOpen(false)}>Entendi</button></div>
                </>
              );
            })() : (
              <>
                <div className="tutorial-library-heading">
                  <span><img src="/meus-pilla-logo.png" alt="" /></span>
                  <div><h2 id="tutorial-title">Como podemos ajudar?</h2><p>Escolha uma funcionalidade para ver o passo a passo completo.</p></div>
                </div>
                <div className="tutorial-topic-grid">
                  {tutorialTopics.map((topic) => <button type="button" key={topic.id} onClick={() => setSelectedTutorialTopicId(topic.id)}><span><Icon name={topic.icon} size={20} /></span><div><strong>{topic.title}</strong><small>{topic.summary}</small></div><b aria-hidden="true">›</b></button>)}
                </div>
                {!tutorialCompleted && <label className="tutorial-dismiss"><input type="checkbox" checked={doNotShowTutorialAgain} onChange={(event) => setDoNotShowTutorialAgain(event.target.checked)} /><span><strong>Não exibir automaticamente novamente</strong><small>Os guias continuarão disponíveis pelo botão de ajuda.</small></span></label>}
                <div className="tutorial-actions tutorial-library-actions"><button className="primary-button" type="button" onClick={() => { if (doNotShowTutorialAgain) setTutorialCompleted(true); setIsTutorialOpen(false); }}>Começar a usar</button></div>
              </>
            )}
          </section>
        </div>
      )}

      {toast && <div className="toast" role="status">{movementCheck && movementCheck.message === toast ? <span className="toast-check" key={movementCheck.key}><SuccessCheck /></span> : <span><Icon name="Check" size={13} /></span>}{toast}</div>}
    </div>
  );
}

export default function Home() {
  return <FinanceDashboard />;
}
