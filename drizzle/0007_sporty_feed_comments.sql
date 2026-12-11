CREATE TABLE community_comments (
  id TEXT PRIMARY KEY NOT NULL,
  post_id TEXT NOT NULL REFERENCES community_posts (id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES community_profiles (id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX community_comments_post ON community_comments (post_id, created_at DESC, id DESC);
--> statement-breakpoint
CREATE INDEX community_comments_author ON community_comments (author_id, created_at DESC);
