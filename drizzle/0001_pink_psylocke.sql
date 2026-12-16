CREATE TABLE `telegram_entries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_email` text NOT NULL,
	`chat_id` text NOT NULL,
	`message_id` text NOT NULL,
	`kind` text NOT NULL,
	`description` text DEFAULT 'Lançamento via Telegram' NOT NULL,
	`amount_cents` integer DEFAULT 0 NOT NULL,
	`transaction_type` text,
	`category` text DEFAULT 'Outros' NOT NULL,
	`installments` integer DEFAULT 1 NOT NULL,
	`monthly_interest` real DEFAULT 0 NOT NULL,
	`due_day` integer,
	`raw_message` text NOT NULL,
	`imported_at` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `telegram_entries_message_unique` ON `telegram_entries` (`chat_id`,`message_id`);--> statement-breakpoint
CREATE INDEX `telegram_entries_user_pending_idx` ON `telegram_entries` (`user_email`,`imported_at`);--> statement-breakpoint
CREATE TABLE `telegram_links` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_email` text NOT NULL,
	`chat_id` text,
	`telegram_username` text,
	`link_code` text,
	`expires_at` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `telegram_links_user_email_unique` ON `telegram_links` (`user_email`);--> statement-breakpoint
CREATE UNIQUE INDEX `telegram_links_chat_id_unique` ON `telegram_links` (`chat_id`);--> statement-breakpoint
CREATE INDEX `telegram_links_code_idx` ON `telegram_links` (`link_code`);