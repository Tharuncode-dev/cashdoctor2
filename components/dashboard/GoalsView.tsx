"use client";

import { useState } from "react";
import { Award, Calendar, Plus, Target, Trash2 } from "lucide-react";
import { formatCurrency } from "@/lib/occupations";
import type { BootstrapPayload, SavingsGoal } from "@/lib/types";

interface GoalsViewProps {
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
}

const GOAL_TEMPLATES = [
  "Buy a Laptop",
  "Buy a Mobile",
  "College Fees",
  "Emergency Fund",
  "Bike Purchase",
  "Vacation",
  "Business Investment",
];

export default function GoalsView({ data, onRefresh }: GoalsViewProps) {
  const currency = data.profile.currency || "INR";
  const fmt = (v: number) => formatCurrency(v, currency);

  const [name, setName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [targetDate, setTargetDate] = useState(() =>
    new Date(Date.now() + 120 * 86400_000).toISOString().slice(0, 10)
  );
  const [color, setColor] = useState("#2563EB");

  const [activeGoal, setActiveGoal] = useState<SavingsGoal | null>(null);
  const [contribAmount, setContribAmount] = useState("");
  const [contribWalletId, setContribWalletId] = useState(data.wallets[0]?.id || "");
  const [deductWallet, setDeductWallet] = useState(true);
  const [contribNote, setContribNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function createGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || Number(targetAmount) <= 0) return;
    setBusy(true);
    try {
      await fetch("/api/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          target_amount: Number(targetAmount),
          target_date: targetDate,
          color,
        }),
      });
      setName("");
      setTargetAmount("");
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function submitContribution(e: React.FormEvent) {
    e.preventDefault();
    if (!activeGoal || Number(contribAmount) <= 0) return;
    setBusy(true);
    try {
      await fetch(`/api/goals/${activeGoal.id}/contribute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(contribAmount),
          wallet_id: contribWalletId || null,
          deductFromWallet: deductWallet,
          note: contribNote || "Goal deposit",
        }),
      });
      setActiveGoal(null);
      setContribAmount("");
      setContribNote("");
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function deleteGoal(id: string) {
    await fetch(`/api/goals?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await onRefresh();
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Goals Grid */}
        <div className="space-y-4 lg:col-span-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Savings Goals</h2>
            <p className="text-xs text-slate-500">
              Track progress toward milestones and contribute directly from your Cash or Online
              wallets
            </p>
          </div>

          {data.goals.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              No savings goals yet. Pick a template or create a custom goal.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {data.goals.map((g) => {
                const pct =
                  g.target_amount > 0
                    ? Math.min(100, Math.round((g.current_amount / g.target_amount) * 100))
                    : 0;
                const remaining = Math.max(0, g.target_amount - g.current_amount);

                return (
                  <div
                    key={g.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div
                            className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
                            style={{ backgroundColor: g.color || "#2563EB" }}
                          >
                            <Target className="h-5 w-5" />
                          </div>
                          <div>
                            <h3 className="font-bold text-slate-900 dark:text-white">{g.name}</h3>
                            <p className="flex items-center gap-1 text-xs text-slate-500">
                              <Calendar className="h-3 w-3" />
                              Target: {g.target_date}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => deleteGoal(g.id)}
                          className="rounded-lg p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-4 flex items-baseline justify-between">
                        <span className="text-xl font-bold text-slate-900 dark:text-white">
                          {fmt(g.current_amount)}
                        </span>
                        <span className="text-xs font-semibold text-slate-500">
                          of {fmt(g.target_amount)} ({pct}%)
                        </span>
                      </div>

                      <div className="mt-2.5 h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="animate-bar h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: pct >= 100 ? "#10B981" : g.color || "#2563EB",
                          }}
                        />
                      </div>

                      <div className="mt-2.5 flex items-center justify-between text-xs">
                        <span className="text-slate-500">
                          Remaining: <strong>{fmt(remaining)}</strong>
                        </span>
                        {g.reward_badge && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">
                            <Award className="h-3 w-3" />
                            {g.reward_badge}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setActiveGoal(g);
                        setContribWalletId(data.wallets[0]?.id || "");
                      }}
                      className="mt-4 w-full rounded-xl bg-blue-50 py-2.5 text-xs font-bold text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300"
                    >
                      + Contribute Money
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Create Goal Card */}
        <form
          onSubmit={createGoal}
          className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-4"
        >
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Create Savings Goal</h3>
          <div className="flex flex-wrap gap-1.5">
            {GOAL_TEMPLATES.map((tpl) => (
              <button
                key={tpl}
                type="button"
                onClick={() => setName(tpl)}
                className="rounded-full border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-blue-500 hover:text-blue-600 dark:border-slate-700 dark:text-slate-300"
              >
                {tpl}
              </button>
            ))}
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Goal Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Buy a Laptop"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Target Amount
              </label>
              <input
                type="number"
                required
                min="1"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                placeholder="50000"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Target Date
              </label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Accent Color
            </label>
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="mt-1 h-9 w-full cursor-pointer rounded-xl border border-slate-300 p-1"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Create Goal
          </button>
        </form>
      </div>

      {/* Recent Contributions History */}
      {data.contributions.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Recent Goal Contributions
          </h3>
          <div className="mt-3 space-y-2">
            {data.contributions.slice(0, 8).map((c) => {
              const goal = data.goals.find((g) => g.id === c.goal_id);
              return (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2 text-xs dark:bg-slate-800/50"
                >
                  <span>
                    <strong>{goal?.name || "Savings Goal"}</strong> · {c.note} ({c.date})
                  </span>
                  <span className="font-bold text-emerald-600">+{fmt(c.amount)}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Contribute Modal */}
      {activeGoal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <form
            onSubmit={submitContribution}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Contribute to {activeGoal.name}
            </h3>
            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Amount
              </label>
              <input
                type="number"
                required
                min="1"
                value={contribAmount}
                onChange={(e) => setContribAmount(e.target.value)}
                placeholder="1000"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Source Wallet
              </label>
              <select
                value={contribWalletId}
                onChange={(e) => setContribWalletId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                {data.wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({fmt(w.balance)})
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={deductWallet}
                onChange={(e) => setDeductWallet(e.target.checked)}
              />
              Deduct this contribution from selected wallet balance
            </label>
            <input
              type="text"
              value={contribNote}
              onChange={(e) => setContribNote(e.target.value)}
              placeholder="Optional note"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveGoal(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Save Contribution
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
