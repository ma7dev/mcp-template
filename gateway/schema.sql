-- Initial D1 schema. Apply once through the hosting platform's migration mechanism.
CREATE TABLE connections (
 user_id TEXT PRIMARY KEY NOT NULL,
 server_url TEXT NOT NULL,
 token_cipher TEXT
);
