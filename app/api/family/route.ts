import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import type { FamilyGroup, FamilyMember } from "@/lib/types";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const db = await getDb();
    const now = new Date().toISOString();

    let group = await db.queryOne<FamilyGroup>(
      "SELECT * FROM family_groups WHERE owner_user_id = ?",
      [user.id]
    );
    if (!group) {
      const gid = crypto.randomUUID();
      await db.execute(
        "INSERT INTO family_groups (id, owner_user_id, name, shared_budget, created_at) VALUES (?, ?, ?, 75000, ?)",
        [gid, user.id, `${user.name.split(" ")[0]}'s Household`, now]
      );
      group = await db.queryOne<FamilyGroup>("SELECT * FROM family_groups WHERE id = ?", [gid]);
    }

    const member_name = String(body.member_name || "").trim();
    const role = body.role || "member";
    const monthly_allowance = Number(body.monthly_allowance || 0);
    const linked_email = body.linked_email ? String(body.linked_email).trim() : null;

    if (!member_name) {
      return NextResponse.json({ error: "Member name is required." }, { status: 400 });
    }

    const id = crypto.randomUUID();
    await db.execute(
      `INSERT INTO family_members (id, group_id, user_id, member_name, role, monthly_allowance, linked_email, created_at)
       VALUES (?, ?, NULL, ?, ?, ?, ?, ?)`,
      [id, group!.id, member_name, role, monthly_allowance, linked_email, now]
    );
    const member = await db.queryOne<FamilyMember>("SELECT * FROM family_members WHERE id = ?", [id]);
    return NextResponse.json({ member, group }, { status: 201 });
  } catch (err) {
    console.error("Family POST error:", err);
    return NextResponse.json({ error: "Failed to add family member." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const db = await getDb();
    const group = await db.queryOne<FamilyGroup>(
      "SELECT * FROM family_groups WHERE owner_user_id = ?",
      [user.id]
    );
    if (!group) return NextResponse.json({ error: "Family group not found." }, { status: 404 });

    const name = body.name !== undefined ? String(body.name).trim() : group.name;
    const shared_budget =
      body.shared_budget !== undefined ? Number(body.shared_budget) : group.shared_budget;

    await db.execute("UPDATE family_groups SET name = ?, shared_budget = ? WHERE id = ?", [
      name,
      shared_budget,
      group.id,
    ]);
    const updated = await db.queryOne<FamilyGroup>("SELECT * FROM family_groups WHERE id = ?", [group.id]);
    return NextResponse.json({ group: updated });
  } catch (err) {
    console.error("Family PATCH error:", err);
    return NextResponse.json({ error: "Failed to update family group." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const memberId = searchParams.get("memberId");
  if (!memberId) return NextResponse.json({ error: "memberId required." }, { status: 400 });

  const db = await getDb();
  const group = await db.queryOne<FamilyGroup>(
    "SELECT * FROM family_groups WHERE owner_user_id = ?",
    [user.id]
  );
  if (!group) return NextResponse.json({ error: "Group not found." }, { status: 404 });

  await db.execute("DELETE FROM family_members WHERE id = ? AND group_id = ?", [memberId, group.id]);
  return NextResponse.json({ ok: true });
}
