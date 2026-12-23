import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { checkBudgetAndLimitAlerts } from "@/lib/data";
import { getDb } from "@/lib/db";
import { getPaymentChannel } from "@/lib/occupations";
import type { PaymentMethod, Transaction, TransactionScope, TransactionType, UserProfile } from "@/lib/types";

const VALID_METHODS: PaymentMethod[] = [
  "Cash",
  "UPI",
  "Debit Card",
  "Credit Card",
  "Bank Transfer",
];

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = await getDb();
  const sp = request.nextUrl.searchParams;
  const type = sp.get("type");
  const channel = sp.get("channel");
  const category = sp.get("category");
  const search = sp.get("search")?.trim().toLowerCase();
  const startDate = sp.get("startDate");
  const endDate = sp.get("endDate");

  let sql = "SELECT * FROM transactions WHERE user_id = ?";
  const params: unknown[] = [user.id];

  if (type === "income" || type === "expense") {
    sql += " AND type = ?";
    params.push(type);
  }
  if (channel === "cash" || channel === "online") {
    sql += " AND payment_channel = ?";
    params.push(channel);
  }
  if (category) {
    sql += " AND category_name = ?";
    params.push(category);
  }
  if (startDate) {
    sql += " AND date >= ?";
    params.push(startDate);
  }
  if (endDate) {
    sql += " AND date <= ?";
    params.push(endDate);
  }

  sql += " ORDER BY date DESC, created_at DESC";
  let rows = await db.query<Transaction>(sql, params);

  if (search) {
    rows = rows.filter(
      (r) =>
        r.title.toLowerCase().includes(search) ||
        r.category_name.toLowerCase().includes(search) ||
        r.notes.toLowerCase().includes(search)
    );
  }

  return NextResponse.json({ transactions: rows });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const db = await getDb();
    const now = new Date().toISOString();

    // Bulk import (CSV bank statement or offline sync queue)
    if (Array.isArray(body.items)) {
      const wallets = await db.query<{ id: string; payment_channel: string; scope: string }>(
        "SELECT id, payment_channel, scope FROM wallets WHERE user_id = ?",
        [user.id]
      );
      if (wallets.length === 0) {
        return NextResponse.json({ error: "No wallet found for user." }, { status: 400 });
      }

      let importedCount = 0;
      let skippedDuplicates = 0;

      for (const raw of body.items) {
        const title = String(raw.title || "").trim();
        const amount = Number(raw.amount);
        const type: TransactionType = raw.type === "income" ? "income" : "expense";
        const date = String(raw.date || now.slice(0, 10)).slice(0, 10);
        const method: PaymentMethod = VALID_METHODS.includes(raw.payment_method)
          ? raw.payment_method
          : "Bank Transfer";
        const channel = getPaymentChannel(method);
        const categoryName = String(raw.category_name || "Others").trim();
        const notes = String(raw.notes || "").trim();
        const scope: TransactionScope =
          raw.scope === "business" || raw.scope === "family" ? raw.scope : "personal";

        if (!title || !Number.isFinite(amount) || amount <= 0) continue;

        const dup = await db.queryOne<{ id: string }>(
          `SELECT id FROM transactions
           WHERE user_id = ? AND LOWER(title) = LOWER(?) AND ABS(amount - ?) < 0.001 AND date = ? AND type = ?`,
          [user.id, title, amount, date, type]
        );
        if (dup && !raw.allowDuplicate) {
          skippedDuplicates++;
          continue;
        }

        const matchedWallet =
          wallets.find((w) => w.id === raw.wallet_id) ||
          wallets.find((w) => w.payment_channel === channel) ||
          wallets[0];

        const id = crypto.randomUUID();
        await db.execute(
          `INSERT INTO transactions
           (id, user_id, title, amount, type, category_id, category_name, date, payment_method, payment_channel, wallet_id, notes, scope, receipt_data_url, member_name, project_name, approval_status, sync_status, created_at)
           VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', 'synced', ?)`,
          [
            id,
            user.id,
            title,
            amount,
            type,
            categoryName,
            date,
            method,
            channel,
            matchedWallet.id,
            notes,
            scope,
            raw.receipt_data_url || null,
            raw.member_name || null,
            raw.project_name || null,
            now,
          ]
        );

        const delta = type === "income" ? amount : -amount;
        await db.execute("UPDATE wallets SET balance = balance + ? WHERE id = ? AND user_id = ?", [
          delta,
          matchedWallet.id,
          user.id,
        ]);
        importedCount++;
      }

      return NextResponse.json({ importedCount, skippedDuplicates });
    }

    // Single transaction insert
    const title = String(body.title || "").trim();
    const amount = Number(body.amount);
    const type: TransactionType = body.type === "income" ? "income" : "expense";
    const category_name = String(body.category_name || "Others").trim();
    const category_id = body.category_id ? String(body.category_id) : null;
    const date = String(body.date || now.slice(0, 10)).slice(0, 10);
    const payment_method: PaymentMethod = VALID_METHODS.includes(body.payment_method)
      ? body.payment_method
      : "UPI";
    const payment_channel = getPaymentChannel(payment_method);
    const wallet_id = String(body.wallet_id || "");
    const notes = String(body.notes || "").trim();
    const scope: TransactionScope =
      body.scope === "business" || body.scope === "family" ? body.scope : "personal";
    const receipt_data_url = body.receipt_data_url ? String(body.receipt_data_url) : null;
    const member_name = body.member_name ? String(body.member_name).trim() : null;
    const project_name = body.project_name ? String(body.project_name).trim() : null;
    const allowDuplicate = Boolean(body.allowDuplicate);

    if (!title || !Number.isFinite(amount) || amount <= 0 || !wallet_id) {
      return NextResponse.json(
        { error: "Title, positive amount, and wallet are required." },
        { status: 400 }
      );
    }

    const wallet = await db.queryOne<{ id: string }>(
      "SELECT id FROM wallets WHERE id = ? AND user_id = ?",
      [wallet_id, user.id]
    );
    if (!wallet) {
      return NextResponse.json({ error: "Selected wallet not found." }, { status: 404 });
    }

    if (!allowDuplicate) {
      const existingDup = await db.queryOne<{ id: string }>(
        `SELECT id FROM transactions
         WHERE user_id = ? AND LOWER(title) = LOWER(?) AND ABS(amount - ?) < 0.001 AND date = ? AND type = ?`,
        [user.id, title, amount, date, type]
      );
      if (existingDup) {
        return NextResponse.json(
          {
            duplicateWarning: true,
            error: "A matching transaction with the same title, amount, and date already exists.",
            existingId: existingDup.id,
          },
          { status: 409 }
        );
      }
    }

    const profile = await db.queryOne<UserProfile>(
      "SELECT * FROM user_profiles WHERE user_id = ?",
      [user.id]
    );

    let approval_status: "approved" | "pending_parent" = "approved";
    if (
      user.occupation === "kids" &&
      type === "expense" &&
      profile &&
      profile.parent_approval_threshold > 0 &&
      amount > profile.parent_approval_threshold
    ) {
      approval_status = "pending_parent";
    }

    const id = crypto.randomUUID();
    await db.execute(
      `INSERT INTO transactions
       (id, user_id, title, amount, type, category_id, category_name, date, payment_method, payment_channel, wallet_id, notes, scope, receipt_data_url, member_name, project_name, approval_status, sync_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?)`,
      [
        id,
        user.id,
        title,
        amount,
        type,
        category_id,
        category_name,
        date,
        payment_method,
        payment_channel,
        wallet_id,
        notes,
        scope,
        receipt_data_url,
        member_name,
        project_name,
        approval_status,
        now,
      ]
    );

    if (approval_status === "approved") {
      const delta = type === "income" ? amount : -amount;
      await db.execute("UPDATE wallets SET balance = balance + ? WHERE id = ? AND user_id = ?", [
        delta,
        wallet_id,
        user.id,
      ]);
      if (type === "expense") {
        await checkBudgetAndLimitAlerts(user.id, date, category_name);
      }
    } else {
      await db.execute(
        `INSERT INTO notifications (id, user_id, title, message, level, is_read, created_at)
         VALUES (?, ?, 'Parent Approval Required', ?, 'warning', 0, ?)`,
        [
          crypto.randomUUID(),
          user.id,
          `Purchase "${title}" (${amount.toFixed(2)}) exceeds the child spending threshold and awaits parent PIN approval.`,
          now,
        ]
      );
    }

    const created = await db.queryOne<Transaction>("SELECT * FROM transactions WHERE id = ?", [id]);
    return NextResponse.json({ transaction: created }, { status: 201 });
  } catch (err) {
    console.error("Create transaction error:", err);
    return NextResponse.json({ error: "Failed to save transaction." }, { status: 500 });
  }
}
