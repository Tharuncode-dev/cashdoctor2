"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Bot, Lightbulb, Send, Sparkles } from "lucide-react";
import type { AssistantInsightResponse } from "@/lib/ai-assistant";
import { formatCurrency } from "@/lib/occupations";
import type { BootstrapPayload } from "@/lib/types";

interface AssistantViewProps {
  data: BootstrapPayload;
  aiConfigured: boolean;
}

const PRESET_QUESTIONS = [
  "Where am I spending the most?",
  "How much did I spend this month?",
  "How can I save more money?",
  "What are my unnecessary expenses?",
  "Can I afford to buy a laptop?",
  "How much should I save every month?",
];

export default function AssistantView({ data, aiConfigured }: AssistantViewProps) {
  const currency = data.profile.currency || "INR";
  const fmt = (v: number) => formatCurrency(v, currency);

  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<
    Array<{ role: "user" | "assistant"; text: string; provider?: string }>
  >([]);
  const [summary, setSummary] = useState<AssistantInsightResponse | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/assistant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: "Give me my monthly financial summary." }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((out: AssistantInsightResponse | null) => {
        if (!active || !out) return;
        setSummary(out);
        setMessages([{ role: "assistant", text: out.answer, provider: out.provider }]);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function askAssistant(qText: string, silentUserMsg = false) {
    const trimmed = qText.trim();
    if (!trimmed) return;
    if (!silentUserMsg) {
      setMessages((prev) => [...prev, { role: "user", text: trimmed }]);
    }
    setLoading(true);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed }),
      });
      if (res.ok) {
        const out = (await res.json()) as AssistantInsightResponse;
        setSummary(out);
        setMessages((prev) => [
          ...prev,
          { role: "assistant", text: out.answer, provider: out.provider },
        ]);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {/* Chat Interface */}
      <div className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                CashDoctor AI Money Assistant
              </h2>
              <p className="text-xs text-slate-500">
                Answers strictly grounded in your real transactions, wallets & budgets
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 text-[11px] font-semibold text-blue-700">
            <Sparkles className="h-3 w-3" />
            {aiConfigured ? "LLM + Grounded Data" : "Grounded Local Analyzer"}
          </span>
        </div>

        {/* Preset Question Chips */}
        <div className="flex flex-wrap gap-2 border-b border-slate-100 bg-slate-50/70 px-6 py-3 dark:border-slate-800 dark:bg-slate-800/40">
          {PRESET_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={loading}
              onClick={() => askAssistant(q)}
              className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-500 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Message History */}
        <div className="flex-1 space-y-4 overflow-y-auto p-6" style={{ maxHeight: "460px" }}>
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] whitespace-pre-line rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  m.role === "user"
                    ? "bg-blue-600 text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                }`}
              >
                {m.text}
                {m.provider && (
                  <p className="mt-2 text-[10px] uppercase tracking-wider opacity-60">
                    Source: {m.provider}
                  </p>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="text-xs font-medium text-slate-400">
              Analyzing your financial ledger...
            </div>
          )}
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!question.trim()) return;
            const q = question;
            setQuestion("");
            askAssistant(q);
          }}
          className="flex items-center gap-2 border-t border-slate-100 p-4 dark:border-slate-800"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask e.g. 'Can I afford a 35,000 phone?' or 'Where did I spend most?'"
            className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            Ask
          </button>
        </form>
      </div>

      {/* Right Insights Column */}
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Live Financial Snapshot
          </h3>
          {summary ? (
            <div className="mt-3 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">This Month Income</span>
                <strong className="text-emerald-600">{fmt(summary.metrics.thisMonthIncome)}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">This Month Spend</span>
                <strong className="text-rose-600">{fmt(summary.metrics.thisMonthExpense)}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Cash Balance</span>
                <strong>{fmt(summary.metrics.cashBalance)}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Online Balance</span>
                <strong>{fmt(summary.metrics.onlineBalance)}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Savings Rate</span>
                <strong className="text-blue-600">{summary.metrics.monthlySavingsRate}%</strong>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-xs text-slate-400">Loading metrics...</p>
          )}
        </div>

        {/* Alerts */}
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 dark:border-amber-900/50 dark:bg-amber-950/20">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-900 dark:text-amber-300">
            <AlertCircle className="h-4 w-4" />
            Unusual Spending & Budget Alerts
          </div>
          <ul className="mt-3 space-y-2 text-xs text-amber-900/90 dark:text-amber-200">
            {summary && summary.alerts.length > 0 ? (
              summary.alerts.map((a, i) => <li key={i}>• {a}</li>)
            ) : (
              <li>• No unusual spending spikes or budget overruns detected.</li>
            )}
          </ul>
        </div>

        {/* Recommendations */}
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 dark:border-emerald-900/50 dark:bg-emerald-950/20">
          <div className="flex items-center gap-2 text-sm font-bold text-emerald-900 dark:text-emerald-300">
            <Lightbulb className="h-4 w-4" />
            Saving Recommendations
          </div>
          <ul className="mt-3 space-y-2 text-xs text-emerald-900/90 dark:text-emerald-200">
            {summary && summary.recommendations.length > 0 ? (
              summary.recommendations.map((r, i) => <li key={i}>• {r}</li>)
            ) : (
              <li>• Log income and expenses to unlock personalized savings suggestions.</li>
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}
