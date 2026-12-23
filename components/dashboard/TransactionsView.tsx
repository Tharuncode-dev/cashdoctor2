"use client";

import { useMemo, useState } from "react";
import {
  Banknote,
  Edit3,
  FileSpreadsheet,
  Image as ImageIcon,
  Plus,
  Search,
  Smartphone,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { parseBankStatementCsv, type ParsedCsvRow } from "@/lib/finance";
import { formatCurrency } from "@/lib/occupations";
import type { BootstrapPayload, Transaction, TransactionType } from "@/lib/types";

interface TransactionsViewProps {
  data: BootstrapPayload;
  filteredByDate: Transaction[];
  globalSearch: string;
  forcedType?: TransactionType;
  onAdd: (defaultType?: TransactionType) => void;
  onEdit: (tx: Transaction) => void;
  onRefresh: () => Promise<void>;
}

export default function TransactionsView({
  data,
  filteredByDate,
  globalSearch,
  forcedType,
  onAdd,
  onEdit,
  onRefresh,
}: TransactionsViewProps) {
  const currency = data.profile.currency || "INR";
  const fmt = (v: number) => formatCurrency(v, currency);

  const [localSearch, setLocalSearch] = useState("");
  const [channelFilter, setChannelFilter] = useState<"all" | "cash" | "online">("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "income" | "expense">(forcedType || "all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [scopeFilter, setScopeFilter] = useState<"all" | "personal" | "business" | "family">("all");

  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvRows, setCsvRows] = useState<ParsedCsvRow[]>([]);
  const [csvResult, setCsvResult] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const walletMap = useMemo(() => new Map(data.wallets.map((w) => [w.id, w])), [data.wallets]);

  const effectiveType = forcedType || typeFilter;
  const searchQuery = (localSearch || globalSearch).trim().toLowerCase();

  const visibleTx = useMemo(() => {
    return filteredByDate.filter((t) => {
      if (effectiveType !== "all" && t.type !== effectiveType) return false;
      if (channelFilter !== "all" && t.payment_channel !== channelFilter) return false;
      if (categoryFilter !== "all" && t.category_name !== categoryFilter) return false;
      if (scopeFilter !== "all" && t.scope !== scopeFilter) return false;
      if (searchQuery) {
        const hay = `${t.title} ${t.category_name} ${t.notes} ${t.payment_method} ${t.project_name || ""} ${t.member_name || ""}`.toLowerCase();
        if (!hay.includes(searchQuery)) return false;
      }
      return true;
    });
  }, [filteredByDate, effectiveType, channelFilter, categoryFilter, scopeFilter, searchQuery]);

  async function handleDelete(id: string) {
    const res = await fetch(`/api/transactions/${id}`, { method: "DELETE" });
    if (res.ok) await onRefresh();
  }

  function handleCsvFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvResult(null);
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      const parsed = parseBankStatementCsv(text);
      setCsvRows(parsed);
      if (parsed.length === 0) {
        setCsvResult("No valid transaction rows detected. Ensure CSV has Date, Description/Title, and Amount (or Debit/Credit) columns.");
      }
    };
    reader.readAsText(file);
  }

  async function confirmCsvImport() {
    if (csvRows.length === 0) return;
    setImporting(true);
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: csvRows }),
      });
      const out = await res.json();
      if (res.ok) {
        setCsvResult(
          `Imported ${out.importedCount} transaction(s). Skipped ${out.skippedDuplicates} duplicate(s).`
        );
        setCsvRows([]);
        await onRefresh();
      } else {
        setCsvResult(out.error || "Import failed.");
      }
    } finally {
      setImporting(false);
    }
  }

  const totalCash = visibleTx
    .filter((t) => t.payment_channel === "cash")
    .reduce((s, t) => s + (t.type === "income" ? t.amount : -t.amount), 0);
  const totalOnline = visibleTx
    .filter((t) => t.payment_channel === "online")
    .reduce((s, t) => s + (t.type === "income" ? t.amount : -t.amount), 0);

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {forcedType === "income"
              ? "Income Ledger"
              : forcedType === "expense"
              ? "Expense Ledger"
              : "All Transactions"}
          </h2>
          <p className="text-xs text-slate-500">
            {visibleTx.length} records · Cash Net: {fmt(totalCash)} · Online Net: {fmt(totalOnline)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setCsvOpen(true);
              setCsvResult(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <FileSpreadsheet className="h-4 w-4 text-blue-600" />
            Import Bank CSV
          </button>
          <button
            type="button"
            onClick={() => onAdd(forcedType || "expense")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Add {forcedType === "income" ? "Income" : forcedType === "expense" ? "Expense" : "Transaction"}
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Search title, category, notes, project..."
            className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        <select
          value={channelFilter}
          onChange={(e) => setChannelFilter(e.target.value as "all" | "cash" | "online")}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="all">All Channels (Cash + Online)</option>
          <option value="cash">Cash Only</option>
          <option value="online">Online Only (UPI/Card/Bank)</option>
        </select>

        {!forcedType ? (
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as "all" | "income" | "expense")}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="all">Income & Expenses</option>
            <option value="income">Income Only</option>
            <option value="expense">Expenses Only</option>
          </select>
        ) : (
          <select
            value={scopeFilter}
            onChange={(e) =>
              setScopeFilter(e.target.value as "all" | "personal" | "business" | "family")
            }
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="all">All Scopes</option>
            <option value="personal">Personal</option>
            <option value="business">Business</option>
            <option value="family">Family</option>
          </select>
        )}

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="all">All Categories</option>
          {Array.from(new Set(data.categories.map((c) => c.name))).map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        {visibleTx.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              No transactions match your current filters.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Click &ldquo;Add Transaction&rdquo; or import a CSV statement to populate your ledger.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Title & Notes</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Channel / Wallet</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {visibleTx.map((tx) => {
                  const w = walletMap.get(tx.wallet_id);
                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                        {tx.date}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {tx.title}
                          </span>
                          {tx.approval_status === "pending_parent" && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              Pending Parent PIN
                            </span>
                          )}
                          {tx.approval_status === "rejected" && (
                            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                              Rejected
                            </span>
                          )}
                          {tx.scope !== "personal" && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {tx.scope}
                            </span>
                          )}
                        </div>
                        {(tx.notes || tx.project_name || tx.member_name) && (
                          <p className="mt-0.5 text-xs text-slate-500">
                            {[tx.project_name, tx.member_name, tx.notes].filter(Boolean).join(" · ")}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          {tx.category_name}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 text-xs">
                          {tx.payment_channel === "cash" ? (
                            <Banknote className="h-3.5 w-3.5 text-amber-600" />
                          ) : (
                            <Smartphone className="h-3.5 w-3.5 text-blue-600" />
                          )}
                          <span className="font-medium text-slate-700 dark:text-slate-200">
                            {tx.payment_method}
                          </span>
                          <span className="text-slate-400">· {w?.name || "Wallet"}</span>
                        </div>
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-3 text-right font-bold ${
                          tx.type === "income" ? "text-emerald-600" : "text-rose-600"
                        }`}
                      >
                        {tx.type === "income" ? "+" : "-"}
                        {fmt(tx.amount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {tx.receipt_data_url && (
                            <button
                              type="button"
                              onClick={() => setReceiptPreview(tx.receipt_data_url)}
                              title="View Receipt"
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600"
                            >
                              <ImageIcon className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEdit(tx)}
                            title="Edit"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(tx.id)}
                            title="Delete"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Receipt Preview Modal */}
      {receiptPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="max-w-lg rounded-2xl bg-white p-4 shadow-xl dark:bg-slate-900">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold">Attached Receipt</h3>
              <button
                type="button"
                onClick={() => setReceiptPreview(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img src={receiptPreview} alt="Receipt" className="max-h-[70vh] rounded-xl object-contain" />
          </div>
        </div>
      )}

      {/* Bank Statement CSV Import Modal */}
      {csvOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Bank Statement CSV Import
                </h3>
                <p className="text-xs text-slate-500">
                  Upload a bank CSV export (columns: Date, Description/Title, Amount or Debit/Credit).
                  Duplicate transactions are automatically skipped.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCsvOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/50">
                <Upload className="h-7 w-7 text-blue-600" />
                <span className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Choose a .csv bank statement file
                </span>
                <span className="mt-1 text-xs text-slate-500">
                  Auto-categorizes merchants & detects UPI/Card/Bank Transfer methods
                </span>
                <input type="file" accept=".csv,text/csv" onChange={handleCsvFile} className="hidden" />
              </label>
            </div>

            {csvResult && (
              <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-blue-800">
                {csvResult}
              </div>
            )}

            {csvRows.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-semibold text-slate-600">
                  Preview ({csvRows.length} rows ready to import):
                </p>
                <div className="mt-2 max-h-52 overflow-y-auto rounded-xl border border-slate-200 text-xs dark:border-slate-700">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 dark:bg-slate-800">
                      <tr>
                        <th className="px-3 py-2">Date</th>
                        <th className="px-3 py-2">Title</th>
                        <th className="px-3 py-2">Category</th>
                        <th className="px-3 py-2">Type</th>
                        <th className="px-3 py-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {csvRows.slice(0, 20).map((r, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-1.5">{r.date}</td>
                          <td className="px-3 py-1.5 font-medium">{r.title}</td>
                          <td className="px-3 py-1.5">{r.category_name}</td>
                          <td className="px-3 py-1.5">{r.type}</td>
                          <td className="px-3 py-1.5 text-right font-semibold">{fmt(r.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="mt-4 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCsvRows([])}
                    className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    disabled={importing}
                    onClick={confirmCsvImport}
                    className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    {importing ? "Importing..." : `Import ${csvRows.length} Rows`}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
