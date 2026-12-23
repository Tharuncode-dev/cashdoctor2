import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getPaymentChannel } from "@/lib/occupations";
import type { PaymentMethod, RecurringTransaction } from "@/lib/types";

function advanceDate(isoDate: string, frequency: string): string {
  const d = new Date(isoDate + "T00:00:00Z");
  if (frequency === "daily") d.setUTCDate(d.getUTCDate() + 1);
  else if (frequency === "weekly") d.setUTCDate(d.getUTCDate() + 7);
  else if (frequency === "yearly") d.setUTCFullYear(d.getUTCFullYear() + 1);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString().slice(0, 10);
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const title = String(body.title || "").trim();
    const amount = Number(body.amount);
    const type = body.type === "income" ? "income" : "expense";
    const kind = body.kind || "recurring";
    const category_name = String(body.category_name || "Bills");
    const payment_method: PaymentMethod = body.payment_method || "UPI";
    const wallet_id = String(body.wallet_id || "");
    const frequency = body.frequency || "monthly";
    const next_due_date = String(body.next_due_date || new Date().toISOString().slice(0, 10));
    const remaining_installments =
      body.remaining_installments !== undefined && body.remaining_installments !== ""
        ? Number(body.remaining_installments)
        : null;

    if (!title || !Number.isFinite(amount) || amount <= 0 || !wallet_id) {
      return NextResponse.json({ error: "Title, amount, and wallet are required." }, { status: 400 });
    }

    const db = await getDb();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await db.execute(
      `INSERT INTO recurring_transactions (id, user_id, title, amount, type, kind, category_name, payment_method, wallet_id, frequency, next_due_date, active, remaining_installments, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      [id, user.id, title, amount, type, kind, category_name, payment_method, wallet_id, frequency, next_due_date, remaining_installments, now]
    );

    const item = await db.queryOne<RecurringTransaction>(
      "SELECT * FROM recurring_transactions WHERE id = ?",
      [id]
    );
    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    console.error("Recurring POST error:", err);
    return NextResponse.json({ error: "Failed to save recurring rule." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const id = String(body.id || "");
    const db = await getDb();
    const item = await db.queryOne<RecurringTransaction>(
      "SELECT * FROM recurring_transactions WHERE id = ? AND user_id = ?",
      [id, user.id]
    );
    if (!item) return NextResponse.json({ error: "Recurring item not found." }, { status: 404 });

    if (body.action === "processNow") {
      const now = new Date().toISOString();
      const today = now.slice(0, 10);
      const channel = getPaymentChannel(item.payment_method);
      await db.execute(
        `INSERT INTO transactions
         (id, user_id, title, amount, type, category_id, category_name, date, payment_method, payment_channel, wallet_id, notes, scope, receipt_data_url, member_name, project_name, approval_status, sync_status, created_at)
         VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, 'personal', NULL, NULL, NULL, 'approved', 'synced', ?)`,
        [
          crypto.randomUUID(),
          user.id,
          item.title,
          item.amount,
          item.type,
          item.category_name,
          today,
          item.payment_method,
          channel,
          item.wallet_id,
          `Processed from ${item.kind} schedule`,
          now,
        ]
      );
      const delta = item.type === "income" ? item.amount : -item.amount;
      await db.execute("UPDATE wallets SET balance = balance + ? WHERE id = ? AND user_id = ?", [
        delta,
        item.wallet_id,
        user.id,
      ]);

      const nextDate = advanceDate(item.next_due_date, item.frequency);
      const nextInstallments =
        item.remaining_installments !== null ? Math.max(0, item.remaining_installments - 1) : null;
      const nextActive = nextInstallments === 0 ? 0 : item.active;

      await db.execute(
        "UPDATE recurring_transactions SET next_due_date = ?, remaining_installments = ?, active = ? WHERE id = ? AND user_id = ?",
        [nextDate, nextInstallments, nextActive, id, user.id]
      );

      const updated = await db.queryOne<RecurringTransaction>(
        "SELECT * FROM recurring_transactions WHERE id = ?",
        [id]
      );
      return NextResponse.json({ item: updated });
    }

    const active = body.active !== undefined ? (body.active ? 1 : 0) : item.active;
    await db.execute("UPDATE recurring_transactions SET active = ? WHERE id = ? AND user_id = ?", [
      active,
      id,
      user.id,
    ]);
    const updated = await db.queryOne<RecurringTransaction>(
      "SELECT * FROM recurring_transactions WHERE id = ?",
      [id]
    );
    return NextResponse.json({ item: updated });
  } catch (err) {
    console.error("Recurring PATCH error:", err);
    return NextResponse.json({ error: "Failed to update recurring rule." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Id required." }, { status: 400 });

  const db = await getDb();
  await db.execute("DELETE FROM recurring_transactions WHERE id = ? AND user_id = ?", [id, user.id]);
  return NextResponse.json({ ok: true });
}
