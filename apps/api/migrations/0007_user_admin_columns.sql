-- Add missing admin plugin columns to user table

ALTER TABLE user ADD COLUMN banned INTEGER DEFAULT 0;

--> statement-breakpoint

ALTER TABLE user ADD COLUMN banReason TEXT;

--> statement-breakpoint

ALTER TABLE user ADD COLUMN banExpires INTEGER;
