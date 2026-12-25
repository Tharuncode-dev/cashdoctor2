import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { User as SupabaseAuthUser } from "@supabase/supabase-js";
import { createClient as createSupabaseServerClient } from "@/db/utils/supabase/server";
import { getDb } from "./db";
import { OCCUPATION_CONFIGS } from "./occupations";
import { seedUserDefaults } from "./seed";
import type { OccupationId, User } from "./types";

const SESSION_COOKIE_NAME = "cd_session";
const SESSION_TTL_DAYS = 14;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const expected = Buffer.from(keyHex, "hex");
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function hashToken(token: string): string {
  const secret = process.env.AUTH_SECRET || "cashdoctor-local-session-secret";
  return crypto.createHmac("sha256", secret).update(token).digest("hex");
}

export async function createSession(userId: string): Promise<string> {
  const db = await getDb();
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_DAYS * 86400_000).toISOString();

  await db.execute(
    "INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)",
    [crypto.randomUUID(), userId, tokenHash, expiresAt, now.toISOString()]
  );

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_DAYS * 86400,
  });

  return rawToken;
}

export async function clearSession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (rawToken) {
    const db = await getDb();
    await db.execute("DELETE FROM sessions WHERE token_hash = ?", [hashToken(rawToken)]);
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function resolveOrProvisionSupabaseUser(
  supabaseUser: SupabaseAuthUser,
  overrides?: { name?: string; occupation?: string; currency?: string }
): Promise<User | null> {
  const email = (supabaseUser.email || "").trim().toLowerCase();
  if (!email) return null;

  const db = await getDb();

  // 1. Check by linked Supabase Auth user ID first
  const byAuthId = await db.queryOne<User>(
    "SELECT id, auth_user_id, email, name, occupation, is_demo, created_at FROM users WHERE auth_user_id = ?",
    [supabaseUser.id]
  );
  if (byAuthId) {
    return { ...byAuthId, is_demo: Number(byAuthId.is_demo) };
  }

  // 2. Check by email to preserve and link any existing CashDoctor user record
  const byEmail = await db.queryOne<User>(
    "SELECT id, auth_user_id, email, name, occupation, is_demo, created_at FROM users WHERE TRIM(LOWER(email)) = LOWER(?)",
    [email]
  );
  if (byEmail) {
    if (byEmail.auth_user_id !== supabaseUser.id) {
      await db.execute("UPDATE users SET auth_user_id = ? WHERE id = ?", [
        supabaseUser.id,
        byEmail.id,
      ]);
    }
    await seedUserDefaults(byEmail.id, byEmail.occupation, byEmail.name);
    return { ...byEmail, auth_user_id: supabaseUser.id, is_demo: Number(byEmail.is_demo) };
  }

  // 3. Provision a brand-new CashDoctor user record & defaults (race-safe with ON CONFLICT DO NOTHING)
  const meta = (supabaseUser.user_metadata || {}) as Record<string, unknown>;
  const rawOcc = String(overrides?.occupation || meta.occupation || "salaried") as OccupationId;
  const occupation: OccupationId = OCCUPATION_CONFIGS[rawOcc] ? rawOcc : "salaried";
  const displayName =
    String(overrides?.name || meta.name || email.split("@")[0] || "CashDoctor User").trim() ||
    "CashDoctor User";
  const currency = String(overrides?.currency || meta.currency || "INR").toUpperCase();
  const now = new Date().toISOString();

  await db.execute(
    `INSERT INTO users (id, auth_user_id, email, password_hash, name, occupation, is_demo, created_at)
     VALUES (?, ?, ?, '', ?, ?, 0, ?)
     ON CONFLICT DO NOTHING`,
    [supabaseUser.id, supabaseUser.id, email, displayName, occupation, now]
  );

  const provisioned = await db.queryOne<User>(
    "SELECT id, auth_user_id, email, name, occupation, is_demo, created_at FROM users WHERE auth_user_id = ? OR TRIM(LOWER(email)) = LOWER(?)",
    [supabaseUser.id, email]
  );
  if (!provisioned) {
    throw new Error("User record could not be loaded after provisioning.");
  }

  if (!provisioned.auth_user_id) {
    await db.execute("UPDATE users SET auth_user_id = ? WHERE id = ?", [
      supabaseUser.id,
      provisioned.id,
    ]);
    provisioned.auth_user_id = supabaseUser.id;
  }

  await seedUserDefaults(provisioned.id, provisioned.occupation, provisioned.name, currency);

  return {
    ...provisioned,
    is_demo: Number(provisioned.is_demo),
  };
}

export async function getCurrentUser(): Promise<User | null> {
  // Prefer verified Supabase Auth session when present
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    try {
      const supabase = await createSupabaseServerClient();
      const {
        data: { user: supabaseUser },
      } = await supabase.auth.getUser();

      if (supabaseUser && (supabaseUser.email_confirmed_at || supabaseUser.confirmed_at)) {
        const resolved = await resolveOrProvisionSupabaseUser(supabaseUser);
        if (resolved) return resolved;
      }
    } catch {
      // Fall back to existing custom/demo session cookie
    }
  }

  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const db = await getDb();
  const tokenHash = hashToken(rawToken);
  const row = await db.queryOne<{
    id: string;
    auth_user_id: string | null;
    email: string;
    name: string;
    occupation: User["occupation"];
    is_demo: number;
    created_at: string;
    expires_at: string;
  }>(
    `SELECT u.id, u.auth_user_id, u.email, u.name, u.occupation, u.is_demo, u.created_at, s.expires_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?`,
    [tokenHash]
  );

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await db.execute("DELETE FROM sessions WHERE token_hash = ?", [tokenHash]);
    return null;
  }

  return {
    id: row.id,
    auth_user_id: row.auth_user_id,
    email: row.email,
    name: row.name,
    occupation: row.occupation,
    is_demo: Number(row.is_demo),
    created_at: row.created_at,
  };
}
