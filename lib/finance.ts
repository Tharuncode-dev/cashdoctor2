import type { BootstrapPayload, DatePreset, PaymentMethod, Transaction } from "./types";

export function getDateRange(
  preset: DatePreset,
  customStart?: string,
  customEnd?: string
): { start: string | null; end: string | null } {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);

  if (preset === "today") {
    return { start: today, end: today };
  }
  if (preset === "this_week") {
    const d = new Date(now);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    d.setDate(diff);
    return { start: d.toISOString().slice(0, 10), end: today };
  }
  if (preset === "this_month") {
    return { start: `${today.slice(0, 7)}-01`, end: today };
  }
  if (preset === "last_month") {
    const firstOfLast = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastOfLast = new Date(now.getFullYear(), now.getMonth(), 0);
    return {
      start: firstOfLast.toISOString().slice(0, 10),
      end: lastOfLast.toISOString().slice(0, 10),
    };
  }
  if (preset === "custom") {
    return { start: customStart || null, end: customEnd || null };
  }
  return { start: null, end: null };
}

export function filterTransactionsByDate(
  transactions: Transaction[],
  preset: DatePreset,
  customStart?: string,
  customEnd?: string
): Transaction[] {
  const { start, end } = getDateRange(preset, customStart, customEnd);
  return transactions.filter((t) => {
    if (start && t.date < start) return false;
    if (end && t.date > end) return false;
    return true;
  });
}

export function computeOverviewMetrics(
  data: BootstrapPayload,
  filteredTx: Transaction[],
  scopeFilter?: "all" | "personal" | "business" | "family"
) {
  const approved = filteredTx.filter(
    (t) =>
      t.approval_status === "approved" &&
      (!scopeFilter || scopeFilter === "all" || t.scope === scopeFilter)
  );

  const totalIncome = approved
    .filter((t) => t.type === "income")
    .reduce((sum, t) => sum + Number(t.amount), 0);
  const totalExpenses = approved
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + Number(t.amount), 0);

  const relevantWallets = data.wallets.filter(
    (w) => !scopeFilter || scopeFilter === "all" || w.scope === scopeFilter
  );

  const cashBalance = relevantWallets
    .filter((w) => w.payment_channel === "cash")
    .reduce((sum, w) => sum + Number(w.balance), 0);
  const onlineBalance = relevantWallets
    .filter((w) => w.payment_channel === "online")
    .reduce((sum, w) => sum + Number(w.balance), 0);

  const totalBalance = cashBalance + onlineBalance;
  const totalGoalsSaved = data.goals.reduce((sum, g) => sum + Number(g.current_amount), 0);
  const netPeriodSavings = Math.max(0, totalIncome - totalExpenses);
  const totalSavings = totalGoalsSaved > 0 ? totalGoalsSaved : netPeriodSavings;

  const currentMonthPrefix = new Date().toISOString().slice(0, 7);
  const thisMonthExpenses = data.transactions
    .filter(
      (t) =>
        t.approval_status === "approved" &&
        t.type === "expense" &&
        t.date.startsWith(currentMonthPrefix) &&
        (!scopeFilter || scopeFilter === "all" || t.scope === scopeFilter)
    )
    .reduce((sum, t) => sum + Number(t.amount), 0);

  const overallMonthlyBudget =
    data.budgets.find((b) => b.period === "monthly" && !b.category_name)?.amount_limit ||
    data.profile.monthly_budget_limit ||
    0;

  const remainingBudget = overallMonthlyBudget > 0 ? overallMonthlyBudget - thisMonthExpenses : 0;

  return {
    totalBalance,
    totalIncome,
    totalExpenses,
    totalSavings,
    cashBalance,
    onlineBalance,
    monthlyBudget: overallMonthlyBudget,
    remainingBudget,
    thisMonthExpenses,
  };
}

export function buildChartSeries(data: BootstrapPayload, filteredTx: Transaction[]) {
  const approved = filteredTx.filter((t) => t.approval_status === "approved");

  // 1. Income vs Expenses & Monthly Spending Trends (last 6 months across all transactions)
  const monthMap: Record<string, { month: string; income: number; expenses: number; savings: number }> = {};
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = d.toISOString().slice(0, 7);
    const label = d.toLocaleDateString("en-US", { month: "short" });
    monthMap[key] = { month: label, income: 0, expenses: 0, savings: 0 };
  }
  for (const tx of data.transactions.filter((t) => t.approval_status === "approved")) {
    const key = tx.date.slice(0, 7);
    if (!monthMap[key]) continue;
    if (tx.type === "income") monthMap[key].income += Number(tx.amount);
    else monthMap[key].expenses += Number(tx.amount);
  }
  let cumulativeSavings = 0;
  const monthlySeries = Object.values(monthMap).map((m) => {
    cumulativeSavings += Math.max(0, m.income - m.expenses);
    return { ...m, savings: cumulativeSavings };
  });

  // 2. Category-wise expenses (filtered range)
  const catColorMap = new Map(data.categories.map((c) => [c.name, c.color]));
  const catTotals: Record<string, number> = {};
  for (const tx of approved) {
    if (tx.type !== "expense") continue;
    catTotals[tx.category_name] = (catTotals[tx.category_name] || 0) + Number(tx.amount);
  }
  const categoryBreakdown = Object.entries(catTotals)
    .map(([name, value]) => ({
      name,
      value,
      color: catColorMap.get(name) || "#2563EB",
    }))
    .sort((a, b) => b.value - a.value);

  // 3. Cash vs Online breakdown
  const cashIncome = approved
    .filter((t) => t.payment_channel === "cash" && t.type === "income")
    .reduce((s, t) => s + t.amount, 0);
  const cashExpense = approved
    .filter((t) => t.payment_channel === "cash" && t.type === "expense")
    .reduce((s, t) => s + t.amount, 0);
  const onlineIncome = approved
    .filter((t) => t.payment_channel === "online" && t.type === "income")
    .reduce((s, t) => s + t.amount, 0);
  const onlineExpense = approved
    .filter((t) => t.payment_channel === "online" && t.type === "expense")
    .reduce((s, t) => s + t.amount, 0);

  const channelComparison = [
    { channel: "Cash", income: cashIncome, expenses: cashExpense },
    { channel: "Online (UPI/Card/Bank)", income: onlineIncome, expenses: onlineExpense },
  ];

  // 4. Weekly spending analysis (last 7 days)
  const weeklyDays: Array<{ day: string; date: string; cash: number; online: number; total: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const iso = d.toISOString().slice(0, 10);
    const dayLabel = d.toLocaleDateString("en-US", { weekday: "short" });
    const dayTx = data.transactions.filter(
      (t) => t.approval_status === "approved" && t.type === "expense" && t.date === iso
    );
    const cash = dayTx.filter((t) => t.payment_channel === "cash").reduce((s, t) => s + t.amount, 0);
    const online = dayTx.filter((t) => t.payment_channel === "online").reduce((s, t) => s + t.amount, 0);
    weeklyDays.push({ day: dayLabel, date: iso, cash, online, total: cash + online });
  }

  return {
    monthlySeries,
    categoryBreakdown,
    channelComparison,
    weeklyDays,
  };
}

export interface ParsedCsvRow {
  title: string;
  amount: number;
  type: "income" | "expense";
  date: string;
  payment_method: PaymentMethod;
  category_name: string;
  notes: string;
}

export function parseBankStatementCsv(csvText: string): ParsedCsvRow[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const splitLine = (line: string): string[] => {
    const cells: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === "," && !inQuotes) {
        cells.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    return cells;
  };

  const headers = splitLine(lines[0]).map((h) => h.toLowerCase());
  const findCol = (candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h.includes(c)));

  const dateIdx = findCol(["date"]);
  const titleIdx = findCol(["title", "description", "narration", "particular", "merchant", "memo"]);
  const amountIdx = findCol(["amount", "value"]);
  const debitIdx = findCol(["debit", "withdrawal"]);
  const creditIdx = findCol(["credit", "deposit"]);
  const typeIdx = findCol(["type"]);
  const methodIdx = findCol(["method", "mode", "channel"]);
  const catIdx = findCol(["category"]);

  const results: ParsedCsvRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitLine(lines[i]);
    if (cols.length < 2) continue;

    const rawTitle = (titleIdx >= 0 ? cols[titleIdx] : cols[1]) || `Bank Entry #${i}`;
    let amount = 0;
    let type: "income" | "expense" = "expense";

    if (amountIdx >= 0 && cols[amountIdx]) {
      const parsed = Number(cols[amountIdx].replace(/[^0-9.-]/g, ""));
      if (Number.isFinite(parsed) && parsed !== 0) {
        amount = Math.abs(parsed);
        if (typeIdx >= 0) {
          const tVal = cols[typeIdx].toLowerCase();
          type = tVal.includes("inc") || tVal.includes("cr") ? "income" : "expense";
        } else {
          type = parsed > 0 && rawTitle.toLowerCase().includes("salary") ? "income" : parsed < 0 ? "expense" : "expense";
        }
      }
    } else if (debitIdx >= 0 || creditIdx >= 0) {
      const deb = debitIdx >= 0 ? Number((cols[debitIdx] || "").replace(/[^0-9.]/g, "")) : 0;
      const cre = creditIdx >= 0 ? Number((cols[creditIdx] || "").replace(/[^0-9.]/g, "")) : 0;
      if (cre > 0) {
        amount = cre;
        type = "income";
      } else if (deb > 0) {
        amount = deb;
        type = "expense";
      }
    }

    if (!amount || amount <= 0) continue;

    let date = new Date().toISOString().slice(0, 10);
    if (dateIdx >= 0 && cols[dateIdx]) {
      const parsedDate = new Date(cols[dateIdx]);
      if (!Number.isNaN(parsedDate.getTime())) {
        date = parsedDate.toISOString().slice(0, 10);
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(cols[dateIdx])) {
        date = cols[dateIdx];
      }
    }

    const rawMethod = (methodIdx >= 0 ? cols[methodIdx] : "").toLowerCase();
    let payment_method: PaymentMethod = "Bank Transfer";
    if (rawMethod.includes("cash")) payment_method = "Cash";
    else if (rawMethod.includes("upi")) payment_method = "UPI";
    else if (rawMethod.includes("credit")) payment_method = "Credit Card";
    else if (rawMethod.includes("debit")) payment_method = "Debit Card";

    const lower = rawTitle.toLowerCase();
    let category_name = (catIdx >= 0 && cols[catIdx]) || "Others";
    if (category_name === "Others") {
      if (lower.includes("swiggy") || lower.includes("zomato") || lower.includes("food") || lower.includes("cafe")) {
        category_name = "Food";
      } else if (lower.includes("uber") || lower.includes("ola") || lower.includes("metro") || lower.includes("fuel")) {
        category_name = "Transportation";
      } else if (lower.includes("amazon") || lower.includes("flipkart") || lower.includes("mart")) {
        category_name = "Shopping";
      } else if (lower.includes("grocery") || lower.includes("blinkit") || lower.includes("bigbasket")) {
        category_name = "Groceries";
      } else if (lower.includes("salary") || lower.includes("payroll")) {
        category_name = "Monthly Salary";
        type = "income";
      } else if (lower.includes("electric") || lower.includes("bill") || lower.includes("airtel")) {
        category_name = "Bills";
      }
    }

    results.push({
      title: rawTitle.slice(0, 120),
      amount,
      type,
      date,
      payment_method,
      category_name,
      notes: "Imported via Bank CSV",
    });
  }

  return results;
}

export function parseVoiceExpenseText(transcript: string): {
  title: string;
  amount: string;
  type: "income" | "expense";
  payment_method: PaymentMethod;
  categoryHint: string;
} {
  const lower = transcript.toLowerCase();
  const amountMatch = transcript.match(/\d+(?:[.,]\d+)?/);
  const amount = amountMatch ? amountMatch[0].replace(/,/g, "") : "";

  const isIncome =
    lower.includes("received") ||
    lower.includes("earned") ||
    lower.includes("income") ||
    lower.includes("salary") ||
    lower.includes("pocket money") ||
    lower.includes("got ");

  let payment_method: PaymentMethod = "UPI";
  if (lower.includes("cash")) payment_method = "Cash";
  else if (lower.includes("credit")) payment_method = "Credit Card";
  else if (lower.includes("debit")) payment_method = "Debit Card";
  else if (lower.includes("bank") || lower.includes("transfer")) payment_method = "Bank Transfer";

  let categoryHint = "Others";
  if (lower.includes("food") || lower.includes("lunch") || lower.includes("dinner") || lower.includes("coffee")) {
    categoryHint = "Food";
  } else if (lower.includes("grocery") || lower.includes("groceries") || lower.includes("milk")) {
    categoryHint = "Groceries";
  } else if (lower.includes("uber") || lower.includes("cab") || lower.includes("bus") || lower.includes("fuel")) {
    categoryHint = "Transportation";
  } else if (lower.includes("shop") || lower.includes("clothes") || lower.includes("shoes")) {
    categoryHint = "Shopping";
  } else if (lower.includes("rent")) {
    categoryHint = "Rent";
  } else if (lower.includes("bill") || lower.includes("electricity")) {
    categoryHint = "Electricity";
  }

  return {
    title: transcript.trim().slice(0, 80),
    amount,
    type: isIncome ? "income" : "expense",
    payment_method,
    categoryHint,
  };
}
