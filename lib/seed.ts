import crypto from "node:crypto";
import { getDb } from "./db";
import { hashPassword } from "./auth";
import {
  BASE_EXPENSE_CATEGORIES,
  OCCUPATION_CONFIGS,
  getPaymentChannel,
} from "./occupations";
import type { OccupationId, PaymentMethod, User } from "./types";

function isoDateDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function isoDateDaysAhead(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function currentMonthKey(): string {
  return new Date().toISOString().slice(0, 7);
}

export async function seedUserDefaults(
  userId: string,
  occupation: OccupationId,
  name: string,
  currency = "INR"
): Promise<{ defaultWalletIds: Record<string, string> }> {
  const db = await getDb();
  const now = new Date().toISOString();
  const cfg = OCCUPATION_CONFIGS[occupation];

  const existingProfile = await db.queryOne<{ user_id: string }>(
    "SELECT user_id FROM user_profiles WHERE user_id = ?",
    [userId]
  );

  if (!existingProfile) {
    const defaultsByOcc: Record<
      OccupationId,
      { income: number; daily: number; monthly: number; tax: number; pin: string | null; threshold: number }
    > = {
      student: { income: 12000, daily: 350, monthly: 10000, tax: 0, pin: null, threshold: 0 },
      kids: { income: 1500, daily: 100, monthly: 1200, tax: 0, pin: "1234", threshold: 250 },
      salaried: { income: 75000, daily: 1500, monthly: 45000, tax: 10, pin: null, threshold: 0 },
      business: { income: 250000, daily: 6000, monthly: 160000, tax: 18, pin: null, threshold: 0 },
      freelancer: { income: 120000, daily: 2000, monthly: 65000, tax: 20, pin: null, threshold: 0 },
      family: { income: 110000, daily: 2500, monthly: 75000, tax: 10, pin: null, threshold: 0 },
    };
    const d = defaultsByOcc[occupation];

    await db.execute(
      `INSERT INTO user_profiles
       (user_id, currency, theme, monthly_income_target, daily_spend_limit, monthly_budget_limit, tax_reserve_percent, kids_pin, parent_user_id, parent_approval_threshold, avatar_color, phone, updated_at)
       VALUES (?, ?, 'light', ?, ?, ?, ?, ?, NULL, ?, ?, NULL, ?)
       ON CONFLICT (user_id) DO NOTHING`,
      [
        userId,
        currency,
        d.income,
        d.daily,
        d.monthly,
        d.tax,
        d.pin,
        d.threshold,
        cfg.accentColor,
        now,
      ]
    );
  }

  const defaultWalletIds: Record<string, string> = {};
  const existingWallets = await db.query<{ id: string; name: string }>(
    "SELECT id, name FROM wallets WHERE user_id = ?",
    [userId]
  );

  if (existingWallets.length === 0) {
    for (const w of cfg.defaultWallets) {
      const wid = crypto.randomUUID();
      await db.execute(
        `INSERT INTO wallets (id, user_id, name, type, payment_channel, balance, currency, scope, is_default, created_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
        [wid, userId, w.name, w.type, w.payment_channel, currency, w.scope, w.is_default, now]
      );
      defaultWalletIds[w.name] = wid;
    }
  } else {
    for (const w of existingWallets) {
      defaultWalletIds[w.name] = w.id;
    }
  }

  const existingCats = await db.query<{ id: string }>(
    "SELECT id FROM categories WHERE user_id = ?",
    [userId]
  );
  if (existingCats.length === 0) {
    for (const cat of BASE_EXPENSE_CATEGORIES) {
      await db.execute(
        `INSERT INTO categories (id, user_id, name, type, icon, color, occupation_tag, is_default)
         VALUES (?, ?, ?, 'expense', ?, ?, 'general', 1)`,
        [crypto.randomUUID(), userId, cat.name, cat.icon, cat.color]
      );
    }
    for (const occCat of cfg.defaultCategories) {
      await db.execute(
        `INSERT INTO categories (id, user_id, name, type, icon, color, occupation_tag, is_default)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
        [crypto.randomUUID(), userId, occCat.name, occCat.type, occCat.icon, occCat.color, occCat.occupation_tag]
      );
    }
    if (occupation !== "kids") {
      await db.execute(
        `INSERT INTO categories (id, user_id, name, type, icon, color, occupation_tag, is_default)
         VALUES (?, ?, 'Other Income', 'income', 'PlusCircle', '#10B981', 'general', 1)`,
        [crypto.randomUUID(), userId]
      );
    }
  }

  if (occupation === "family") {
    const existingGroup = await db.queryOne<{ id: string }>(
      "SELECT id FROM family_groups WHERE owner_user_id = ?",
      [userId]
    );
    if (!existingGroup) {
      const gid = crypto.randomUUID();
      await db.execute(
        "INSERT INTO family_groups (id, owner_user_id, name, shared_budget, created_at) VALUES (?, ?, ?, 75000, ?)",
        [gid, userId, `${name.split(" ")[0]}'s Household`, now]
      );
      await db.execute(
        `INSERT INTO family_members (id, group_id, user_id, member_name, role, monthly_allowance, linked_email, created_at)
         VALUES (?, ?, ?, ?, 'parent', 35000, NULL, ?)`,
        [crypto.randomUUID(), gid, userId, name, now]
      );
    }
  }

  return { defaultWalletIds };
}

export async function seedDemoDatasetForUser(
  userId: string,
  occupation: OccupationId
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  const monthKey = currentMonthKey();

  const wallets = await db.query<{
    id: string;
    name: string;
    payment_channel: "cash" | "online";
    scope: "personal" | "business" | "family";
  }>("SELECT id, name, payment_channel, scope FROM wallets WHERE user_id = ?", [userId]);

  const cashWallet = wallets.find((w) => w.payment_channel === "cash") || wallets[0];
  const onlineWallet = wallets.find((w) => w.payment_channel === "online") || wallets[0];
  const thirdWallet = wallets[2] || cashWallet;

  const cats = await db.query<{ id: string; name: string }>(
    "SELECT id, name FROM categories WHERE user_id = ?",
    [userId]
  );
  const catId = (name: string) => cats.find((c) => c.name === name)?.id ?? null;

  interface SeedTx {
    title: string;
    amount: number;
    type: "income" | "expense";
    category_name: string;
    daysAgo: number;
    payment_method: PaymentMethod;
    wallet_id: string;
    scope?: "personal" | "business" | "family";
    notes?: string;
    member_name?: string | null;
    project_name?: string | null;
    approval_status?: "approved" | "pending_parent";
  }

  const txByOcc: Record<OccupationId, SeedTx[]> = {
    student: [
      { title: "Monthly Pocket Money", amount: 12000, type: "income", category_name: "Pocket Money", daysAgo: 18, payment_method: "UPI", wallet_id: onlineWallet.id, notes: "Parents monthly transfer" },
      { title: "Part-time Lab Assistant Stipend", amount: 3500, type: "income", category_name: "Scholarship / Stipend", daysAgo: 9, payment_method: "Bank Transfer", wallet_id: onlineWallet.id },
      { title: "Cash ATM Withdrawal for Hostel", amount: 2500, type: "income", category_name: "Pocket Money", daysAgo: 14, payment_method: "Cash", wallet_id: cashWallet.id, notes: "Pocket cash buffer" },
      { title: "Semester Exam & Lab Fees", amount: 3200, type: "expense", category_name: "College Fees", daysAgo: 16, payment_method: "UPI", wallet_id: onlineWallet.id },
      { title: "Campus Canteen & Meals", amount: 1450, type: "expense", category_name: "Hostel & Canteen", daysAgo: 5, payment_method: "Cash", wallet_id: cashWallet.id },
      { title: "Metro & Bus Pass", amount: 650, type: "expense", category_name: "Transportation", daysAgo: 12, payment_method: "UPI", wallet_id: onlineWallet.id },
      { title: "Data Structures Textbook & Notes", amount: 890, type: "expense", category_name: "Books & Stationery", daysAgo: 10, payment_method: "Debit Card", wallet_id: onlineWallet.id },
      { title: "Weekend Pizza Split with Roommates", amount: 480, type: "expense", category_name: "Group Split", daysAgo: 3, payment_method: "UPI", wallet_id: onlineWallet.id },
      { title: "Coffee & Snacks", amount: 180, type: "expense", category_name: "Food", daysAgo: 1, payment_method: "Cash", wallet_id: cashWallet.id },
      { title: "Hoodie & Sneakers Sale", amount: 1250, type: "expense", category_name: "Shopping", daysAgo: 7, payment_method: "UPI", wallet_id: onlineWallet.id },
    ],
    kids: [
      { title: "Weekly Pocket Money", amount: 500, type: "income", category_name: "Pocket Money", daysAgo: 14, payment_method: "Cash", wallet_id: cashWallet.id, notes: "From Mom & Dad" },
      { title: "Cleaned Room & Helped Garden", amount: 200, type: "income", category_name: "Chore Reward", daysAgo: 8, payment_method: "Cash", wallet_id: cashWallet.id },
      { title: "Grandma Birthday Gift", amount: 1000, type: "income", category_name: "Birthday Gift", daysAgo: 4, payment_method: "UPI", wallet_id: onlineWallet.id },
      { title: "Comic Book & Crayons", amount: 180, type: "expense", category_name: "Books & Art", daysAgo: 6, payment_method: "Cash", wallet_id: cashWallet.id },
      { title: "Ice Cream Treat", amount: 90, type: "expense", category_name: "Snacks & Treats", daysAgo: 2, payment_method: "Cash", wallet_id: cashWallet.id },
      { title: "LEGO Space Rocket Set", amount: 650, type: "expense", category_name: "Toys & Games", daysAgo: 0, payment_method: "UPI", wallet_id: onlineWallet.id, approval_status: "pending_parent", notes: "Waiting for parent approval" },
    ],
    salaried: [
      { title: "December Monthly Salary", amount: 82000, type: "income", category_name: "Monthly Salary", daysAgo: 14, payment_method: "Bank Transfer", wallet_id: onlineWallet.id, notes: "Net credited salary" },
      { title: "Travel Reimbursement", amount: 4200, type: "income", category_name: "Bonus / Reimbursements", daysAgo: 6, payment_method: "Bank Transfer", wallet_id: onlineWallet.id },
      { title: "Cash Buffer for Local Market", amount: 5000, type: "income", category_name: "Monthly Salary", daysAgo: 13, payment_method: "Cash", wallet_id: cashWallet.id },
      { title: "Apartment Rent", amount: 22000, type: "expense", category_name: "Rent", daysAgo: 13, payment_method: "Bank Transfer", wallet_id: onlineWallet.id },
      { title: "Home & Bike EMI", amount: 11500, type: "expense", category_name: "EMI & Loans", daysAgo: 11, payment_method: "Bank Transfer", wallet_id: onlineWallet.id },
      { title: "Electricity & Water Bills", amount: 2450, type: "expense", category_name: "Electricity", daysAgo: 8, payment_method: "UPI", wallet_id: onlineWallet.id },
      { title: "Monthly Groceries & Produce", amount: 6400, type: "expense", category_name: "Groceries", daysAgo: 7, payment_method: "UPI", wallet_id: onlineWallet.id },
      { title: "Fresh Veggies & Milk (Cash)", amount: 1450, type: "expense", category_name: "Groceries", daysAgo: 3, payment_method: "Cash", wallet_id: cashWallet.id },
      { title: "Streaming & Cloud Subscriptions", amount: 1199, type: "expense", category_name: "Subscriptions", daysAgo: 5, payment_method: "Credit Card", wallet_id: thirdWallet.id },
      { title: "Fuel & Cab Commute", amount: 3100, type: "expense", category_name: "Transportation", daysAgo: 2, payment_method: "UPI", wallet_id: onlineWallet.id },
      { title: "Index Fund SIP / Emergency", amount: 10000, type: "expense", category_name: "Investments", daysAgo: 9, payment_method: "Bank Transfer", wallet_id: onlineWallet.id },
    ],
    business: [
      { title: "Retail Counter Sales - Batch A", amount: 94000, type: "income", category_name: "Daily Sales", daysAgo: 12, payment_method: "UPI", wallet_id: onlineWallet.id, scope: "business" },
      { title: "Cash Counter Daily Sales", amount: 58000, type: "income", category_name: "Daily Sales", daysAgo: 4, payment_method: "Cash", wallet_id: cashWallet.id, scope: "business" },
      { title: "Wholesale Customer Credit Cleared", amount: 26500, type: "income", category_name: "Credit Collection", daysAgo: 2, payment_method: "Bank Transfer", wallet_id: onlineWallet.id, scope: "business", project_name: "Apex Traders" },
      { title: "Inventory Restock - Electronics", amount: 62000, type: "expense", category_name: "Inventory Purchase", daysAgo: 10, payment_method: "Bank Transfer", wallet_id: onlineWallet.id, scope: "business", project_name: "Metro Distributors" },
      { title: "Supplier Invoice #408", amount: 19500, type: "expense", category_name: "Supplier Payment", daysAgo: 6, payment_method: "UPI", wallet_id: onlineWallet.id, scope: "business", project_name: "Kiran Packaging" },
      { title: "Shop Staff Petty Cash & Tea", amount: 4200, type: "expense", category_name: "Staff & Operations", daysAgo: 3, payment_method: "Cash", wallet_id: cashWallet.id, scope: "business" },
      { title: "Showroom Rent & Power", amount: 18000, type: "expense", category_name: "Shop Rent & Utilities", daysAgo: 11, payment_method: "Bank Transfer", wallet_id: onlineWallet.id, scope: "business" },
      { title: "Personal Family Dinner", amount: 2400, type: "expense", category_name: "Food", daysAgo: 1, payment_method: "Cash", wallet_id: thirdWallet.id, scope: "personal", notes: "Personal spend kept separate from business" },
      { title: "Personal Owner Draw", amount: 15000, type: "income", category_name: "Other Income", daysAgo: 9, payment_method: "Cash", wallet_id: thirdWallet.id, scope: "personal" },
    ],
    freelancer: [
      { title: "FinTech Dashboard UI Sprint", amount: 68000, type: "income", category_name: "Client Payment", daysAgo: 15, payment_method: "Bank Transfer", wallet_id: onlineWallet.id, scope: "business", project_name: "NovaPay App" },
      { title: "Next.js SaaS Audit Retainer", amount: 45000, type: "income", category_name: "Retainer / Milestone", daysAgo: 5, payment_method: "UPI", wallet_id: onlineWallet.id, scope: "business", project_name: "CloudPulse" },
      { title: "Cash Petty Wallet Top-up", amount: 6000, type: "income", category_name: "Other Income", daysAgo: 10, payment_method: "Cash", wallet_id: thirdWallet.id, scope: "personal" },
      { title: "Figma, Vercel & GitHub Copilot", amount: 4600, type: "expense", category_name: "Software Subscriptions", daysAgo: 8, payment_method: "Credit Card", wallet_id: onlineWallet.id, scope: "business", project_name: "SaaS Stack" },
      { title: "Ergonomic Monitor Stand & Mic", amount: 7800, type: "expense", category_name: "Work Equipment", daysAgo: 11, payment_method: "Debit Card", wallet_id: onlineWallet.id, scope: "business" },
      { title: "Quarterly Advance Tax Transfer", amount: 18000, type: "expense", category_name: "Tax Savings", daysAgo: 4, payment_method: "Bank Transfer", wallet_id: onlineWallet.id, scope: "business" },
      { title: "Coworking Day Passes & Fiber", amount: 3400, type: "expense", category_name: "Coworking & Internet", daysAgo: 6, payment_method: "UPI", wallet_id: onlineWallet.id, scope: "business" },
      { title: "Coffee & Client Lunch", amount: 1350, type: "expense", category_name: "Food", daysAgo: 2, payment_method: "Cash", wallet_id: thirdWallet.id, scope: "personal" },
    ],
    family: [
      { title: "Household Combined Pool", amount: 115000, type: "income", category_name: "Family Pool Contribution", daysAgo: 15, payment_method: "Bank Transfer", wallet_id: onlineWallet.id, scope: "family", member_name: "Arjun (Dad)" },
      { title: "Household Cash Box Top-up", amount: 12000, type: "income", category_name: "Household Income", daysAgo: 12, payment_method: "Cash", wallet_id: cashWallet.id, scope: "family", member_name: "Priya (Mom)" },
      { title: "Supermarket Monthly Groceries", amount: 14200, type: "expense", category_name: "Groceries", daysAgo: 9, payment_method: "UPI", wallet_id: onlineWallet.id, scope: "family", member_name: "Priya (Mom)" },
      { title: "School Fees & Bus Transport", amount: 18500, type: "expense", category_name: "Kids & Schooling", daysAgo: 11, payment_method: "Bank Transfer", wallet_id: onlineWallet.id, scope: "family", member_name: "Rohan (Son)" },
      { title: "Electricity, Gas & Internet", amount: 4850, type: "expense", category_name: "Bills", daysAgo: 6, payment_method: "UPI", wallet_id: onlineWallet.id, scope: "family", member_name: "Arjun (Dad)" },
      { title: "Weekly Fresh Market (Cash)", amount: 3400, type: "expense", category_name: "Groceries", daysAgo: 3, payment_method: "Cash", wallet_id: cashWallet.id, scope: "family", member_name: "Priya (Mom)" },
      { title: "Family Health Checkup", amount: 4200, type: "expense", category_name: "Family Healthcare", daysAgo: 5, payment_method: "Debit Card", wallet_id: onlineWallet.id, scope: "family", member_name: "Grandma" },
      { title: "Weekend Family Movie & Dinner", amount: 3100, type: "expense", category_name: "Entertainment", daysAgo: 2, payment_method: "UPI", wallet_id: onlineWallet.id, scope: "family", member_name: "Arjun (Dad)" },
    ],
  };

  const walletDeltas: Record<string, number> = {};
  for (const tx of txByOcc[occupation]) {
    const channel = getPaymentChannel(tx.payment_method);
    const status = tx.approval_status || "approved";
    await db.execute(
      `INSERT INTO transactions
       (id, user_id, title, amount, type, category_id, category_name, date, payment_method, payment_channel, wallet_id, notes, scope, receipt_data_url, member_name, project_name, approval_status, sync_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, 'synced', ?)`,
      [
        crypto.randomUUID(),
        userId,
        tx.title,
        tx.amount,
        tx.type,
        catId(tx.category_name),
        tx.category_name,
        isoDateDaysAgo(tx.daysAgo),
        tx.payment_method,
        channel,
        tx.wallet_id,
        tx.notes || "",
        tx.scope || "personal",
        tx.member_name || null,
        tx.project_name || null,
        status,
        now,
      ]
    );
    if (status === "approved") {
      walletDeltas[tx.wallet_id] =
        (walletDeltas[tx.wallet_id] || 0) + (tx.type === "income" ? tx.amount : -tx.amount);
    }
  }

  for (const [wid, delta] of Object.entries(walletDeltas)) {
    await db.execute("UPDATE wallets SET balance = balance + ? WHERE id = ?", [delta, wid]);
  }

  // Budgets
  const budgetsByOcc: Record<OccupationId, Array<{ name: string; period: "weekly" | "monthly"; category_name: string | null; limit: number }>> = {
    student: [
      { name: "Monthly Pocket Budget", period: "monthly", category_name: null, limit: 10000 },
      { name: "Weekly Spending Cap", period: "weekly", category_name: null, limit: 2400 },
      { name: "Hostel & Canteen Limit", period: "monthly", category_name: "Hostel & Canteen", limit: 2500 },
    ],
    kids: [
      { name: "Weekly Fun Limit", period: "weekly", category_name: null, limit: 350 },
      { name: "Snacks & Treats Cap", period: "monthly", category_name: "Snacks & Treats", limit: 400 },
    ],
    salaried: [
      { name: "Monthly Household & Living", period: "monthly", category_name: null, limit: 55000 },
      { name: "Groceries Monthly Cap", period: "monthly", category_name: "Groceries", limit: 9000 },
      { name: "Weekly Discretionary", period: "weekly", category_name: null, limit: 5000 },
    ],
    business: [
      { name: "Monthly Operating Cap", period: "monthly", category_name: null, limit: 130000 },
      { name: "Inventory Restock Budget", period: "monthly", category_name: "Inventory Purchase", limit: 75000 },
    ],
    freelancer: [
      { name: "Monthly Burn Limit", period: "monthly", category_name: null, limit: 45000 },
      { name: "SaaS Subscriptions Cap", period: "monthly", category_name: "Software Subscriptions", limit: 6000 },
    ],
    family: [
      { name: "Shared Family Monthly Budget", period: "monthly", category_name: null, limit: 75000 },
      { name: "Monthly Groceries Cap", period: "monthly", category_name: "Groceries", limit: 20000 },
      { name: "Weekly Outings Limit", period: "weekly", category_name: null, limit: 5000 },
    ],
  };

  for (const b of budgetsByOcc[occupation]) {
    await db.execute(
      `INSERT INTO budgets (id, user_id, name, period, category_id, category_name, amount_limit, month_key, alert_threshold, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 80, ?)`,
      [crypto.randomUUID(), userId, b.name, b.period, b.category_name ? catId(b.category_name) : null, b.category_name, b.limit, monthKey, now]
    );
  }

  // Savings Goals
  const goalsByOcc: Record<OccupationId, Array<{ name: string; target: number; current: number; days: number; badge: string | null; color: string }>> = {
    student: [
      { name: "Buy a Laptop", target: 55000, current: 22500, days: 120, badge: "Tech Saver", color: "#2563EB" },
      { name: "Next Semester College Fees", target: 25000, current: 14000, days: 75, badge: "Fee Ready", color: "#10B981" },
    ],
    kids: [
      { name: "New Bicycle", target: 4500, current: 2600, days: 60, badge: "Super Saver Star", color: "#F59E0B" },
      { name: "Art & Science Kit", target: 1200, current: 950, days: 25, badge: "Creative Kid", color: "#8B5CF6" },
    ],
    salaried: [
      { name: "6-Month Emergency Fund", target: 300000, current: 165000, days: 240, badge: "Safety Shield", color: "#10B981" },
      { name: "Family Vacation", target: 85000, current: 42000, days: 140, badge: "Explorer", color: "#2563EB" },
    ],
    business: [
      { name: "Shop Expansion & POS Upgrade", target: 350000, current: 195000, days: 180, badge: "Growth Vault", color: "#0F766E" },
      { name: "GST & Working Capital Buffer", target: 150000, current: 112000, days: 90, badge: "Cash Reserve", color: "#2563EB" },
    ],
    freelancer: [
      { name: "MacBook Pro Upgrade", target: 180000, current: 96000, days: 110, badge: "Gear Fund", color: "#7C3AED" },
      { name: "6-Month Runway Buffer", target: 240000, current: 138000, days: 180, badge: "Runway Pro", color: "#10B981" },
    ],
    family: [
      { name: "Family Emergency & Medical Reserve", target: 250000, current: 145000, days: 200, badge: "Family Shield", color: "#0284C7" },
      { name: "Kids College & Vacation Fund", target: 120000, current: 54000, days: 150, badge: "Future Ready", color: "#10B981" },
    ],
  };

  for (const g of goalsByOcc[occupation]) {
    const gid = crypto.randomUUID();
    await db.execute(
      `INSERT INTO savings_goals (id, user_id, name, target_amount, current_amount, target_date, icon, color, reward_badge, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'Target', ?, ?, ?)`,
      [gid, userId, g.name, g.target, g.current, isoDateDaysAhead(g.days), g.color, g.badge, now]
    );
    await db.execute(
      `INSERT INTO goal_contributions (id, goal_id, user_id, amount, wallet_id, note, date, created_at)
       VALUES (?, ?, ?, ?, ?, 'Initial milestone deposit', ?, ?)`,
      [crypto.randomUUID(), gid, userId, g.current, onlineWallet.id, isoDateDaysAgo(5), now]
    );
  }

  // Recurring & Subscriptions / EMIs
  if (occupation === "salaried") {
    await db.execute(
      `INSERT INTO recurring_transactions (id, user_id, title, amount, type, kind, category_name, payment_method, wallet_id, frequency, next_due_date, active, remaining_installments, created_at)
       VALUES (?, ?, 'Home & Bike EMI', 11500, 'expense', 'emi', 'EMI & Loans', 'Bank Transfer', ?, 'monthly', ?, 1, 18, ?)`,
      [crypto.randomUUID(), userId, onlineWallet.id, isoDateDaysAhead(12), now]
    );
    await db.execute(
      `INSERT INTO recurring_transactions (id, user_id, title, amount, type, kind, category_name, payment_method, wallet_id, frequency, next_due_date, active, remaining_installments, created_at)
       VALUES (?, ?, 'Apartment Rent', 22000, 'expense', 'rent', 'Rent', 'Bank Transfer', ?, 'monthly', ?, 1, NULL, ?)`,
      [crypto.randomUUID(), userId, onlineWallet.id, isoDateDaysAhead(16), now]
    );
    await db.execute(
      `INSERT INTO recurring_transactions (id, user_id, title, amount, type, kind, category_name, payment_method, wallet_id, frequency, next_due_date, active, remaining_installments, created_at)
       VALUES (?, ?, 'Streaming & Cloud Bundle', 1199, 'expense', 'subscription', 'Subscriptions', 'Credit Card', ?, 'monthly', ?, 1, NULL, ?)`,
      [crypto.randomUUID(), userId, thirdWallet.id, isoDateDaysAhead(9), now]
    );
  } else if (occupation === "freelancer") {
    await db.execute(
      `INSERT INTO recurring_transactions (id, user_id, title, amount, type, kind, category_name, payment_method, wallet_id, frequency, next_due_date, active, remaining_installments, created_at)
       VALUES (?, ?, 'Figma + Vercel Pro + AI Tools', 4600, 'expense', 'subscription', 'Software Subscriptions', 'Credit Card', ?, 'monthly', ?, 1, NULL, ?)`,
      [crypto.randomUUID(), userId, onlineWallet.id, isoDateDaysAhead(14), now]
    );
  } else if (occupation === "family") {
    await db.execute(
      `INSERT INTO recurring_transactions (id, user_id, title, amount, type, kind, category_name, payment_method, wallet_id, frequency, next_due_date, active, remaining_installments, created_at)
       VALUES (?, ?, 'Broadband & Electricity Auto-Pay', 4850, 'expense', 'utility', 'Bills', 'UPI', ?, 'monthly', ?, 1, NULL, ?)`,
      [crypto.randomUUID(), userId, onlineWallet.id, isoDateDaysAhead(10), now]
    );
  }

  // Reminders
  const remindersByOcc: Record<OccupationId, Array<{ title: string; amount: number; days: number; kind: string }>> = {
    student: [{ title: "Hostel Mess Fee Due", amount: 3500, days: 4, kind: "fee" }],
    kids: [{ title: "Weekend Allowance Check-in", amount: 250, days: 3, kind: "custom" }],
    salaried: [
      { title: "Electricity Bill Due", amount: 1850, days: 5, kind: "bill" },
      { title: "Home Loan EMI", amount: 11500, days: 12, kind: "emi" },
    ],
    business: [
      { title: "Supplier Metro Distributors Payment", amount: 24000, days: 4, kind: "bill" },
      { title: "Monthly GST Filing & Tax", amount: 14500, days: 10, kind: "tax" },
    ],
    freelancer: [
      { title: "Follow up NovaPay Milestone #2", amount: 42000, days: 3, kind: "client_invoice" },
      { title: "Quarterly Advance Tax", amount: 15000, days: 14, kind: "tax" },
    ],
    family: [
      { title: "School Term Fee", amount: 18500, days: 6, kind: "fee" },
      { title: "Water & Maintenance Bill", amount: 2100, days: 3, kind: "bill" },
    ],
  };

  for (const r of remindersByOcc[occupation]) {
    await db.execute(
      `INSERT INTO reminders (id, user_id, title, amount, due_date, kind, status, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', 'Demo reminder', ?)`,
      [crypto.randomUUID(), userId, r.title, r.amount, isoDateDaysAhead(r.days), r.kind, now]
    );
  }

  // Occupation-specific records
  if (occupation === "student") {
    await db.execute(
      `INSERT INTO occupation_records (id, user_id, record_type, title, party_name, amount, status, meta_json, date, created_at)
       VALUES (?, ?, 'group_split', 'Hostel Pizza & Drinks Split', 'Aarav, Kabir, Meera', 480, 'open', ?, ?, ?)`,
      [crypto.randomUUID(), userId, JSON.stringify({ totalBill: 1920, participants: 4, perPerson: 480, owedToYou: 960 }), isoDateDaysAgo(3), now]
    );
  } else if (occupation === "kids") {
    await db.execute(
      `INSERT INTO occupation_records (id, user_id, record_type, title, party_name, amount, status, meta_json, date, created_at)
       VALUES (?, ?, 'kids_chore', 'Water Plants & Read 20 mins', 'Mom & Dad', 150, 'completed', ?, ?, ?)`,
      [crypto.randomUUID(), userId, JSON.stringify({ stars: 3 }), isoDateDaysAgo(1), now]
    );
  } else if (occupation === "business") {
    await db.execute(
      `INSERT INTO occupation_records (id, user_id, record_type, title, party_name, amount, status, meta_json, date, created_at)
       VALUES (?, ?, 'customer_credit', 'Invoice #882 Credit', 'Sharma Hardware', 18500, 'open', ?, ?, ?)`,
      [crypto.randomUUID(), userId, JSON.stringify({ dueInDays: 7 }), isoDateDaysAgo(4), now]
    );
    await db.execute(
      `INSERT INTO occupation_records (id, user_id, record_type, title, party_name, amount, status, meta_json, date, created_at)
       VALUES (?, ?, 'supplier_payable', 'Packaging Rolls Batch', 'Kiran Packaging', 12400, 'open', ?, ?, ?)`,
      [crypto.randomUUID(), userId, JSON.stringify({ dueInDays: 5 }), isoDateDaysAgo(2), now]
    );
    await db.execute(
      `INSERT INTO occupation_records (id, user_id, record_type, title, party_name, amount, status, meta_json, date, created_at)
       VALUES (?, ?, 'cash_closing', 'Yesterday Counter Closing', 'Main Counter', 53800, 'closed', ?, ?, ?)`,
      [crypto.randomUUID(), userId, JSON.stringify({ openingCash: 10000, cashIn: 58000, cashOut: 14200, expectedCash: 53800, actualCounted: 53800 }), isoDateDaysAgo(1), now]
    );
  } else if (occupation === "freelancer") {
    await db.execute(
      `INSERT INTO occupation_records (id, user_id, record_type, title, party_name, amount, status, meta_json, date, created_at)
       VALUES (?, ?, 'client_invoice', 'Mobile Checkout Redesign', 'NovaPay App', 42000, 'pending', ?, ?, ?)`,
      [crypto.randomUUID(), userId, JSON.stringify({ project: "NovaPay App", dueInDays: 3 }), isoDateDaysAgo(6), now]
    );
    await db.execute(
      `INSERT INTO occupation_records (id, user_id, record_type, title, party_name, amount, status, meta_json, date, created_at)
       VALUES (?, ?, 'client_invoice', 'Analytics API Optimization', 'FinGrid Labs', 28000, 'pending', ?, ?, ?)`,
      [crypto.randomUUID(), userId, JSON.stringify({ project: "FinGrid Labs", dueInDays: 10 }), isoDateDaysAgo(2), now]
    );
  } else if (occupation === "family") {
    const fg = await db.queryOne<{ id: string }>(
      "SELECT id FROM family_groups WHERE owner_user_id = ?",
      [userId]
    );
    if (fg) {
      await db.execute(
        `INSERT INTO family_members (id, group_id, user_id, member_name, role, monthly_allowance, linked_email, created_at)
         VALUES (?, ?, NULL, 'Priya (Mom)', 'spouse', 25000, NULL, ?)`,
        [crypto.randomUUID(), fg.id, now]
      );
      await db.execute(
        `INSERT INTO family_members (id, group_id, user_id, member_name, role, monthly_allowance, linked_email, created_at)
         VALUES (?, ?, NULL, 'Rohan (Son)', 'child', 5000, NULL, ?)`,
        [crypto.randomUUID(), fg.id, now]
      );
    }
  }

  // Notifications
  await db.execute(
    `INSERT INTO notifications (id, user_id, title, message, level, is_read, created_at)
     VALUES (?, ?, 'Demo Mode Active', 'You are exploring sample demo records. Register a personal account anytime to keep your own private ledger.', 'info', 0, ?)`,
    [crypto.randomUUID(), userId, now]
  );
}

export async function getOrCreateDemoUser(occupation: OccupationId): Promise<User> {
  const db = await getDb();
  const email = `demo-${occupation}@cashdoctor.app`;
  const existing = await db.queryOne<User>(
    "SELECT id, email, name, occupation, is_demo, created_at FROM users WHERE email = ?",
    [email]
  );
  if (existing) return existing;

  const userId = crypto.randomUUID();
  const now = new Date().toISOString();
  const cfg = OCCUPATION_CONFIGS[occupation];
  const displayName = `Demo ${cfg.shortLabel}`;
  const passwordHash = hashPassword(`demo-${occupation}-cashdoctor`);

  await db.execute(
    `INSERT INTO users (id, email, password_hash, name, occupation, is_demo, created_at)
     VALUES (?, ?, ?, ?, ?, 1, ?)`,
    [userId, email, passwordHash, displayName, occupation, now]
  );

  await seedUserDefaults(userId, occupation, displayName, "INR");
  await seedDemoDatasetForUser(userId, occupation);

  return {
    id: userId,
    email,
    name: displayName,
    occupation,
    is_demo: 1,
    created_at: now,
  };
}
