CREATE TABLE `player_tournament_notes` (
	`user_id` text NOT NULL,
	`scope` text NOT NULL,
	`event_id` text NOT NULL,
	`data` text NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`event_revision` integer NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `scope`, `event_id`)
);
