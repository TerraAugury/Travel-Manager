CREATE TABLE IF NOT EXISTS live_flight_status (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  flight_number TEXT NOT NULL,
  status_text TEXT,
  lookup_json TEXT NOT NULL,
  refreshed_at INTEGER NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, flight_number)
);

CREATE INDEX IF NOT EXISTS ix_live_flight_status_user_id
  ON live_flight_status (user_id);
