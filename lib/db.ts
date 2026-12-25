import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Pool } from "pg";
import { OCCUPATION_CONFIGS } from "./occupations";

export type DbMode = "postgres" | "sqlite";

interface DbAdapter {
  mode: DbMode;
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  execute(sql: string, params?: unknown[]): Promise<void>;
  execScript(sql: string): Promise<void>;
}

function toPgSql(sql: string): string {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS occupations (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    description TEXT NOT NULL,
    default_features_json TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    auth_user_id TEXT UNIQUE,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT,
    name TEXT NOT NULL,
    occupation TEXT NOT NULL,
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS password_resets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS user_profiles (
    user_id TEXT PRIMARY KEY,
    currency TEXT NOT NULL DEFAULT 'INR',
    theme TEXT NOT NULL DEFAULT 'light',
    monthly_income_target REAL NOT NULL DEFAULT 0,
    daily_spend_limit REAL NOT NULL DEFAULT 0,
    monthly_budget_limit REAL NOT NULL DEFAULT 0,
    tax_reserve_percent REAL NOT NULL DEFAULT 15,
    kids_pin TEXT,
    parent_user_id TEXT,
    parent_approval_threshold REAL NOT NULL DEFAULT 500,
    avatar_color TEXT NOT NULL DEFAULT '#2563EB',
    phone TEXT,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS wallets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    payment_channel TEXT NOT NULL,
    balance REAL NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'INR',
    scope TEXT NOT NULL DEFAULT 'personal',
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    icon TEXT NOT NULL,
    color TEXT NOT NULL,
    occupation_tag TEXT NOT NULL DEFAULT 'general',
    is_default INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    amount REAL NOT NULL,
    type TEXT NOT NULL,
    category_id TEXT,
    category_name TEXT NOT NULL,
    date TEXT NOT NULL,
    payment_method TEXT NOT NULL,
    payment_channel TEXT NOT NULL,
    wallet_id TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    scope TEXT NOT NULL DEFAULT 'personal',
    receipt_data_url TEXT,
    member_name TEXT,
    project_name TEXT,
    approval_status TEXT NOT NULL DEFAULT 'approved',
    sync_status TEXT NOT NULL DEFAULT 'synced',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS budgets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    period TEXT NOT NULL,
    category_id TEXT,
    category_name TEXT,
    amount_limit REAL NOT NULL,
    month_key TEXT NOT NULL,
    alert_threshold REAL NOT NULL DEFAULT 80,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS savings_goals (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    target_amount REAL NOT NULL,
    current_amount REAL NOT NULL DEFAULT 0,
    target_date TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT 'Target',
    color TEXT NOT NULL DEFAULT '#2563EB',
    reward_badge TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS goal_contributions (
    id TEXT PRIMARY KEY,
    goal_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    amount REAL NOT NULL,
    wallet_id TEXT,
    note TEXT NOT NULL DEFAULT '',
    date TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS recurring_transactions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    amount REAL NOT NULL,
    type TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'recurring',
    category_name TEXT NOT NULL,
    payment_method TEXT NOT NULL,
    wallet_id TEXT NOT NULL,
    frequency TEXT NOT NULL,
    next_due_date TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    remaining_installments INTEGER,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS reminders (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    due_date TEXT NOT NULL,
    kind TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS family_groups (
    id TEXT PRIMARY KEY,
    owner_user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    shared_budget REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS family_members (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL,
    user_id TEXT,
    member_name TEXT NOT NULL,
    role TEXT NOT NULL,
    monthly_allowance REAL NOT NULL DEFAULT 0,
    linked_email TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    level TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS occupation_records (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    record_type TEXT NOT NULL,
    title TEXT NOT NULL,
    party_name TEXT NOT NULL DEFAULT '',
    amount REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'open',
    meta_json TEXT NOT NULL DEFAULT '{}',
    date TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_tx_user_date ON transactions(user_id, date DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_wallets_user ON wallets(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_budgets_user ON budgets(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_goals_user ON savings_goals(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read)`,
];

let cachedAdapter: DbAdapter | null = null;
let initPromise: Promise<void> | null = null;

function createSqliteAdapter(): DbAdapter {
  const dataDir = path.join(process.cwd(), ".data");
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const dbPath = path.join(dataDir, "cashdoctor.db");
  const sqlite = new DatabaseSync(dbPath);
  sqlite.exec("PRAGMA journal_mode = WAL;");
  sqlite.exec("PRAGMA foreign_keys = ON;");

  return {
    mode: "sqlite",
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      const stmt = sqlite.prepare(sql);
      const rows = stmt.all(...(params as (string | number | bigint | Uint8Array | null)[]));
      return rows as T[];
    },
    async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
      const stmt = sqlite.prepare(sql);
      const row = stmt.get(...(params as (string | number | bigint | Uint8Array | null)[]));
      return (row as T | undefined) ?? null;
    },
    async execute(sql: string, params: unknown[] = []): Promise<void> {
      const stmt = sqlite.prepare(sql);
      stmt.run(...(params as (string | number | bigint | Uint8Array | null)[]));
    },
    async execScript(sql: string): Promise<void> {
      sqlite.exec(sql);
    },
  };
}

function createPostgresAdapter(connectionString: string): DbAdapter {
  const needsSsl =
    process.env.DATABASE_SSL === "true" ||
    (process.env.DATABASE_SSL !== "false" &&
      (connectionString.includes("supabase.co") ||
        connectionString.includes("supabase.com") ||
        connectionString.includes("sslmode=require")));

  const pool = new Pool({
    connectionString,
    ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
    max: 5,
    connectionTimeoutMillis: 10000,
  });

  return {
    mode: "postgres",
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      const res = await pool.query(toPgSql(sql), params);
      return res.rows as T[];
    },
    async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
      const res = await pool.query(toPgSql(sql), params);
      return (res.rows[0] as T | undefined) ?? null;
    },
    async execute(sql: string, params: unknown[] = []): Promise<void> {
      await pool.query(toPgSql(sql), params);
    },
    async execScript(sql: string): Promise<void> {
      await pool.query(sql);
    },
  };
}

function getRawAdapter(): DbAdapter {
  if (cachedAdapter) return cachedAdapter;
  const pgUrl = (process.env.DATABASE_URL || "")
    .trim()
    .replace(/^["']|["']$/g, "");
  if (pgUrl) {
    cachedAdapter = createPostgresAdapter(pgUrl);
  } else {
    cachedAdapter = createSqliteAdapter();
  }
  return cachedAdapter;
}

export async function getDb(): Promise<DbAdapter> {
  const adapter = getRawAdapter();
  if (!initPromise) {
    initPromise = (async () => {
      if (adapter.mode === "postgres") {
        // Fast path: check if tables, columns, and occupations are already provisioned
        const check = await adapter.queryOne<{
          has_users: string | null;
          has_occ_rec: string | null;
          has_auth_col: number;
          pw_nullable: string | null;
          occ_cnt: number;
        }>(
          `SELECT
             to_regclass('public.users')::text AS has_users,
             to_regclass('public.occupation_records')::text AS has_occ_rec,
             (SELECT COUNT(*)::int FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'auth_user_id') AS has_auth_col,
             (SELECT is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'password_hash') AS pw_nullable,
             CASE WHEN to_regclass('public.occupations') IS NOT NULL THEN (SELECT COUNT(*)::int FROM occupations) ELSE 0 END AS occ_cnt`
        );

        if (
          check?.has_users &&
          check?.has_occ_rec &&
          Number(check.has_auth_col) > 0 &&
          check.pw_nullable === "YES" &&
          Number(check.occ_cnt) >= Object.keys(OCCUPATION_CONFIGS).length
        ) {
          return;
        }
      }

      for (const stmt of SCHEMA_STATEMENTS) {
        await adapter.execScript(stmt);
      }

      // Safe idempotent migration for existing SQLite or Postgres databases
      if (adapter.mode === "sqlite") {
        const cols = await adapter.query<{ name: string }>("PRAGMA table_info(users)");
        if (!cols.some((c) => c.name === "auth_user_id")) {
          await adapter.execScript("ALTER TABLE users ADD COLUMN auth_user_id TEXT;");
        }
        await adapter.execScript(
          "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_auth_user_id ON users(auth_user_id);"
        );
      } else {
        await adapter.execScript("ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_user_id TEXT;");
        await adapter.execScript(
          "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_auth_user_id ON users(auth_user_id);"
        );
        await adapter.execScript("ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;");
      }

      for (const cfg of Object.values(OCCUPATION_CONFIGS)) {
        const existing = await adapter.queryOne<{ id: string }>(
          "SELECT id FROM occupations WHERE id = ?",
          [cfg.id]
        );
        if (!existing) {
          await adapter.execute(
            "INSERT INTO occupations (id, label, description, default_features_json) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING",
            [cfg.id, cfg.label, cfg.description, JSON.stringify(cfg.navItems)]
          );
        }
      }
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
  return adapter;
}
