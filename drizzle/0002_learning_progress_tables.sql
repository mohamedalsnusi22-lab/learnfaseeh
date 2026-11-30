DROP TABLE entries;
--> statement-breakpoint
CREATE TABLE lesson_progress (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  language_code TEXT NOT NULL,
  stage TEXT NOT NULL,
  lesson_index INTEGER NOT NULL,
  completed_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE favorites (
  language_code TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE enrolled (
  language_code TEXT PRIMARY KEY,
  started_at INTEGER NOT NULL
);
