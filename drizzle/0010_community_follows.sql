CREATE TABLE community_follows (
  follower_id TEXT NOT NULL REFERENCES community_profiles (id) ON DELETE CASCADE,
  followed_id TEXT NOT NULL REFERENCES community_profiles (id) ON DELETE CASCADE,
  PRIMARY KEY (follower_id, followed_id),
  CHECK (follower_id <> followed_id)
);
--> statement-breakpoint
CREATE INDEX community_follows_received ON community_follows (followed_id);
