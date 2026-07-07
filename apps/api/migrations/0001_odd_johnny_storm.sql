ALTER TABLE `tool_history` ADD `topic_tag` text;--> statement-breakpoint
ALTER TABLE `tool_history` ADD `status` text DEFAULT 'success' NOT NULL;--> statement-breakpoint
ALTER TABLE `tool_history` ADD `rating_after` integer;--> statement-breakpoint
ALTER TABLE `tool_history` ADD `mood_before` integer;--> statement-breakpoint
ALTER TABLE `tool_history` ADD `mood_after` integer;