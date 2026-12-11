CREATE TABLE pilot_groups (
  id TEXT PRIMARY KEY NOT NULL,
  owner_hash TEXT NOT NULL,
  title TEXT NOT NULL,
  host_name TEXT NOT NULL,
  sport TEXT NOT NULL CHECK (sport IN ('tennis', 'bjj')),
  created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX pilot_groups_owner ON pilot_groups (owner_hash, created_at);
--> statement-breakpoint
CREATE TABLE pilot_rounds (
  id TEXT PRIMARY KEY NOT NULL,
  group_id TEXT NOT NULL REFERENCES pilot_groups (id) ON DELETE CASCADE,
  starts_at TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes BETWEEN 15 AND 360),
  venue TEXT NOT NULL,
  address TEXT NOT NULL,
  level TEXT NOT NULL,
  capacity INTEGER NOT NULL CHECK (capacity BETWEEN 1 AND 40),
  cost_cents INTEGER NOT NULL CHECK (cost_cents BETWEEN 0 AND 100000),
  state TEXT NOT NULL DEFAULT 'scheduled' CHECK (state IN ('scheduled', 'cancelled')),
  created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX pilot_rounds_group ON pilot_rounds (group_id, starts_at);
--> statement-breakpoint
CREATE UNIQUE INDEX pilot_rounds_group_start ON pilot_rounds (group_id, starts_at) WHERE state = 'scheduled';
--> statement-breakpoint
CREATE TABLE pilot_requests (
  id TEXT PRIMARY KEY NOT NULL,
  round_id TEXT NOT NULL REFERENCES pilot_rounds (id) ON DELETE CASCADE,
  visitor_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'withdrawn')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (round_id, visitor_hash)
);
--> statement-breakpoint
CREATE INDEX pilot_requests_round_status ON pilot_requests (round_id, status);
--> statement-breakpoint
CREATE INDEX pilot_requests_visitor ON pilot_requests (visitor_hash, updated_at);
