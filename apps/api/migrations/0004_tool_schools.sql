CREATE TABLE IF NOT EXISTS tool_schools (
  tool_id TEXT NOT NULL REFERENCES tools(id) ON DELETE CASCADE,
  school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  PRIMARY KEY (tool_id, school_id)
);
