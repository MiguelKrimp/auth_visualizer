-- Run in the application's PostgreSQL schema after the existing user table is present.
CREATE TABLE IF NOT EXISTS totp_factor (
  username varchar PRIMARY KEY REFERENCES "user"(username) ON DELETE CASCADE,
  encrypted varchar NOT NULL,
  "lastStep" integer NOT NULL,
  registration varchar NOT NULL
);
