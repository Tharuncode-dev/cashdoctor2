import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import type { Reminder } from "@/lib/types";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const title = String(body.title || "").trim();
    const amount = Number(body.amount || 0);
    const due_date = String(body.due_date || new Date().toISOString().slice(0, 10));
    const kind = body.kind || "bill";
    const notes = String(body.notes || "").trim();

    if (!title) return NextResponse.json({ error: "Reminder title is required." }, { status: 400 });

    const db = await getDb();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await db.execute(
      `INSERT INTO reminders (id, user_id, title, amount, due_date, kind, status, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
      [id, user.id, title, amount, due_date, kind, notes, now]
    );
    const reminder = await db.queryOne<Reminder>("SELECT * FROM reminders WHERE id = ?", [id]);
    return NextResponse.json({ reminder }, { status: 201 });
  } catch (err) {
    console.error("Reminder POST error:", err);
    return NextResponse.json({ error: "Failed to save reminder." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const id = String(body.id || "");
    const status = body.status || "paid";
    const db = await getDb();
    await db.execute("UPDATE reminders SET status = ? WHERE id = ? AND user_id = ?", [
      status,
      id,
      user.id,
    ]);
    const reminder = await db.queryOne<Reminder>("SELECT * FROM reminders WHERE id = ?", [id]);
    return NextResponse.json({ reminder });
  } catch (err) {
    console.error("Reminder PATCH error:", err);
    return NextResponse.json({ error: "Failed to update reminder." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Id required." }, { status: 400 });

  const db = await getDb();
  await db.execute("DELETE FROM reminders WHERE id = ? AND user_id = ?", [id, user.id]);
  return NextResponse.json({ ok: true });
}
