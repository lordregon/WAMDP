/**
 * Local storage schema (#131) — SQLite tables for the offline-first side of the app.
 *
 * The statements are declared here, and the migration runner that executes them (with `user_version`)
 * comes with the offline-sync issue; the app only needs the shape of the data documented now.
 */
export const SCHEMA_VERSION = 1;

export const CREATE_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS conversations (
     id TEXT PRIMARY KEY,
     title TEXT NOT NULL,
     updated_at TEXT NOT NULL,
     synced_at TEXT
   );`,
  `CREATE TABLE IF NOT EXISTS messages (
     id TEXT PRIMARY KEY,
     conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
     role TEXT NOT NULL,
     body TEXT NOT NULL,
     sources TEXT,
     created_at TEXT NOT NULL,
     -- Written locally but not yet accepted by the server (question asked offline).
     pending INTEGER NOT NULL DEFAULT 0
   );`,
  `CREATE TABLE IF NOT EXISTS documents (
     id TEXT PRIMARY KEY,
     space_id TEXT NOT NULL,
     title TEXT NOT NULL,
     kind TEXT NOT NULL,
     status TEXT NOT NULL,
     local_path TEXT,
     updated_at TEXT NOT NULL
   );`,
  `CREATE TABLE IF NOT EXISTS offline_selections (
     document_id TEXT PRIMARY KEY REFERENCES documents(id) ON DELETE CASCADE,
     selected_at TEXT NOT NULL
   );`,
  `CREATE TABLE IF NOT EXISTS sync_state (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     cursor TEXT,
     last_sync_at TEXT
   );`,
];

/** Indexes that keep the lists of the app fast once the real data is cached. */
export const INDEX_STATEMENTS: string[] = [
  `CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, created_at);`,
  `CREATE INDEX IF NOT EXISTS idx_messages_pending ON messages(pending) WHERE pending = 1;`,
  `CREATE INDEX IF NOT EXISTS idx_documents_space ON documents(space_id);`,
];
