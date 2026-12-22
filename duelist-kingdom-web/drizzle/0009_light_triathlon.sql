ALTER TABLE `calendar_checkins` ADD `deck` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `calendar_checkins` ADD `deck_revision` integer DEFAULT 0 NOT NULL;