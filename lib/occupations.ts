import type { OccupationId, PaymentChannel, PaymentMethod } from "./types";

export interface OccupationConfig {
  id: OccupationId;
  label: string;
  shortLabel: string;
  tagline: string;
  description: string;
  accentColor: string;
  badgeText: string;
  navItems: string[];
  specialFeatureName: string;
  defaultWallets: Array<{
    name: string;
    type: "cash" | "online" | "bank" | "credit" | "piggy_bank" | "business" | "shared";
    payment_channel: PaymentChannel;
    scope: "personal" | "business" | "family";
    is_default: number;
  }>;
  defaultCategories: Array<{
    name: string;
    type: "income" | "expense";
    icon: string;
    color: string;
    occupation_tag: string;
  }>;
}

export const CURRENCIES: Record<string, { symbol: string; name: string; locale: string }> = {
  INR: { symbol: "₹", name: "Indian Rupee (INR)", locale: "en-IN" },
  USD: { symbol: "$", name: "US Dollar (USD)", locale: "en-US" },
  EUR: { symbol: "€", name: "Euro (EUR)", locale: "en-IE" },
  GBP: { symbol: "£", name: "British Pound (GBP)", locale: "en-GB" },
  AED: { symbol: "AED ", name: "UAE Dirham (AED)", locale: "en-AE" },
  JPY: { symbol: "¥", name: "Japanese Yen (JPY)", locale: "ja-JP" },
};

export function formatCurrency(amount: number, currency = "INR"): string {
  const cfg = CURRENCIES[currency] || CURRENCIES.INR;
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat(cfg.locale, {
      style: "currency",
      currency,
      maximumFractionDigits: currency === "JPY" ? 0 : 2,
    }).format(safe);
  } catch {
    return `${cfg.symbol}${safe.toFixed(2)}`;
  }
}

export function getPaymentChannel(method: PaymentMethod): PaymentChannel {
  return method === "Cash" ? "cash" : "online";
}

export const BASE_EXPENSE_CATEGORIES: Array<{
  name: string;
  icon: string;
  color: string;
}> = [
  { name: "Food", icon: "Utensils", color: "#F97316" },
  { name: "Shopping", icon: "ShoppingBag", color: "#EC4899" },
  { name: "Transportation", icon: "Car", color: "#3B82F6" },
  { name: "Education", icon: "GraduationCap", color: "#8B5CF6" },
  { name: "Healthcare", icon: "HeartPulse", color: "#EF4444" },
  { name: "Entertainment", icon: "Film", color: "#A855F7" },
  { name: "Rent", icon: "Home", color: "#0EA5E9" },
  { name: "Electricity", icon: "Zap", color: "#EAB308" },
  { name: "Bills", icon: "Receipt", color: "#64748B" },
  { name: "Groceries", icon: "ShoppingCart", color: "#10B981" },
  { name: "Travel", icon: "Plane", color: "#06B6D4" },
  { name: "Investments", icon: "TrendingUp", color: "#059669" },
  { name: "Others", icon: "CircleDot", color: "#6B7280" },
];

export const OCCUPATION_CONFIGS: Record<OccupationId, OccupationConfig> = {
  student: {
    id: "student",
    label: "Student",
    shortLabel: "Student",
    tagline: "Pocket money, college fees, splits & Money Survival Mode",
    description:
      "Built for school and college students to stretch pocket money, split group expenses, track fees, and stay within daily spending limits.",
    accentColor: "#2563EB",
    badgeText: "Money Survival Mode",
    navItems: [
      "dashboard",
      "transactions",
      "income",
      "expenses",
      "budgets",
      "goals",
      "wallets",
      "analytics",
      "assistant",
      "settings",
    ],
    specialFeatureName: "Money Survival Mode",
    defaultWallets: [
      { name: "Cash Pocket", type: "cash", payment_channel: "cash", scope: "personal", is_default: 1 },
      { name: "UPI / Student Bank", type: "online", payment_channel: "online", scope: "personal", is_default: 0 },
    ],
    defaultCategories: [
      { name: "Pocket Money", type: "income", icon: "Wallet", color: "#10B981", occupation_tag: "student" },
      { name: "Scholarship / Stipend", type: "income", icon: "Award", color: "#059669", occupation_tag: "student" },
      { name: "College Fees", type: "expense", icon: "GraduationCap", color: "#6366F1", occupation_tag: "student" },
      { name: "Hostel & Canteen", type: "expense", icon: "Coffee", color: "#F97316", occupation_tag: "student" },
      { name: "Books & Stationery", type: "expense", icon: "BookOpen", color: "#8B5CF6", occupation_tag: "student" },
      { name: "Group Split", type: "expense", icon: "Users", color: "#0EA5E9", occupation_tag: "student" },
    ],
  },
  kids: {
    id: "kids",
    label: "Kids Mode",
    shortLabel: "Kids",
    tagline: "Digital piggy bank, savings rewards & fun money learning",
    description:
      "A playful, colourful, and simple money world with a digital piggy bank, reward stars, learning quizzes, and parent approval controls.",
    accentColor: "#F59E0B",
    badgeText: "Piggy Bank & Rewards",
    navItems: [
      "dashboard",
      "transactions",
      "goals",
      "wallets",
      "assistant",
      "settings",
    ],
    specialFeatureName: "Digital Piggy Bank & Learning Games",
    defaultWallets: [
      { name: "My Piggy Bank (Cash)", type: "piggy_bank", payment_channel: "cash", scope: "personal", is_default: 1 },
      { name: "Parent Managed Wallet", type: "online", payment_channel: "online", scope: "personal", is_default: 0 },
    ],
    defaultCategories: [
      { name: "Pocket Money", type: "income", icon: "Coins", color: "#10B981", occupation_tag: "kids" },
      { name: "Chore Reward", type: "income", icon: "Star", color: "#F59E0B", occupation_tag: "kids" },
      { name: "Birthday Gift", type: "income", icon: "Gift", color: "#EC4899", occupation_tag: "kids" },
      { name: "Toys & Games", type: "expense", icon: "Gamepad2", color: "#8B5CF6", occupation_tag: "kids" },
      { name: "Snacks & Treats", type: "expense", icon: "IceCream", color: "#F97316", occupation_tag: "kids" },
      { name: "Books & Art", type: "expense", icon: "Palette", color: "#3B82F6", occupation_tag: "kids" },
    ],
  },
  salaried: {
    id: "salaried",
    label: "Salaried Employee",
    shortLabel: "Salaried",
    tagline: "Salary planner, EMIs, bills, subscriptions & emergency fund",
    description:
      "Structured monthly financial planning with automatic salary distribution, EMI tracking, utility reminders, subscriptions, and savings ratio.",
    accentColor: "#2563EB",
    badgeText: "Salary Planner",
    navItems: [
      "dashboard",
      "transactions",
      "income",
      "expenses",
      "budgets",
      "goals",
      "wallets",
      "analytics",
      "assistant",
      "settings",
    ],
    specialFeatureName: "Salary Planner & EMI Tracker",
    defaultWallets: [
      { name: "Salary Bank Account", type: "bank", payment_channel: "online", scope: "personal", is_default: 1 },
      { name: "Cash Wallet", type: "cash", payment_channel: "cash", scope: "personal", is_default: 0 },
      { name: "Credit Card", type: "credit", payment_channel: "online", scope: "personal", is_default: 0 },
    ],
    defaultCategories: [
      { name: "Monthly Salary", type: "income", icon: "Briefcase", color: "#10B981", occupation_tag: "salaried" },
      { name: "Bonus / Reimbursements", type: "income", icon: "BadgeDollarSign", color: "#059669", occupation_tag: "salaried" },
      { name: "EMI & Loans", type: "expense", icon: "Landmark", color: "#EF4444", occupation_tag: "salaried" },
      { name: "Subscriptions", type: "expense", icon: "Repeat", color: "#6366F1", occupation_tag: "salaried" },
      { name: "Water & Utilities", type: "expense", icon: "Droplets", color: "#0EA5E9", occupation_tag: "salaried" },
      { name: "Emergency Fund", type: "expense", icon: "ShieldCheck", color: "#10B981", occupation_tag: "salaried" },
    ],
  },
  business: {
    id: "business",
    label: "Business Owner",
    shortLabel: "Business",
    tagline: "Daily sales, cash closing, suppliers, credit & P&L separation",
    description:
      "Keep business and personal finances strictly separated with daily sales vs expenses, Cash vs UPI registers, supplier payouts, and customer credit.",
    accentColor: "#0F766E",
    badgeText: "Business P&L + Cash Closing",
    navItems: [
      "dashboard",
      "transactions",
      "income",
      "expenses",
      "budgets",
      "goals",
      "wallets",
      "analytics",
      "assistant",
      "settings",
    ],
    specialFeatureName: "Daily Cash Closing & Ledger",
    defaultWallets: [
      { name: "Business Cash Counter", type: "cash", payment_channel: "cash", scope: "business", is_default: 1 },
      { name: "Business Current / UPI", type: "business", payment_channel: "online", scope: "business", is_default: 0 },
      { name: "Personal Wallet", type: "cash", payment_channel: "cash", scope: "personal", is_default: 0 },
    ],
    defaultCategories: [
      { name: "Daily Sales", type: "income", icon: "Store", color: "#10B981", occupation_tag: "business" },
      { name: "Credit Collection", type: "income", icon: "HandCoins", color: "#059669", occupation_tag: "business" },
      { name: "Inventory Purchase", type: "expense", icon: "Boxes", color: "#2563EB", occupation_tag: "business" },
      { name: "Supplier Payment", type: "expense", icon: "Truck", color: "#F59E0B", occupation_tag: "business" },
      { name: "Staff & Operations", type: "expense", icon: "Users", color: "#6366F1", occupation_tag: "business" },
      { name: "Shop Rent & Utilities", type: "expense", icon: "Building2", color: "#EF4444", occupation_tag: "business" },
    ],
  },
  freelancer: {
    id: "freelancer",
    label: "Freelancer",
    shortLabel: "Freelancer",
    tagline: "Project income, pending invoices, SaaS stack & tax reserve",
    description:
      "Built for irregular income: track client payments by project, monitor pending invoices, manage software tools, and reserve taxes automatically.",
    accentColor: "#7C3AED",
    badgeText: "Project & Tax Planner",
    navItems: [
      "dashboard",
      "transactions",
      "income",
      "expenses",
      "budgets",
      "goals",
      "wallets",
      "analytics",
      "assistant",
      "settings",
    ],
    specialFeatureName: "Tax Reserve & Project Ledger",
    defaultWallets: [
      { name: "Freelance Bank / UPI", type: "bank", payment_channel: "online", scope: "business", is_default: 1 },
      { name: "Tax Reserve Vault", type: "online", payment_channel: "online", scope: "personal", is_default: 0 },
      { name: "Cash Wallet", type: "cash", payment_channel: "cash", scope: "personal", is_default: 0 },
    ],
    defaultCategories: [
      { name: "Client Payment", type: "income", icon: "Laptop", color: "#10B981", occupation_tag: "freelancer" },
      { name: "Retainer / Milestone", type: "income", icon: "FileCheck", color: "#059669", occupation_tag: "freelancer" },
      { name: "Software Subscriptions", type: "expense", icon: "Cloud", color: "#7C3AED", occupation_tag: "freelancer" },
      { name: "Work Equipment", type: "expense", icon: "Monitor", color: "#2563EB", occupation_tag: "freelancer" },
      { name: "Tax Savings", type: "expense", icon: "Percent", color: "#F59E0B", occupation_tag: "freelancer" },
      { name: "Coworking & Internet", type: "expense", icon: "Wifi", color: "#0EA5E9", occupation_tag: "freelancer" },
    ],
  },
  family: {
    id: "family",
    label: "Family",
    shortLabel: "Family",
    tagline: "Shared household budget, member spending & family goals",
    description:
      "Coordinate household groceries, utility bills, shared wallets, individual member spending caps, and collective family savings goals.",
    accentColor: "#0284C7",
    badgeText: "Shared Household Hub",
    navItems: [
      "dashboard",
      "transactions",
      "income",
      "expenses",
      "budgets",
      "goals",
      "wallets",
      "analytics",
      "assistant",
      "settings",
    ],
    specialFeatureName: "Shared Family Hub",
    defaultWallets: [
      { name: "Shared Family Bank", type: "shared", payment_channel: "online", scope: "family", is_default: 1 },
      { name: "Household Cash Box", type: "cash", payment_channel: "cash", scope: "family", is_default: 0 },
    ],
    defaultCategories: [
      { name: "Family Pool Contribution", type: "income", icon: "Home", color: "#10B981", occupation_tag: "family" },
      { name: "Household Income", type: "income", icon: "Wallet", color: "#059669", occupation_tag: "family" },
      { name: "Household Maintenance", type: "expense", icon: "Wrench", color: "#0284C7", occupation_tag: "family" },
      { name: "Kids & Schooling", type: "expense", icon: "Baby", color: "#EC4899", occupation_tag: "family" },
      { name: "Family Healthcare", type: "expense", icon: "Stethoscope", color: "#EF4444", occupation_tag: "family" },
    ],
  },
};
