CREATE TABLE IF NOT EXISTS pilot_venues (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  sports_json TEXT NOT NULL,
  primary_sport TEXT NOT NULL CHECK (primary_sport IN ('tennis', 'bjj', 'fussball', 'laufen', 'basketball')),
  city TEXT NOT NULL,
  district TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  access TEXT NOT NULL CHECK (access IN ('free', 'club', 'bookable')),
  court_count INTEGER NOT NULL DEFAULT 1,
  description TEXT NOT NULL DEFAULT '',
  tags_json TEXT NOT NULL DEFAULT '[]',
  source_url TEXT NOT NULL DEFAULT '',
  booking_href TEXT,
  booking_label TEXT,
  osm_id TEXT,
  verified INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS pilot_venues_city_sport_idx ON pilot_venues (city, primary_sport);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS pilot_venues_geo_idx ON pilot_venues (lat, lon);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS pilot_venues_access_idx ON pilot_venues (access);
