CREATE TABLE sporty_accounts (
  id TEXT PRIMARY KEY NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('apple', 'google')),
  subject_hash TEXT NOT NULL,
  UNIQUE (provider, subject_hash)
);
--> statement-breakpoint
CREATE TABLE sporty_account_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL REFERENCES sporty_accounts (id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX sporty_account_sessions_expiry ON sporty_account_sessions (expires_at);
