-- Schools lookup table
CREATE TABLE IF NOT EXISTS schools (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Seed schools from existing hardcoded list
INSERT OR IGNORE INTO schools (id, name) VALUES
  ('cbt',          'CBT'),
  ('psychodynamic','Psychodynamic'),
  ('humanistic',   'Humanistic'),
  ('act',          'ACT'),
  ('dbt',          'DBT'),
  ('behavioral',   'Behavioral'),
  ('mindfulness',  'Mindfulness'),
  ('somatic',      'Somatic'),
  ('narrative',    'Narrative'),
  ('sfbt',         'SFBT'),
  ('meta',         'Meta');

-- Categories lookup table
CREATE TABLE IF NOT EXISTS categories (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Many-to-many join table
CREATE TABLE IF NOT EXISTS method_categories (
  method_id   TEXT NOT NULL REFERENCES methods(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  PRIMARY KEY (method_id, category_id)
);

-- Add school_id FK column (nullable during migration)
ALTER TABLE methods ADD COLUMN school_id TEXT REFERENCES schools(id);

-- Backfill: existing school values are already lowercase-compatible slugs
UPDATE methods SET school_id = lower(school) WHERE school IS NOT NULL;

-- Drop the old free-text column
ALTER TABLE methods DROP COLUMN school;
