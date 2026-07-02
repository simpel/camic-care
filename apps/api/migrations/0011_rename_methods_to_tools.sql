-- Rename methods → tools, method_parameters → tool_parameters, method_categories → tool_categories.
-- SQLite cannot rename columns, so we create new tables, copy data, seed parameters, then drop old tables.

-- ─── tools ───────────────────────────────────────────────────────────────────

CREATE TABLE tools (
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
  public INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO tools (id, name, school_id, headline, concept, how_it_works, when_to_use, use_cases, example_prompts, not_suitable_when, prompt, intensity, session_phase, mcp_description, enabled, created_at, updated_at)
SELECT id, name, school_id, headline, concept, how_it_works, when_to_use, use_cases, example_prompts, not_suitable_when, prompt, intensity, session_phase, mcp_description, enabled, created_at, updated_at
FROM methods;

-- ─── tool_parameters ─────────────────────────────────────────────────────────

CREATE TABLE tool_parameters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tool_id TEXT NOT NULL REFERENCES tools(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  label TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'string',
  description TEXT,
  required INTEGER NOT NULL DEFAULT 0,
  placeholder TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO tool_parameters (id, tool_id, name, label, type, description, required, placeholder, sort_order, created_at)
SELECT id, method_id, name, label, type, description, required, placeholder, sort_order, created_at
FROM method_parameters;

-- ─── tool_categories ─────────────────────────────────────────────────────────

CREATE TABLE tool_categories (
  tool_id TEXT NOT NULL REFERENCES tools(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  PRIMARY KEY (tool_id, category_id)
);

INSERT INTO tool_categories (tool_id, category_id)
SELECT method_id, category_id
FROM method_categories;

-- ─── Internal tool flags ──────────────────────────────────────────────────────

UPDATE tools SET public = 0
WHERE id IN ('hello-world', 'therapy-orchestrator', 'progress-check-in', 'explain-technique');

-- ─── Seed mcp_description for tools that don't have it yet ───────────────────

UPDATE tools SET mcp_description = 'Guides the user through a structured cognitive reframing session based on CBT principles. Helps examine automatic negative thoughts, identify cognitive distortions, challenge distorted thinking with evidence, and develop a more balanced perspective.'
WHERE id = 'reframing' AND (mcp_description IS NULL OR mcp_description = '');

UPDATE tools SET mcp_description = 'Helps the user schedule and track meaningful activities to counteract depression and low mood using Behavioural Activation principles. Creates a personalised activity menu and scheduling plan.'
WHERE id = 'behavioral-activation' AND (mcp_description IS NULL OR mcp_description = '');

UPDATE tools SET mcp_description = 'Guides the user through a mindfulness body scan meditation, bringing systematic, non-judgmental attention to each region of the body to reduce stress and reconnect with physical experience.'
WHERE id = 'body-scan' AND (mcp_description IS NULL OR mcp_description = '');

UPDATE tools SET mcp_description = 'Facilitates a Gestalt empty-chair dialogue so the user can speak directly to an absent person, a part of themselves, or an unresolved situation. Helps access and express feelings that have remained suppressed.'
WHERE id = 'empty-chair' AND (mcp_description IS NULL OR mcp_description = '');

UPDATE tools SET mcp_description = 'Uses a Narrative Therapy externalisation exercise to help the user separate their identity from a problem — giving it a name and exploring its influence so they can reclaim agency.'
WHERE id = 'externalization' AND (mcp_description IS NULL OR mcp_description = '');

UPDATE tools SET mcp_description = 'Guides the user through a psychodynamic free association exercise, inviting them to speak without censorship to surface unconscious material, emotional patterns, and hidden connections.'
WHERE id = 'free-association' AND (mcp_description IS NULL OR mcp_description = '');

UPDATE tools SET mcp_description = 'Provides somatic grounding exercises calibrated to the user''s current anxiety level to anchor them in present-moment reality when overwhelmed, dissociated, or panicking.'
WHERE id = 'grounding-techniques' AND (mcp_description IS NULL OR mcp_description = '');

UPDATE tools SET mcp_description = 'Guides the user through the SFBT Miracle Question to help them articulate a concrete preferred future and identify small steps toward it when they feel stuck.'
WHERE id = 'miracle-question' AND (mcp_description IS NULL OR mcp_description = '');

UPDATE tools SET mcp_description = 'Guides the user through a DBT radical acceptance practice for situations that cannot be changed. Helps distinguish pain from suffering and reduce resistance to difficult realities.'
WHERE id = 'radical-acceptance' AND (mcp_description IS NULL OR mcp_description = '');

UPDATE tools SET mcp_description = 'Constructs a personalised fear hierarchy and guides the user through progressive exposure steps using systematic desensitisation to reduce anxiety and phobic avoidance.'
WHERE id = 'systematic-desensitization' AND (mcp_description IS NULL OR mcp_description = '');

UPDATE tools SET mcp_description = 'Helps the user identify and articulate their core personal values across life domains using an ACT framework, then plan concrete committed action aligned with those values.'
WHERE id = 'values-clarification' AND (mcp_description IS NULL OR mcp_description = '');

UPDATE tools SET mcp_description = 'Analyses the user''s presenting problem and recommends the most suitable therapeutic tool from the available toolkit. Also checks compatibility with any tools already used. Use this as the starting point when a user first describes what they are struggling with.'
WHERE id = 'therapy-orchestrator' AND (mcp_description IS NULL OR mcp_description = '');

UPDATE tools SET mcp_description = 'Conducts a structured mid- or end-of-session check-in. Reads session metadata to review which tools were used, combines that with the user''s current mood and reflections, and returns a progress summary with a recommended next step.'
WHERE id = 'progress-check-in' AND (mcp_description IS NULL OR mcp_description = '');

UPDATE tools SET mcp_description = 'Returns a detailed markdown explanation of a therapy technique — its theoretical background, how it works, when to use it, and example prompts — so the user understands what they are about to do and why.'
WHERE id = 'explain-technique' AND (mcp_description IS NULL OR mcp_description = '');

UPDATE tools SET mcp_description = 'A simple hello world tool that greets the provided name.'
WHERE id = 'hello-world' AND (mcp_description IS NULL OR mcp_description = '');

-- ─── Seed tool_parameters for all TypeScript-registered tools ────────────────

INSERT OR IGNORE INTO tool_parameters (tool_id, name, label, type, description, required, sort_order) VALUES
  -- hello-world
  ('hello-world', 'name', 'Name', 'string', 'The name to greet', 1, 0),

  -- reframing
  ('reframing', 'situation', 'Situation', 'string', 'Description of the situation or event that triggered the distressing thought', 1, 0),
  ('reframing', 'automaticThought', 'Automatic Thought', 'string', 'The automatic negative or distressing thought the user is having about the situation', 1, 1),
  ('reframing', 'emotions', 'Emotions', 'string', 'The emotion(s) the user is feeling and optionally their intensity, e.g. ''anxious 80%, sad 60%''', 0, 2),

  -- behavioral-activation
  ('behavioral-activation', 'currentMood', 'Current Mood', 'string', 'How the user is feeling right now — their mood and energy level', 1, 0),
  ('behavioral-activation', 'recentActivities', 'Recent Activities', 'string', 'What the user has been doing lately, including things they have been avoiding', 0, 1),
  ('behavioral-activation', 'sessionId', 'Session ID', 'string', 'Optional anonymous session ID for progress tracking', 0, 2),

  -- body-scan
  ('body-scan', 'duration', 'Duration', 'string', 'Preferred duration: short (5 min), medium (15 min), or long (30 min)', 0, 0),
  ('body-scan', 'sessionId', 'Session ID', 'string', 'Optional anonymous session ID for progress tracking', 0, 1),

  -- empty-chair
  ('empty-chair', 'personOrPart', 'Person or Part', 'string', 'Who or what to place in the empty chair — a person, a part of self, or an emotion', 1, 0),
  ('empty-chair', 'situation', 'Situation', 'string', 'The unfinished situation or unresolved feeling to explore', 1, 1),
  ('empty-chair', 'sessionId', 'Session ID', 'string', 'Optional anonymous session ID for progress tracking', 0, 2),

  -- externalization
  ('externalization', 'problemName', 'Problem Name', 'string', 'The name of the problem to externalise — e.g. ''the Anxiety'', ''the Critic'', ''the Fog''', 1, 0),
  ('externalization', 'situation', 'Situation', 'string', 'The situation or context in which the problem shows up most', 1, 1),
  ('externalization', 'sessionId', 'Session ID', 'string', 'Optional anonymous session ID for progress tracking', 0, 2),

  -- free-association
  ('free-association', 'startingPoint', 'Starting Point', 'string', 'A word, image, feeling, or theme to begin the free association from', 1, 0),
  ('free-association', 'sessionId', 'Session ID', 'string', 'Optional anonymous session ID for progress tracking', 0, 1),

  -- grounding-techniques
  ('grounding-techniques', 'anxietyLevel', 'Anxiety Level', 'number', 'Current anxiety level on a scale of 0 (none) to 10 (severe)', 1, 0),
  ('grounding-techniques', 'sessionId', 'Session ID', 'string', 'Optional anonymous session ID for progress tracking', 0, 1),

  -- miracle-question
  ('miracle-question', 'currentChallenge', 'Current Challenge', 'string', 'What the user is struggling with or the problem they want to move beyond', 1, 0),
  ('miracle-question', 'sessionId', 'Session ID', 'string', 'Optional anonymous session ID for progress tracking', 0, 1),

  -- radical-acceptance
  ('radical-acceptance', 'situation', 'Situation', 'string', 'The situation, fact, or reality the user is struggling to accept', 1, 0),
  ('radical-acceptance', 'resistanceLevel', 'Resistance Level', 'number', 'How strongly the user is resisting acceptance, on a scale of 0–10', 0, 1),
  ('radical-acceptance', 'sessionId', 'Session ID', 'string', 'Optional anonymous session ID for progress tracking', 0, 2),

  -- systematic-desensitization
  ('systematic-desensitization', 'fearTarget', 'Fear Target', 'string', 'The specific fear, phobia, or avoided situation to work on', 1, 0),
  ('systematic-desensitization', 'currentAnxietyLevel', 'Current Anxiety Level', 'number', 'Current anxiety level about the fear on a scale of 0–10', 0, 1),
  ('systematic-desensitization', 'sessionId', 'Session ID', 'string', 'Optional anonymous session ID for progress tracking', 0, 2),

  -- values-clarification
  ('values-clarification', 'lifeArea', 'Life Area', 'string', 'The life domain to explore — e.g. relationships, work, health, creativity, community', 1, 0),
  ('values-clarification', 'sessionId', 'Session ID', 'string', 'Optional anonymous session ID for progress tracking', 0, 1),

  -- therapy-orchestrator
  ('therapy-orchestrator', 'presentingProblem', 'Presenting Problem', 'string', 'The user''s presenting problem in their own words', 1, 0),
  ('therapy-orchestrator', 'toolsAlreadyUsed', 'Tools Already Used', 'string', 'Comma-separated IDs of tools already used in this session, e.g. reframing,body-scan', 0, 1),
  ('therapy-orchestrator', 'sessionId', 'Session ID', 'string', 'Optional anonymous session ID for progress tracking', 0, 2),

  -- progress-check-in
  ('progress-check-in', 'sessionId', 'Session ID', 'string', 'The anonymous session ID used when invoking other tools in this session', 1, 0),
  ('progress-check-in', 'currentMood', 'Current Mood', 'string', 'How the user is feeling right now', 1, 1),
  ('progress-check-in', 'whatWorked', 'What Worked', 'string', 'What the user found helpful so far in the session', 0, 2),
  ('progress-check-in', 'stillStrugglingWith', 'Still Struggling With', 'string', 'What remains difficult or unresolved', 0, 3),

  -- explain-technique
  ('explain-technique', 'techniqueId', 'Technique ID', 'string', 'The kebab-case identifier of the therapy technique to explain, e.g. reframing, body-scan, empty-chair', 1, 0),
  ('explain-technique', 'sessionId', 'Session ID', 'string', 'Optional session identifier for tracking purposes', 0, 1);

-- ─── Drop old tables ──────────────────────────────────────────────────────────

DROP TABLE method_categories;
DROP TABLE method_parameters;
DROP TABLE methods;
