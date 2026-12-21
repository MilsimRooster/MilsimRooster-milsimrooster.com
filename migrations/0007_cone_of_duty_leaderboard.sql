CREATE TABLE IF NOT EXISTS cone_duty_runs (
  id TEXT PRIMARY KEY,
  started_ms INTEGER NOT NULL,
  expires_ms INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS cone_duty_run_expiry ON cone_duty_runs(expires_ms);
CREATE TABLE IF NOT EXISTS cone_duty_scores (
  run_id TEXT PRIMARY KEY,
  nickname TEXT NOT NULL CHECK(length(nickname) BETWEEN 2 AND 20),
  score INTEGER NOT NULL CHECK(score > 0),
  duration_ms INTEGER NOT NULL CHECK(duration_ms > 0),
  posted_ms INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS cone_duty_rank ON cone_duty_scores(score DESC,duration_ms DESC,posted_ms ASC,run_id ASC);
