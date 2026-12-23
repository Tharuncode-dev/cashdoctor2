"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  BarChart3,
  Bell,
  Bot,
  Calendar,
  CreditCard,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Menu,
  Moon,
  PiggyBank,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Smartphone,
  Sparkles,
  Sun,
  Target,
  TrendingDown,
  TrendingUp,
  Wallet as WalletIcon,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { computeOverviewMetrics, filterTransactionsByDate } from "@/lib/finance";
import { OCCUPATION_CONFIGS, formatCurrency } from "@/lib/occupations";
import type { BootstrapPayload, DatePreset, Transaction, TransactionType } from "@/lib/types";
import AnalyticsView from "./AnalyticsView";
import AssistantView from "./AssistantView";
import BudgetsView from "./BudgetsView";
import ChartsSection from "./ChartsSection";
import GoalsView from "./GoalsView";
import OccupationPanels from "./OccupationPanels";
import SettingsView from "./SettingsView";
import TransactionModal from "./TransactionModal";
import TransactionsView from "./TransactionsView";
import WalletsCategoriesView from "./WalletsCategoriesView";

type TabId =
  | "dashboard"
  | "transactions"
  | "income"
  | "expenses"
  | "budgets"
  | "goals"
  | "wallets"
  | "analytics"
  | "assistant"
  | "settings";

const OFFLINE_QUEUE_KEY = "cashdoctor_offline_tx_queue";

export default function DashboardApp() {
  const router = useRouter();
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [dbMode, setDbMode] = useState("sqlite");
  const [aiConfigured, setAiConfigured] = useState(false);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<TabId>("dashboard");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Top nav filters
  const [globalSearch, setGlobalSearch] = useState("");
  const [datePreset, setDatePreset] = useState<DatePreset>("this_month");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");

  // Notifications & theme
  const [notifOpen, setNotifOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");

  // Transaction Modal
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txModalDefaultType, setTxModalDefaultType] = useState<TransactionType>("expense");
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  // Offline Cash Mode & Auto-Sync
  const [browserOffline, setBrowserOffline] = useState(false);
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<Array<Record<string, unknown>>>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
      return raw ? (JSON.parse(raw) as Array<Record<string, unknown>>) : [];
    } catch {
      return [];
    }
  });
  const [syncingOffline, setSyncingOffline] = useState(false);

  const isOfflineMode = browserOffline || simulatedOffline;

  const applyTheme = useCallback((next: "light" | "dark") => {
    setTheme(next);
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", next === "dark");
    }
  }, []);

  const loadBootstrap = useCallback(async () => {
    try {
      const res = await fetch("/api/bootstrap", { cache: "no-store" });
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      if (!res.ok) return;
      const json = await res.json();
      setData(json);
      if (json.meta?.dbMode) setDbMode(json.meta.dbMode);
      if (typeof json.meta?.aiConfigured === "boolean") setAiConfigured(json.meta.aiConfigured);
      if (json.profile?.theme) applyTheme(json.profile.theme);
    } finally {
      setLoading(false);
    }
  }, [router, applyTheme]);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  // Listen for network changes
  useEffect(() => {
    const updateOnline = () => setBrowserOffline(!navigator.onLine);
    updateOnline();
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, []);

  const syncOfflineQueue = useCallback(async () => {
    if (offlineQueue.length === 0 || isOfflineMode || syncingOffline) return;
    setSyncingOffline(true);
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: offlineQueue }),
      });
      if (res.ok) {
        localStorage.removeItem(OFFLINE_QUEUE_KEY);
        setOfflineQueue([]);
        await loadBootstrap();
      }
    } finally {
      setSyncingOffline(false);
    }
  }, [offlineQueue, isOfflineMode, syncingOffline, loadBootstrap]);

  // Automatically sync queued offline cash transactions when internet returns
  useEffect(() => {
    if (isOfflineMode || offlineQueue.length === 0) return;
    const timer = window.setTimeout(() => {
      void syncOfflineQueue();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [isOfflineMode, offlineQueue.length, syncOfflineQueue]);

  function handleQueueOffline(item: Record<string, unknown>) {
    const next = [...offlineQueue, item];
    setOfflineQueue(next);
    try {
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  async function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    applyTheme(next);
    await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: next }),
    });
  }

  const filteredTx = useMemo(() => {
    if (!data) return [];
    const byDate = filterTransactionsByDate(data.transactions, datePreset, customStart, customEnd);
    const q = globalSearch.trim().toLowerCase();
    if (!q) return byDate;
    return byDate.filter((t) =>
      `${t.title} ${t.category_name} ${t.notes} ${t.payment_method}`.toLowerCase().includes(q)
    );
  }, [data, datePreset, customStart, customEnd, globalSearch]);

  if (loading || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="space-y-3 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 text-white animate-pulse">
            <WalletIcon className="h-6 w-6" />
          </div>
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
            Loading your CashDoctor workspace...
          </p>
        </div>
      </div>
    );
  }

  const occ = data.user.occupation;
  const occCfg = OCCUPATION_CONFIGS[occ];
  const currency = data.profile.currency || "INR";
  const fmt = (v: number) => formatCurrency(v, currency);
  const metrics = computeOverviewMetrics(data, filteredTx);
  const unreadCount = data.notifications.filter((n) => n.is_read === 0).length;

  const allNavItems: Array<{
    id: TabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: "dashboard",
      label: occ === "kids" ? "My Piggy Bank" : "Dashboard",
      icon: occ === "kids" ? PiggyBank : LayoutDashboard,
    },
    {
      id: "transactions",
      label: occ === "kids" ? "Money Log" : "Transactions",
      icon: ListOrdered,
    },
    { id: "income", label: "Income", icon: TrendingUp },
    { id: "expenses", label: "Expenses", icon: TrendingDown },
    { id: "budgets", label: "Budgets", icon: CreditCard },
    {
      id: "goals",
      label: occ === "kids" ? "My Goals" : "Savings Goals",
      icon: Target,
    },
    { id: "wallets", label: "Wallets & Categories", icon: WalletIcon },
    { id: "analytics", label: "Analytics", icon: BarChart3 },
    {
      id: "assistant",
      label: occ === "kids" ? "Money Helper" : "AI Assistant",
      icon: Bot,
    },
    {
      id: "settings",
      label: occ === "kids" ? "Parent & Settings" : "Settings",
      icon: Settings,
    },
  ];

  const allowedNavItems = allNavItems.filter((item) => occCfg.navItems.includes(item.id));

  function openNewTx(defaultType: TransactionType = "expense") {
    setEditingTx(null);
    setTxModalDefaultType(defaultType);
    setTxModalOpen(true);
  }

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Left Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:flex">
        <div className="flex items-center gap-2.5 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <Link href="/" className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-xs"
              style={{ backgroundColor: occCfg.accentColor }}
            >
              <WalletIcon className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold leading-none text-slate-900 dark:text-white">
                CashDoctor
              </p>
              <p className="mt-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                {occCfg.label} Mode
              </p>
            </div>
          </Link>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {allowedNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-blue-50 font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 p-4 dark:border-slate-800">
          <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
            <p className="font-semibold text-slate-800 dark:text-slate-200">
              {occCfg.specialFeatureName}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Currency: {currency} · {data.wallets.length} Wallet(s)
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 flex w-64 flex-col bg-white p-4 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <span className="font-bold text-slate-900 dark:text-white">CashDoctor</span>
              <button type="button" onClick={() => setMobileNavOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="mt-3 flex-1 space-y-1">
              {allowedNavItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${
                      activeTab === item.id
                        ? "bg-blue-50 font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-slate-200 py-2 text-xs font-semibold"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 lg:px-6">
          <div className="flex flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Search */}
            <div className="relative hidden w-full max-w-xs sm:block">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search transactions..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            {/* Date Filter */}
            <div className="flex items-center gap-1.5">
              <Calendar className="hidden h-4 w-4 text-slate-400 md:block" />
              <select
                value={datePreset}
                onChange={(e) => setDatePreset(e.target.value as DatePreset)}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="today">Today</option>
                <option value="this_week">This Week</option>
                <option value="this_month">This Month</option>
                <option value="last_month">Last Month</option>
                <option value="all">All Time</option>
                <option value="custom">Custom Range</option>
              </select>
              {datePreset === "custom" && (
                <div className="flex items-center gap-1">
                  <input
                    type="date"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Offline Cash Mode Toggle + Sync Pill */}
            <button
              type="button"
              onClick={() => setSimulatedOffline((v) => !v)}
              title="Toggle Offline Cash Mode (queues cash transactions locally & syncs when online)"
              className={`hidden items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold sm:inline-flex ${
                isOfflineMode
                  ? "border-amber-300 bg-amber-50 text-amber-800"
                  : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              }`}
            >
              {isOfflineMode ? <WifiOff className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5 text-emerald-600" />}
              {isOfflineMode ? "Offline Cash" : "Synced"}
              {offlineQueue.length > 0 && ` (${offlineQueue.length})`}
            </button>

            {offlineQueue.length > 0 && !isOfflineMode && (
              <button
                type="button"
                onClick={syncOfflineQueue}
                className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncingOffline ? "animate-spin" : ""}`} />
                Sync ({offlineQueue.length})
              </button>
            )}

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              title="Toggle Dark / Light Mode"
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                    <span className="text-xs font-bold">Notifications</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch("/api/notifications", {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ action: "markAllRead" }),
                        });
                        await loadBootstrap();
                      }}
                      className="text-[11px] font-semibold text-blue-600"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="mt-2 max-h-64 space-y-2 overflow-y-auto">
                    {data.notifications.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-400">All caught up!</p>
                    ) : (
                      data.notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`rounded-xl p-2.5 text-xs ${
                            n.is_read === 0
                              ? "bg-blue-50/70 dark:bg-blue-950/30"
                              : "bg-slate-50 dark:bg-slate-800/50"
                          }`}
                        >
                          <p className="font-bold text-slate-900 dark:text-white">{n.title}</p>
                          <p className="mt-0.5 text-slate-600 dark:text-slate-300">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Badge */}
            <button
              type="button"
              onClick={() => setActiveTab("settings")}
              className="hidden items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 md:inline-flex"
            >
              <span
                className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-white"
                style={{ backgroundColor: occCfg.accentColor }}
              >
                {data.user.name.slice(0, 1).toUpperCase()}
              </span>
              <span>{data.user.name}</span>
            </button>

            <button
              type="button"
              onClick={() => openNewTx("expense")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Add Transaction</span>
            </button>
          </div>
        </header>

        {/* Demo Account Notice Banner */}
        {data.user.is_demo === 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-200 bg-blue-50 px-6 py-2 text-xs text-blue-900 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-blue-600" />
              <span>
                <strong>Demo Workspace ({occCfg.label}):</strong> Showing sample demo transactions.
                Changes work live in this demo session, or register a private account for your own
                ledger.
              </span>
            </div>
            <Link
              href="/register"
              className="font-bold text-blue-700 underline hover:text-blue-800 dark:text-blue-300"
            >
              Create Personal Account
            </Link>
          </div>
        )}

        {/* Main Workspace Body */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 lg:p-6">
          {activeTab === "dashboard" && (
            <div className="space-y-6">
              {/* 8 Core Financial Overview Cards */}
              {occ !== "kids" ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    {
                      label: "Total Balance",
                      value: fmt(metrics.totalBalance),
                      sub: "Combined Cash + Online",
                      color: "text-slate-900 dark:text-white",
                      icon: WalletIcon,
                    },
                    {
                      label: "Total Income",
                      value: fmt(metrics.totalIncome),
                      sub: "Selected period inflows",
                      color: "text-emerald-600",
                      icon: ArrowUpRight,
                    },
                    {
                      label: "Total Expenses",
                      value: fmt(metrics.totalExpenses),
                      sub: "Selected period outflows",
                      color: "text-rose-600",
                      icon: ArrowDownRight,
                    },
                    {
                      label: "Total Savings",
                      value: fmt(metrics.totalSavings),
                      sub: "Goals & net surplus",
                      color: "text-blue-600",
                      icon: Target,
                    },
                    {
                      label: "Cash Balance",
                      value: fmt(metrics.cashBalance),
                      sub: "Physical cash wallets",
                      color: "text-amber-600",
                      icon: Banknote,
                    },
                    {
                      label: "Online Balance",
                      value: fmt(metrics.onlineBalance),
                      sub: "UPI, Banks & Cards",
                      color: "text-blue-600",
                      icon: Smartphone,
                    },
                    {
                      label: "Monthly Budget",
                      value: metrics.monthlyBudget > 0 ? fmt(metrics.monthlyBudget) : "Not Set",
                      sub: "Current month cap",
                      color: "text-slate-900 dark:text-white",
                      icon: CreditCard,
                    },
                    {
                      label: "Remaining Budget",
                      value:
                        metrics.monthlyBudget > 0 ? fmt(metrics.remainingBudget) : "Set in Budgets",
                      sub:
                        metrics.monthlyBudget > 0
                          ? `Spent ${fmt(metrics.thisMonthExpenses)} this month`
                          : "Create a monthly budget",
                      color:
                        metrics.remainingBudget < 0 ? "text-rose-600" : "text-emerald-600",
                      icon: TrendingUp,
                    },
                  ].map((card) => {
                    const Icon = card.icon;
                    return (
                      <div
                        key={card.label}
                        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-500">{card.label}</span>
                          <Icon className="h-4 w-4 text-slate-400" />
                        </div>
                        <p className={`mt-2 text-2xl font-bold tracking-tight ${card.color}`}>
                          {card.value}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-400">{card.sub}</p>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-3xl border-2 border-emerald-200 bg-white p-5 dark:border-emerald-900 dark:bg-slate-900">
                    <p className="text-xs font-bold text-emerald-700">Money Received</p>
                    <p className="mt-1 text-2xl font-extrabold text-emerald-600">
                      {fmt(metrics.totalIncome)}
                    </p>
                  </div>
                  <div className="rounded-3xl border-2 border-rose-200 bg-white p-5 dark:border-rose-900 dark:bg-slate-900">
                    <p className="text-xs font-bold text-rose-700">Money Spent</p>
                    <p className="mt-1 text-2xl font-extrabold text-rose-600">
                      {fmt(metrics.totalExpenses)}
                    </p>
                  </div>
                  <div className="rounded-3xl border-2 border-amber-200 bg-white p-5 dark:border-amber-900 dark:bg-slate-900">
                    <p className="text-xs font-bold text-amber-700">Piggy Bank Cash</p>
                    <p className="mt-1 text-2xl font-extrabold text-amber-600">
                      {fmt(metrics.cashBalance)}
                    </p>
                  </div>
                  <div className="rounded-3xl border-2 border-blue-200 bg-white p-5 dark:border-blue-900 dark:bg-slate-900">
                    <p className="text-xs font-bold text-blue-700">Saved in Goals</p>
                    <p className="mt-1 text-2xl font-extrabold text-blue-600">
                      {fmt(metrics.totalSavings)}
                    </p>
                  </div>
                </div>
              )}

              {/* Occupation-Specific Interactive Panel */}
              <OccupationPanels
                data={data}
                onRefresh={loadBootstrap}
                onQuickAdd={(t) => openNewTx(t)}
              />

              {/* Interactive Charts */}
              <ChartsSection
                data={data}
                filteredTx={filteredTx}
                compactKids={occ === "kids"}
              />

              {/* Bottom Summary Row: Recent Transactions, Budget Progress, Savings Progress */}
              <div className="grid gap-6 lg:grid-cols-3">
                {/* Recent Transactions */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Recent Transactions
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab("transactions")}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                    >
                      View all
                    </button>
                  </div>
                  <div className="mt-4 space-y-3">
                    {filteredTx.slice(0, 5).map((tx) => (
                      <div key={tx.id} className="flex items-center justify-between text-xs">
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">{tx.title}</p>
                          <p className="text-slate-500">
                            {tx.category_name} · {tx.payment_method} · {tx.date}
                          </p>
                        </div>
                        <span
                          className={`font-bold ${
                            tx.type === "income" ? "text-emerald-600" : "text-rose-600"
                          }`}
                        >
                          {tx.type === "income" ? "+" : "-"}
                          {fmt(tx.amount)}
                        </span>
                      </div>
                    ))}
                    {filteredTx.length === 0 && (
                      <p className="text-xs text-slate-400">No transactions yet in this period.</p>
                    )}
                  </div>
                </div>

                {/* Budget Progress */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Budget Progress
                    </h3>
                    {occCfg.navItems.includes("budgets") && (
                      <button
                        type="button"
                        onClick={() => setActiveTab("budgets")}
                        className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                      >
                        Manage
                      </button>
                    )}
                  </div>
                  <div className="mt-4 space-y-3">
                    {data.budgets.slice(0, 4).map((b) => {
                      const prefix = new Date().toISOString().slice(0, 7);
                      const spent = data.transactions
                        .filter(
                          (t) =>
                            t.approval_status === "approved" &&
                            t.type === "expense" &&
                            t.date.startsWith(prefix) &&
                            (!b.category_name || t.category_name === b.category_name)
                        )
                        .reduce((s, t) => s + t.amount, 0);
                      const pct =
                        b.amount_limit > 0
                          ? Math.min(100, Math.round((spent / b.amount_limit) * 100))
                          : 0;
                      return (
                        <div key={b.id}>
                          <div className="flex justify-between text-xs">
                            <span className="font-semibold text-slate-700 dark:text-slate-200">
                              {b.name}
                            </span>
                            <span className="text-slate-500">
                              {fmt(spent)} / {fmt(b.amount_limit)}
                            </span>
                          </div>
                          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div
                              className={`h-full rounded-full ${
                                pct >= 100
                                  ? "bg-rose-500"
                                  : pct >= 80
                                  ? "bg-amber-500"
                                  : "bg-blue-600"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                    {data.budgets.length === 0 && (
                      <p className="text-xs text-slate-400">No budgets set yet.</p>
                    )}
                  </div>
                </div>

                {/* Savings Goals Progress */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Savings Goals
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab("goals")}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                    >
                      Contribute
                    </button>
                  </div>
                  <div className="mt-4 space-y-3">
                    {data.goals.slice(0, 4).map((g) => {
                      const pct =
                        g.target_amount > 0
                          ? Math.min(100, Math.round((g.current_amount / g.target_amount) * 100))
                          : 0;
                      return (
                        <div key={g.id}>
                          <div className="flex justify-between text-xs">
                            <span className="font-semibold text-slate-700 dark:text-slate-200">
                              {g.name}
                            </span>
                            <span className="font-semibold text-emerald-600">{pct}%</span>
                          </div>
                          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div
                              className="h-full rounded-full bg-emerald-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                    {data.goals.length === 0 && (
                      <p className="text-xs text-slate-400">No savings goals created yet.</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "transactions" && (
            <TransactionsView
              data={data}
              filteredByDate={filteredTx}
              globalSearch={globalSearch}
              onAdd={openNewTx}
              onEdit={(tx) => {
                setEditingTx(tx);
                setTxModalOpen(true);
              }}
              onRefresh={loadBootstrap}
            />
          )}

          {activeTab === "income" && (
            <TransactionsView
              data={data}
              filteredByDate={filteredTx}
              globalSearch={globalSearch}
              forcedType="income"
              onAdd={openNewTx}
              onEdit={(tx) => {
                setEditingTx(tx);
                setTxModalOpen(true);
              }}
              onRefresh={loadBootstrap}
            />
          )}

          {activeTab === "expenses" && (
            <TransactionsView
              data={data}
              filteredByDate={filteredTx}
              globalSearch={globalSearch}
              forcedType="expense"
              onAdd={openNewTx}
              onEdit={(tx) => {
                setEditingTx(tx);
                setTxModalOpen(true);
              }}
              onRefresh={loadBootstrap}
            />
          )}

          {activeTab === "budgets" && <BudgetsView data={data} onRefresh={loadBootstrap} />}

          {activeTab === "goals" && <GoalsView data={data} onRefresh={loadBootstrap} />}

          {activeTab === "wallets" && (
            <WalletsCategoriesView data={data} onRefresh={loadBootstrap} />
          )}

          {activeTab === "analytics" && (
            <AnalyticsView data={data} filteredByDate={filteredTx} />
          )}

          {activeTab === "assistant" && (
            <AssistantView data={data} aiConfigured={aiConfigured} />
          )}

          {activeTab === "settings" && (
            <SettingsView
              data={data}
              dbMode={dbMode}
              aiConfigured={aiConfigured}
              onRefresh={loadBootstrap}
              onThemeChange={applyTheme}
            />
          )}
        </main>
      </div>

      {/* Add / Edit Transaction Modal */}
      <TransactionModal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        onSaved={loadBootstrap}
        occupation={occ}
        wallets={data.wallets}
        categories={data.categories}
        familyMembers={data.familyMembers}
        editingTx={editingTx}
        defaultType={txModalDefaultType}
        isOfflineMode={isOfflineMode}
        onQueueOffline={handleQueueOffline}
      />
    </div>
  );
}
