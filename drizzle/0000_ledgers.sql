CREATE TABLE ledgers (
  owner TEXT PRIMARY KEY NOT NULL,
  revision TEXT NOT NULL,
  contents TEXT NOT NULL
);
