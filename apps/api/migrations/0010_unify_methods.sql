-- Recreate methods table with nullable content fields and prompt instead of guide
-- (SQLite doesn't support ALTER COLUMN so we must recreate)
CREATE TABLE methods_new (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  school_id TEXT,
  headline TEXT,
  concept TEXT,
  how_it_works TEXT,
  when_to_use TEXT,
  use_cases TEXT,
  example_prompts TEXT,
  not_suitable_when TEXT,
  prompt TEXT,
  intensity TEXT,
  session_phase TEXT,
  mcp_description TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO methods_new SELECT
  id, name, school_id, headline, concept, how_it_works, when_to_use, use_cases, example_prompts, not_suitable_when, guide, intensity, session_phase, mcp_description, enabled, created_at, updated_at
FROM methods
WHERE id NOT IN ('therapy-orchestrator', 'progress-check-in');

DROP TABLE methods;
ALTER TABLE methods_new RENAME TO methods;

DROP TABLE IF EXISTS tools;
