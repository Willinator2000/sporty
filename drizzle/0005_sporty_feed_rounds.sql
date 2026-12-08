ALTER TABLE community_posts ADD COLUMN round_id TEXT REFERENCES pilot_rounds (id) ON DELETE CASCADE;
--> statement-breakpoint
CREATE UNIQUE INDEX community_posts_shared_round ON community_posts (round_id);
