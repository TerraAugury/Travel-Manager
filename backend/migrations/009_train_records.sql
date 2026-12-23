-- Times are those on the clock of the station. Together with its timezone they give the moment.
-- provider_trip_ids: the ids of this train in Transitous, one per line; a train split at a border has several.
-- live_json, live_at: its last live status, and when that was asked (ms).
CREATE TABLE IF NOT EXISTS train_records (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  created_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  train_number TEXT NOT NULL,
  operator TEXT,
  booking_reference TEXT,
  departure_station_name TEXT NOT NULL,
  departure_country TEXT NOT NULL,
  departure_latitude REAL,
  departure_longitude REAL,
  departure_timezone TEXT,
  departure_scheduled_local TEXT NOT NULL,
  arrival_station_name TEXT NOT NULL,
  arrival_country TEXT NOT NULL,
  arrival_latitude REAL,
  arrival_longitude REAL,
  arrival_timezone TEXT,
  arrival_scheduled_local TEXT,
  provider_trip_ids TEXT,
  live_json TEXT,
  live_at INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS ix_train_records_trip_id
  ON train_records (trip_id);

CREATE TABLE IF NOT EXISTS train_passengers (
  train_record_id TEXT NOT NULL REFERENCES train_records(id) ON DELETE CASCADE,
  passenger_id TEXT NOT NULL REFERENCES passengers(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (train_record_id, passenger_id)
);
