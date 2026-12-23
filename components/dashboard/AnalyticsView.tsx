"use client";

import { useMemo, useState } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { formatCurrency } from "@/lib/occupations";
import type { BootstrapPayload, Transaction } from "@/lib/types";
import ChartsSection from "./ChartsSection";

interface AnalyticsViewProps {
  data: BootstrapPayload;
  filteredByDate: Transaction[];
}

type ReportPeriod = "daily" | "weekly" | "monthly" | "yearly";
type ReportFocus = "overview" | "category" | "income" | "expense" | "savings";

export default function AnalyticsView({ data, filteredByDate }: AnalyticsViewProps) {
  const currency = data.profile.currency || "INR";
  const fmt = (v: number) => formatCurrency(v, currency);

  const [period, setPeriod] = useState<ReportPeriod>("monthly");
  const [focus, setFocus] = useState<ReportFocus>("overview");

  const approved = useMemo(
    () => filteredByDate.filter((t) => t.approval_status === "approved"),
    [filteredByDate]
  );

  // Period-grouped aggregation table
  const periodRows = useMemo(() => {
    const map: Record<
      string,
      { label: string; income: number; expense: number; cash: number; online: number; count: number }
    > = {};

    for (const tx of approved) {
      let key = tx.date;
      if (period === "monthly") key = tx.date.slice(0, 7);
      else if (period === "yearly") key = tx.date.slice(0, 4);
      else if (period === "weekly") {
        const d = new Date(tx.date + "T00:00:00Z");
        const day = d.getUTCDay();
        const monday = new Date(d);
        monday.setUTCDate(d.getUTCDate() - (day === 0 ? 6 : day - 1));
        key = `Week of ${monday.toISOString().slice(0, 10)}`;
      }

      if (!map[key]) {
        map[key] = { label: key, income: 0, expense: 0, cash: 0, online: 0, count: 0 };
      }
      if (tx.type === "income") map[key].income += tx.amount;
      else map[key].expense += tx.amount;
      if (tx.payment_channel === "cash") map[key].cash += tx.amount;
      else map[key].online += tx.amount;
      map[key].count += 1;
    }

    return Object.values(map).sort((a, b) => b.label.localeCompare(a.label));
  }, [approved, period]);

  const categoryRows = useMemo(() => {
    const map: Record<string, { category: string; type: string; total: number; count: number }> = {};
    for (const tx of approved) {
      if (focus === "income" && tx.type !== "income") continue;
      if (focus === "expense" && tx.type !== "expense") continue;
      const k = `${tx.type}:${tx.category_name}`;
      if (!map[k]) map[k] = { category: tx.category_name, type: tx.type, total: 0, count: 0 };
      map[k].total += tx.amount;
      map[k].count += 1;
    }
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [approved, focus]);

  function exportCsv() {
    const headers = [
      "Date",
      "Title",
      "Type",
      "Category",
      "Payment Method",
      "Channel",
      "Scope",
      "Amount",
      "Notes",
    ];
    const rows = approved.map((t) => [
      t.date,
      `"${t.title.replace(/"/g, '""')}"`,
      t.type,
      `"${t.category_name}"`,
      t.payment_method,
      t.payment_channel,
      t.scope,
      t.amount.toFixed(2),
      `"${(t.notes || "").replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cashdoctor-report-${period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportExcel() {
    const wb = XLSX.utils.book_new();
    const txSheet = XLSX.utils.json_to_sheet(
      approved.map((t) => ({
        Date: t.date,
        Title: t.title,
        Type: t.type,
        Category: t.category_name,
        Method: t.payment_method,
        Channel: t.payment_channel,
        Scope: t.scope,
        Amount: t.amount,
        Notes: t.notes,
      }))
    );
    const summarySheet = XLSX.utils.json_to_sheet(
      periodRows.map((r) => ({
        Period: r.label,
        Income: r.income,
        Expense: r.expense,
        NetSavings: r.income - r.expense,
        CashVolume: r.cash,
        OnlineVolume: r.online,
        Transactions: r.count,
      }))
    );
    XLSX.utils.book_append_sheet(wb, summarySheet, "Summary");
    XLSX.utils.book_append_sheet(wb, txSheet, "Transactions");
    XLSX.writeFile(wb, `cashdoctor-report-${period}.xlsx`);
  }

  function exportPdf() {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text("CashDoctor Financial Report", 14, 18);
    doc.setFontSize(10);
    doc.text(
      `Account: ${data.user.name} (${data.user.occupation.toUpperCase()}) | Currency: ${currency} | Period: ${period.toUpperCase()}`,
      14,
      25
    );

    autoTable(doc, {
      startY: 32,
      head: [["Period", "Income", "Expenses", "Net Savings", "Tx Count"]],
      body: periodRows.map((r) => [
        r.label,
        fmt(r.income),
        fmt(r.expense),
        fmt(r.income - r.expense),
        String(r.count),
      ]),
    });

    const finalY =
      (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 80;

    autoTable(doc, {
      startY: finalY + 10,
      head: [["Date", "Title", "Category", "Channel", "Type", "Amount"]],
      body: approved.slice(0, 40).map((t) => [
        t.date,
        t.title,
        t.category_name,
        t.payment_method,
        t.type,
        fmt(t.amount),
      ]),
    });

    doc.save(`cashdoctor-report-${period}.pdf`);
  }

  return (
    <div className="space-y-6">
      {/* Header & Exports */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Reports & Financial Analytics
          </h2>
          <p className="text-xs text-slate-500">
            Daily, weekly, monthly, yearly, and category breakdowns with instant exports
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportPdf}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <FileText className="h-4 w-4 text-rose-600" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={exportExcel}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            Export Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Period & Focus Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap gap-1.5">
          {(["daily", "weekly", "monthly", "yearly"] as ReportPeriod[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold capitalize transition-colors ${
                period === p
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {p} Report
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["overview", "All Flows"],
              ["category", "Category-wise"],
              ["income", "Income Report"],
              ["expense", "Expense Report"],
              ["savings", "Savings Report"],
            ] as Array<[ReportFocus, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFocus(id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                focus === id
                  ? "bg-slate-900 text-white dark:bg-slate-700"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Charts */}
      <ChartsSection data={data} filteredTx={approved} />

      {/* Period Summary Table */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {period.toUpperCase()} Cashflow Summary
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 dark:bg-slate-800/60">
                <tr>
                  <th className="px-4 py-2.5">Period</th>
                  <th className="px-4 py-2.5 text-right">Income</th>
                  <th className="px-4 py-2.5 text-right">Expenses</th>
                  <th className="px-4 py-2.5 text-right">Net Savings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {periodRows.map((r) => (
                  <tr key={r.label}>
                    <td className="px-4 py-2.5 font-semibold">{r.label}</td>
                    <td className="px-4 py-2.5 text-right text-emerald-600 font-semibold">
                      {fmt(r.income)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-rose-600 font-semibold">
                      {fmt(r.expense)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold">
                      {fmt(r.income - r.expense)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Category / Savings Report Table */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {focus === "savings" ? "Savings Goals Progress" : "Category Breakdown Report"}
            </h3>
          </div>
          {focus === "savings" ? (
            <div className="space-y-3 p-4">
              {data.goals.map((g) => {
                const pct =
                  g.target_amount > 0
                    ? Math.min(100, Math.round((g.current_amount / g.target_amount) * 100))
                    : 0;
                return (
                  <div key={g.id} className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
                    <div className="flex justify-between font-semibold">
                      <span>{g.name}</span>
                      <span>
                        {fmt(g.current_amount)} / {fmt(g.target_amount)} ({pct}%)
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 dark:bg-slate-800/60">
                  <tr>
                    <th className="px-4 py-2.5">Category</th>
                    <th className="px-4 py-2.5">Type</th>
                    <th className="px-4 py-2.5 text-right">Entries</th>
                    <th className="px-4 py-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {categoryRows.map((c) => (
                    <tr key={`${c.type}:${c.category}`}>
                      <td className="px-4 py-2.5 font-semibold">{c.category}</td>
                      <td className="px-4 py-2.5 capitalize">{c.type}</td>
                      <td className="px-4 py-2.5 text-right">{c.count}</td>
                      <td className="px-4 py-2.5 text-right font-bold">{fmt(c.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
