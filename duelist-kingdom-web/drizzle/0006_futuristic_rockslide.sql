CREATE TABLE `desktop_connections` (
	`id` text PRIMARY KEY NOT NULL,
	`token_hash` text NOT NULL,
	`device_name` text NOT NULL,
	`user_id` text,
	`store_id` text,
	`state` text NOT NULL,
	`expires_at` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `desktop_token_hash_idx` ON `desktop_connections` (`token_hash`);--> statement-breakpoint
CREATE INDEX `desktop_user_idx` ON `desktop_connections` (`user_id`);