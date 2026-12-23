import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import type { Wallet } from "@/lib/types";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = await getDb();
  const wallets = await db.query<Wallet>(
    "SELECT * FROM wallets WHERE user_id = ? ORDER BY is_default DESC, created_at ASC",
    [user.id]
  );
  return NextResponse.json({ wallets });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const db = await getDb();
    const now = new Date().toISOString();

    // Transfer funds between two wallets (e.g. ATM cash withdrawal or online top-up)
    if (body.action === "transfer") {
      const fromId = String(body.fromWalletId || "");
      const toId = String(body.toWalletId || "");
      const amount = Number(body.amount);

      if (!fromId || !toId || fromId === toId || !Number.isFinite(amount) || amount <= 0) {
        return NextResponse.json({ error: "Invalid transfer details." }, { status: 400 });
      }

      const fromW = await db.queryOne<Wallet>(
        "SELECT * FROM wallets WHERE id = ? AND user_id = ?",
        [fromId, user.id]
      );
      const toW = await db.queryOne<Wallet>(
        "SELECT * FROM wallets WHERE id = ? AND user_id = ?",
        [toId, user.id]
      );
      if (!fromW || !toW) {
        return NextResponse.json({ error: "Wallet not found." }, { status: 404 });
      }

      await db.execute("UPDATE wallets SET balance = balance - ? WHERE id = ? AND user_id = ?", [
        amount,
        fromId,
        user.id,
      ]);
      await db.execute("UPDATE wallets SET balance = balance + ? WHERE id = ? AND user_id = ?", [
        amount,
        toId,
        user.id,
      ]);

      return NextResponse.json({ ok: true });
    }

    const name = String(body.name || "").trim();
    const type = String(body.type || "online");
    const payment_channel = type === "cash" || type === "piggy_bank" ? "cash" : body.payment_channel === "cash" ? "cash" : "online";
    const balance = Number(body.balance || 0);
    const currency = String(body.currency || "INR").toUpperCase();
    const scope = body.scope === "business" || body.scope === "family" ? body.scope : "personal";

    if (!name || !Number.isFinite(balance)) {
      return NextResponse.json({ error: "Wallet name and numeric balance are required." }, { status: 400 });
    }

    const id = crypto.randomUUID();
    await db.execute(
      `INSERT INTO wallets (id, user_id, name, type, payment_channel, balance, currency, scope, is_default, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [id, user.id, name, type, payment_channel, balance, currency, scope, now]
    );

    const wallet = await db.queryOne<Wallet>("SELECT * FROM wallets WHERE id = ?", [id]);
    return NextResponse.json({ wallet }, { status: 201 });
  } catch (err) {
    console.error("Wallet POST error:", err);
    return NextResponse.json({ error: "Failed to save wallet." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const id = String(body.id || "");
    const db = await getDb();
    const existing = await db.queryOne<Wallet>(
      "SELECT * FROM wallets WHERE id = ? AND user_id = ?",
      [id, user.id]
    );
    if (!existing) return NextResponse.json({ error: "Wallet not found." }, { status: 404 });

    const name = body.name !== undefined ? String(body.name).trim() : existing.name;
    const balance = body.balance !== undefined ? Number(body.balance) : existing.balance;
    const payment_channel =
      body.payment_channel === "cash" || body.payment_channel === "online"
        ? body.payment_channel
        : existing.payment_channel;

    await db.execute(
      "UPDATE wallets SET name = ?, balance = ?, payment_channel = ? WHERE id = ? AND user_id = ?",
      [name, balance, payment_channel, id, user.id]
    );

    const updated = await db.queryOne<Wallet>("SELECT * FROM wallets WHERE id = ?", [id]);
    return NextResponse.json({ wallet: updated });
  } catch (err) {
    console.error("Wallet PATCH error:", err);
    return NextResponse.json({ error: "Failed to update wallet." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Wallet id required." }, { status: 400 });

  const db = await getDb();
  const countRow = await db.queryOne<{ cnt: number }>(
    "SELECT COUNT(*) AS cnt FROM wallets WHERE user_id = ?",
    [user.id]
  );
  if (Number(countRow?.cnt ?? 0) <= 1) {
    return NextResponse.json({ error: "You must keep at least one wallet." }, { status: 400 });
  }

  await db.execute("DELETE FROM wallets WHERE id = ? AND user_id = ?", [id, user.id]);
  return NextResponse.json({ ok: true });
}
