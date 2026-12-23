import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const db = await getDb();
    if (body.action === "markAllRead") {
      await db.execute("UPDATE notifications SET is_read = 1 WHERE user_id = ?", [user.id]);
    } else if (body.id) {
      await db.execute("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?", [
        String(body.id),
        user.id,
      ]);
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to update notifications." }, { status: 500 });
  }
}
