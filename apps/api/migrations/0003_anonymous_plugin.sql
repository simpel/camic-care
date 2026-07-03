-- Phase 2: Add better-auth anonymous plugin support and drop legacy custom token tables

-- Add isAnonymous flag to user table (required by better-auth anonymous plugin)
ALTER TABLE user ADD COLUMN isAnonymous INTEGER DEFAULT 0;

--> statement-breakpoint

-- Drop legacy custom MCP token tables (replaced by better-auth anonymous plugin)
DROP TABLE IF EXISTS mcp_tokens;

--> statement-breakpoint

DROP TABLE IF EXISTS mcp_auth_codes;
