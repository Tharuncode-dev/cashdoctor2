export type OccupationId =
  | "student"
  | "kids"
  | "salaried"
  | "business"
  | "freelancer"
  | "family";

export type PaymentMethod =
  | "Cash"
  | "UPI"
  | "Debit Card"
  | "Credit Card"
  | "Bank Transfer";

export type PaymentChannel = "cash" | "online";

export type TransactionType = "income" | "expense";

export type TransactionScope = "personal" | "business" | "family";

export type DatePreset =
  | "today"
  | "this_week"
  | "this_month"
  | "last_month"
  | "all"
  | "custom";

export interface User {
  id: string;
  auth_user_id?: string | null;
  email: string;
  name: string;
  occupation: OccupationId;
  is_demo: number;
  created_at: string;
}

export interface UserProfile {
  user_id: string;
  currency: string;
  theme: "light" | "dark";
  monthly_income_target: number;
  daily_spend_limit: number;
  monthly_budget_limit: number;
  tax_reserve_percent: number;
  kids_pin: string | null;
  parent_user_id: string | null;
  parent_approval_threshold: number;
  avatar_color: string;
  phone: string | null;
  updated_at: string;
}

export interface Wallet {
  id: string;
  user_id: string;
  name: string;
  type: "cash" | "online" | "bank" | "credit" | "piggy_bank" | "business" | "shared";
  payment_channel: PaymentChannel;
  balance: number;
  currency: string;
  scope: TransactionScope;
  is_default: number;
  created_at: string;
}

export interface Category {
  id: string;
  user_id: string;
  name: string;
  type: TransactionType;
  icon: string;
  color: string;
  occupation_tag: string;
  is_default: number;
}

export interface Transaction {
  id: string;
  user_id: string;
  title: string;
  amount: number;
  type: TransactionType;
  category_id: string | null;
  category_name: string;
  date: string;
  payment_method: PaymentMethod;
  payment_channel: PaymentChannel;
  wallet_id: string;
  notes: string;
  scope: TransactionScope;
  receipt_data_url: string | null;
  member_name: string | null;
  project_name: string | null;
  approval_status: "approved" | "pending_parent" | "rejected";
  sync_status: "synced" | "offline_pending";
  created_at: string;
}

export interface Budget {
  id: string;
  user_id: string;
  name: string;
  period: "weekly" | "monthly";
  category_id: string | null;
  category_name: string | null;
  amount_limit: number;
  month_key: string;
  alert_threshold: number;
  created_at: string;
}

export interface SavingsGoal {
  id: string;
  user_id: string;
  name: string;
  target_amount: number;
  current_amount: number;
  target_date: string;
  icon: string;
  color: string;
  reward_badge: string | null;
  created_at: string;
}

export interface GoalContribution {
  id: string;
  goal_id: string;
  user_id: string;
  amount: number;
  wallet_id: string | null;
  note: string;
  date: string;
  created_at: string;
}

export interface RecurringTransaction {
  id: string;
  user_id: string;
  title: string;
  amount: number;
  type: TransactionType;
  kind: "recurring" | "subscription" | "emi" | "rent" | "utility";
  category_name: string;
  payment_method: PaymentMethod;
  wallet_id: string;
  frequency: "daily" | "weekly" | "monthly" | "yearly";
  next_due_date: string;
  active: number;
  remaining_installments: number | null;
  created_at: string;
}

export interface Reminder {
  id: string;
  user_id: string;
  title: string;
  amount: number;
  due_date: string;
  kind: "bill" | "emi" | "fee" | "client_invoice" | "tax" | "custom";
  status: "pending" | "paid" | "dismissed";
  notes: string;
  created_at: string;
}

export interface FamilyGroup {
  id: string;
  owner_user_id: string;
  name: string;
  shared_budget: number;
  created_at: string;
}

export interface FamilyMember {
  id: string;
  group_id: string;
  user_id: string | null;
  member_name: string;
  role: "parent" | "spouse" | "child" | "member";
  monthly_allowance: number;
  linked_email: string | null;
  created_at: string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  level: "info" | "warning" | "alert" | "success";
  is_read: number;
  created_at: string;
}

export interface OccupationRecord {
  id: string;
  user_id: string;
  record_type:
    | "group_split"
    | "customer_credit"
    | "supplier_payable"
    | "cash_closing"
    | "client_invoice"
    | "kids_chore"
    | "kids_quiz";
  title: string;
  party_name: string;
  amount: number;
  status: string;
  meta_json: string;
  date: string;
  created_at: string;
}

export interface BootstrapPayload {
  user: User;
  profile: UserProfile;
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
  contributions: GoalContribution[];
  recurring: RecurringTransaction[];
  reminders: Reminder[];
  familyGroup: FamilyGroup | null;
  familyMembers: FamilyMember[];
  notifications: AppNotification[];
  occupationRecords: OccupationRecord[];
}
