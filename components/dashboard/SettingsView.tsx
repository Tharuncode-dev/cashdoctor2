"use client";

import { useState } from "react";
import { CheckCircle2, Database, Moon, Save, Shield, Sun } from "lucide-react";
import { CURRENCIES, OCCUPATION_CONFIGS } from "@/lib/occupations";
import type { BootstrapPayload, OccupationId } from "@/lib/types";

interface SettingsViewProps {
  data: BootstrapPayload;
  dbMode: string;
  aiConfigured: boolean;
  onRefresh: () => Promise<void>;
  onThemeChange: (theme: "light" | "dark") => void;
}

export default function SettingsView({
  data,
  dbMode,
  aiConfigured,
  onRefresh,
  onThemeChange,
}: SettingsViewProps) {
  const [name, setName] = useState(data.user.name);
  const [occupation, setOccupation] = useState<OccupationId>(data.user.occupation);
  const [currency, setCurrency] = useState(data.profile.currency);
  const [theme, setTheme] = useState<"light" | "dark">(data.profile.theme);
  const [monthlyIncomeTarget, setMonthlyIncomeTarget] = useState(
    String(data.profile.monthly_income_target)
  );
  const [dailySpendLimit, setDailySpendLimit] = useState(String(data.profile.daily_spend_limit));
  const [monthlyBudgetLimit, setMonthlyBudgetLimit] = useState(
    String(data.profile.monthly_budget_limit)
  );
  const [taxReservePercent, setTaxReservePercent] = useState(
    String(data.profile.tax_reserve_percent)
  );
  const [kidsPin, setKidsPin] = useState(data.profile.kids_pin || "1234");
  const [parentThreshold, setParentThreshold] = useState(
    String(data.profile.parent_approval_threshold)
  );
  const [phone, setPhone] = useState(data.profile.phone || "");

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedMsg("");
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          occupation,
          currency,
          theme,
          monthly_income_target: Number(monthlyIncomeTarget || 0),
          daily_spend_limit: Number(dailySpendLimit || 0),
          monthly_budget_limit: Number(monthlyBudgetLimit || 0),
          tax_reserve_percent: Number(taxReservePercent || 15),
          kids_pin: kidsPin,
          parent_approval_threshold: Number(parentThreshold || 0),
          phone,
        }),
      });
      if (res.ok) {
        onThemeChange(theme);
        await onRefresh();
        setSavedMsg("Profile and financial preferences saved.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          Profile & Account Settings
        </h2>
        <p className="text-xs text-slate-500">
          Customize your occupation workspace, currency, spending alerts, theme, and security
        </p>
      </div>

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          {savedMsg}
        </div>
      )}

      <form
        onSubmit={saveSettings}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-6"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Full Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Email (Read-Only)
            </label>
            <input
              type="text"
              disabled
              value={data.user.email}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-800/40"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Occupation Dashboard Mode
            </label>
            <select
              value={occupation}
              onChange={(e) => setOccupation(e.target.value as OccupationId)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              {Object.values(OCCUPATION_CONFIGS).map((cfg) => (
                <option key={cfg.id} value={cfg.id}>
                  {cfg.label} — {cfg.specialFeatureName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Multi-Currency Support
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              {Object.entries(CURRENCIES).map(([code, c]) => (
                <option key={code} value={code}>
                  {c.symbol} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Daily Spending Alert Limit
            </label>
            <input
              type="number"
              value={dailySpendLimit}
              onChange={(e) => setDailySpendLimit(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Monthly Overall Budget Target
            </label>
            <input
              type="number"
              value={monthlyBudgetLimit}
              onChange={(e) => setMonthlyBudgetLimit(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Monthly Income Target
            </label>
            <input
              type="number"
              value={monthlyIncomeTarget}
              onChange={(e) => setMonthlyIncomeTarget(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Phone (Optional)
            </label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          {occupation === "freelancer" && (
            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Freelancer Tax Reserve %
              </label>
              <input
                type="number"
                value={taxReservePercent}
                onChange={(e) => setTaxReservePercent(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          )}

          {occupation === "kids" && (
            <>
              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Parent Approval PIN
                </label>
                <input
                  type="text"
                  value={kidsPin}
                  onChange={(e) => setKidsPin(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Require Parent Approval Above
                </label>
                <input
                  type="number"
                  value={parentThreshold}
                  onChange={(e) => setParentThreshold(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </>
          )}
        </div>

        {/* Theme Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4 dark:border-slate-800">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Appearance Theme
            </p>
            <p className="text-xs text-slate-500">Switch between Light Mode and Dark Mode</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setTheme("light");
                onThemeChange("light");
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                theme === "light"
                  ? "border-blue-600 bg-blue-50 text-blue-700"
                  : "border-slate-200 text-slate-600"
              }`}
            >
              <Sun className="h-4 w-4" />
              Light
            </button>
            <button
              type="button"
              onClick={() => {
                setTheme("dark");
                onThemeChange("dark");
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                theme === "dark"
                  ? "border-blue-600 bg-blue-950 text-blue-300"
                  : "border-slate-200 text-slate-600"
              }`}
            >
              <Moon className="h-4 w-4" />
              Dark
            </button>
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-100 pt-4 dark:border-slate-800">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save Settings"}
          </button>
        </div>
      </form>

      {/* System Integration Info */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
            <Database className="h-4 w-4 text-blue-600" />
            Database Connection
          </div>
          <p className="mt-1.5 text-slate-600 dark:text-slate-300">
            Active Engine: <strong className="uppercase">{dbMode}</strong>
          </p>
          <p className="mt-1 text-slate-500">
            Set <code className="font-mono">DATABASE_URL</code> in <code className="font-mono">.env.local</code> to switch to PostgreSQL using <code className="font-mono">db/schema.postgres.sql</code>.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
            <Shield className="h-4 w-4 text-emerald-600" />
            AI & Security Configuration
          </div>
          <p className="mt-1.5 text-slate-600 dark:text-slate-300">
            AI Provider:{" "}
            <strong>{aiConfigured ? "External LLM Enabled" : "Grounded Local Analyzer"}</strong>
          </p>
          <p className="mt-1 text-slate-500">
            Optional <code className="font-mono">GEMINI_API_KEY</code> or{" "}
            <code className="font-mono">OPENAI_API_KEY</code> stays strictly server-side.
          </p>
        </div>
      </div>
    </div>
  );
}
