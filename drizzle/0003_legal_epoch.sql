CREATE TABLE `user_cards` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_email` text NOT NULL,
	`client_id` text NOT NULL,
	`name` text NOT NULL,
	`last4` text NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_cards_user_client_unique` ON `user_cards` (`user_email`,`client_id`);--> statement-breakpoint
CREATE INDEX `user_cards_user_idx` ON `user_cards` (`user_email`);--> statement-breakpoint
ALTER TABLE `telegram_entries` ADD `card_client_id` text;--> statement-breakpoint
ALTER TABLE `telegram_entries` ADD `card_name` text;--> statement-breakpoint
ALTER TABLE `telegram_entries` ADD `receipt_key` text;--> statement-breakpoint
ALTER TABLE `telegram_entries` ADD `receipt_name` text;--> statement-breakpoint
ALTER TABLE `telegram_entries` ADD `receipt_content_type` text;--> statement-breakpoint
ALTER TABLE `telegram_purchase_flows` ADD `is_card` integer;--> statement-breakpoint
ALTER TABLE `telegram_purchase_flows` ADD `card_client_id` text;--> statement-breakpoint
ALTER TABLE `telegram_purchase_flows` ADD `card_name` text;--> statement-breakpoint
ALTER TABLE `telegram_purchase_flows` ADD `installments` integer;--> statement-breakpoint
ALTER TABLE `telegram_purchase_flows` ADD `monthly_interest` real;--> statement-breakpoint
ALTER TABLE `telegram_purchase_flows` ADD `receipt_key` text;--> statement-breakpoint
ALTER TABLE `telegram_purchase_flows` ADD `receipt_name` text;--> statement-breakpoint
ALTER TABLE `telegram_purchase_flows` ADD `receipt_content_type` text;