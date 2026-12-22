CREATE TABLE `player_performance_goals` (
	`user_id` text NOT NULL,
	`game` text NOT NULL,
	`top4_target` integer NOT NULL,
	`win_rate_target` integer NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	PRIMARY KEY(`user_id`, `game`)
);
