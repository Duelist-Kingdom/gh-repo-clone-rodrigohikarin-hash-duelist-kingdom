CREATE TABLE `calendar_checkins` (
	`scope` text NOT NULL,
	`event_id` text NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`status` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`scope`, `event_id`, `user_id`)
);
--> statement-breakpoint
CREATE INDEX `calendar_checkin_user_idx` ON `calendar_checkins` (`user_id`);--> statement-breakpoint
CREATE TABLE `calendar_organizer_events` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `calendar_organizer_owner_idx` ON `calendar_organizer_events` (`owner_id`);