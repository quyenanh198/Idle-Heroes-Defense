CREATE TABLE IF NOT EXISTS saves (
  user_id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  display_name TEXT NOT NULL,
  avatar_at INTEGER,
  save_json TEXT NOT NULL,
  rev INTEGER NOT NULL DEFAULT 1,
  top_wave INTEGER NOT NULL DEFAULT 1,
  told INTEGER NOT NULL DEFAULT 0,
  device TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_saves_leaderboard
  ON saves (top_wave DESC, told DESC, updated_at ASC);
