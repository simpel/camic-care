-- Full schema init — generated from packages/db/src/schema.ts

-- ─── Lookup tables ────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS schools (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS categories (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ─── Tools ────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS tools (
  id               TEXT PRIMARY KEY,
  name             TEXT NOT NULL,
  school_id        TEXT REFERENCES schools(id),
  headline         TEXT,
  concept          TEXT,
  how_it_works     TEXT,
  when_to_use      TEXT,
  use_cases        TEXT,
  example_prompts  TEXT,
  not_suitable_when TEXT,
  prompt           TEXT,
  intensity        TEXT,
  session_phase    TEXT,
  mcp_description  TEXT,
  enabled          INTEGER NOT NULL DEFAULT 1,
  public           INTEGER NOT NULL DEFAULT 1,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tool_parameters (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  tool_id     TEXT NOT NULL REFERENCES tools(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  label       TEXT NOT NULL,
  type        TEXT NOT NULL DEFAULT 'string',
  description TEXT,
  required    INTEGER NOT NULL DEFAULT 0,
  placeholder TEXT,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tool_categories (
  tool_id     TEXT NOT NULL REFERENCES tools(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  PRIMARY KEY (tool_id, category_id)
);

-- ─── Admin ────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS admin_sessions (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  last_accessed_at TEXT,
  ip_address       TEXT,
  user_agent       TEXT
);

-- ─── MCP analytics ───────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS sessions (
  id         TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL DEFAULT (datetime('now', '+30 days'))
);

CREATE TABLE IF NOT EXISTS tool_invocations (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id  TEXT NOT NULL REFERENCES sessions(id),
  tool_id     TEXT NOT NULL,
  school      TEXT NOT NULL,
  invoked_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS check_ins (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id    TEXT NOT NULL REFERENCES sessions(id),
  checked_in_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ─── Better Auth ──────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS user (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  emailVerified INTEGER NOT NULL DEFAULT 0,
  image         TEXT,
  createdAt     INTEGER NOT NULL,
  updatedAt     INTEGER NOT NULL,
  role          TEXT NOT NULL DEFAULT 'user',
  banned        INTEGER DEFAULT 0,
  banReason     TEXT,
  banExpires    INTEGER
);

CREATE TABLE IF NOT EXISTS session (
  id        TEXT PRIMARY KEY,
  expiresAt INTEGER NOT NULL,
  token     TEXT NOT NULL UNIQUE,
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL,
  ipAddress TEXT,
  userAgent TEXT,
  userId    TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS account (
  id                     TEXT PRIMARY KEY,
  accountId              TEXT NOT NULL,
  providerId             TEXT NOT NULL,
  userId                 TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  accessToken            TEXT,
  refreshToken           TEXT,
  idToken                TEXT,
  accessTokenExpiresAt   INTEGER,
  refreshTokenExpiresAt  INTEGER,
  scope                  TEXT,
  password               TEXT,
  createdAt              INTEGER NOT NULL,
  updatedAt              INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS verification (
  id         TEXT PRIMARY KEY,
  identifier TEXT NOT NULL,
  value      TEXT NOT NULL,
  expiresAt  INTEGER NOT NULL,
  createdAt  INTEGER,
  updatedAt  INTEGER
);

-- ─── MCP auth and history ────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS mcp_auth_codes (
  code         TEXT PRIMARY KEY,
  type         TEXT NOT NULL,
  user_id      TEXT,
  anonymous_id TEXT,
  redirect_uri TEXT NOT NULL,
  expires_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mcp_tokens (
  token        TEXT PRIMARY KEY,
  type         TEXT NOT NULL,
  user_id      TEXT REFERENCES user(id) ON DELETE CASCADE,
  anonymous_id TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at   TEXT
);

CREATE TABLE IF NOT EXISTS tool_history (
  id           TEXT PRIMARY KEY,
  user_id      TEXT REFERENCES user(id) ON DELETE CASCADE,
  anonymous_id TEXT,
  tool_id      TEXT NOT NULL,
  args         TEXT NOT NULL,
  result       TEXT NOT NULL,
  invoked_at   TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at   TEXT
);
