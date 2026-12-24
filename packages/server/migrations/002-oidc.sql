CREATE TABLE IF NOT EXISTS external_identity (
  issuer varchar NOT NULL,
  subject varchar NOT NULL,
  username varchar UNIQUE NOT NULL REFERENCES "user"(username) ON DELETE CASCADE,
  PRIMARY KEY (issuer, subject)
);
