CREATE TABLE `finance_group_members` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`group_id` text NOT NULL,
	`user_email` text NOT NULL,
	`display_name` text NOT NULL,
	`role` text DEFAULT 'member' NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `finance_group_members_user_unique` ON `finance_group_members` (`user_email`);--> statement-breakpoint
CREATE UNIQUE INDEX `finance_group_members_group_user_unique` ON `finance_group_members` (`group_id`,`user_email`);--> statement-breakpoint
CREATE INDEX `finance_group_members_group_idx` ON `finance_group_members` (`group_id`);--> statement-breakpoint
CREATE TABLE `finance_groups` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`owner_email` text NOT NULL,
	`invite_hash` text,
	`invite_expires_at` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `finance_groups_owner_unique` ON `finance_groups` (`owner_email`);--> statement-breakpoint
CREATE UNIQUE INDEX `finance_groups_invite_hash_unique` ON `finance_groups` (`invite_hash`);--> statement-breakpoint
ALTER TABLE `telegram_entries` ADD `source_user_email` text;--> statement-breakpoint
ALTER TABLE `telegram_entries` ADD `source_name` text;