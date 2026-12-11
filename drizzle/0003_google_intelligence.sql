CREATE TABLE IF NOT EXISTS icmf_temperature_snapshots (
  id TEXT PRIMARY KEY NOT NULL,
  payload TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS icmf_macro_series (
  series_id TEXT PRIMARY KEY NOT NULL,
  payload TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS icmf_alert_channels (
  id TEXT PRIMARY KEY NOT NULL,
  payload TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS icmf_alert_ledger (
  dedupe_key TEXT PRIMARY KEY NOT NULL,
  event_id TEXT NOT NULL,
  channel TEXT NOT NULL,
  title TEXT NOT NULL,
  stars INTEGER NOT NULL,
  status TEXT NOT NULL,
  response_detail TEXT,
  sent_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS icmf_briefing_archives (
  briefing_date TEXT PRIMARY KEY NOT NULL,
  payload TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
