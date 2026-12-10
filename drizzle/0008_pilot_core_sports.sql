CREATE TABLE _mig_pilot_rounds AS SELECT * FROM pilot_rounds;
--> statement-breakpoint
CREATE TABLE _mig_pilot_requests AS SELECT * FROM pilot_requests;
--> statement-breakpoint
CREATE TABLE _mig_community_round_links AS SELECT id, round_id FROM community_posts WHERE round_id IS NOT NULL;
--> statement-breakpoint
UPDATE community_posts SET round_id = NULL WHERE round_id IS NOT NULL;
--> statement-breakpoint
CREATE TABLE pilot_groups_new (
  id TEXT PRIMARY KEY NOT NULL,
  owner_hash TEXT NOT NULL,
  title TEXT NOT NULL,
  host_name TEXT NOT NULL,
  sport TEXT NOT NULL CHECK (sport IN ('tennis', 'bjj', 'fussball', 'laufen', 'basketball')),
  created_at TEXT NOT NULL
);
--> statement-breakpoint
INSERT INTO pilot_groups_new (id, owner_hash, title, host_name, sport, created_at)
SELECT id, owner_hash, title, host_name, sport, created_at FROM pilot_groups;
--> statement-breakpoint
DROP TABLE pilot_groups;
--> statement-breakpoint
ALTER TABLE pilot_groups_new RENAME TO pilot_groups;
--> statement-breakpoint
CREATE INDEX pilot_groups_owner ON pilot_groups (owner_hash, created_at);
--> statement-breakpoint
INSERT INTO pilot_rounds (id, group_id, starts_at, duration_minutes, venue, address, level, capacity, cost_cents, state, created_at)
SELECT id, group_id, starts_at, duration_minutes, venue, address, level, capacity, cost_cents, state, created_at FROM _mig_pilot_rounds;
--> statement-breakpoint
INSERT INTO pilot_requests (id, round_id, visitor_hash, name, status, created_at, updated_at)
SELECT id, round_id, visitor_hash, name, status, created_at, updated_at FROM _mig_pilot_requests;
--> statement-breakpoint
UPDATE community_posts
SET round_id = (SELECT round_id FROM _mig_community_round_links WHERE _mig_community_round_links.id = community_posts.id)
WHERE id IN (SELECT id FROM _mig_community_round_links);
--> statement-breakpoint
DROP TABLE _mig_community_round_links;
--> statement-breakpoint
DROP TABLE _mig_pilot_requests;
--> statement-breakpoint
DROP TABLE _mig_pilot_rounds;
