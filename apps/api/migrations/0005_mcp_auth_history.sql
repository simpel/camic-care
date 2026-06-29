CREATE TABLE mcp_auth_codes (
  code TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  user_id TEXT,
  anonymous_id TEXT,
  redirect_uri TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE mcp_tokens (
  token TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  user_id TEXT REFERENCES user(id) ON DELETE CASCADE,
  anonymous_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT
);

CREATE TABLE tool_history (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES user(id) ON DELETE CASCADE,
  anonymous_id TEXT,
  tool_id TEXT NOT NULL,
  args TEXT NOT NULL,
  result TEXT NOT NULL,
  invoked_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT
);

CREATE INDEX idx_mcp_tokens_user ON mcp_tokens(user_id);
CREATE INDEX idx_mcp_tokens_anon ON mcp_tokens(anonymous_id);
CREATE INDEX idx_tool_history_user ON tool_history(user_id);
CREATE INDEX idx_tool_history_anon ON tool_history(anonymous_id);
