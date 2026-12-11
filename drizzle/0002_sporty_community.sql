CREATE TABLE community_profiles (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT UNIQUE REFERENCES sporty_accounts (id) ON DELETE CASCADE,
  session_hash TEXT UNIQUE,
  name TEXT NOT NULL,
  CHECK ((account_id IS NULL) <> (session_hash IS NULL))
);
--> statement-breakpoint
CREATE TABLE community_posts (
  id TEXT PRIMARY KEY NOT NULL,
  author_id TEXT NOT NULL REFERENCES community_profiles (id) ON DELETE CASCADE,
  sport TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('text', 'question', 'invitation', 'photo')),
  text TEXT NOT NULL,
  created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX community_posts_chronological ON community_posts (created_at DESC, id DESC);
--> statement-breakpoint
CREATE INDEX community_posts_sport ON community_posts (sport, created_at DESC, id DESC);
--> statement-breakpoint
CREATE INDEX community_posts_author ON community_posts (author_id, created_at DESC);
--> statement-breakpoint
CREATE TABLE community_post_images (
  post_id TEXT PRIMARY KEY NOT NULL REFERENCES community_posts (id) ON DELETE CASCADE,
  bytes BLOB NOT NULL
);
--> statement-breakpoint
CREATE TABLE community_likes (
  post_id TEXT NOT NULL REFERENCES community_posts (id) ON DELETE CASCADE,
  profile_id TEXT NOT NULL REFERENCES community_profiles (id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, profile_id)
);
--> statement-breakpoint
CREATE TABLE community_messages (
  id TEXT PRIMARY KEY NOT NULL,
  sender_id TEXT NOT NULL REFERENCES community_profiles (id) ON DELETE CASCADE,
  recipient_id TEXT NOT NULL REFERENCES community_profiles (id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL,
  CHECK (sender_id <> recipient_id)
);
--> statement-breakpoint
CREATE INDEX community_messages_sender ON community_messages (sender_id, recipient_id, created_at DESC, id DESC);
--> statement-breakpoint
CREATE INDEX community_messages_recipient ON community_messages (recipient_id, sender_id, created_at DESC, id DESC);
--> statement-breakpoint
CREATE TABLE community_blocks (
  profile_id TEXT NOT NULL REFERENCES community_profiles (id) ON DELETE CASCADE,
  blocked_id TEXT NOT NULL REFERENCES community_profiles (id) ON DELETE CASCADE,
  PRIMARY KEY (profile_id, blocked_id),
  CHECK (profile_id <> blocked_id)
);
--> statement-breakpoint
CREATE TABLE community_reports (
  post_id TEXT NOT NULL REFERENCES community_posts (id) ON DELETE CASCADE,
  profile_id TEXT NOT NULL REFERENCES community_profiles (id) ON DELETE CASCADE,
  reason TEXT NOT NULL CHECK (reason IN ('spam', 'harassment', 'other')),
  created_at TEXT NOT NULL,
  PRIMARY KEY (post_id, profile_id)
);
