CREATE TABLE sporty_achievement_claims (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL REFERENCES sporty_accounts (id) ON DELETE CASCADE,
  badge_id TEXT NOT NULL,
  source TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TEXT NOT NULL,
  reviewed_by TEXT REFERENCES sporty_accounts (id) ON DELETE SET NULL,
  reviewed_at TEXT,
  UNIQUE (account_id, badge_id),
  CHECK ((status = 'pending') = (reviewed_at IS NULL))
);
--> statement-breakpoint
CREATE INDEX sporty_achievement_queue ON sporty_achievement_claims (status, created_at, id);
