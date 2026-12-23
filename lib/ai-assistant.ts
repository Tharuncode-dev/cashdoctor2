import { formatCurrency } from "./occupations";
import type { BootstrapPayload } from "./types";

export interface AssistantInsightResponse {
  answer: string;
  provider: "gemini" | "openai" | "cashdoctor-local";
  metrics: {
    thisMonthIncome: number;
    thisMonthExpense: number;
    cashBalance: number;
    onlineBalance: number;
    topCategories: Array<{ name: string; amount: number; sharePct: number }>;
    monthlySavingsRate: number;
  };
  recommendations: string[];
  alerts: string[];
}

function buildGroundedMetrics(data: BootstrapPayload) {
  const now = new Date();
  const thisMonthPrefix = now.toISOString().slice(0, 7);
  const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonthPrefix = lastMonthDate.toISOString().slice(0, 7);
  const currency = data.profile.currency || "INR";

  const approvedTx = data.transactions.filter((t) => t.approval_status === "approved");
  const thisMonthTx = approvedTx.filter((t) => t.date.startsWith(thisMonthPrefix));
  const lastMonthTx = approvedTx.filter((t) => t.date.startsWith(lastMonthPrefix));

  const thisMonthIncome = thisMonthTx
    .filter((t) => t.type === "income")
    .reduce((acc, t) => acc + Number(t.amount), 0);
  const thisMonthExpense = thisMonthTx
    .filter((t) => t.type === "expense")
    .reduce((acc, t) => acc + Number(t.amount), 0);

  const lastMonthExpense = lastMonthTx
    .filter((t) => t.type === "expense")
    .reduce((acc, t) => acc + Number(t.amount), 0);

  const cashBalance = data.wallets
    .filter((w) => w.payment_channel === "cash")
    .reduce((acc, w) => acc + Number(w.balance), 0);
  const onlineBalance = data.wallets
    .filter((w) => w.payment_channel === "online")
    .reduce((acc, w) => acc + Number(w.balance), 0);

  const categoryTotals: Record<string, number> = {};
  for (const tx of thisMonthTx) {
    if (tx.type !== "expense") continue;
    categoryTotals[tx.category_name] = (categoryTotals[tx.category_name] || 0) + Number(tx.amount);
  }

  const topCategories = Object.entries(categoryTotals)
    .map(([name, amount]) => ({
      name,
      amount,
      sharePct: thisMonthExpense > 0 ? Math.round((amount / thisMonthExpense) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const monthlySavingsRate =
    thisMonthIncome > 0
      ? Math.round(((thisMonthIncome - thisMonthExpense) / thisMonthIncome) * 100)
      : 0;

  const discretionaryNames = new Set([
    "Entertainment",
    "Shopping",
    "Food",
    "Snacks & Treats",
    "Subscriptions",
    "Toys & Games",
  ]);
  const discretionaryTotal = topCategories
    .filter((c) => discretionaryNames.has(c.name))
    .reduce((acc, c) => acc + c.amount, 0);

  const alerts: string[] = [];
  if (data.profile.monthly_budget_limit > 0 && thisMonthExpense > data.profile.monthly_budget_limit) {
    alerts.push(
      `Monthly spending (${formatCurrency(thisMonthExpense, currency)}) has exceeded your monthly limit (${formatCurrency(data.profile.monthly_budget_limit, currency)}).`
    );
  }
  if (lastMonthExpense > 0 && thisMonthExpense > lastMonthExpense * 1.2) {
    alerts.push(
      `Spending this month is ${Math.round(((thisMonthExpense - lastMonthExpense) / lastMonthExpense) * 100)}% higher than last month.`
    );
  }
  for (const b of data.budgets.filter((x) => x.period === "monthly" && x.category_name)) {
    const catSpend = categoryTotals[b.category_name!] || 0;
    if (catSpend > b.amount_limit) {
      alerts.push(
        `Category budget "${b.name}" exceeded: ${formatCurrency(catSpend, currency)} vs ${formatCurrency(b.amount_limit, currency)}.`
      );
    }
  }

  const recommendations: string[] = [];
  if (topCategories[0]) {
    recommendations.push(
      `Trimming your #1 expense category (${topCategories[0].name}: ${formatCurrency(topCategories[0].amount, currency)}) by 15% would save ${formatCurrency(topCategories[0].amount * 0.15, currency)} this month.`
    );
  }
  if (discretionaryTotal > 0) {
    recommendations.push(
      `Discretionary categories total ${formatCurrency(discretionaryTotal, currency)} this month. Redirecting 20% (${formatCurrency(discretionaryTotal * 0.2, currency)}) accelerates your active savings goals.`
    );
  }
  if (thisMonthIncome > 0 && monthlySavingsRate < 20) {
    recommendations.push(
      `Your current savings rate is ${monthlySavingsRate}%. Aiming for 20% (${formatCurrency(thisMonthIncome * 0.2, currency)}/mo) builds stronger resilience.`
    );
  } else if (thisMonthIncome > 0) {
    recommendations.push(
      `Great discipline: you are saving ${monthlySavingsRate}% of this month's income (${formatCurrency(thisMonthIncome - thisMonthExpense, currency)} net surplus).`
    );
  }

  return {
    currency,
    thisMonthPrefix,
    thisMonthIncome,
    thisMonthExpense,
    lastMonthExpense,
    cashBalance,
    onlineBalance,
    totalBalance: cashBalance + onlineBalance,
    topCategories,
    monthlySavingsRate,
    discretionaryTotal,
    alerts,
    recommendations,
    thisMonthTxCount: thisMonthTx.length,
    totalTxCount: approvedTx.length,
  };
}

function answerLocally(question: string, data: BootstrapPayload): string {
  const m = buildGroundedMetrics(data);
  const q = question.toLowerCase();
  const fmt = (n: number) => formatCurrency(n, m.currency);

  if (m.totalTxCount === 0) {
    return `You don't have any recorded transactions yet. Add your first income or expense (or import a bank CSV) so I can analyze your real spending, cash vs online split, and savings capacity.`;
  }

  // Affordability questions (e.g. "Can I afford to buy a laptop?")
  if (q.includes("afford") || q.includes("buy") || q.includes("laptop") || q.includes("phone") || q.includes("bike")) {
    const numMatch = question.match(/[\d,]+(?:\.\d+)?/);
    const explicitCost = numMatch ? Number(numMatch[0].replace(/,/g, "")) : 0;
    const matchedGoal = data.goals.find((g) => q.includes(g.name.toLowerCase().split(" ").pop() || "")) || data.goals[0];
    const targetCost = explicitCost > 0 ? explicitCost : matchedGoal ? matchedGoal.target_amount - matchedGoal.current_amount : 0;

    const netMonthlySurplus = Math.max(0, m.thisMonthIncome - m.thisMonthExpense);
    const totalAvailable = m.totalBalance;

    if (targetCost > 0) {
      const safeCap = totalAvailable * 0.5;
      const canNow = totalAvailable >= targetCost;
      const monthsNeeded = netMonthlySurplus > 0 ? Math.ceil(targetCost / netMonthlySurplus) : null;
      return [
        `Based on your current balances (${fmt(m.cashBalance)} Cash + ${fmt(m.onlineBalance)} Online = ${fmt(totalAvailable)} total):`,
        canNow
          ? `• You technically have ${fmt(totalAvailable)} available to cover ${fmt(targetCost)}, though spending more than 50% of your liquidity (${fmt(safeCap)}) would reduce your safety cushion.`
          : `• Your current total balance (${fmt(totalAvailable)}) is ${fmt(targetCost - totalAvailable)} short of ${fmt(targetCost)}.`,
        netMonthlySurplus > 0
          ? `• At your current monthly surplus of ${fmt(netMonthlySurplus)}, you could comfortably fund ${fmt(targetCost)} in roughly ${monthsNeeded} month(s) without draining your emergency reserve.`
          : `• This month's expenses (${fmt(m.thisMonthExpense)}) currently match or exceed income (${fmt(m.thisMonthIncome)}), so pause discretionary spending before making this purchase.`,
      ].join("\n");
    }

    return `Your combined wallet balance is ${fmt(totalAvailable)} (${fmt(m.cashBalance)} cash, ${fmt(m.onlineBalance)} online) with a current monthly surplus of ${fmt(m.thisMonthIncome - m.thisMonthExpense)}. Tell me the item price (e.g. "Can I afford a 45,000 laptop?") and I'll calculate exact affordability.`;
  }

  // Where am I spending the most?
  if (q.includes("most") || q.includes("top") || q.includes("where") || q.includes("category")) {
    if (m.topCategories.length === 0) {
      return `No expenses have been logged in ${m.thisMonthPrefix} yet.`;
    }
    const lines = m.topCategories
      .slice(0, 5)
      .map((c, i) => `${i + 1}. ${c.name}: ${fmt(c.amount)} (${c.sharePct}% of monthly expenses)`);
    return `Here are your top spending categories for ${m.thisMonthPrefix} (out of ${fmt(m.thisMonthExpense)} total):\n${lines.join("\n")}`;
  }

  // How much did I spend this month?
  if (q.includes("how much") && (q.includes("spend") || q.includes("spent") || q.includes("month"))) {
    const cashSpent = data.transactions
      .filter((t) => t.type === "expense" && t.approval_status === "approved" && t.date.startsWith(m.thisMonthPrefix) && t.payment_channel === "cash")
      .reduce((acc, t) => acc + t.amount, 0);
    const onlineSpent = m.thisMonthExpense - cashSpent;
    return `In ${m.thisMonthPrefix}, you spent ${fmt(m.thisMonthExpense)} across ${m.thisMonthTxCount} transactions:\n• Online (UPI/Card/Bank): ${fmt(onlineSpent)}\n• Cash: ${fmt(cashSpent)}\n• Total Monthly Income: ${fmt(m.thisMonthIncome)}\n• Net Remaining: ${fmt(m.thisMonthIncome - m.thisMonthExpense)}`;
  }

  // Unnecessary expenses
  if (q.includes("unnecessary") || q.includes("waste") || q.includes("cut") || q.includes("reduce")) {
    const discretionaryList = m.topCategories.filter((c) =>
      ["Entertainment", "Shopping", "Food", "Snacks & Treats", "Subscriptions", "Toys & Games"].includes(c.name)
    );
    if (discretionaryList.length === 0) {
      return `Your logged expenses this month are concentrated in essentials (${m.topCategories.slice(0, 3).map((c) => c.name).join(", ")}). Check your recurring subscriptions (${data.recurring.length} active) for any unused services.`;
    }
    return `Your discretionary spending this month totals ${fmt(m.discretionaryTotal)} across:\n${discretionaryList
      .map((c) => `• ${c.name}: ${fmt(c.amount)} (${c.sharePct}%)`)
      .join("\n")}\nCutting 20% from these categories frees up ${fmt(m.discretionaryTotal * 0.2)} per month.`;
  }

  // How much should I save / how can I save more?
  if (q.includes("save") || q.includes("saving")) {
    const target20 = m.thisMonthIncome * 0.2;
    const currentSurplus = m.thisMonthIncome - m.thisMonthExpense;
    return [
      `Monthly Savings Assessment (${m.thisMonthPrefix}):`,
      `• Income this month: ${fmt(m.thisMonthIncome)} | Expenses: ${fmt(m.thisMonthExpense)}`,
      `• Current Net Savings: ${fmt(currentSurplus)} (${m.monthlySavingsRate}% rate)`,
      `• Recommended 20% Benchmark: ${fmt(target20)}/month`,
      m.recommendations[0] ? `• Actionable Tip: ${m.recommendations[0]}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  // Default comprehensive financial summary
  return [
    `CashDoctor Financial Summary (${m.thisMonthPrefix}):`,
    `• Total Liquidity: ${fmt(m.totalBalance)} (${fmt(m.cashBalance)} Cash | ${fmt(m.onlineBalance)} Online)`,
    `• This Month: ${fmt(m.thisMonthIncome)} Income vs ${fmt(m.thisMonthExpense)} Expenses (${m.monthlySavingsRate}% savings rate)`,
    m.topCategories[0]
      ? `• Highest Category: ${m.topCategories[0].name} at ${fmt(m.topCategories[0].amount)} (${m.topCategories[0].sharePct}%)`
      : "• No expenses logged this month yet.",
    m.alerts.length > 0 ? `• Alerts: ${m.alerts[0]}` : "• No budget overruns detected right now.",
  ].join("\n");
}

export async function generateAiInsight(
  question: string,
  data: BootstrapPayload
): Promise<AssistantInsightResponse> {
  const m = buildGroundedMetrics(data);
  const localAnswer = answerLocally(question, data);

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  const preferred = process.env.AI_PROVIDER || "auto";

  const contextBlock = JSON.stringify({
    occupation: data.user.occupation,
    currency: m.currency,
    month: m.thisMonthPrefix,
    thisMonthIncome: m.thisMonthIncome,
    thisMonthExpense: m.thisMonthExpense,
    lastMonthExpense: m.lastMonthExpense,
    cashBalance: m.cashBalance,
    onlineBalance: m.onlineBalance,
    monthlySavingsRate: m.monthlySavingsRate,
    topCategories: m.topCategories.slice(0, 6),
    budgets: data.budgets.map((b) => ({ name: b.name, period: b.period, category: b.category_name, limit: b.amount_limit })),
    goals: data.goals.map((g) => ({ name: g.name, target: g.target_amount, saved: g.current_amount, targetDate: g.target_date })),
    recurringCount: data.recurring.length,
    alerts: m.alerts,
  });

  const systemInstruction =
    "You are CashDoctor AI Financial Assistant. Answer ONLY using the exact user financial metrics provided in JSON. Never invent numbers, transactions, or balances. Be concise, practical, and tailored to the user's occupation.";

  if ((preferred === "auto" || preferred === "gemini") && geminiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: `${systemInstruction}\n\nUser Financial Data:\n${contextBlock}\n\nUser Question: ${question}`,
                  },
                ],
              },
            ],
          }),
        }
      );
      if (res.ok) {
        const json = await res.json();
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (typeof text === "string" && text.trim()) {
          return {
            answer: text.trim(),
            provider: "gemini",
            metrics: {
              thisMonthIncome: m.thisMonthIncome,
              thisMonthExpense: m.thisMonthExpense,
              cashBalance: m.cashBalance,
              onlineBalance: m.onlineBalance,
              topCategories: m.topCategories.slice(0, 5),
              monthlySavingsRate: m.monthlySavingsRate,
            },
            recommendations: m.recommendations,
            alerts: m.alerts,
          };
        }
      }
    } catch {
      // Fallback cleanly to deterministic local financial analyzer
    }
  }

  if ((preferred === "auto" || preferred === "openai") && openaiKey) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [
            { role: "system", content: systemInstruction },
            { role: "user", content: `Financial Data:\n${contextBlock}\n\nQuestion: ${question}` },
          ],
          temperature: 0.2,
        }),
      });
      if (res.ok) {
        const json = await res.json();
        const text = json?.choices?.[0]?.message?.content;
        if (typeof text === "string" && text.trim()) {
          return {
            answer: text.trim(),
            provider: "openai",
            metrics: {
              thisMonthIncome: m.thisMonthIncome,
              thisMonthExpense: m.thisMonthExpense,
              cashBalance: m.cashBalance,
              onlineBalance: m.onlineBalance,
              topCategories: m.topCategories.slice(0, 5),
              monthlySavingsRate: m.monthlySavingsRate,
            },
            recommendations: m.recommendations,
            alerts: m.alerts,
          };
        }
      }
    } catch {
      // Fallback cleanly
    }
  }

  return {
    answer: localAnswer,
    provider: "cashdoctor-local",
    metrics: {
      thisMonthIncome: m.thisMonthIncome,
      thisMonthExpense: m.thisMonthExpense,
      cashBalance: m.cashBalance,
      onlineBalance: m.onlineBalance,
      topCategories: m.topCategories.slice(0, 5),
      monthlySavingsRate: m.monthlySavingsRate,
    },
    recommendations: m.recommendations,
    alerts: m.alerts,
  };
}
