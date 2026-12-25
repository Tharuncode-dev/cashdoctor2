"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Mail, RefreshCw, Wallet } from "lucide-react";
import { createClient } from "@/db/utils/supabase/client";

function formatResetError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("rate limit") || lower.includes("only request this after")) {
    return "Too many reset requests. Please wait a minute before requesting another email.";
  }
  if (lower.includes("redirect")) {
    return "Reset redirect URL is not allowed in Supabase Auth settings. Add this site's /auth/callback URL to Supabase Redirect URLs.";
  }
  if (lower.includes("invalid email")) {
    return "Please enter a valid email address.";
  }
  return message || "Unable to send password-reset email. Please try again.";
}

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<"request" | "sent">("request");
  const [email, setEmail] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  async function sendResetEmail() {
    setError("");
    setMessage("");

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(normalizedEmail)) {
      setError("Please enter a valid registered email address.");
      return;
    }

    if (
      !process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    ) {
      setError(
        "Supabase configuration is missing (NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)."
      );
      return;
    }

    setLoading(true);
    try {
      const origin =
        (typeof window !== "undefined" ? window.location.origin : "") ||
        process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
        "";
      if (!origin) {
        setError("Unable to determine site URL for password reset.");
        return;
      }
      const redirectTo = `${origin.replace(/\/$/, "")}/auth/callback?next=/reset-password`;

      const supabase = createClient();
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo,
      });

      if (resetError) {
        setError(formatResetError(resetError.message));
        return;
      }

      setCooldown(30);
      setMessage(
        `If an account exists for ${normalizedEmail}, a password-reset link has been sent. Open the link in your email to set a new password.`
      );
      setStep("sent");
    } catch {
      setError("Network error while contacting authentication service. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleRequest(e: React.FormEvent) {
    e.preventDefault();
    await sendResetEmail();
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-12">
      <div className="mx-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white">
            <Wallet className="h-4 w-4" />
          </div>
          <div>
            <span className="text-lg font-bold text-slate-900">CashDoctor Password Reset</span>
            <p className="text-xs text-slate-500">Recover access to your account</p>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {step === "request" ? (
          <form onSubmit={handleRequest} className="mt-6 space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              Enter your registered email address and we&apos;ll send you a secure password-reset
              link.
            </p>
            <div>
              <label className="block text-sm font-medium text-slate-700">Registered Email</label>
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
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors disabled:opacity-60"
            >
              {loading ? "Sending reset link..." : "Send Reset Link"}
            </button>
          </form>
        ) : (
          <div className="mt-6 space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <div>
                  <p className="font-semibold">Check your email inbox</p>
                  <p className="mt-1 text-xs leading-relaxed text-emerald-800">{message}</p>
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-500">
              Didn&apos;t see it? Check your spam/promotions folder or request another email below.
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setStep("request");
                  setError("");
                  setMessage("");
                }}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                Use a different email
              </button>

              <button
                type="button"
                disabled={cooldown > 0 || loading}
                onClick={() => void sendResetEmail()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-blue-600 hover:bg-slate-50 disabled:text-slate-400"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend Reset Link"}
              </button>
            </div>
          </div>
        )}

        <div className="mt-6 border-t border-slate-100 pt-4">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
