"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, CheckCircle2, Lock, Mail, Sparkles, Wallet } from "lucide-react";
import { createClient } from "@/db/utils/supabase/client";
import { OCCUPATION_CONFIGS } from "@/lib/occupations";
import type { OccupationId } from "@/lib/types";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const resetSuccess = searchParams.get("reset") === "success";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState<OccupationId | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const normalizedEmail = email.trim().toLowerCase();

    try {
      // 1. Try Supabase Auth sign-in first (supports Supabase signups & Supabase password resets)
      if (
        process.env.NEXT_PUBLIC_SUPABASE_URL &&
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
      ) {
        const supabase = createClient();
        const { data: supaData, error: supaErr } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });

        if (!supaErr && supaData.session) {
          const syncRes = await fetch("/api/auth/sync-user", { method: "POST" });
          if (!syncRes.ok) {
            const syncErr = await syncRes.json().catch(() => ({}));
            setError(syncErr.error || "Unable to load your CashDoctor profile.");
            return;
          }
          router.push("/dashboard");
          return;
        }

        if (supaErr && supaErr.message.toLowerCase().includes("email not confirmed")) {
          setError("Please verify your email address using the 6-digit OTP before signing in.");
          return;
        }
      }

      // 2. Fallback to existing custom password login for legacy non-Supabase accounts
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: normalizedEmail, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid email or password.");
        return;
      }
      router.push("/dashboard");
    } catch {
      setError("Network error while signing in.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDemo(occ: OccupationId) {
    setDemoLoading(occ);
    setError("");
    try {
      const res = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ occupation: occ }),
      });
      if (res.ok) {
        router.push("/dashboard");
      } else {
        setError("Could not launch demo workspace.");
      }
    } finally {
      setDemoLoading(null);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <Link href="/" className="inline-flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <Wallet className="h-5 w-5" />
          </div>
          <span className="text-xl font-bold text-slate-900">CashDoctor</span>
        </Link>
        <h1 className="mt-5 text-2xl font-bold text-slate-900">Sign in to your ledger</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Or{" "}
          <Link href="/register" className="font-semibold text-blue-600 hover:text-blue-700">
            create a new occupation-tailored account
          </Link>
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-lg space-y-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          {resetSuccess && !error && (
            <div className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              Your password has been reset successfully. Please sign in with your new password.
            </div>
          )}

          {error && (
            <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-slate-700">Email address</label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-sm font-medium text-slate-700">Password</label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors disabled:opacity-60"
            >
              {loading ? "Signing in..." : "Sign In"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>

        {/* Instant Demo Mode Launcher */}
        <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-6">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Sparkles className="h-4 w-4 text-blue-600" />
            Explore Sample Demo Workspaces
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Demo accounts use isolated sample data clearly marked as Demo Mode so you can preview
            every occupation dashboard immediately.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {(Object.keys(OCCUPATION_CONFIGS) as OccupationId[]).map((occ) => (
              <button
                key={occ}
                type="button"
                onClick={() => handleDemo(occ)}
                disabled={demoLoading !== null}
                className="rounded-xl border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:border-blue-500 hover:bg-blue-50 transition-colors disabled:opacity-60"
              >
                {demoLoading === occ ? "Opening..." : `${OCCUPATION_CONFIGS[occ].shortLabel} Demo`}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <LoginForm />
    </Suspense>
  );
}
