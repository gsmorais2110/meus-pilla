import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const whatsappLinks = sqliteTable("whatsapp_links", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userEmail: text("user_email").notNull(),
  phone: text("phone"),
  linkCode: text("link_code"),
  expiresAt: text("expires_at"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  uniqueIndex("whatsapp_links_user_email_unique").on(table.userEmail),
  uniqueIndex("whatsapp_links_phone_unique").on(table.phone),
  index("whatsapp_links_code_idx").on(table.linkCode),
]);

export const whatsappEntries = sqliteTable("whatsapp_entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userEmail: text("user_email").notNull(),
  phone: text("phone").notNull(),
  messageId: text("message_id").notNull(),
  kind: text("kind", { enum: ["transaction", "card_purchase", "recurring", "unrecognized"] }).notNull(),
  description: text("description").notNull().default("Lançamento via WhatsApp"),
  amountCents: integer("amount_cents").notNull().default(0),
  transactionType: text("transaction_type", { enum: ["income", "expense"] }),
  category: text("category").notNull().default("Outros"),
  installments: integer("installments").notNull().default(1),
  monthlyInterest: real("monthly_interest").notNull().default(0),
  dueDay: integer("due_day"),
  rawMessage: text("raw_message").notNull(),
  importedAt: text("imported_at"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  uniqueIndex("whatsapp_entries_message_id_unique").on(table.messageId),
  index("whatsapp_entries_user_pending_idx").on(table.userEmail, table.importedAt),
]);

export const telegramLinks = sqliteTable("telegram_links", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userEmail: text("user_email").notNull(),
  chatId: text("chat_id"),
  telegramUsername: text("telegram_username"),
  linkCode: text("link_code"),
  expiresAt: text("expires_at"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  uniqueIndex("telegram_links_user_email_unique").on(table.userEmail),
  uniqueIndex("telegram_links_chat_id_unique").on(table.chatId),
  index("telegram_links_code_idx").on(table.linkCode),
]);

export const telegramEntries = sqliteTable("telegram_entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userEmail: text("user_email").notNull(),
  chatId: text("chat_id").notNull(),
  messageId: text("message_id").notNull(),
  kind: text("kind", { enum: ["transaction", "card_purchase", "recurring", "unrecognized"] }).notNull(),
  description: text("description").notNull().default("Lançamento via Telegram"),
  amountCents: integer("amount_cents").notNull().default(0),
  transactionType: text("transaction_type", { enum: ["income", "expense"] }),
  category: text("category").notNull().default("Outros"),
  installments: integer("installments").notNull().default(1),
  monthlyInterest: real("monthly_interest").notNull().default(0),
  dueDay: integer("due_day"),
  cardClientId: text("card_client_id"),
  cardName: text("card_name"),
  receiptKey: text("receipt_key"),
  receiptName: text("receipt_name"),
  receiptContentType: text("receipt_content_type"),
  sourceUserEmail: text("source_user_email"),
  sourceName: text("source_name"),
  rawMessage: text("raw_message").notNull(),
  importedAt: text("imported_at"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  uniqueIndex("telegram_entries_message_unique").on(table.chatId, table.messageId),
  index("telegram_entries_user_pending_idx").on(table.userEmail, table.importedAt),
]);

export const telegramPurchaseFlows = sqliteTable("telegram_purchase_flows", {
  chatId: text("chat_id").primaryKey(),
  userEmail: text("user_email").notNull(),
  state: text("state", { enum: ["awaiting_payment_method", "awaiting_card", "awaiting_value", "awaiting_installments", "awaiting_interest", "awaiting_description", "awaiting_content", "awaiting_receipt", "processing_receipt", "awaiting_confirmation", "processing_confirmation"] }).notNull(),
  isCard: integer("is_card", { mode: "boolean" }),
  cardClientId: text("card_client_id"),
  cardName: text("card_name"),
  amountCents: integer("amount_cents"),
  description: text("description"),
  installments: integer("installments"),
  monthlyInterest: real("monthly_interest"),
  receiptKey: text("receipt_key"),
  receiptName: text("receipt_name"),
  receiptContentType: text("receipt_content_type"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  index("telegram_purchase_flows_user_idx").on(table.userEmail),
]);

export const userCards = sqliteTable("user_cards", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userEmail: text("user_email").notNull(),
  clientId: text("client_id").notNull(),
  name: text("name").notNull(),
  holderName: text("holder_name").notNull().default(""),
  last4: text("last4").notNull(),
  color: text("color").notNull().default("violet"),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  uniqueIndex("user_cards_user_client_unique").on(table.userEmail, table.clientId),
  index("user_cards_user_idx").on(table.userEmail),
]);

export const financeStates = sqliteTable("finance_states", {
  userEmail: text("user_email").primaryKey(),
  payload: text("payload").notNull(),
  schemaVersion: integer("schema_version").notNull().default(1),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const userReceipts = sqliteTable("user_receipts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userEmail: text("user_email").notNull(),
  clientId: text("client_id").notNull(),
  objectKey: text("object_key").notNull(),
  name: text("name").notNull(),
  contentType: text("content_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  uniqueIndex("user_receipts_user_client_unique").on(table.userEmail, table.clientId),
  index("user_receipts_user_idx").on(table.userEmail),
]);

export const financeGroups = sqliteTable("finance_groups", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  ownerEmail: text("owner_email").notNull(),
  inviteHash: text("invite_hash"),
  inviteExpiresAt: text("invite_expires_at"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  uniqueIndex("finance_groups_owner_unique").on(table.ownerEmail),
  uniqueIndex("finance_groups_invite_hash_unique").on(table.inviteHash),
]);

export const financeGroupMembers = sqliteTable("finance_group_members", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  groupId: text("group_id").notNull(),
  userEmail: text("user_email").notNull(),
  displayName: text("display_name").notNull(),
  role: text("role", { enum: ["owner", "member", "viewer"] }).notNull().default("member"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  uniqueIndex("finance_group_members_user_unique").on(table.userEmail),
  uniqueIndex("finance_group_members_group_user_unique").on(table.groupId, table.userEmail),
  index("finance_group_members_group_idx").on(table.groupId),
]);

export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const authAccounts = sqliteTable("auth_accounts", {
  email: text("email").primaryKey(),
  displayName: text("display_name").notNull(),
  passwordHash: text("password_hash").notNull(),
  passwordSalt: text("password_salt").notNull(),
  passwordIterations: integer("password_iterations").notNull().default(600000),
  emailVerifiedAt: text("email_verified_at").notNull(),
  verificationMethod: text("verification_method", { enum: ["chatgpt", "recovery_code"] }).notNull().default("chatgpt"),
  recoveryCodeHash: text("recovery_code_hash"),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: text("locked_until"),
  passwordChangedAt: text("password_changed_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  index("auth_accounts_verified_idx").on(table.emailVerifiedAt),
]);

export const authSessions = sqliteTable("auth_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userEmail: text("user_email").notNull(),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  lastUsedAt: text("last_used_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  index("auth_sessions_user_idx").on(table.userEmail),
  index("auth_sessions_expiry_idx").on(table.expiresAt),
]);

export const authRateLimits = sqliteTable("auth_rate_limits", {
  keyHash: text("key_hash").primaryKey(),
  windowStartedAt: integer("window_started_at").notNull(),
  attempts: integer("attempts").notNull().default(1),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  index("auth_rate_limits_updated_idx").on(table.updatedAt),
]);
