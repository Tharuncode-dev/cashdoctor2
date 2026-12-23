import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = String(body.email || "").trim().toLowerCase();
    const code = String(body.code || "").trim().toUpperCase();
    const newPassword = String(body.newPassword || "");

    if (!email || !code || newPassword.length < 6) {
      return NextResponse.json(
        { error: "Email, reset code, and a new password (min 6 characters) are required." },
        { status: 400 }
      );
    }

    const db = await getDb();
    const row = await db.queryOne<{
      id: string;
      user_id: string;
      expires_at: string;
      used: number;
    }>(
      `SELECT pr.id, pr.user_id, pr.expires_at, pr.used
       FROM password_resets pr
       JOIN users u ON u.id = pr.user_id
       WHERE u.email = ? AND pr.token = ? AND pr.used = 0
       ORDER BY pr.expires_at DESC
       LIMIT 1`,
      [email, code]
    );

    if (!row || new Date(row.expires_at).getTime() < Date.now()) {
      return NextResponse.json({ error: "Invalid or expired reset code." }, { status: 400 });
    }

    await db.execute("UPDATE users SET password_hash = ? WHERE id = ?", [
      hashPassword(newPassword),
      row.user_id,
    ]);
    await db.execute("UPDATE password_resets SET used = 1 WHERE id = ?", [row.id]);
    await db.execute("DELETE FROM sessions WHERE user_id = ?", [row.user_id]);

    return NextResponse.json({ message: "Password updated successfully. You can now sign in." });
  } catch (err) {
    console.error("Reset password error:", err);
    return NextResponse.json({ error: "Failed to reset password." }, { status: 500 });
  }
}
