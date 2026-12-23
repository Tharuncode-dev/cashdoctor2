"use client";

import { useState } from "react";
import {
  Award,
  Briefcase,
  Calculator,
  CheckCircle2,
  Coins,
  CreditCard,
  Flame,
  Gamepad2,
  Home,
  Laptop,
  Lock,
  PiggyBank,
  Plus,
  Sparkles,
  Star,
  Store,
  Trash2,
  Users,
} from "lucide-react";
import { formatCurrency } from "@/lib/occupations";
import type { BootstrapPayload, Transaction, TransactionType } from "@/lib/types";

interface OccupationPanelsProps {
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
  onQuickAdd: (type: TransactionType) => void;
}

const KIDS_QUIZ = [
  {
    q: "You get ₹200 pocket money. What is the smartest first step?",
    options: [
      "Put a little into your Piggy Bank first!",
      "Spend all ₹200 on candy immediately",
      "Lose the coins under the sofa",
    ],
    answer: 0,
    tip: "Paying your Piggy Bank first helps your savings goals grow faster!",
  },
  {
    q: "If a toy costs ₹600 and you save ₹150 every week, how many weeks will it take?",
    options: ["2 weeks", "4 weeks", "10 weeks"],
    answer: 1,
    tip: "150 × 4 = 600! Planning weekly makes big goals easy.",
  },
  {
    q: "What is the difference between a 'Need' and a 'Want'?",
    options: [
      "School books are Needs; extra video games are Wants",
      "Video games are Needs; food is a Want",
      "They mean the exact same thing",
    ],
    answer: 0,
    tip: "Taking care of Needs first keeps your money healthy!",
  },
];

export default function OccupationPanels({
  data,
  onRefresh,
  onQuickAdd,
}: OccupationPanelsProps) {
  const occ = data.user.occupation;
  const currency = data.profile.currency || "INR";
  const fmt = (v: number) => formatCurrency(v, currency);
  const currentMonth = new Date().toISOString().slice(0, 7);

  // Student split state
  const [splitTitle, setSplitTitle] = useState("");
  const [splitTotal, setSplitTotal] = useState("");
  const [splitPeople, setSplitPeople] = useState("2");
  const [splitParty, setSplitParty] = useState("");

  // Kids state
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizFeedback, setQuizFeedback] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");

  // Business state
  const [bizRecordType, setBizRecordType] = useState<"customer_credit" | "supplier_payable">(
    "customer_credit"
  );
  const [bizTitle, setBizTitle] = useState("");
  const [bizParty, setBizParty] = useState("");
  const [bizAmount, setBizAmount] = useState("");
  const [openingCash, setOpeningCash] = useState("10000");
  const [countedCash, setCountedCash] = useState("");

  // Freelancer state
  const [invTitle, setInvTitle] = useState("");
  const [invClient, setInvClient] = useState("");
  const [invAmount, setInvAmount] = useState("");

  // Family state
  const [memberName, setMemberName] = useState("");
  const [memberRole, setMemberRole] = useState<"spouse" | "child" | "member">("member");
  const [memberAllowance, setMemberAllowance] = useState("");

  const [busy, setBusy] = useState(false);

  const monthTx = data.transactions.filter(
    (t) => t.approval_status === "approved" && t.date.startsWith(currentMonth)
  );
  const monthIncome = monthTx
    .filter((t) => t.type === "income")
    .reduce((s, t) => s + t.amount, 0);
  const monthExpense = monthTx
    .filter((t) => t.type === "expense")
    .reduce((s, t) => s + t.amount, 0);
  const totalWalletBalance = data.wallets.reduce((s, w) => s + w.balance, 0);

  async function addOccupationRecord(
    record_type: string,
    title: string,
    party_name: string,
    amount: number,
    meta: Record<string, unknown> = {},
    status = "open"
  ) {
    setBusy(true);
    try {
      await fetch("/api/occupation-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ record_type, title, party_name, amount, meta, status }),
      });
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function toggleRecordStatus(id: string, status: string) {
    setBusy(true);
    try {
      await fetch("/api/occupation-records", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function deleteOccupationRecord(id: string) {
    await fetch(`/api/occupation-records?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await onRefresh();
  }

  // ==================== 1. STUDENT: MONEY SURVIVAL MODE ====================
  if (occ === "student") {
    const now = new Date();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const daysLeft = Math.max(1, daysInMonth - now.getDate() + 1);
    const daysElapsed = Math.max(1, now.getDate());
    const avgDailyBurn = monthExpense / daysElapsed;
    const recommendedSave = Math.round(Math.max(0, totalWalletBalance * 0.15));
    const spendableBuffer = Math.max(0, totalWalletBalance - recommendedSave);
    const safeDailyLimit = spendableBuffer / daysLeft;
    const survivalDays =
      avgDailyBurn > 0 ? Math.min(365, Math.floor(totalWalletBalance / avgDailyBurn)) : 99;

    const splits = data.occupationRecords.filter((r) => r.record_type === "group_split");

    return (
      <div className="space-y-6">
        {/* Money Survival Mode Banner */}
        <div className="rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-600 to-indigo-700 p-6 text-white shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
                <Flame className="h-3.5 w-3.5 text-amber-300" />
                MONEY SURVIVAL MODE
              </div>
              <h2 className="mt-2 text-xl font-bold">Student Pocket Money Survival Radar</h2>
              <p className="text-xs text-blue-100">
                Real-time burn rate calculation based on your wallet balances and this month&apos;s
                spending
              </p>
            </div>
            <div className="rounded-xl bg-white/15 px-4 py-2.5 text-right backdrop-blur-xs">
              <p className="text-xs text-blue-100">Remaining Days in Month</p>
              <p className="text-xl font-bold">{daysLeft} days</p>
            </div>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl bg-white/12 p-4">
              <p className="text-xs text-blue-100">Money You Have</p>
              <p className="mt-1 text-2xl font-bold">{fmt(totalWalletBalance)}</p>
              <p className="mt-1 text-[11px] text-blue-100">Cash + UPI Student Bank</p>
            </div>
            <div className="rounded-xl bg-white/12 p-4">
              <p className="text-xs text-blue-100">Safe Daily Spend</p>
              <p className="mt-1 text-2xl font-bold">{fmt(safeDailyLimit)}</p>
              <p className="mt-1 text-[11px] text-blue-100">
                After 15% savings cushion ({fmt(recommendedSave)})
              </p>
            </div>
            <div className="rounded-xl bg-white/12 p-4">
              <p className="text-xs text-blue-100">Runway at Current Pace</p>
              <p className="mt-1 text-2xl font-bold">
                {avgDailyBurn > 0 ? `${survivalDays} days` : "Full Month+"}
              </p>
              <p className="mt-1 text-[11px] text-blue-100">
                Avg spend: {fmt(avgDailyBurn)}/day
              </p>
            </div>
            <div className="rounded-xl bg-white/12 p-4">
              <p className="text-xs text-blue-100">Recommended Savings</p>
              <p className="mt-1 text-2xl font-bold">{fmt(recommendedSave)}</p>
              <p className="mt-1 text-[11px] text-blue-100">Keep aside for fees & laptop</p>
            </div>
          </div>
        </div>

        {/* Group Expense Splitting */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-blue-600" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Group Expense Splitting
                </h3>
                <p className="text-xs text-slate-500">
                  Split canteen, hostel, or outing bills fairly with friends
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-5">
            <input
              type="text"
              value={splitTitle}
              onChange={(e) => setSplitTitle(e.target.value)}
              placeholder="Expense (e.g. Pizza Night)"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 sm:col-span-2"
            />
            <input
              type="number"
              value={splitTotal}
              onChange={(e) => setSplitTotal(e.target.value)}
              placeholder="Total Bill"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              type="text"
              value={splitParty}
              onChange={(e) => setSplitParty(e.target.value)}
              placeholder="Friends (Aarav, Mia)"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="flex gap-2">
              <input
                type="number"
                min={2}
                value={splitPeople}
                onChange={(e) => setSplitPeople(e.target.value)}
                title="People count"
                className="w-16 rounded-xl border border-slate-300 px-2.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const total = Number(splitTotal);
                  const count = Math.max(2, Number(splitPeople) || 2);
                  if (!splitTitle.trim() || total <= 0) return;
                  const perPerson = Number((total / count).toFixed(2));
                  await addOccupationRecord(
                    "group_split",
                    splitTitle.trim(),
                    splitParty || `${count} friends`,
                    perPerson,
                    { totalBill: total, participants: count, perPerson }
                  );
                  setSplitTitle("");
                  setSplitTotal("");
                  setSplitParty("");
                }}
                className="flex-1 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Split
              </button>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            {splits.length === 0 ? (
              <p className="text-xs text-slate-400">No group splits logged yet.</p>
            ) : (
              splits.map((s) => {
                const meta = JSON.parse(s.meta_json || "{}") as {
                  totalBill?: number;
                  participants?: number;
                };
                return (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-sm dark:border-slate-800 dark:bg-slate-800/50"
                  >
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">{s.title}</p>
                      <p className="text-xs text-slate-500">
                        {s.party_name} · Total {fmt(meta.totalBill || s.amount)} ÷{" "}
                        {meta.participants || 2} = {fmt(s.amount)} each
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          toggleRecordStatus(s.id, s.status === "settled" ? "open" : "settled")
                        }
                        className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                          s.status === "settled"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {s.status === "settled" ? "Settled" : "Mark Settled"}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteOccupationRecord(s.id)}
                        className="p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==================== 2. KIDS MODE ====================
  if (occ === "kids") {
    const pendingApprovals = data.transactions.filter((t) => t.approval_status === "pending_parent");
    const quizStars =
      data.occupationRecords.filter((r) => r.record_type === "kids_quiz" && r.status === "passed")
        .length +
      data.occupationRecords.filter((r) => r.record_type === "kids_chore").length * 2 +
      data.goals.filter((g) => g.current_amount > 0).length;

    const piggyBalance = data.wallets.reduce((s, w) => s + w.balance, 0);

    async function handleParentDecision(tx: Transaction, decision: "parent_approve" | "parent_reject") {
      setPinError("");
      const res = await fetch(`/api/transactions/${tx.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: decision, parentPin: pinInput }),
      });
      const out = await res.json();
      if (!res.ok) {
        setPinError(out.error || "Incorrect Parent PIN");
        return;
      }
      setPinInput("");
      await onRefresh();
    }

    return (
      <div className="space-y-6">
        {/* Colourful Kids Hero Piggy Bank */}
        <div className="rounded-3xl border-2 border-amber-300 bg-gradient-to-r from-amber-400 via-orange-400 to-pink-500 p-6 text-white shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/25 backdrop-blur-xs">
                <PiggyBank className="h-9 w-9 text-white" />
              </div>
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/25 px-3 py-0.5 text-xs font-bold">
                  <Sparkles className="h-3.5 w-3.5" />
                  MY DIGITAL PIGGY BANK
                </span>
                <h2 className="mt-1 text-3xl font-extrabold">{fmt(piggyBalance)}</h2>
                <p className="text-sm text-white/90">
                  Great job saving! You earned {quizStars} Saver Stars!
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-2xl bg-white/20 px-4 py-3">
              <Star className="h-7 w-7 fill-yellow-300 text-yellow-300" />
              <div>
                <p className="text-xs font-semibold uppercase">Reward Stars</p>
                <p className="text-2xl font-extrabold">{quizStars}</p>
              </div>
            </div>
          </div>

          {/* Large Kid-Friendly Action Buttons */}
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => onQuickAdd("income")}
              className="flex items-center justify-center gap-2.5 rounded-2xl bg-emerald-500 px-5 py-4 text-base font-extrabold text-white shadow-sm hover:bg-emerald-600 transition-transform active:scale-98"
            >
              <Coins className="h-6 w-6" />
              + Add Pocket Money
            </button>
            <button
              type="button"
              onClick={() => onQuickAdd("expense")}
              className="flex items-center justify-center gap-2.5 rounded-2xl bg-white px-5 py-4 text-base font-extrabold text-rose-600 shadow-sm hover:bg-rose-50 transition-transform active:scale-98"
            >
              <Plus className="h-6 w-6" />
              Record Something Bought
            </button>
            <button
              type="button"
              onClick={() => {
                setQuizOpen((v) => !v);
                setQuizFeedback(null);
              }}
              className="flex items-center justify-center gap-2.5 rounded-2xl bg-indigo-600 px-5 py-4 text-base font-extrabold text-white shadow-sm hover:bg-indigo-700 transition-transform active:scale-98"
            >
              <Gamepad2 className="h-6 w-6" />
              Play Money Quiz!
            </button>
          </div>
        </div>

        {/* Interactive Financial Learning Game */}
        {quizOpen && (
          <div className="rounded-3xl border-2 border-indigo-200 bg-white p-6 shadow-sm dark:border-indigo-900 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="h-6 w-6 text-indigo-600" />
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Money Smart Quiz — Question {quizIdx + 1} of {KIDS_QUIZ.length}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setQuizOpen(false)}
                className="text-xs font-semibold text-slate-500"
              >
                Close Game
              </button>
            </div>
            <p className="mt-3 text-base font-semibold text-slate-800 dark:text-slate-100">
              {KIDS_QUIZ[quizIdx].q}
            </p>
            <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
              {KIDS_QUIZ[quizIdx].options.map((opt, idx) => (
                <button
                  key={opt}
                  type="button"
                  onClick={async () => {
                    if (idx === KIDS_QUIZ[quizIdx].answer) {
                      setQuizFeedback(`Awesome! +1 Star! ${KIDS_QUIZ[quizIdx].tip}`);
                      await addOccupationRecord(
                        "kids_quiz",
                        `Quiz Question #${quizIdx + 1}`,
                        "Saver Star",
                        1,
                        { quizIdx },
                        "passed"
                      );
                    } else {
                      setQuizFeedback(`Nice try! Hint: ${KIDS_QUIZ[quizIdx].tip}`);
                    }
                  }}
                  className="rounded-2xl border-2 border-indigo-100 bg-indigo-50/50 p-4 text-left text-sm font-bold text-slate-800 hover:border-indigo-400 hover:bg-indigo-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {opt}
                </button>
              ))}
            </div>
            {quizFeedback && (
              <div className="mt-4 flex items-center justify-between rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
                <span>{quizFeedback}</span>
                <button
                  type="button"
                  onClick={() => {
                    setQuizFeedback(null);
                    setQuizIdx((prev) => (prev + 1) % KIDS_QUIZ.length);
                  }}
                  className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
                >
                  Next Question
                </button>
              </div>
            )}
          </div>
        )}

        {/* Parent Control & Pending Approval Panel */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Lock className="h-5 w-5 text-blue-600" />
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Parent Control & Approval Queue
                </h3>
                <p className="text-xs text-slate-500">
                  Purchases above {fmt(data.profile.parent_approval_threshold)} require Parent PIN
                  (default demo PIN: <code className="font-mono font-bold">1234</code>, editable in
                  Settings)
                </p>
              </div>
            </div>
            <div className="text-right text-xs text-slate-500">
              Weekly Child Spend: <strong className="text-slate-900 dark:text-white">{fmt(monthExpense)}</strong>
            </div>
          </div>

          {pinError && (
            <div className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
              {pinError}
            </div>
          )}

          {pendingApprovals.length === 0 ? (
            <div className="mt-4 rounded-2xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-slate-800/50">
              No purchases waiting for parent approval right now.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Parent PIN:
                </label>
                <input
                  type="password"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="Enter PIN (1234)"
                  className="w-36 rounded-xl border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              {pendingApprovals.map((tx) => (
                <div
                  key={tx.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4"
                >
                  <div>
                    <p className="font-bold text-slate-900">{tx.title}</p>
                    <p className="text-xs text-slate-600">
                      {fmt(tx.amount)} · {tx.category_name} · {tx.date}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleParentDecision(tx, "parent_approve")}
                      className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleParentDecision(tx, "parent_reject")}
                      className="rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== 3. SALARIED: SALARY PLANNER ====================
  if (occ === "salaried") {
    const remainingSalary = monthIncome - monthExpense;
    const savingsPct =
      monthIncome > 0 ? Math.round(((monthIncome - monthExpense) / monthIncome) * 100) : 0;
    const upcomingBills = data.reminders.filter((r) => r.status === "pending");
    const emiItems = data.recurring.filter((r) => r.kind === "emi" && r.active === 1);
    const emergencyGoal = data.goals.find((g) => g.name.toLowerCase().includes("emergency"));

    return (
      <div className="rounded-2xl border border-blue-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
              <Briefcase className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Salary Planner ({currentMonth})
              </h2>
              <p className="text-xs text-slate-500">
                Automatic distribution across expenses, EMIs, upcoming bills & savings ratio
              </p>
            </div>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              savingsPct >= 20
                ? "bg-emerald-100 text-emerald-700"
                : "bg-amber-100 text-amber-800"
            }`}
          >
            Monthly Savings Rate: {savingsPct}%
          </span>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
            <p className="text-xs text-slate-500">Monthly Income</p>
            <p className="mt-1 text-lg font-bold text-emerald-600">{fmt(monthIncome)}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
            <p className="text-xs text-slate-500">Monthly Expenses</p>
            <p className="mt-1 text-lg font-bold text-rose-600">{fmt(monthExpense)}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
            <p className="text-xs text-slate-500">Remaining Salary</p>
            <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
              {fmt(remainingSalary)}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
            <p className="text-xs text-slate-500">Active EMIs</p>
            <p className="mt-1 text-lg font-bold text-blue-600">
              {fmt(emiItems.reduce((s, e) => s + e.amount, 0))}
            </p>
            <p className="text-[11px] text-slate-400">{emiItems.length} loan(s) active</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
            <p className="text-xs text-slate-500">Upcoming Bills</p>
            <p className="mt-1 text-lg font-bold text-amber-600">
              {fmt(upcomingBills.reduce((s, b) => s + b.amount, 0))}
            </p>
            <p className="text-[11px] text-slate-400">{upcomingBills.length} due soon</p>
          </div>
        </div>

        {emergencyGoal && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
            <span>
              <strong>Emergency Fund Progress:</strong> {fmt(emergencyGoal.current_amount)} of{" "}
              {fmt(emergencyGoal.target_amount)} (
              {Math.min(
                100,
                Math.round((emergencyGoal.current_amount / emergencyGoal.target_amount) * 100)
              )}
              %)
            </span>
          </div>
        )}
      </div>
    );
  }

  // ==================== 4. BUSINESS OWNER ====================
  if (occ === "business") {
    const bizTx = data.transactions.filter((t) => t.scope === "business");
    const personalTx = data.transactions.filter((t) => t.scope === "personal");

    const bizIncome = bizTx.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const bizExpense = bizTx.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
    const bizProfit = bizIncome - bizExpense;

    const personalExpense = personalTx
      .filter((t) => t.type === "expense")
      .reduce((s, t) => s + t.amount, 0);

    const today = new Date().toISOString().slice(0, 10);
    const todayCashIn = bizTx
      .filter((t) => t.date === today && t.payment_channel === "cash" && t.type === "income")
      .reduce((s, t) => s + t.amount, 0);
    const todayCashOut = bizTx
      .filter((t) => t.date === today && t.payment_channel === "cash" && t.type === "expense")
      .reduce((s, t) => s + t.amount, 0);
    const expectedClosing = (Number(openingCash) || 0) + todayCashIn - todayCashOut;

    const ledgerRecords = data.occupationRecords.filter(
      (r) => r.record_type === "customer_credit" || r.record_type === "supplier_payable"
    );

    return (
      <div className="space-y-6">
        {/* Strict Personal vs Business P&L Separation */}
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-teal-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Store className="h-5 w-5 text-teal-700" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Business Profit & Loss (Isolated from Personal)
                </h3>
              </div>
              <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-700">
                Business Ledger
              </span>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-4">
              <div>
                <p className="text-xs text-slate-500">Business Revenue</p>
                <p className="mt-1 text-xl font-bold text-emerald-600">{fmt(bizIncome)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Business Expenses</p>
                <p className="mt-1 text-xl font-bold text-rose-600">{fmt(bizExpense)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Net Profit / Loss</p>
                <p
                  className={`mt-1 text-xl font-bold ${
                    bizProfit >= 0 ? "text-teal-700" : "text-rose-600"
                  }`}
                >
                  {fmt(bizProfit)}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Personal Ledger (Separate)
            </p>
            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
              {fmt(personalExpense)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Personal expenses kept separate so business margins remain accurate.
            </p>
          </div>
        </div>

        {/* Daily Cash Closing + Credit / Supplier Ledger */}
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2">
              <Calculator className="h-5 w-5 text-blue-600" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Daily Cash Closing Register ({today})
              </h3>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <label className="text-xs text-slate-500">Opening Counter Cash</label>
                <input
                  type="number"
                  value={openingCash}
                  onChange={(e) => setOpeningCash(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500">Actual Counted Cash</label>
                <input
                  type="number"
                  value={countedCash}
                  onChange={(e) => setCountedCash(e.target.value)}
                  placeholder={String(expectedClosing)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-4 py-3 text-xs dark:bg-slate-800/60">
              <span>
                Cash In: <strong className="text-emerald-600">{fmt(todayCashIn)}</strong> · Cash Out:{" "}
                <strong className="text-rose-600">{fmt(todayCashOut)}</strong> · Expected:{" "}
                <strong>{fmt(expectedClosing)}</strong>
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const counted = Number(countedCash || expectedClosing);
                  await addOccupationRecord(
                    "cash_closing",
                    `Counter Closing (${today})`,
                    "Main Cash Counter",
                    counted,
                    { openingCash: Number(openingCash), todayCashIn, todayCashOut, expectedClosing, counted },
                    "closed"
                  );
                }}
                className="rounded-lg bg-teal-700 px-3 py-1.5 font-semibold text-white hover:bg-teal-800"
              >
                Save Daily Closing
              </button>
            </div>
          </div>

          {/* Customer Credit & Supplier Payments */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Customer Credit & Supplier Payables
              </h3>
              <select
                value={bizRecordType}
                onChange={(e) =>
                  setBizRecordType(e.target.value as "customer_credit" | "supplier_payable")
                }
                className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="customer_credit">Customer Credit (Receivable)</option>
                <option value="supplier_payable">Supplier Payment (Payable)</option>
              </select>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2">
              <input
                type="text"
                value={bizTitle}
                onChange={(e) => setBizTitle(e.target.value)}
                placeholder="Invoice / Note"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                type="text"
                value={bizParty}
                onChange={(e) => setBizParty(e.target.value)}
                placeholder="Customer / Supplier"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <div className="flex gap-1.5">
                <input
                  type="number"
                  value={bizAmount}
                  onChange={(e) => setBizAmount(e.target.value)}
                  placeholder="Amount"
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const amt = Number(bizAmount);
                    if (!bizTitle.trim() || amt <= 0) return;
                    await addOccupationRecord(bizRecordType, bizTitle.trim(), bizParty || "Party", amt);
                    setBizTitle("");
                    setBizParty("");
                    setBizAmount("");
                  }}
                  className="rounded-xl bg-blue-600 px-3 text-xs font-semibold text-white"
                >
                  Add
                </button>
              </div>
            </div>

            <div className="mt-3 max-h-44 space-y-2 overflow-y-auto">
              {ledgerRecords.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-xs dark:border-slate-800"
                >
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {r.party_name}: {r.title}
                    </span>
                    <span
                      className={`ml-2 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        r.record_type === "customer_credit"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {r.record_type === "customer_credit" ? "Receivable" : "Payable"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <strong>{fmt(r.amount)}</strong>
                    <button
                      type="button"
                      onClick={() =>
                        toggleRecordStatus(r.id, r.status === "settled" ? "open" : "settled")
                      }
                      className={`rounded px-2 py-0.5 font-semibold ${
                        r.status === "settled"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {r.status === "settled" ? "Settled" : "Clear"}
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

  // ==================== 5. FREELANCER ====================
  if (occ === "freelancer") {
    const invoices = data.occupationRecords.filter((r) => r.record_type === "client_invoice");
    const pendingTotal = invoices
      .filter((i) => i.status === "pending")
      .reduce((s, i) => s + i.amount, 0);
    const taxRate = data.profile.tax_reserve_percent || 20;
    const taxReserveNeeded = (monthIncome * taxRate) / 100;

    // Project-wise income rollup
    const projectMap: Record<string, number> = {};
    for (const tx of data.transactions) {
      if (tx.type === "income" && tx.project_name) {
        projectMap[tx.project_name] = (projectMap[tx.project_name] || 0) + tx.amount;
      }
    }

    return (
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-violet-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Laptop className="h-5 w-5 text-violet-600" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Tax Savings & Project Income Summary
              </h3>
            </div>
            <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-semibold text-violet-700">
              {taxRate}% Tax Reserve
            </span>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/60">
              <p className="text-xs text-slate-500">This Month Income</p>
              <p className="mt-1 text-lg font-bold text-emerald-600">{fmt(monthIncome)}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/60">
              <p className="text-xs text-slate-500">Set Aside for Tax</p>
              <p className="mt-1 text-lg font-bold text-amber-600">{fmt(taxReserveNeeded)}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/60">
              <p className="text-xs text-slate-500">Pending Invoices</p>
              <p className="mt-1 text-lg font-bold text-violet-600">{fmt(pendingTotal)}</p>
            </div>
          </div>

          <div className="mt-4">
            <p className="text-xs font-semibold text-slate-500">Project-Wise Earnings</p>
            <div className="mt-2 space-y-1.5">
              {Object.entries(projectMap).length === 0 ? (
                <p className="text-xs text-slate-400">
                  Tag transactions with a Client/Project name to track per-project totals.
                </p>
              ) : (
                Object.entries(projectMap).map(([proj, amt]) => (
                  <div key={proj} className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-700 dark:text-slate-200">{proj}</span>
                    <span className="font-bold text-emerald-600">{fmt(amt)}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Pending Client Invoices */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Pending Client Payments
            </h3>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <input
              type="text"
              value={invTitle}
              onChange={(e) => setInvTitle(e.target.value)}
              placeholder="Milestone / Invoice"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              type="text"
              value={invClient}
              onChange={(e) => setInvClient(e.target.value)}
              placeholder="Client Name"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="flex gap-1.5">
              <input
                type="number"
                value={invAmount}
                onChange={(e) => setInvAmount(e.target.value)}
                placeholder="Amount"
                className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const amt = Number(invAmount);
                  if (!invTitle.trim() || amt <= 0) return;
                  await addOccupationRecord(
                    "client_invoice",
                    invTitle.trim(),
                    invClient || "Client",
                    amt,
                    { project: invClient },
                    "pending"
                  );
                  setInvTitle("");
                  setInvClient("");
                  setInvAmount("");
                }}
                className="rounded-xl bg-violet-600 px-3 text-xs font-semibold text-white"
              >
                Add
              </button>
            </div>
          </div>

          <div className="mt-3 max-h-48 space-y-2 overflow-y-auto">
            {invoices.map((inv) => (
              <div
                key={inv.id}
                className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2.5 text-xs dark:border-slate-800"
              >
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {inv.party_name} — {inv.title}
                  </p>
                  <p className="text-slate-500">Logged {inv.date}</p>
                </div>
                <div className="flex items-center gap-2">
                  <strong>{fmt(inv.amount)}</strong>
                  <button
                    type="button"
                    onClick={() =>
                      toggleRecordStatus(inv.id, inv.status === "paid" ? "pending" : "paid")
                    }
                    className={`rounded-lg px-2.5 py-1 font-semibold ${
                      inv.status === "paid"
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {inv.status === "paid" ? "Paid" : "Mark Paid"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ==================== 6. FAMILY HUB ====================
  const sharedBudget = data.familyGroup?.shared_budget || data.profile.monthly_budget_limit || 0;
  const memberSpend: Record<string, number> = {};
  for (const tx of monthTx) {
    if (tx.type === "expense") {
      const mName = tx.member_name || "Shared Household";
      memberSpend[mName] = (memberSpend[mName] || 0) + tx.amount;
    }
  }

  return (
    <div className="rounded-2xl border border-sky-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-600 text-white">
            <Home className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {data.familyGroup?.name || "Shared Family Hub"}
            </h2>
            <p className="text-xs text-slate-500">
              Shared Budget: {fmt(sharedBudget)} · Monthly Spent: {fmt(monthExpense)}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Family Members & Monthly Allowances
          </h3>
          <div className="mt-3 space-y-2.5">
            {data.familyMembers.map((m) => {
              const spent = memberSpend[m.member_name] || 0;
              const pct =
                m.monthly_allowance > 0
                  ? Math.min(100, Math.round((spent / m.monthly_allowance) * 100))
                  : 0;
              return (
                <div
                  key={m.id}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50"
                >
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {m.member_name}{" "}
                      <span className="text-xs font-normal text-slate-500">({m.role})</span>
                    </span>
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {fmt(spent)} / {fmt(m.monthly_allowance)}
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    <div
                      className={`h-full rounded-full ${
                        pct >= 100 ? "bg-rose-500" : "bg-sky-600"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Add Family Member
          </h3>
          <div className="mt-3 space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <input
              type="text"
              value={memberName}
              onChange={(e) => setMemberName(e.target.value)}
              placeholder="Member name (e.g. Ananya)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={memberRole}
                onChange={(e) => setMemberRole(e.target.value as "spouse" | "child" | "member")}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="spouse">Spouse / Partner</option>
                <option value="child">Child</option>
                <option value="member">Family Member</option>
              </select>
              <input
                type="number"
                value={memberAllowance}
                onChange={(e) => setMemberAllowance(e.target.value)}
                placeholder="Monthly Allowance"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                if (!memberName.trim()) return;
                setBusy(true);
                try {
                  await fetch("/api/family", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      member_name: memberName.trim(),
                      role: memberRole,
                      monthly_allowance: Number(memberAllowance || 0),
                    }),
                  });
                  setMemberName("");
                  setMemberAllowance("");
                  await onRefresh();
                } finally {
                  setBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
            >
              <CheckCircle2 className="h-4 w-4" />
              Add Member to Household
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
