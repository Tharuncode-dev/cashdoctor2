import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { checkBudgetAndLimitAlerts } from "@/lib/data";
import { getDb } from "@/lib/db";
import { getPaymentChannel } from "@/lib/occupations";
import type { PaymentMethod, Transaction, TransactionScope, TransactionType, UserProfile } from "@/lib/types";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const db = await getDb();
  const existing = await db.queryOne<Transaction>(
    "SELECT * FROM transactions WHERE id = ? AND user_id = ?",
    [id, user.id]
  );

  if (!existing) {
    return NextResponse.json({ error: "Transaction not found." }, { status: 404 });
  }

  try {
    const body = await request.json();

    // Parent approval/rejection action for Kids Mode
    if (body.action === "parent_approve" || body.action === "parent_reject") {
      const profile = await db.queryOne<UserProfile>(
        "SELECT * FROM user_profiles WHERE user_id = ?",
        [user.id]
      );
      const expectedPin = profile?.kids_pin || "1234";
      if (String(body.parentPin || "") !== expectedPin) {
        return NextResponse.json({ error: "Invalid parent PIN." }, { status: 403 });
      }

      if (existing.approval_status !== "pending_parent") {
        return NextResponse.json({ error: "Transaction is not awaiting approval." }, { status: 400 });
      }

      const nextStatus = body.action === "parent_approve" ? "approved" : "rejected";
      await db.execute("UPDATE transactions SET approval_status = ? WHERE id = ? AND user_id = ?", [
        nextStatus,
        id,
        user.id,
      ]);

      if (nextStatus === "approved") {
        const delta = existing.type === "income" ? existing.amount : -existing.amount;
        await db.execute("UPDATE wallets SET balance = balance + ? WHERE id = ? AND user_id = ?", [
          delta,
          existing.wallet_id,
          user.id,
        ]);
      }

      const updated = await db.queryOne<Transaction>("SELECT * FROM transactions WHERE id = ?", [id]);
      return NextResponse.json({ transaction: updated });
    }

    // Standard edit: reverse old wallet delta if approved, apply new wallet delta
    if (existing.approval_status === "approved") {
      const reverseDelta = existing.type === "income" ? -existing.amount : existing.amount;
      await db.execute("UPDATE wallets SET balance = balance + ? WHERE id = ? AND user_id = ?", [
        reverseDelta,
        existing.wallet_id,
        user.id,
      ]);
    }

    const title = body.title !== undefined ? String(body.title).trim() : existing.title;
    const amount = body.amount !== undefined ? Number(body.amount) : existing.amount;
    const type: TransactionType =
      body.type === "income" || body.type === "expense" ? body.type : existing.type;
    const category_name =
      body.category_name !== undefined ? String(body.category_name).trim() : existing.category_name;
    const date = body.date !== undefined ? String(body.date).slice(0, 10) : existing.date;
    const payment_method: PaymentMethod = body.payment_method || existing.payment_method;
    const payment_channel = getPaymentChannel(payment_method);
    const wallet_id = body.wallet_id || existing.wallet_id;
    const notes = body.notes !== undefined ? String(body.notes) : existing.notes;
    const scope: TransactionScope =
      body.scope === "business" || body.scope === "family" || body.scope === "personal"
        ? body.scope
        : existing.scope;
    const member_name = body.member_name !== undefined ? body.member_name : existing.member_name;
    const project_name = body.project_name !== undefined ? body.project_name : existing.project_name;

    if (!title || !Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "Invalid title or amount." }, { status: 400 });
    }

    await db.execute(
      `UPDATE transactions
       SET title = ?, amount = ?, type = ?, category_name = ?, date = ?, payment_method = ?, payment_channel = ?, wallet_id = ?, notes = ?, scope = ?, member_name = ?, project_name = ?
       WHERE id = ? AND user_id = ?`,
      [
        title,
        amount,
        type,
        category_name,
        date,
        payment_method,
        payment_channel,
        wallet_id,
        notes,
        scope,
        member_name,
        project_name,
        id,
        user.id,
      ]
    );

    if (existing.approval_status === "approved") {
      const applyDelta = type === "income" ? amount : -amount;
      await db.execute("UPDATE wallets SET balance = balance + ? WHERE id = ? AND user_id = ?", [
        applyDelta,
        wallet_id,
        user.id,
      ]);
      if (type === "expense") {
        await checkBudgetAndLimitAlerts(user.id, date, category_name);
      }
    }

    const updated = await db.queryOne<Transaction>("SELECT * FROM transactions WHERE id = ?", [id]);
    return NextResponse.json({ transaction: updated });
  } catch (err) {
    console.error("Update transaction error:", err);
    return NextResponse.json({ error: "Failed to update transaction." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const db = await getDb();
  const existing = await db.queryOne<Transaction>(
    "SELECT * FROM transactions WHERE id = ? AND user_id = ?",
    [id, user.id]
  );

  if (!existing) {
    return NextResponse.json({ error: "Transaction not found." }, { status: 404 });
  }

  if (existing.approval_status === "approved") {
    const reverseDelta = existing.type === "income" ? -existing.amount : existing.amount;
    await db.execute("UPDATE wallets SET balance = balance + ? WHERE id = ? AND user_id = ?", [
      reverseDelta,
      existing.wallet_id,
      user.id,
    ]);
  }

  await db.execute("DELETE FROM transactions WHERE id = ? AND user_id = ?", [id, user.id]);
  return NextResponse.json({ ok: true });
}
