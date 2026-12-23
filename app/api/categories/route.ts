import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import type { Category } from "@/lib/types";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const name = String(body.name || "").trim();
    const type = body.type === "income" ? "income" : "expense";
    const icon = String(body.icon || "Tag");
    const color = String(body.color || "#2563EB");

    if (!name) {
      return NextResponse.json({ error: "Category name is required." }, { status: 400 });
    }

    const db = await getDb();
    const id = crypto.randomUUID();
    await db.execute(
      `INSERT INTO categories (id, user_id, name, type, icon, color, occupation_tag, is_default)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
      [id, user.id, name, type, icon, color, user.occupation]
    );

    const category = await db.queryOne<Category>("SELECT * FROM categories WHERE id = ?", [id]);
    return NextResponse.json({ category }, { status: 201 });
  } catch (err) {
    console.error("Category POST error:", err);
    return NextResponse.json({ error: "Failed to create category." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const id = String(body.id || "");
    const db = await getDb();
    const existing = await db.queryOne<Category>(
      "SELECT * FROM categories WHERE id = ? AND user_id = ?",
      [id, user.id]
    );
    if (!existing) return NextResponse.json({ error: "Category not found." }, { status: 404 });

    const name = body.name !== undefined ? String(body.name).trim() : existing.name;
    const icon = body.icon !== undefined ? String(body.icon) : existing.icon;
    const color = body.color !== undefined ? String(body.color) : existing.color;
    const type = body.type === "income" || body.type === "expense" ? body.type : existing.type;

    await db.execute(
      "UPDATE categories SET name = ?, icon = ?, color = ?, type = ? WHERE id = ? AND user_id = ?",
      [name, icon, color, type, id, user.id]
    );

    if (name !== existing.name) {
      await db.execute(
        "UPDATE transactions SET category_name = ? WHERE user_id = ? AND category_name = ?",
        [name, user.id, existing.name]
      );
    }

    const updated = await db.queryOne<Category>("SELECT * FROM categories WHERE id = ?", [id]);
    return NextResponse.json({ category: updated });
  } catch (err) {
    console.error("Category PATCH error:", err);
    return NextResponse.json({ error: "Failed to update category." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Category id required." }, { status: 400 });

  const db = await getDb();
  await db.execute("DELETE FROM categories WHERE id = ? AND user_id = ?", [id, user.id]);
  return NextResponse.json({ ok: true });
}
