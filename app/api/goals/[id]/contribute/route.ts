import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import type { SavingsGoal } from "@/lib/types";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const db = await getDb();
  const goal = await db.queryOne<SavingsGoal>(
    "SELECT * FROM savings_goals WHERE id = ? AND user_id = ?",
    [id, user.id]
  );
  if (!goal) return NextResponse.json({ error: "Goal not found." }, { status: 404 });

  try {
    const body = await request.json();
    const amount = Number(body.amount);
    const wallet_id = body.wallet_id ? String(body.wallet_id) : null;
    const note = String(body.note || "Goal contribution").trim();
    const deductFromWallet = Boolean(body.deductFromWallet);

    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "Positive contribution amount required." }, { status: 400 });
    }

    const now = new Date().toISOString();
    const date = now.slice(0, 10);

    await db.execute(
      `INSERT INTO goal_contributions (id, goal_id, user_id, amount, wallet_id, note, date, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), id, user.id, amount, wallet_id, note, date, now]
    );

    const newAmount = goal.current_amount + amount;
    await db.execute(
      "UPDATE savings_goals SET current_amount = ? WHERE id = ? AND user_id = ?",
      [newAmount, id, user.id]
    );

    if (deductFromWallet && wallet_id) {
      await db.execute(
        "UPDATE wallets SET balance = balance - ? WHERE id = ? AND user_id = ?",
        [amount, wallet_id, user.id]
      );
    }

    if (newAmount >= goal.target_amount && goal.current_amount < goal.target_amount) {
      await db.execute(
        `INSERT INTO notifications (id, user_id, title, message, level, is_read, created_at)
         VALUES (?, ?, ?, ?, 'success', 0, ?)`,
        [
          crypto.randomUUID(),
          user.id,
          `Goal Reached: ${goal.name}!`,
          `Congratulations! You reached 100% of your ${goal.name} savings goal.`,
          now,
        ]
      );
    }

    const updated = await db.queryOne<SavingsGoal>("SELECT * FROM savings_goals WHERE id = ?", [id]);
    return NextResponse.json({ goal: updated });
  } catch (err) {
    console.error("Goal contribute error:", err);
    return NextResponse.json({ error: "Failed to record contribution." }, { status: 500 });
  }
}
