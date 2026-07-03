-- better-auth mcp() plugin tables for OAuth 2.0 user authentication

CREATE TABLE IF NOT EXISTS oauthApplication (
  id                   TEXT PRIMARY KEY,
  clientId             TEXT NOT NULL UNIQUE,
  clientSecret         TEXT,
  name                 TEXT NOT NULL,
  icon                 TEXT,
  metadata             TEXT,
  redirectUrls         TEXT NOT NULL,
  type                 TEXT NOT NULL,
  authenticationScheme TEXT,
  disabled             INTEGER DEFAULT 0,
  userId               TEXT REFERENCES user(id) ON DELETE CASCADE,
  createdAt            INTEGER NOT NULL,
  updatedAt            INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS oauthAccessToken (
  id                     TEXT PRIMARY KEY,
  accessToken            TEXT NOT NULL UNIQUE,
  refreshToken           TEXT NOT NULL UNIQUE,
  accessTokenExpiresAt   INTEGER NOT NULL,
  refreshTokenExpiresAt  INTEGER NOT NULL,
  clientId               TEXT NOT NULL REFERENCES oauthApplication(clientId) ON DELETE CASCADE,
  userId                 TEXT REFERENCES user(id) ON DELETE CASCADE,
  scopes                 TEXT NOT NULL,
  createdAt              INTEGER NOT NULL,
  updatedAt              INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS oauthConsent (
  id           TEXT PRIMARY KEY,
  clientId     TEXT NOT NULL REFERENCES oauthApplication(clientId) ON DELETE CASCADE,
  userId       TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  scopes       TEXT NOT NULL,
  consentGiven INTEGER NOT NULL,
  createdAt    INTEGER NOT NULL,
  updatedAt    INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS oauthApplication_clientId ON oauthApplication(clientId);
CREATE INDEX IF NOT EXISTS oauthApplication_userId   ON oauthApplication(userId);
CREATE INDEX IF NOT EXISTS oauthAccessToken_accessToken  ON oauthAccessToken(accessToken);
CREATE INDEX IF NOT EXISTS oauthAccessToken_clientId     ON oauthAccessToken(clientId);
CREATE INDEX IF NOT EXISTS oauthAccessToken_userId       ON oauthAccessToken(userId);
CREATE INDEX IF NOT EXISTS oauthConsent_clientId ON oauthConsent(clientId);
CREATE INDEX IF NOT EXISTS oauthConsent_userId   ON oauthConsent(userId);
