import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import type { OccupationRecord } from "@/lib/types";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const record_type = String(body.record_type || "");
    const title = String(body.title || "").trim();
    const party_name = String(body.party_name || "").trim();
    const amount = Number(body.amount || 0);
    const status = String(body.status || "open");
    const meta_json = JSON.stringify(body.meta || {});
    const date = String(body.date || new Date().toISOString().slice(0, 10));

    if (!record_type || !title) {
      return NextResponse.json({ error: "record_type and title required." }, { status: 400 });
    }

    const db = await getDb();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await db.execute(
      `INSERT INTO occupation_records (id, user_id, record_type, title, party_name, amount, status, meta_json, date, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, user.id, record_type, title, party_name, amount, status, meta_json, date, now]
    );

    const record = await db.queryOne<OccupationRecord>(
      "SELECT * FROM occupation_records WHERE id = ?",
      [id]
    );
    return NextResponse.json({ record }, { status: 201 });
  } catch (err) {
    console.error("OccupationRecord POST error:", err);
    return NextResponse.json({ error: "Failed to save record." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const id = String(body.id || "");
    const status = String(body.status || "settled");
    const db = await getDb();
    await db.execute("UPDATE occupation_records SET status = ? WHERE id = ? AND user_id = ?", [
      status,
      id,
      user.id,
    ]);
    const record = await db.queryOne<OccupationRecord>(
      "SELECT * FROM occupation_records WHERE id = ?",
      [id]
    );
    return NextResponse.json({ record });
  } catch (err) {
    console.error("OccupationRecord PATCH error:", err);
    return NextResponse.json({ error: "Failed to update record." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Id required." }, { status: 400 });

  const db = await getDb();
  await db.execute("DELETE FROM occupation_records WHERE id = ? AND user_id = ?", [id, user.id]);
  return NextResponse.json({ ok: true });
}
