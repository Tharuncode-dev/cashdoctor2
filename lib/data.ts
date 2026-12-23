import crypto from "node:crypto";
import { getDb } from "./db";
import { seedUserDefaults } from "./seed";
import type {
  AppNotification,
  BootstrapPayload,
  Budget,
  Category,
  FamilyGroup,
  FamilyMember,
  GoalContribution,
  OccupationRecord,
  RecurringTransaction,
  Reminder,
  SavingsGoal,
  Transaction,
  User,
  UserProfile,
  Wallet,
} from "./types";

export async function getBootstrapData(user: User): Promise<BootstrapPayload> {
  const db = await getDb();

  let profile = await db.queryOne<UserProfile>(
    "SELECT * FROM user_profiles WHERE user_id = ?",
    [user.id]
  );

  if (!profile) {
    await seedUserDefaults(user.id, user.occupation, user.name);
    profile = await db.queryOne<UserProfile>(
      "SELECT * FROM user_profiles WHERE user_id = ?",
      [user.id]
    );
  }

  const [
    wallets,
    categories,
    transactions,
    budgets,
    goals,
    contributions,
    recurring,
    reminders,
    familyGroup,
    notifications,
    occupationRecords,
  ] = await Promise.all([
    db.query<Wallet>("SELECT * FROM wallets WHERE user_id = ? ORDER BY is_default DESC, created_at ASC", [user.id]),
    db.query<Category>("SELECT * FROM categories WHERE user_id = ? ORDER BY is_default DESC, name ASC", [user.id]),
    db.query<Transaction>("SELECT * FROM transactions WHERE user_id = ? ORDER BY date DESC, created_at DESC", [user.id]),
    db.query<Budget>("SELECT * FROM budgets WHERE user_id = ? ORDER BY created_at DESC", [user.id]),
    db.query<SavingsGoal>("SELECT * FROM savings_goals WHERE user_id = ? ORDER BY created_at DESC", [user.id]),
    db.query<GoalContribution>("SELECT * FROM goal_contributions WHERE user_id = ? ORDER BY date DESC, created_at DESC", [user.id]),
    db.query<RecurringTransaction>("SELECT * FROM recurring_transactions WHERE user_id = ? ORDER BY next_due_date ASC", [user.id]),
    db.query<Reminder>("SELECT * FROM reminders WHERE user_id = ? ORDER BY due_date ASC", [user.id]),
    db.queryOne<FamilyGroup>("SELECT * FROM family_groups WHERE owner_user_id = ?", [user.id]),
    db.query<AppNotification>("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 40", [user.id]),
    db.query<OccupationRecord>("SELECT * FROM occupation_records WHERE user_id = ? ORDER BY date DESC, created_at DESC", [user.id]),
  ]);

  let familyMembers: FamilyMember[] = [];
  if (familyGroup) {
    familyMembers = await db.query<FamilyMember>(
      "SELECT * FROM family_members WHERE group_id = ? ORDER BY created_at ASC",
      [familyGroup.id]
    );
  }

  return {
    user,
    profile: profile!,
    wallets,
    categories,
    transactions,
    budgets,
    goals,
    contributions,
    recurring,
    reminders,
    familyGroup,
    familyMembers,
    notifications,
    occupationRecords,
  };
}

export async function checkBudgetAndLimitAlerts(userId: string, txDate: string, categoryName: string): Promise<void> {
  const db = await getDb();
  const profile = await db.queryOne<UserProfile>(
    "SELECT * FROM user_profiles WHERE user_id = ?",
    [userId]
  );
  if (!profile) return;

  const monthPrefix = txDate.slice(0, 7);
  const now = new Date().toISOString();

  // Check daily spending limit
  if (profile.daily_spend_limit > 0) {
    const todayRow = await db.queryOne<{ total: number | null }>(
      "SELECT SUM(amount) AS total FROM transactions WHERE user_id = ? AND type = 'expense' AND approval_status = 'approved' AND date = ?",
      [userId, txDate]
    );
    const daySpent = Number(todayRow?.total ?? 0);
    if (daySpent > profile.daily_spend_limit) {
      await db.execute(
        `INSERT INTO notifications (id, user_id, title, message, level, is_read, created_at)
         VALUES (?, ?, 'Daily Spending Limit Exceeded', ?, 'alert', 0, ?)`,
        [
          crypto.randomUUID(),
          userId,
          `Your expenses on ${txDate} reached ${daySpent.toFixed(2)}, exceeding your daily limit of ${profile.daily_spend_limit.toFixed(2)}.`,
          now,
        ]
      );
    }
  }

  // Check matching monthly budgets
  const budgets = await db.query<Budget>(
    "SELECT * FROM budgets WHERE user_id = ? AND period = 'monthly'",
    [userId]
  );

  for (const b of budgets) {
    if (b.category_name && b.category_name !== categoryName) continue;
    const sumRow = b.category_name
      ? await db.queryOne<{ total: number | null }>(
          "SELECT SUM(amount) AS total FROM transactions WHERE user_id = ? AND type = 'expense' AND approval_status = 'approved' AND category_name = ? AND date LIKE ?",
          [userId, b.category_name, `${monthPrefix}%`]
        )
      : await db.queryOne<{ total: number | null }>(
          "SELECT SUM(amount) AS total FROM transactions WHERE user_id = ? AND type = 'expense' AND approval_status = 'approved' AND date LIKE ?",
          [userId, `${monthPrefix}%`]
        );

    const spent = Number(sumRow?.total ?? 0);
    const pct = b.amount_limit > 0 ? (spent / b.amount_limit) * 100 : 0;
    if (pct >= 100) {
      await db.execute(
        `INSERT INTO notifications (id, user_id, title, message, level, is_read, created_at)
         VALUES (?, ?, ?, ?, 'alert', 0, ?)`,
        [
          crypto.randomUUID(),
          userId,
          `Budget Exceeded: ${b.name}`,
          `You have spent ${spent.toFixed(2)} (${pct.toFixed(0)}%) of your ${b.amount_limit.toFixed(2)} budget.`,
          now,
        ]
      );
    } else if (pct >= b.alert_threshold) {
      await db.execute(
        `INSERT INTO notifications (id, user_id, title, message, level, is_read, created_at)
         VALUES (?, ?, ?, ?, 'warning', 0, ?)`,
        [
          crypto.randomUUID(),
          userId,
          `Approaching Budget: ${b.name}`,
          `You have used ${pct.toFixed(0)}% (${spent.toFixed(2)} / ${b.amount_limit.toFixed(2)}) of your budget.`,
          now,
        ]
      );
    }
  }
}
