ALTER TABLE schools ADD COLUMN slug TEXT;
ALTER TABLE schools ADD COLUMN description TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS schools_slug_idx ON schools(slug);
