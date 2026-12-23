import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import type { SavingsGoal } from "@/lib/types";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const name = String(body.name || "").trim();
    const target_amount = Number(body.target_amount);
    const current_amount = Number(body.current_amount || 0);
    const target_date = String(body.target_date || new Date(Date.now() + 90 * 86400_000).toISOString().slice(0, 10));
    const icon = String(body.icon || "Target");
    const color = String(body.color || "#2563EB");
    const reward_badge = body.reward_badge ? String(body.reward_badge).trim() : null;

    if (!name || !Number.isFinite(target_amount) || target_amount <= 0) {
      return NextResponse.json({ error: "Goal name and positive target amount required." }, { status: 400 });
    }

    const db = await getDb();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await db.execute(
      `INSERT INTO savings_goals (id, user_id, name, target_amount, current_amount, target_date, icon, color, reward_badge, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, user.id, name, target_amount, current_amount, target_date, icon, color, reward_badge, now]
    );

    const goal = await db.queryOne<SavingsGoal>("SELECT * FROM savings_goals WHERE id = ?", [id]);
    return NextResponse.json({ goal }, { status: 201 });
  } catch (err) {
    console.error("Goal POST error:", err);
    return NextResponse.json({ error: "Failed to create savings goal." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const id = String(body.id || "");
    const db = await getDb();
    const existing = await db.queryOne<SavingsGoal>(
      "SELECT * FROM savings_goals WHERE id = ? AND user_id = ?",
      [id, user.id]
    );
    if (!existing) return NextResponse.json({ error: "Goal not found." }, { status: 404 });

    const name = body.name !== undefined ? String(body.name).trim() : existing.name;
    const target_amount =
      body.target_amount !== undefined ? Number(body.target_amount) : existing.target_amount;
    const target_date = body.target_date !== undefined ? String(body.target_date) : existing.target_date;
    const color = body.color !== undefined ? String(body.color) : existing.color;

    await db.execute(
      "UPDATE savings_goals SET name = ?, target_amount = ?, target_date = ?, color = ? WHERE id = ? AND user_id = ?",
      [name, target_amount, target_date, color, id, user.id]
    );

    const updated = await db.queryOne<SavingsGoal>("SELECT * FROM savings_goals WHERE id = ?", [id]);
    return NextResponse.json({ goal: updated });
  } catch (err) {
    console.error("Goal PATCH error:", err);
    return NextResponse.json({ error: "Failed to update goal." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Goal id required." }, { status: 400 });

  const db = await getDb();
  await db.execute("DELETE FROM goal_contributions WHERE goal_id = ? AND user_id = ?", [id, user.id]);
  await db.execute("DELETE FROM savings_goals WHERE id = ? AND user_id = ?", [id, user.id]);
  return NextResponse.json({ ok: true });
}
