"use client";

import { useState } from "react";
import {
  ArrowLeftRight,
  Banknote,
  Edit3,
  Plus,
  Smartphone,
  Tag,
  Trash2,
  Wallet as WalletIcon,
} from "lucide-react";
import { formatCurrency } from "@/lib/occupations";
import type { BootstrapPayload, Category } from "@/lib/types";

interface WalletsCategoriesViewProps {
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
}

const ICON_OPTIONS = [
  "Utensils",
  "ShoppingBag",
  "Car",
  "GraduationCap",
  "HeartPulse",
  "Film",
  "Home",
  "Zap",
  "Receipt",
  "ShoppingCart",
  "Plane",
  "TrendingUp",
  "Briefcase",
  "Laptop",
  "Tag",
];

export default function WalletsCategoriesView({ data, onRefresh }: WalletsCategoriesViewProps) {
  const currency = data.profile.currency || "INR";
  const fmt = (v: number) => formatCurrency(v, currency);

  // Wallet form
  const [wName, setWName] = useState("");
  const [wType, setWType] = useState<"cash" | "online" | "bank" | "credit" | "business" | "shared">(
    "online"
  );
  const [wBalance, setWBalance] = useState("0");
  const [wScope, setWScope] = useState<"personal" | "business" | "family">("personal");

  // Transfer form
  const [fromWalletId, setFromWalletId] = useState(data.wallets[0]?.id || "");
  const [toWalletId, setToWalletId] = useState(data.wallets[1]?.id || data.wallets[0]?.id || "");
  const [transferAmount, setTransferAmount] = useState("");

  // Category form
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [catName, setCatName] = useState("");
  const [catType, setCatType] = useState<"expense" | "income">("expense");
  const [catColor, setCatColor] = useState("#2563EB");
  const [catIcon, setCatIcon] = useState("Tag");

  const [busy, setBusy] = useState(false);

  async function addWallet(e: React.FormEvent) {
    e.preventDefault();
    if (!wName.trim()) return;
    setBusy(true);
    try {
      await fetch("/api/wallets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: wName.trim(),
          type: wType,
          payment_channel: wType === "cash" ? "cash" : "online",
          balance: Number(wBalance || 0),
          currency,
          scope: wScope,
        }),
      });
      setWName("");
      setWBalance("0");
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function transferFunds(e: React.FormEvent) {
    e.preventDefault();
    if (!fromWalletId || !toWalletId || fromWalletId === toWalletId || Number(transferAmount) <= 0) {
      return;
    }
    setBusy(true);
    try {
      await fetch("/api/wallets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "transfer",
          fromWalletId,
          toWalletId,
          amount: Number(transferAmount),
        }),
      });
      setTransferAmount("");
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function saveCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!catName.trim()) return;
    setBusy(true);
    try {
      if (editingCat) {
        await fetch("/api/categories", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: editingCat.id,
            name: catName.trim(),
            type: catType,
            color: catColor,
            icon: catIcon,
          }),
        });
      } else {
        await fetch("/api/categories", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: catName.trim(),
            type: catType,
            color: catColor,
            icon: catIcon,
          }),
        });
      }
      setEditingCat(null);
      setCatName("");
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Wallets Section */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Wallets (Cash & Online Separation)
            </h2>
            <p className="text-xs text-slate-500">
              Manage physical cash boxes, bank accounts, UPI wallets, credit cards, and shared pools
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {data.wallets.map((w) => (
              <div
                key={w.id}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                      w.payment_channel === "cash"
                        ? "bg-amber-100 text-amber-700"
                        : "bg-blue-50 text-blue-600"
                    }`}
                  >
                    {w.payment_channel === "cash" ? (
                      <Banknote className="h-5 w-5" />
                    ) : (
                      <Smartphone className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">{w.name}</p>
                    <p className="text-xs text-slate-500">
                      {w.payment_channel.toUpperCase()} · {w.type} · {w.scope}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-lg font-bold text-slate-900 dark:text-white">
                    {fmt(w.balance)}
                  </p>
                  {data.wallets.length > 1 && (
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/wallets?id=${encodeURIComponent(w.id)}`, {
                          method: "DELETE",
                        });
                        await onRefresh();
                      }}
                      className="mt-1 text-[11px] text-slate-400 hover:text-rose-600"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Transfer Between Wallets */}
          {data.wallets.length >= 2 && (
            <form
              onSubmit={transferFunds}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <ArrowLeftRight className="h-4 w-4 text-blue-600" />
                Transfer Between Wallets (e.g., ATM Cash Withdrawal / UPI Top-Up)
              </div>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-4">
                <select
                  value={fromWalletId}
                  onChange={(e) => setFromWalletId(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  {data.wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      From: {w.name}
                    </option>
                  ))}
                </select>
                <select
                  value={toWalletId}
                  onChange={(e) => setToWalletId(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  {data.wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      To: {w.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="1"
                  value={transferAmount}
                  onChange={(e) => setTransferAmount(e.target.value)}
                  placeholder="Amount"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600"
                >
                  Transfer
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Add Wallet Card */}
        <form
          onSubmit={addWallet}
          className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-4"
        >
          <div className="flex items-center gap-2">
            <WalletIcon className="h-4 w-4 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Add New Wallet</h3>
          </div>
          <input
            type="text"
            required
            value={wName}
            onChange={(e) => setWName(e.target.value)}
            placeholder="Wallet Name (e.g. HDFC Savings)"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={wType}
              onChange={(e) =>
                setWType(
                  e.target.value as "cash" | "online" | "bank" | "credit" | "business" | "shared"
                )
              }
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="online">Online / UPI</option>
              <option value="cash">Physical Cash</option>
              <option value="bank">Bank Account</option>
              <option value="credit">Credit Card</option>
              <option value="business">Business Account</option>
              <option value="shared">Shared Wallet</option>
            </select>
            <select
              value={wScope}
              onChange={(e) => setWScope(e.target.value as "personal" | "business" | "family")}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="personal">Personal</option>
              <option value="business">Business</option>
              <option value="family">Family</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Opening Balance
            </label>
            <input
              type="number"
              step="0.01"
              value={wBalance}
              onChange={(e) => setWBalance(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Create Wallet
          </button>
        </form>
      </div>

      {/* Smart Category Management */}
      <div className="grid gap-6 border-t border-slate-200 pt-6 dark:border-slate-800 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Smart Category Management
            </h2>
            <p className="text-xs text-slate-500">
              Default, occupation-specific, and custom categories with colors and icon tags
            </p>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-3">
            {data.categories.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-3.5 w-3.5 rounded-full shrink-0"
                    style={{ backgroundColor: c.color }}
                  />
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">{c.name}</p>
                    <p className="text-[10px] text-slate-500">
                      {c.type} · {c.icon}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCat(c);
                      setCatName(c.name);
                      setCatType(c.type);
                      setCatColor(c.color);
                      setCatIcon(c.icon);
                    }}
                    className="p-1 text-slate-400 hover:text-blue-600"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/categories?id=${encodeURIComponent(c.id)}`, {
                        method: "DELETE",
                      });
                      await onRefresh();
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Create / Edit Category */}
        <form
          onSubmit={saveCategory}
          className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Tag className="h-4 w-4 text-blue-600" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingCat ? "Edit Category" : "New Custom Category"}
              </h3>
            </div>
            {editingCat && (
              <button
                type="button"
                onClick={() => {
                  setEditingCat(null);
                  setCatName("");
                }}
                className="text-xs text-slate-500"
              >
                Cancel
              </button>
            )}
          </div>
          <input
            type="text"
            required
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            placeholder="Category Name"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={catType}
              onChange={(e) => setCatType(e.target.value as "expense" | "income")}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
            <select
              value={catIcon}
              onChange={(e) => setCatIcon(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              {ICON_OPTIONS.map((ic) => (
                <option key={ic} value={ic}>
                  {ic}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Badge Color
            </label>
            <input
              type="color"
              value={catColor}
              onChange={(e) => setCatColor(e.target.value)}
              className="mt-1 h-9 w-full cursor-pointer rounded-xl border border-slate-300 p-1"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            {editingCat ? "Update Category" : "Add Category"}
          </button>
        </form>
      </div>
    </div>
  );
}
