import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createSession, hashPassword } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { OCCUPATION_CONFIGS } from "@/lib/occupations";
import { seedUserDefaults } from "@/lib/seed";
import type { OccupationId } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const occupation = String(body.occupation || "salaried") as OccupationId;
    const currency = String(body.currency || "INR").toUpperCase();

    if (!name || !email || password.length < 6) {
      return NextResponse.json(
        { error: "Name, valid email, and password (min 6 characters) are required." },
        { status: 400 }
      );
    }

    if (!OCCUPATION_CONFIGS[occupation]) {
      return NextResponse.json({ error: "Invalid occupation selected." }, { status: 400 });
    }

    const db = await getDb();
    const existing = await db.queryOne<{ id: string }>(
      "SELECT id FROM users WHERE email = ?",
      [email]
    );
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const userId = crypto.randomUUID();
    const now = new Date().toISOString();
    const passwordHash = hashPassword(password);

    await db.execute(
      `INSERT INTO users (id, email, password_hash, name, occupation, is_demo, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?)`,
      [userId, email, passwordHash, name, occupation, now]
    );

    await seedUserDefaults(userId, occupation, name, currency);
    await createSession(userId);

    return NextResponse.json({
      user: {
        id: userId,
        email,
        name,
        occupation,
        is_demo: 0,
        created_at: now,
      },
    });
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json({ error: "Registration failed." }, { status: 500 });
  }
}
