CREATE TABLE sporty_trophy_showcase (
  account_id TEXT PRIMARY KEY NOT NULL REFERENCES sporty_accounts(id) ON DELETE CASCADE,
  badges TEXT NOT NULL CHECK (json_valid(badges) AND json_type(badges) = 'array' AND json_array_length(badges) <= 3)
);
