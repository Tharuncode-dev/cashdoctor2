import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { OCCUPATION_CONFIGS } from "@/lib/occupations";
import { seedUserDefaults } from "@/lib/seed";
import type { OccupationId, UserProfile } from "@/lib/types";

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const db = await getDb();
    const now = new Date().toISOString();

    const profile = await db.queryOne<UserProfile>(
      "SELECT * FROM user_profiles WHERE user_id = ?",
      [user.id]
    );
    if (!profile) {
      return NextResponse.json({ error: "Profile not found." }, { status: 404 });
    }

    const nextName = body.name !== undefined ? String(body.name).trim() : user.name;
    const nextOcc =
      body.occupation && OCCUPATION_CONFIGS[body.occupation as OccupationId]
        ? (body.occupation as OccupationId)
        : user.occupation;

    if (nextName !== user.name || nextOcc !== user.occupation) {
      await db.execute("UPDATE users SET name = ?, occupation = ? WHERE id = ?", [
        nextName,
        nextOcc,
        user.id,
      ]);
      if (nextOcc !== user.occupation) {
        await seedUserDefaults(user.id, nextOcc, nextName, profile.currency);
      }
    }

    const currency = body.currency ? String(body.currency).toUpperCase() : profile.currency;
    const theme = body.theme === "dark" || body.theme === "light" ? body.theme : profile.theme;
    const monthly_income_target =
      body.monthly_income_target !== undefined
        ? Number(body.monthly_income_target)
        : profile.monthly_income_target;
    const daily_spend_limit =
      body.daily_spend_limit !== undefined ? Number(body.daily_spend_limit) : profile.daily_spend_limit;
    const monthly_budget_limit =
      body.monthly_budget_limit !== undefined
        ? Number(body.monthly_budget_limit)
        : profile.monthly_budget_limit;
    const tax_reserve_percent =
      body.tax_reserve_percent !== undefined
        ? Number(body.tax_reserve_percent)
        : profile.tax_reserve_percent;
    const kids_pin = body.kids_pin !== undefined ? String(body.kids_pin) : profile.kids_pin;
    const parent_approval_threshold =
      body.parent_approval_threshold !== undefined
        ? Number(body.parent_approval_threshold)
        : profile.parent_approval_threshold;
    const phone = body.phone !== undefined ? (body.phone ? String(body.phone) : null) : profile.phone;

    await db.execute(
      `UPDATE user_profiles
       SET currency = ?, theme = ?, monthly_income_target = ?, daily_spend_limit = ?, monthly_budget_limit = ?, tax_reserve_percent = ?, kids_pin = ?, parent_approval_threshold = ?, phone = ?, updated_at = ?
       WHERE user_id = ?`,
      [
        currency,
        theme,
        monthly_income_target,
        daily_spend_limit,
        monthly_budget_limit,
        tax_reserve_percent,
        kids_pin,
        parent_approval_threshold,
        phone,
        now,
        user.id,
      ]
    );

    const updatedProfile = await db.queryOne<UserProfile>(
      "SELECT * FROM user_profiles WHERE user_id = ?",
      [user.id]
    );
    return NextResponse.json({
      user: { ...user, name: nextName, occupation: nextOcc },
      profile: updatedProfile,
    });
  } catch (err) {
    console.error("Profile PATCH error:", err);
    return NextResponse.json({ error: "Failed to update profile." }, { status: 500 });
  }
}
