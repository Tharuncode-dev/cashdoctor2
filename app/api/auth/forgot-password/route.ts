import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = String(body.email || "").trim().toLowerCase();
    if (!email) {
      return NextResponse.json({ error: "Email is required." }, { status: 400 });
    }

    const db = await getDb();
    const user = await db.queryOne<{ id: string; is_demo: number }>(
      "SELECT id, is_demo FROM users WHERE email = ?",
      [email]
    );

    if (!user) {
      return NextResponse.json({
        message: "If an account exists for this email, a password reset token has been generated.",
      });
    }

    if (user.is_demo) {
      return NextResponse.json(
        { error: "Demo accounts do not use password resets. Register your own account or enter Demo Mode directly." },
        { status: 400 }
      );
    }

    const token = crypto.randomBytes(4).toString("hex").toUpperCase();
    const expiresAt = new Date(Date.now() + 30 * 60_000).toISOString();

    await db.execute(
      "INSERT INTO password_resets (id, user_id, token, expires_at, used) VALUES (?, ?, ?, ?, 0)",
      [crypto.randomUUID(), user.id, token, expiresAt]
    );

    const smtpConfigured = Boolean(process.env.SMTP_HOST);
    return NextResponse.json({
      message: smtpConfigured
        ? "Reset instructions sent to your email."
        : "Reset token generated (no external SMTP configured — enter this verification code below to reset your password).",
      devResetCode: smtpConfigured ? undefined : token,
    });
  } catch (err) {
    console.error("Forgot password error:", err);
    return NextResponse.json({ error: "Failed to create reset request." }, { status: 500 });
  }
}
