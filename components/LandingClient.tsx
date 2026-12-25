"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  Bot,
  Briefcase,
  CheckCircle2,
  CreditCard,
  GraduationCap,
  Home,
  Laptop,
  PiggyBank,
  ShieldCheck,
  Sparkles,
  Store,
  TrendingUp,
  Wallet,
  WifiOff,
} from "lucide-react";
import { OCCUPATION_CONFIGS } from "@/lib/occupations";
import { createClient } from "@/db/utils/supabase/client";
import type { OccupationId } from "@/lib/types";

const OCC_ICONS: Record<OccupationId, React.ComponentType<{ className?: string }>> = {
  student: GraduationCap,
  kids: PiggyBank,
  salaried: Briefcase,
  business: Store,
  freelancer: Laptop,
  family: Home,
};

const OCC_HIGHLIGHTS: Record<OccupationId, string[]> = {
  student: [
    "Money Survival Mode: days remaining & safe daily allowance",
    "College fees, hostel canteen & group expense splitting",
    "Weekly pocket money reports & laptop savings goals",
  ],
  kids: [
    "Colourful Digital Piggy Bank with large friendly buttons",
    "Chore rewards, star badges & interactive money quiz",
    "Parent PIN approval for purchases above threshold",
  ],
  salaried: [
    "Automatic Salary Planner: income, bills, EMIs & savings %",
    "Rent, electricity, water & recurring subscription alerts",
    "6-month Emergency Fund planner & budget guardrails",
  ],
  business: [
    "Strict separation of Personal vs Business financial records",
    "Daily Cash Closing register & Cash vs UPI split",
    "Customer credit tracking, supplier payables & P&L overview",
  ],
  freelancer: [
    "Project-wise client income & pending invoice tracker",
    "Automatic Tax Reserve planner for irregular income",
    "Software subscriptions & coworking expense analytics",
  ],
  family: [
    "Shared family household budget & combined wallet pool",
    "Individual member allowances & spending breakdown",
    "Groceries, school fees, utilities & joint savings goals",
  ],
};

export default function LandingClient() {
  const router = useRouter();
  const [selectedOcc, setSelectedOcc] = useState<OccupationId>("salaried");
  const [demoLoading, setDemoLoading] = useState<OccupationId | null>(null);
  const [loggedInName, setLoggedInName] = useState<string | null>(null);

  useEffect(() => {
    // Handle Supabase confirmation / recovery redirects if Site URL (/) was used as fallback
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const code = sp.get("code");
      const tokenHash = sp.get("token_hash");
      const type = sp.get("type");
      if (code || (tokenHash && type)) {
        const nextDest = type === "recovery" ? "/reset-password" : "/dashboard";
        if (!sp.get("next")) sp.set("next", nextDest);
        window.location.replace(`/auth/callback?${sp.toString()}`);
        return;
      }

      if (window.location.hash.includes("access_token=")) {
        const hp = new URLSearchParams(window.location.hash.slice(1));
        if (hp.get("type") === "recovery") {
          window.location.replace(`/reset-password${window.location.hash}`);
          return;
        }
        const accessToken = hp.get("access_token");
        const refreshToken = hp.get("refresh_token");
        if (accessToken && refreshToken) {
          void (async () => {
            try {
              const supabase = createClient();
              await supabase.auth.setSession({
                access_token: accessToken,
                refresh_token: refreshToken,
              });
              const res = await fetch("/api/auth/sync-user", { method: "POST" });
              if (res.ok) {
                router.push("/dashboard");
              }
            } catch {
              // Ignore and allow normal landing page
            }
          })();
          return;
        }
      }
    }

    fetch("/api/bootstrap")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.user?.name) setLoggedInName(data.user.name);
      })
      .catch(() => {});
  }, [router]);

  async function launchDemo(occ: OccupationId) {
    setDemoLoading(occ);
    try {
      const res = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ occupation: occ }),
      });
      if (res.ok) {
        router.push("/dashboard");
      }
    } finally {
      setDemoLoading(null);
    }
  }

  const activeCfg = OCCUPATION_CONFIGS[selectedOcc];
  const ActiveIcon = OCC_ICONS[selectedOcc];

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-slate-900">CashDoctor</span>
              <span className="ml-2 hidden rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 sm:inline-block">
                Smart Expense Tracker
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-8 text-sm font-medium text-slate-600 md:flex">
            <a href="#occupations" className="hover:text-blue-600 transition-colors">
              Occupation Dashboards
            </a>
            <a href="#features" className="hover:text-blue-600 transition-colors">
              Core Features
            </a>
            <a href="#analytics" className="hover:text-blue-600 transition-colors">
              AI & Reports
            </a>
          </nav>

          <div className="flex items-center gap-3">
            {loggedInName ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors"
              >
                Open Dashboard ({loggedInName})
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  Log in
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="border-b border-slate-100 bg-slate-50/70">
        <div className="mx-auto grid max-w-7xl gap-12 px-6 py-16 lg:grid-cols-12 lg:items-center lg:py-20">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1.5 text-xs font-semibold text-blue-700">
              <Sparkles className="h-3.5 w-3.5" />
              Adaptive Personal Finance for Every Life Stage
            </div>
            <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl leading-[1.12]">
              Master Your Daily{" "}
              <span className="text-blue-600">Cash & Online</span> Money Flow.
            </h1>
            <p className="max-w-xl text-lg leading-relaxed text-slate-600">
              One intelligent personal finance platform that adapts to who you are — from a
              student managing pocket money or a child&apos;s piggy bank, to salaried budgets,
              freelancer taxes, family households, and business daily cash closings.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link
                href="/register"
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors"
              >
                Create Free Account
                <ArrowRight className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => launchDemo(selectedOcc)}
                disabled={demoLoading !== null}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-slate-800 shadow-xs hover:bg-slate-50 transition-colors disabled:opacity-60"
              >
                {demoLoading === selectedOcc
                  ? "Launching Demo..."
                  : `Try ${activeCfg.shortLabel} Live Demo`}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-4 border-t border-slate-200 pt-6 text-sm">
              <div>
                <p className="text-xl font-bold text-slate-900">6 Modes</p>
                <p className="text-slate-500">Occupation Dashboards</p>
              </div>
              <div>
                <p className="text-xl font-bold text-slate-900">Cash + UPI</p>
                <p className="text-slate-500">Separated Wallets</p>
              </div>
              <div>
                <p className="text-xl font-bold text-slate-900">PDF / XLSX</p>
                <p className="text-slate-500">Instant Exports & AI</p>
              </div>
            </div>
          </div>

          {/* Interactive Occupation Dashboard Preview Card */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-lg shadow-slate-200/50">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Interactive Mode Preview
                  </p>
                  <h2 className="text-lg font-bold text-slate-900">
                    Select Your Occupation Experience
                  </h2>
                </div>
                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                  {activeCfg.badgeText}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
                {(Object.keys(OCCUPATION_CONFIGS) as OccupationId[]).map((occ) => {
                  const Icon = OCC_ICONS[occ];
                  const active = selectedOcc === occ;
                  return (
                    <button
                      key={occ}
                      type="button"
                      onClick={() => setSelectedOcc(occ)}
                      className={`flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-xs font-semibold transition-all ${
                        active
                          ? "border-blue-600 bg-blue-50 text-blue-700 shadow-xs"
                          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{OCCUPATION_CONFIGS[occ].shortLabel}</span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-white"
                      style={{ backgroundColor: activeCfg.accentColor }}
                    >
                      <ActiveIcon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900">{activeCfg.label} Dashboard</h3>
                      <p className="text-xs text-slate-500">{activeCfg.tagline}</p>
                    </div>
                  </div>
                </div>

                <ul className="mt-4 space-y-2.5">
                  {OCC_HIGHLIGHTS[selectedOcc].map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-sm text-slate-700">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-5 flex items-center justify-between border-t border-slate-200 pt-4">
                  <span className="text-xs text-slate-500">
                    Includes Cash/Online ledger, Budgets, Goals & AI Assistant
                  </span>
                  <button
                    type="button"
                    onClick={() => launchDemo(selectedOcc)}
                    disabled={demoLoading !== null}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
                  >
                    {demoLoading === selectedOcc ? "Opening..." : "Launch Demo"}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6 Occupation Cards */}
      <section id="occupations" className="mx-auto max-w-7xl px-6 py-16">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
            Tailored Experiences
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            Six Specialized Financial Workspaces
          </h2>
          <p className="mt-2 text-slate-600">
            No cluttered generic screens. During registration you choose your profile, and
            CashDoctor configures your wallets, categories, budgets, and special tools.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {(Object.keys(OCCUPATION_CONFIGS) as OccupationId[]).map((occ) => {
            const cfg = OCCUPATION_CONFIGS[occ];
            const Icon = OCC_ICONS[occ];
            return (
              <div
                key={occ}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs hover:shadow-md transition-shadow"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-white"
                      style={{ backgroundColor: cfg.accentColor }}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                      {cfg.badgeText}
                    </span>
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-slate-900">{cfg.label}</h3>
                  <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{cfg.description}</p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                  <Link
                    href={`/register?occupation=${occ}`}
                    className="text-sm font-semibold text-blue-600 hover:text-blue-700"
                  >
                    Start as {cfg.shortLabel}
                  </Link>
                  <button
                    type="button"
                    onClick={() => launchDemo(occ)}
                    disabled={demoLoading !== null}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {demoLoading === occ ? "Loading..." : "Live Demo"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Core Capabilities */}
      <section id="features" className="border-y border-slate-200 bg-slate-50/70">
        <div className="mx-auto max-w-7xl px-6 py-16">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
              Complete Fintech Suite
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              Built for Accuracy, Speed, and Real-World Habits
            </h2>
          </div>

          <div id="analytics" className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: CreditCard,
                title: "Strict Cash & Online Separation",
                desc: "Track Cash, UPI, Debit Card, Credit Card, and Bank Transfers separately with live wallet balances and instant transfers.",
              },
              {
                icon: TrendingUp,
                title: "Weekly, Monthly & Category Budgets",
                desc: "Set spending limits with visual warning bars at 80% and automatic overspending notifications.",
              },
              {
                icon: Bot,
                title: "AI Money Assistant",
                desc: "Ask real questions about your spending, affordability, and savings capacity grounded in your live database records.",
              },
              {
                icon: BarChart3,
                title: "Interactive Analytics & Exports",
                desc: "Explore income vs expenses, category breakdowns, cash vs online trends, and export reports to PDF, Excel, or CSV.",
              },
              {
                icon: WifiOff,
                title: "Offline Cash Entry & CSV Import",
                desc: "Record cash transactions offline and auto-sync when internet returns, plus import bank statements with duplicate detection.",
              },
              {
                icon: ShieldCheck,
                title: "Private Multi-User Isolation",
                desc: "Secure hashed passwords, HTTP-only session cookies, receipt attachments, voice entry, and parent PIN controls for Kids Mode.",
              },
            ].map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="rounded-2xl border border-slate-200 bg-white p-6">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 font-bold text-slate-900">{f.title}</h3>
                  <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-6 py-8 sm:flex-row">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Wallet className="h-4 w-4 text-blue-600" />
            <span>CashDoctor</span>
            <span className="text-slate-400 font-normal">· Smart Personal Expense Tracker</span>
          </div>
          <div className="flex items-center gap-6 text-sm text-slate-500">
            <Link href="/login" className="hover:text-slate-900">
              Sign In
            </Link>
            <Link href="/register" className="hover:text-slate-900">
              Create Account
            </Link>
            <Link href="/forgot-password" className="hover:text-slate-900">
              Reset Password
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
