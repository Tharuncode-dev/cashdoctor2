"use client";

import { useState } from "react";
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Plus,
  Repeat,
  Trash2,
} from "lucide-react";
import { formatCurrency } from "@/lib/occupations";
import type { BootstrapPayload, PaymentMethod } from "@/lib/types";

interface BudgetsViewProps {
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
}

export default function BudgetsView({ data, onRefresh }: BudgetsViewProps) {
  const currency = data.profile.currency || "INR";
  const fmt = (v: number) => formatCurrency(v, currency);
  const currentMonth = new Date().toISOString().slice(0, 7);

  // Budget form
  const [name, setName] = useState("");
  const [period, setPeriod] = useState<"monthly" | "weekly">("monthly");
  const [categoryName, setCategoryName] = useState("");
  const [limit, setLimit] = useState("");

  // Recurring / EMI / Subscription form
  const [recTitle, setRecTitle] = useState("");
  const [recAmount, setRecAmount] = useState("");
  const [recKind, setRecKind] = useState<"recurring" | "subscription" | "emi" | "rent" | "utility">(
    "subscription"
  );
  const [recFreq, setRecFreq] = useState<"monthly" | "weekly" | "yearly">("monthly");
  const [recInstallments, setRecInstallments] = useState("");

  // Reminder form
  const [remTitle, setRemTitle] = useState("");
  const [remAmount, setRemAmount] = useState("");
  const [remDate, setRemDate] = useState(new Date().toISOString().slice(0, 10));
  const [remKind, setRemKind] = useState<"bill" | "emi" | "fee" | "tax" | "custom">("bill");

  const [busy, setBusy] = useState(false);

  const now = new Date();
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - 7);
  const weekStartIso = weekStart.toISOString().slice(0, 10);

  function computeSpent(bPeriod: "weekly" | "monthly", bCat: string | null): number {
    return data.transactions
      .filter((t) => {
        if (t.approval_status !== "approved" || t.type !== "expense") return false;
        if (bCat && t.category_name !== bCat) return false;
        if (bPeriod === "monthly") return t.date.startsWith(currentMonth);
        return t.date >= weekStartIso;
      })
      .reduce((s, t) => s + t.amount, 0);
  }

  async function createBudget(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || Number(limit) <= 0) return;
    setBusy(true);
    try {
      await fetch("/api/budgets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          period,
          category_name: categoryName || null,
          amount_limit: Number(limit),
        }),
      });
      setName("");
      setLimit("");
      setCategoryName("");
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function deleteBudget(id: string) {
    await fetch(`/api/budgets?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await onRefresh();
  }

  async function createRecurring(e: React.FormEvent) {
    e.preventDefault();
    if (!recTitle.trim() || Number(recAmount) <= 0) return;
    setBusy(true);
    try {
      const defWallet = data.wallets[0];
      await fetch("/api/recurring", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: recTitle.trim(),
          amount: Number(recAmount),
          type: "expense",
          kind: recKind,
          category_name:
            recKind === "emi"
              ? "EMI & Loans"
              : recKind === "subscription"
              ? "Subscriptions"
              : recKind === "rent"
              ? "Rent"
              : "Bills",
          payment_method: (defWallet?.payment_channel === "cash" ? "Cash" : "UPI") as PaymentMethod,
          wallet_id: defWallet?.id,
          frequency: recFreq,
          remaining_installments: recKind === "emi" && recInstallments ? Number(recInstallments) : null,
        }),
      });
      setRecTitle("");
      setRecAmount("");
      setRecInstallments("");
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function createReminder(e: React.FormEvent) {
    e.preventDefault();
    if (!remTitle.trim()) return;
    setBusy(true);
    try {
      await fetch("/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: remTitle.trim(),
          amount: Number(remAmount || 0),
          due_date: remDate,
          kind: remKind,
        }),
      });
      setRemTitle("");
      setRemAmount("");
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Budgets List + Creator */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Weekly, Monthly & Category Budgets
          </h2>
          {data.budgets.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              No budgets configured yet. Create a monthly or category budget on the right.
            </div>
          ) : (
            data.budgets.map((b) => {
              const spent = computeSpent(b.period, b.category_name);
              const pct = b.amount_limit > 0 ? Math.round((spent / b.amount_limit) * 100) : 0;
              const barPct = Math.min(100, pct);
              const over = pct >= 100;
              const warn = pct >= b.alert_threshold && !over;

              return (
                <div
                  key={b.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-slate-900 dark:text-white">{b.name}</h3>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {b.period}
                        </span>
                        {b.category_name && (
                          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                            {b.category_name}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Spent {fmt(spent)} of {fmt(b.amount_limit)} ({pct}%) · Remaining:{" "}
                        <strong className={over ? "text-rose-600" : "text-emerald-600"}>
                          {fmt(b.amount_limit - spent)}
                        </strong>
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {(over || warn) && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                            over ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {over ? "Exceeded" : "Near Limit"}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => deleteBudget(b.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`animate-bar h-full rounded-full ${
                        over ? "bg-rose-500" : warn ? "bg-amber-500" : "bg-blue-600"
                      }`}
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Create Budget Card */}
        <form
          onSubmit={createBudget}
          className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-4"
        >
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Set New Budget</h3>
          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Budget Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Monthly Food Cap"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Period
              </label>
              <select
                value={period}
                onChange={(e) => setPeriod(e.target.value as "monthly" | "weekly")}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="monthly">Monthly</option>
                <option value="weekly">Weekly</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Limit Amount
              </label>
              <input
                type="number"
                required
                min="1"
                value={limit}
                onChange={(e) => setLimit(e.target.value)}
                placeholder="5000"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Category (Optional)
            </label>
            <select
              value={categoryName}
              onChange={(e) => setCategoryName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">Overall Budget (All Categories)</option>
              {data.categories
                .filter((c) => c.type === "expense")
                .map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Save Budget
          </button>
        </form>
      </div>

      {/* Recurring, Subscriptions, EMIs & Bill Reminders */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recurring / Subscriptions / EMIs */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <Repeat className="h-5 w-5 text-blue-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Recurring Expenses, Subscriptions & EMIs
              </h3>
              <p className="text-xs text-slate-500">
                Process due items in one click to log transactions and decrement EMI installments
              </p>
            </div>
          </div>

          <form onSubmit={createRecurring} className="mt-4 grid gap-2 sm:grid-cols-4">
            <input
              type="text"
              value={recTitle}
              onChange={(e) => setRecTitle(e.target.value)}
              placeholder="Title (Netflix, Car EMI)"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 sm:col-span-2"
            />
            <input
              type="number"
              value={recAmount}
              onChange={(e) => setRecAmount(e.target.value)}
              placeholder="Amount"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
            <select
              value={recKind}
              onChange={(e) =>
                setRecKind(
                  e.target.value as "recurring" | "subscription" | "emi" | "rent" | "utility"
                )
              }
              className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="subscription">Subscription</option>
              <option value="emi">EMI / Loan</option>
              <option value="rent">Rent</option>
              <option value="utility">Utility</option>
              <option value="recurring">Recurring</option>
            </select>
            <select
              value={recFreq}
              onChange={(e) => setRecFreq(e.target.value as "monthly" | "weekly" | "yearly")}
              className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="monthly">Monthly</option>
              <option value="weekly">Weekly</option>
              <option value="yearly">Yearly</option>
            </select>
            {recKind === "emi" && (
              <input
                type="number"
                value={recInstallments}
                onChange={(e) => setRecInstallments(e.target.value)}
                placeholder="EMIs left"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            )}
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600"
            >
              Add Schedule
            </button>
          </form>

          <div className="mt-4 space-y-2.5">
            {data.recurring.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/50"
              >
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">
                    {item.title}{" "}
                    <span className="ml-1 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] uppercase text-blue-700">
                      {item.kind}
                    </span>
                  </p>
                  <p className="text-slate-500">
                    {fmt(item.amount)} · {item.frequency} · Next due: {item.next_due_date}
                    {item.remaining_installments !== null &&
                      ` · ${item.remaining_installments} EMIs left`}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch("/api/recurring", {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ id: item.id, action: "processNow" }),
                      });
                      await onRefresh();
                    }}
                    className="rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-700"
                  >
                    Record Now
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/recurring?id=${encodeURIComponent(item.id)}`, {
                        method: "DELETE",
                      });
                      await onRefresh();
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Bill Payment Reminders */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <BellRing className="h-5 w-5 text-amber-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Bill & Payment Reminders
              </h3>
              <p className="text-xs text-slate-500">Never miss electricity, rent, EMI, or fee due dates</p>
            </div>
          </div>

          <form onSubmit={createReminder} className="mt-4 grid gap-2 sm:grid-cols-4">
            <input
              type="text"
              value={remTitle}
              onChange={(e) => setRemTitle(e.target.value)}
              placeholder="Bill Title"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 sm:col-span-2"
            />
            <input
              type="number"
              value={remAmount}
              onChange={(e) => setRemAmount(e.target.value)}
              placeholder="Amount"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              type="date"
              value={remDate}
              onChange={(e) => setRemDate(e.target.value)}
              className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
            <select
              value={remKind}
              onChange={(e) =>
                setRemKind(e.target.value as "bill" | "emi" | "fee" | "tax" | "custom")
              }
              className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="bill">Utility Bill</option>
              <option value="emi">EMI</option>
              <option value="fee">College / School Fee</option>
              <option value="tax">Tax</option>
              <option value="custom">Other</option>
            </select>
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700"
            >
              Add Reminder
            </button>
          </form>

          <div className="mt-4 space-y-2.5">
            {data.reminders.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/50"
              >
                <div>
                  <p
                    className={`font-bold ${
                      r.status === "paid"
                        ? "line-through text-slate-400"
                        : "text-slate-900 dark:text-white"
                    }`}
                  >
                    {r.title}
                  </p>
                  <p className="text-slate-500">
                    {fmt(r.amount)} · Due {r.due_date} · {r.kind}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch("/api/reminders", {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          id: r.id,
                          status: r.status === "paid" ? "pending" : "paid",
                        }),
                      });
                      await onRefresh();
                    }}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold ${
                      r.status === "paid"
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-blue-50 text-blue-700"
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {r.status === "paid" ? "Paid" : "Mark Paid"}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/reminders?id=${encodeURIComponent(r.id)}`, {
                        method: "DELETE",
                      });
                      await onRefresh();
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
