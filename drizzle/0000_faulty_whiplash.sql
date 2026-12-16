CREATE TABLE `whatsapp_entries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_email` text NOT NULL,
	`phone` text NOT NULL,
	`message_id` text NOT NULL,
	`kind` text NOT NULL,
	`description` text DEFAULT 'Lançamento via WhatsApp' NOT NULL,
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
CREATE UNIQUE INDEX `whatsapp_entries_message_id_unique` ON `whatsapp_entries` (`message_id`);--> statement-breakpoint
CREATE INDEX `whatsapp_entries_user_pending_idx` ON `whatsapp_entries` (`user_email`,`imported_at`);--> statement-breakpoint
CREATE TABLE `whatsapp_links` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_email` text NOT NULL,
	`phone` text,
	`link_code` text,
	`expires_at` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `whatsapp_links_user_email_unique` ON `whatsapp_links` (`user_email`);--> statement-breakpoint
CREATE UNIQUE INDEX `whatsapp_links_phone_unique` ON `whatsapp_links` (`phone`);--> statement-breakpoint
CREATE INDEX `whatsapp_links_code_idx` ON `whatsapp_links` (`link_code`);