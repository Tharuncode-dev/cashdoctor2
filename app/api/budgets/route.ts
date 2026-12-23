import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import type { Budget } from "@/lib/types";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const name = String(body.name || "").trim();
    const period = body.period === "weekly" ? "weekly" : "monthly";
    const category_name = body.category_name ? String(body.category_name).trim() : null;
    const category_id = body.category_id ? String(body.category_id) : null;
    const amount_limit = Number(body.amount_limit);
    const alert_threshold = Number(body.alert_threshold ?? 80);
    const month_key = String(body.month_key || new Date().toISOString().slice(0, 7));

    if (!name || !Number.isFinite(amount_limit) || amount_limit <= 0) {
      return NextResponse.json({ error: "Budget name and positive limit required." }, { status: 400 });
    }

    const db = await getDb();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await db.execute(
      `INSERT INTO budgets (id, user_id, name, period, category_id, category_name, amount_limit, month_key, alert_threshold, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, user.id, name, period, category_id, category_name, amount_limit, month_key, alert_threshold, now]
    );

    if (!category_name && period === "monthly") {
      await db.execute(
        "UPDATE user_profiles SET monthly_budget_limit = ?, updated_at = ? WHERE user_id = ?",
        [amount_limit, now, user.id]
      );
    }

    const budget = await db.queryOne<Budget>("SELECT * FROM budgets WHERE id = ?", [id]);
    return NextResponse.json({ budget }, { status: 201 });
  } catch (err) {
    console.error("Budget POST error:", err);
    return NextResponse.json({ error: "Failed to save budget." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const id = String(body.id || "");
    const db = await getDb();
    const existing = await db.queryOne<Budget>(
      "SELECT * FROM budgets WHERE id = ? AND user_id = ?",
      [id, user.id]
    );
    if (!existing) return NextResponse.json({ error: "Budget not found." }, { status: 404 });

    const name = body.name !== undefined ? String(body.name).trim() : existing.name;
    const amount_limit = body.amount_limit !== undefined ? Number(body.amount_limit) : existing.amount_limit;
    const alert_threshold =
      body.alert_threshold !== undefined ? Number(body.alert_threshold) : existing.alert_threshold;

    await db.execute(
      "UPDATE budgets SET name = ?, amount_limit = ?, alert_threshold = ? WHERE id = ? AND user_id = ?",
      [name, amount_limit, alert_threshold, id, user.id]
    );

    const updated = await db.queryOne<Budget>("SELECT * FROM budgets WHERE id = ?", [id]);
    return NextResponse.json({ budget: updated });
  } catch (err) {
    console.error("Budget PATCH error:", err);
    return NextResponse.json({ error: "Failed to update budget." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Budget id required." }, { status: 400 });

  const db = await getDb();
  await db.execute("DELETE FROM budgets WHERE id = ? AND user_id = ?", [id, user.id]);
  return NextResponse.json({ ok: true });
}
