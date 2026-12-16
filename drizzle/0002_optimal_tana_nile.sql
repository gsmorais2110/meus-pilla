CREATE TABLE `telegram_purchase_flows` (
	`chat_id` text PRIMARY KEY NOT NULL,
	`user_email` text NOT NULL,
	`state` text NOT NULL,
	`amount_cents` integer,
	`description` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE INDEX `telegram_purchase_flows_user_idx` ON `telegram_purchase_flows` (`user_email`);