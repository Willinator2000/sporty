CREATE TABLE preview_login_attempts (
  bucket INTEGER NOT NULL,
  scope TEXT NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (bucket, scope)
);
--> statement-breakpoint
CREATE TABLE preview_totp_usage (
  scope TEXT PRIMARY KEY NOT NULL,
  step INTEGER NOT NULL
);
