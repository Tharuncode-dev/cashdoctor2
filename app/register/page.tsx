"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Circle,
  GraduationCap,
  Home,
  Laptop,
  Lock,
  Mail,
  PiggyBank,
  RefreshCw,
  ShieldCheck,
  Store,
  User,
  Wallet,
} from "lucide-react";
import { createClient } from "@/db/utils/supabase/client";
import { getSupabaseEnv } from "@/db/utils/supabase/env";
import { CURRENCIES, OCCUPATION_CONFIGS } from "@/lib/occupations";
import { validateStrongPassword } from "@/lib/password";
import type { OccupationId } from "@/lib/types";

const OCC_ICONS: Record<OccupationId, React.ComponentType<{ className?: string }>> = {
  student: GraduationCap,
  kids: PiggyBank,
  salaried: Briefcase,
  business: Store,
  freelancer: Laptop,
  family: Home,
};

function formatSignUpError(message?: string, code?: string): string {
  const lower = (message || "").toLowerCase();
  const c = (code || "").toLowerCase();
  if (
    c === "user_already_exists" ||
    lower.includes("already registered") ||
    lower.includes("already exists")
  ) {
    return "An account with this email already exists. Please sign in instead.";
  }
  if (lower.includes("rate limit") || lower.includes("only request this after")) {
    return "Too many verification requests. Please wait a minute before trying again.";
  }
  return message || "Registration failed.";
}

function formatOtpError(message?: string, code?: string): string {
  const lower = (message || "").toLowerCase();
  const c = (code || "").toLowerCase();
  if (c === "otp_expired" || lower.includes("expired")) {
    return "Your 6-digit verification code has expired. Click 'Resend OTP' below to get a new code.";
  }
  if (lower.includes("invalid") || lower.includes("token")) {
    return "Invalid 6-digit verification code. Please double-check your email and try again.";
  }
  return message || "Invalid or expired verification code.";
}

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialOcc = (searchParams.get("occupation") as OccupationId) || "salaried";

  const [step, setStep] = useState<"register" | "otp">("register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [occupation, setOccupation] = useState<OccupationId>(
    OCCUPATION_CONFIGS[initialOcc] ? initialOcc : "salaried"
  );

  const [otpCode, setOtpCode] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [infoMessage, setInfoMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const syncInFlightRef = useRef<Promise<void> | null>(null);

  const pwCheck = validateStrongPassword(password);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  async function syncCashDoctorAccount(trimmedName: string) {
    if (syncInFlightRef.current) {
      return syncInFlightRef.current;
    }
    const run = (async () => {
      const syncRes = await fetch("/api/auth/sync-user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          occupation,
          currency,
        }),
      });
      const syncData = await syncRes.json();
      if (!syncRes.ok) {
        throw new Error(syncData.error || "Failed to initialize CashDoctor workspace.");
      }
    })();
    syncInFlightRef.current = run;
    try {
      await run;
    } finally {
      syncInFlightRef.current = null;
    }
  }

  // If user clicks confirmation link in another tab/browser while on OTP screen, auto-complete sign-in
  useEffect(() => {
    if (step !== "otp") return;
    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if ((event === "SIGNED_IN" || event === "USER_UPDATED") && session?.user) {
        void (async () => {
          try {
            await syncCashDoctorAccount(name.trim());
            router.push("/dashboard");
          } catch {
            // User can still sign in manually
          }
        })();
      }
    });
    return () => subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, name, occupation, currency, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInfoMessage("");

    const trimmedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (!trimmedName || !normalizedEmail) {
      setError("Full name and email address are required.");
      return;
    }

    if (!pwCheck.valid) {
      setError(
        "Password must be at least 8 characters and include uppercase, lowercase, a number, and a special character."
      );
      return;
    }

    setLoading(true);
    try {
      const envCfg = getSupabaseEnv();
      if (!envCfg.url || !envCfg.publishableKey) {
        setError(
          "Supabase configuration is missing (NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)."
        );
        return;
      }

      console.info("[CashDoctor Auth Diagnostic] signUp request:", {
        supabaseOrigin: envCfg.url,
        hadExtraPath: envCfg.hadExtraPath,
        strippedPath: envCfg.originalPath,
        invalidDomainTypo: envCfg.invalidDomainTypo,
        occupation,
      });

      const origin =
        (typeof window !== "undefined" ? window.location.origin : "") ||
        process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
        "";
      const emailRedirectTo = origin
        ? `${origin.replace(/\/$/, "")}/auth/callback?next=/dashboard`
        : undefined;

      const supabase = createClient();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          emailRedirectTo,
          data: {
            name: trimmedName,
            occupation,
            currency,
          },
        },
      });

      if (signUpError) {
        console.error("[CashDoctor Auth Diagnostic] signUp error:", {
          status: signUpError.status,
          code: signUpError.code,
          message: signUpError.message,
        });
        setError(formatSignUpError(signUpError.message, signUpError.code));
        return;
      }

      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setError("An account with this email already exists. Please sign in instead.");
        return;
      }

      // If Supabase returned an active session immediately (email confirm disabled), sync and proceed
      if (data.session) {
        await syncCashDoctorAccount(trimmedName);
        router.push("/dashboard");
        return;
      }

      setOtpCode("");
      setResendCooldown(30);
      setInfoMessage(
        `We sent a verification email to ${normalizedEmail}. Enter the 6-digit OTP code below (or click the confirmation link inside the email).`
      );
      setStep("otp");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error while creating account.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInfoMessage("");

    const normalizedEmail = email.trim().toLowerCase();
    const cleanOtp = otpCode.replace(/\D/g, "");
    if (cleanOtp.length !== 6) {
      setError("Please enter the 6-digit verification code sent to your email.");
      return;
    }

    setLoading(true);
    try {
      const envCfg = getSupabaseEnv();
      console.info("[CashDoctor Auth Diagnostic] verifyOtp request:", {
        supabaseOrigin: envCfg.url,
        type: "signup",
      });

      const supabase = createClient();
      const { data, error: verifyError } = await supabase.auth.verifyOtp({
        email: normalizedEmail,
        token: cleanOtp,
        type: "signup",
      });

      if (verifyError || !data.session) {
        console.error("[CashDoctor Auth Diagnostic] verifyOtp error:", {
          status: verifyError?.status,
          code: verifyError?.code,
          message: verifyError?.message,
        });
        setError(formatOtpError(verifyError?.message, verifyError?.code));
        return;
      }

      await syncCashDoctorAccount(name.trim());
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to verify OTP.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendOtp() {
    if (resendCooldown > 0 || loading) return;
    setError("");
    setInfoMessage("");
    setLoading(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const envCfg = getSupabaseEnv();
      console.info("[CashDoctor Auth Diagnostic] resend OTP request:", {
        supabaseOrigin: envCfg.url,
        type: "signup",
      });

      const origin =
        (typeof window !== "undefined" ? window.location.origin : "") ||
        process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
        "";
      const emailRedirectTo = origin
        ? `${origin.replace(/\/$/, "")}/auth/callback?next=/dashboard`
        : undefined;

      const supabase = createClient();
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: normalizedEmail,
        options: emailRedirectTo ? { emailRedirectTo } : undefined,
      });

      if (resendError) {
        console.error("[CashDoctor Auth Diagnostic] resend OTP error:", {
          status: resendError.status,
          code: resendError.code,
          message: resendError.message,
        });
        setError(formatSignUpError(resendError.message, resendError.code));
        return;
      }

      setResendCooldown(30);
      setInfoMessage(`A fresh 6-digit verification code has been sent to ${normalizedEmail}.`);
    } catch {
      setError("Network error while resending OTP.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        <div className="text-center">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <Wallet className="h-5 w-5" />
            </div>
            <span className="text-xl font-bold text-slate-900">CashDoctor</span>
          </Link>
          <h1 className="mt-4 text-3xl font-bold text-slate-900">
            {step === "register"
              ? "Create your personalized financial workspace"
              : "Verify your email address"}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Already registered?{" "}
            <Link href="/login" className="font-semibold text-blue-600 hover:text-blue-700">
              Sign in here
            </Link>
          </p>
        </div>

        {step === "register" ? (
          <form
            onSubmit={handleSubmit}
            className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-8"
          >
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {error}
              </div>
            )}

            {/* Step 1: Occupation Selection */}
            <div>
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    1. Choose Your Occupation / User Category
                  </h2>
                  <p className="text-xs text-slate-500">
                    CashDoctor tailors your dashboard, categories, wallets, and smart planners to
                    match.
                  </p>
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {(Object.keys(OCCUPATION_CONFIGS) as OccupationId[]).map((occ) => {
                  const cfg = OCCUPATION_CONFIGS[occ];
                  const Icon = OCC_ICONS[occ];
                  const selected = occupation === occ;
                  return (
                    <button
                      key={occ}
                      type="button"
                      onClick={() => setOccupation(occ)}
                      className={`relative flex flex-col items-start rounded-xl border p-4 text-left transition-all ${
                        selected
                          ? "border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/20"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      {selected && (
                        <CheckCircle2 className="absolute right-3 top-3 h-4 w-4 text-blue-600" />
                      )}
                      <div
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-white"
                        style={{ backgroundColor: cfg.accentColor }}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="mt-3 text-sm font-bold text-slate-900">{cfg.label}</span>
                      <span className="mt-1 text-xs text-slate-500 leading-snug">{cfg.tagline}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Account Details */}
            <div className="border-t border-slate-100 pt-6">
              <h2 className="text-base font-bold text-slate-900">2. Account & Currency Details</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Full Name</label>
                  <div className="relative mt-1.5">
                    <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Aarav Sharma"
                      className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">Email Address</label>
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
                  <label className="block text-sm font-medium text-slate-700">
                    Password (min 8 chars)
                  </label>
                  <div className="relative mt-1.5">
                    <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create a strong password"
                      className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                    {[
                      [pwCheck.minLength, "8+ characters"],
                      [pwCheck.hasUpper, "Uppercase letter"],
                      [pwCheck.hasLower, "Lowercase letter"],
                      [pwCheck.hasNumber, "At least one number"],
                      [pwCheck.hasSpecial, "Special character"],
                    ].map(([ok, label]) => (
                      <div
                        key={String(label)}
                        className={`flex items-center gap-1.5 ${
                          ok ? "text-emerald-600 font-medium" : "text-slate-500"
                        }`}
                      >
                        {ok ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <Circle className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span>{label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Default Currency
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    {Object.entries(CURRENCIES).map(([code, c]) => (
                      <option key={code} value={code}>
                        {c.symbol} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="flex flex-col-reverse items-center justify-between gap-4 border-t border-slate-100 pt-6 sm:flex-row">
              <p className="text-xs text-slate-500">
                We&apos;ll send a 6-digit verification code to confirm your email. You can switch
                occupation anytime in Settings.
              </p>
              <button
                type="submit"
                disabled={loading || !pwCheck.valid}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors disabled:opacity-60 sm:w-auto"
              >
                {loading
                  ? "Sending verification code..."
                  : `Create ${OCCUPATION_CONFIGS[occupation].shortLabel} Account`}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </form>
        ) : (
          <form
            onSubmit={handleVerifyOtp}
            className="mx-auto mt-8 max-w-lg rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Enter 6-Digit Email OTP</h2>
                <p className="text-xs text-slate-500">
                  Sent to <span className="font-semibold text-slate-700">{email.trim().toLowerCase()}</span>
                </p>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {error}
              </div>
            )}
            {infoMessage && (
              <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
                {infoMessage}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Verification Code
              </label>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                autoFocus
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                className="mt-2 w-full rounded-xl border border-slate-300 bg-white py-3.5 px-4 text-center font-mono text-2xl font-bold tracking-[0.5em] text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <p className="mt-2 text-xs text-slate-500">
                Enter the 6-digit code from your inbox (also check your spam folder).
              </p>
            </div>

            <button
              type="submit"
              disabled={loading || otpCode.length !== 6}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors disabled:opacity-60"
            >
              {loading ? "Verifying & Setting Up Workspace..." : "Verify & Open Dashboard"}
              <ArrowRight className="h-4 w-4" />
            </button>

            <div className="flex items-center justify-between border-t border-slate-100 pt-4 text-xs">
              <button
                type="button"
                onClick={() => {
                  setStep("register");
                  setError("");
                  setInfoMessage("");
                }}
                className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to details
              </button>

              <button
                type="button"
                disabled={resendCooldown > 0 || loading}
                onClick={() => void handleResendOtp()}
                className="inline-flex items-center gap-1.5 font-semibold text-blue-600 hover:text-blue-700 disabled:text-slate-400"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend OTP"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <RegisterForm />
    </Suspense>
  );
}
