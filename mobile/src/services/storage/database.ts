import type { ChatMessageItem, ChatSummary } from "@/models/chat";
import type { Space } from "@/models/space";
import * as SQLite from "expo-sqlite";
import type { LocalStorageAdapter, StorageStats } from "./types";

const DB_NAME = "orvia.db";
const LATEST_SCHEMA_VERSION = 1;

let readyPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function runMigrations(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  const row = await db.getFirstAsync<{ version: number }>(
    "SELECT MAX(version) as version FROM schema_migrations",
  );
  const currentVersion = row?.version ?? 0;

  if (currentVersion < 1) {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS app_preferences (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS spaces (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        language TEXT,
        school_id TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        days_ago INTEGER NOT NULL DEFAULT 0,
        starred INTEGER NOT NULL DEFAULT 0,
        space_id TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_messages_conversation_id
        ON messages(conversation_id, created_at);

      CREATE TABLE IF NOT EXISTS documents (
        id TEXT PRIMARY KEY,
        space_id TEXT NOT NULL,
        title TEXT NOT NULL,
        status TEXT,
        current_version INTEGER,
        is_offline INTEGER NOT NULL DEFAULT 0,
        local_uri TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sync_queue (
        id TEXT PRIMARY KEY,
        entity_type TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        created_at TEXT NOT NULL
      );
    `);

    await db.runAsync(
      "INSERT OR REPLACE INTO schema_migrations (version, applied_at) VALUES (?, ?)",
      1,
      new Date().toISOString(),
    );
  }
}

// Memoize the initialization promise so concurrent startup hooks share one migration run.
function ensureReady(): Promise<SQLite.SQLiteDatabase> {
  if (!readyPromise) {
    readyPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await runMigrations(db);
      return db;
    })().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}

export const localStorage: LocalStorageAdapter = {
  async init(): Promise<void> {
    await ensureReady();
  },

  async getPreference(key: string): Promise<string | null> {
    const db = await ensureReady();
    const row = await db.getFirstAsync<{ value: string }>(
      "SELECT value FROM app_preferences WHERE key = ?",
      key,
    );
    return row?.value ?? null;
  },

  async setPreference(key: string, value: string | null): Promise<void> {
    const db = await ensureReady();
    if (value === null) {
      await db.runAsync("DELETE FROM app_preferences WHERE key = ?", key);
    } else {
      await db.runAsync(
        "INSERT OR REPLACE INTO app_preferences (key, value) VALUES (?, ?)",
        key,
        value,
      );
    }
  },

  async getCachedSpaces(): Promise<Space[]> {
    const db = await ensureReady();
    const rows = await db.getAllAsync<{
      id: string;
      name: string;
      description: string | null;
      language: string | null;
      school_id: string | null;
      updated_at: string;
    }>("SELECT id, name, description, language, school_id, updated_at FROM spaces ORDER BY name ASC");

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      language: r.language,
      schoolId: r.school_id ?? undefined,
      updatedAt: r.updated_at,
    }));
  },

  async saveCachedSpaces(spaces: Space[]): Promise<void> {
    const db = await ensureReady();
    const now = new Date().toISOString();
    await db.withTransactionAsync(async () => {
      await db.runAsync("DELETE FROM spaces");
      for (const s of spaces) {
        await db.runAsync(
          "INSERT OR REPLACE INTO spaces (id, name, description, language, school_id, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
          s.id,
          s.name,
          s.description ?? null,
          s.language ?? null,
          s.schoolId ?? null,
          s.updatedAt ?? now,
        );
      }
    });
  },

  async getCachedConversations(): Promise<ChatSummary[]> {
    const db = await ensureReady();
    const rows = await db.getAllAsync<{
      id: string;
      title: string;
      days_ago: number;
      starred: number;
      space_id: string | null;
      updated_at: string;
    }>(
      "SELECT id, title, days_ago, starred, space_id, updated_at FROM conversations ORDER BY days_ago ASC, id ASC",
    );

    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      daysAgo: r.days_ago,
      starred: r.starred === 1,
      spaceId: r.space_id,
      updatedAt: r.updated_at,
    }));
  },

  async saveCachedConversations(conversations: ChatSummary[]): Promise<void> {
    const db = await ensureReady();
    const now = new Date().toISOString();
    await db.withTransactionAsync(async () => {
      await db.runAsync("DELETE FROM conversations");
      for (const c of conversations) {
        await db.runAsync(
          "INSERT OR REPLACE INTO conversations (id, title, days_ago, starred, space_id, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
          c.id,
          c.title,
          c.daysAgo,
          c.starred ? 1 : 0,
          c.spaceId ?? null,
          c.updatedAt ?? now,
        );
      }
    });
  },

  async getCachedMessages(conversationId: string): Promise<ChatMessageItem[]> {
    const db = await ensureReady();
    const rows = await db.getAllAsync<{
      id: string;
      conversation_id: string;
      role: "user" | "assistant";
      content: string;
      created_at: string;
    }>(
      "SELECT id, conversation_id, role, content, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at ASC",
      conversationId,
    );

    return rows.map((r) => ({
      id: r.id,
      conversationId: r.conversation_id,
      role: r.role,
      content: r.content,
      createdAt: r.created_at,
    }));
  },

  async saveCachedMessages(conversationId: string, messages: ChatMessageItem[]): Promise<void> {
    const db = await ensureReady();
    const now = new Date().toISOString();
    await db.withTransactionAsync(async () => {
      await db.runAsync("DELETE FROM messages WHERE conversation_id = ?", conversationId);
      for (const m of messages) {
        await db.runAsync(
          "INSERT OR REPLACE INTO messages (id, conversation_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)",
          m.id,
          conversationId,
          m.role,
          m.content,
          m.createdAt ?? now,
        );
      }
    });
  },

  async clearOfflineData(): Promise<void> {
    const db = await ensureReady();
    await db.withTransactionAsync(async () => {
      await db.runAsync("DELETE FROM messages");
      await db.runAsync("DELETE FROM conversations");
      await db.runAsync("DELETE FROM documents");
      await db.runAsync("DELETE FROM spaces");
      await db.runAsync("DELETE FROM sync_queue");
    });
  },

  async getStats(): Promise<StorageStats> {
    const db = await ensureReady();
    const spacesRow = await db.getFirstAsync<{ count: number }>("SELECT COUNT(*) as count FROM spaces");
    const convRow = await db.getFirstAsync<{ count: number }>(
      "SELECT COUNT(*) as count FROM conversations",
    );
    const msgRow = await db.getFirstAsync<{ count: number }>("SELECT COUNT(*) as count FROM messages");
    const verRow = await db.getFirstAsync<{ version: number }>(
      "SELECT MAX(version) as version FROM schema_migrations",
    );

    return {
      engine: "sqlite",
      spacesCount: spacesRow?.count ?? 0,
      conversationsCount: convRow?.count ?? 0,
      messagesCount: msgRow?.count ?? 0,
      schemaVersion: verRow?.version ?? LATEST_SCHEMA_VERSION,
    };
  },
};
