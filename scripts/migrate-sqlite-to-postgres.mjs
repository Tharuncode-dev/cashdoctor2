/**
 * CashDoctor SQLite -> Supabase PostgreSQL Migration Script
 *
 * Usage:
 *   node scripts/migrate-sqlite-to-postgres.mjs --dry-run
 *   node scripts/migrate-sqlite-to-postgres.mjs
 *
 * Reads DATABASE_URL from process.env or .env.local.
 * Opens .data/cashdoctor.db in read-only mode (never modifies SQLite or backup).
 * Uses a single PostgreSQL transaction + ON CONFLICT DO NOTHING for idempotency.
 */

import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Pool } from "pg";

function loadDatabaseUrl() {
  if (process.env.DATABASE_URL?.trim()) {
    return process.env.DATABASE_URL.trim();
  }
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return "";

  let resolved = "";
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^\s*(?:export\s+)?DATABASE_URL\s*=\s*(.+)\s*$/);
    if (!m) continue;
    const raw = m[1].trim();
    if (raw.startsWith('"') || raw.startsWith("'")) {
      const quote = raw[0];
      const endIdx = raw.indexOf(quote, 1);
      resolved = endIdx > 0 ? raw.slice(1, endIdx) : raw.slice(1);
    } else {
      resolved = raw.replace(/\s+#.*$/, "").trim();
    }
  }
  return resolved;
}

// Ordered strictly by parent -> child foreign-key dependencies
const TABLE_SPECS = [
  {
    name: "occupations",
    columns: ["id", "label", "description", "default_features_json"],
  },
  {
    name: "users",
    columns: [
      "id",
      "auth_user_id",
      "email",
      "password_hash",
      "name",
      "occupation",
      "is_demo",
      "created_at",
    ],
  },
  {
    name: "sessions",
    columns: ["id", "user_id", "token_hash", "expires_at", "created_at"],
  },
  {
    name: "password_resets",
    columns: ["id", "user_id", "token", "expires_at", "used"],
  },
  {
    name: "user_profiles",
    columns: [
      "user_id",
      "currency",
      "theme",
      "monthly_income_target",
      "daily_spend_limit",
      "monthly_budget_limit",
      "tax_reserve_percent",
      "kids_pin",
      "parent_user_id",
      "parent_approval_threshold",
      "avatar_color",
      "phone",
      "updated_at",
    ],
  },
  {
    name: "wallets",
    columns: [
      "id",
      "user_id",
      "name",
      "type",
      "payment_channel",
      "balance",
      "currency",
      "scope",
      "is_default",
      "created_at",
    ],
  },
  {
    name: "categories",
    columns: [
      "id",
      "user_id",
      "name",
      "type",
      "icon",
      "color",
      "occupation_tag",
      "is_default",
    ],
  },
  {
    name: "transactions",
    columns: [
      "id",
      "user_id",
      "title",
      "amount",
      "type",
      "category_id",
      "category_name",
      "date",
      "payment_method",
      "payment_channel",
      "wallet_id",
      "notes",
      "scope",
      "receipt_data_url",
      "member_name",
      "project_name",
      "approval_status",
      "sync_status",
      "created_at",
    ],
  },
  {
    name: "budgets",
    columns: [
      "id",
      "user_id",
      "name",
      "period",
      "category_id",
      "category_name",
      "amount_limit",
      "month_key",
      "alert_threshold",
      "created_at",
    ],
  },
  {
    name: "savings_goals",
    columns: [
      "id",
      "user_id",
      "name",
      "target_amount",
      "current_amount",
      "target_date",
      "icon",
      "color",
      "reward_badge",
      "created_at",
    ],
  },
  {
    name: "goal_contributions",
    columns: [
      "id",
      "goal_id",
      "user_id",
      "amount",
      "wallet_id",
      "note",
      "date",
      "created_at",
    ],
  },
  {
    name: "recurring_transactions",
    columns: [
      "id",
      "user_id",
      "title",
      "amount",
      "type",
      "kind",
      "category_name",
      "payment_method",
      "wallet_id",
      "frequency",
      "next_due_date",
      "active",
      "remaining_installments",
      "created_at",
    ],
  },
  {
    name: "reminders",
    columns: [
      "id",
      "user_id",
      "title",
      "amount",
      "due_date",
      "kind",
      "status",
      "notes",
      "created_at",
    ],
  },
  {
    name: "family_groups",
    columns: ["id", "owner_user_id", "name", "shared_budget", "created_at"],
  },
  {
    name: "family_members",
    columns: [
      "id",
      "group_id",
      "user_id",
      "member_name",
      "role",
      "monthly_allowance",
      "linked_email",
      "created_at",
    ],
  },
  {
    name: "notifications",
    columns: [
      "id",
      "user_id",
      "title",
      "message",
      "level",
      "is_read",
      "created_at",
    ],
  },
  {
    name: "occupation_records",
    columns: [
      "id",
      "user_id",
      "record_type",
      "title",
      "party_name",
      "amount",
      "status",
      "meta_json",
      "date",
      "created_at",
    ],
  },
];

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const sqlitePath = path.join(process.cwd(), ".data", "cashdoctor.db");

  if (!fs.existsSync(sqlitePath)) {
    throw new Error(`SQLite database not found at ${sqlitePath}`);
  }

  const tableRows = new Map();
  let totalSourceRows = 0;

  const sqlite = new DatabaseSync(sqlitePath, { readOnly: true });
  try {
    for (const spec of TABLE_SPECS) {
      const colList = spec.columns.join(", ");
      const rows = sqlite.prepare(`SELECT ${colList} FROM ${spec.name}`).all();
      tableRows.set(spec.name, rows);
      totalSourceRows += rows.length;
    }
  } finally {
    sqlite.close();
  }

  console.log(`Source SQLite (.data/cashdoctor.db): ${totalSourceRows} total rows across 17 tables.`);

  if (dryRun) {
    for (const spec of TABLE_SPECS) {
      console.log(`  [dry-run] ${spec.name}: ${tableRows.get(spec.name).length} rows`);
    }
    console.log("Dry run complete. No PostgreSQL writes performed.");
    return;
  }

  const databaseUrl = loadDatabaseUrl();
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL is missing. Set DATABASE_URL in .env.local or environment before running."
    );
  }

  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: false },
  });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    for (const spec of TABLE_SPECS) {
      const rows = tableRows.get(spec.name);
      const colList = spec.columns.join(", ");
      const placeholders = spec.columns.map((_, i) => `$${i + 1}`).join(", ");
      const insertSql = `INSERT INTO ${spec.name} (${colList}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`;

      let inserted = 0;
      for (const row of rows) {
        const values = spec.columns.map((col) => (row[col] === undefined ? null : row[col]));
        const res = await client.query(insertSql, values);
        inserted += res.rowCount ?? 0;
      }

      const countRes = await client.query(`SELECT COUNT(*)::int AS cnt FROM ${spec.name}`);
      const pgCount = countRes.rows[0].cnt;
      console.log(
        `  ${spec.name}: source=${rows.length}, inserted=${inserted}, skipped=${rows.length - inserted}, pg_total=${pgCount}`
      );
    }

    await client.query("COMMIT");
    console.log("Migration committed successfully.");
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch (rbErr) {
      console.error("Rollback failed:", rbErr);
    }
    console.error("Migration rolled back due to error:", err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
