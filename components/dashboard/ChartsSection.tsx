"use client";

import { useSyncExternalStore } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { buildChartSeries } from "@/lib/finance";
import { formatCurrency } from "@/lib/occupations";
import type { BootstrapPayload, Transaction } from "@/lib/types";

interface ChartsSectionProps {
  data: BootstrapPayload;
  filteredTx: Transaction[];
  compactKids?: boolean;
}

const emptySubscribe = () => () => {};

export default function ChartsSection({ data, filteredTx, compactKids = false }: ChartsSectionProps) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const currency = data.profile.currency || "INR";
  const series = buildChartSeries(data, filteredTx);

  if (!mounted) {
    return (
      <div className="grid gap-6 lg:grid-cols-2">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
          />
        ))}
      </div>
    );
  }

  const formatTick = (v: number) => {
    if (Math.abs(v) >= 1000) return `${Math.round(v / 1000)}k`;
    return `${v}`;
  };

  if (compactKids) {
    return (
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-3xl border-2 border-amber-200 bg-white p-6 shadow-xs dark:border-amber-900/50 dark:bg-slate-900">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            What I Spent On
          </h3>
          <p className="text-xs text-slate-500">Fun breakdown of your piggy bank spending</p>
          <div className="mt-4 h-64">
            {series.categoryBreakdown.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                No spending yet — keep saving!
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={series.categoryBreakdown}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={52}
                    outerRadius={88}
                    paddingAngle={3}
                  >
                    {series.categoryBreakdown.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => formatCurrency(Number(val), currency)} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="rounded-3xl border-2 border-blue-200 bg-white p-6 shadow-xs dark:border-blue-900/50 dark:bg-slate-900">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            My Piggy Bank Growth
          </h3>
          <p className="text-xs text-slate-500">How your savings grow over time</p>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series.monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tickFormatter={formatTick} tick={{ fontSize: 12 }} />
                <Tooltip formatter={(val) => formatCurrency(Number(val), currency)} />
                <Area
                  type="monotone"
                  dataKey="savings"
                  name="Savings"
                  stroke="#10B981"
                  fill="#10B98133"
                  strokeWidth={2.5}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* 1. Income vs Expenses */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Income vs Expenses
            </h3>
            <p className="text-xs text-slate-500">6-month cashflow comparison</p>
          </div>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={series.monthlySeries}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tickFormatter={formatTick} tick={{ fontSize: 12 }} />
              <Tooltip formatter={(val) => formatCurrency(Number(val), currency)} />
              <Legend />
              <Bar dataKey="income" name="Income" fill="#10B981" radius={[6, 6, 0, 0]} />
              <Bar dataKey="expenses" name="Expenses" fill="#EF4444" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 2. Monthly Spending Trends */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Monthly Spending Trends
          </h3>
          <p className="text-xs text-slate-500">Expense trajectory over the past 6 months</p>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series.monthlySeries}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tickFormatter={formatTick} tick={{ fontSize: 12 }} />
              <Tooltip formatter={(val) => formatCurrency(Number(val), currency)} />
              <Area
                type="monotone"
                dataKey="expenses"
                name="Monthly Spend"
                stroke="#2563EB"
                fill="#2563EB26"
                strokeWidth={2.5}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 3. Category-wise Expenses */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Category-wise Expenses
          </h3>
          <p className="text-xs text-slate-500">Where your money goes in selected period</p>
        </div>
        <div className="h-64">
          {series.categoryBreakdown.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-slate-400">
              No expense records in this date range.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={series.categoryBreakdown.slice(0, 8)}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={86}
                  paddingAngle={2}
                >
                  {series.categoryBreakdown.slice(0, 8).map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(val) => formatCurrency(Number(val), currency)} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* 4. Cash vs Online Transactions */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Cash vs Online Transactions
          </h3>
          <p className="text-xs text-slate-500">Physical cash vs UPI, Cards & Bank Transfers</p>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={series.channelComparison}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="channel" tick={{ fontSize: 12 }} />
              <YAxis tickFormatter={formatTick} tick={{ fontSize: 12 }} />
              <Tooltip formatter={(val) => formatCurrency(Number(val), currency)} />
              <Legend />
              <Bar dataKey="income" name="Inflow" fill="#0EA5E9" radius={[6, 6, 0, 0]} />
              <Bar dataKey="expenses" name="Outflow" fill="#F97316" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 5. Savings Growth */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Savings Growth
          </h3>
          <p className="text-xs text-slate-500">Cumulative net surplus trajectory</p>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={series.monthlySeries}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tickFormatter={formatTick} tick={{ fontSize: 12 }} />
              <Tooltip formatter={(val) => formatCurrency(Number(val), currency)} />
              <Line
                type="monotone"
                dataKey="savings"
                name="Cumulative Savings"
                stroke="#10B981"
                strokeWidth={3}
                dot={{ r: 4 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 6. Weekly Spending Analysis */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Weekly Spending Analysis
          </h3>
          <p className="text-xs text-slate-500">Daily Cash vs Online spending over last 7 days</p>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={series.weeklyDays}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="day" tick={{ fontSize: 12 }} />
              <YAxis tickFormatter={formatTick} tick={{ fontSize: 12 }} />
              <Tooltip formatter={(val) => formatCurrency(Number(val), currency)} />
              <Legend />
              <Bar dataKey="cash" stackId="a" name="Cash" fill="#F59E0B" />
              <Bar
                dataKey="online"
                stackId="a"
                name="Online"
                fill="#2563EB"
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
