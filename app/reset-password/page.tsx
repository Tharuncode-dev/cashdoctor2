"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  Lock,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { createClient } from "@/db/utils/supabase/client";
import { validateStrongPassword } from "@/lib/password";

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlError = searchParams.get("error");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [sessionReady, setSessionReady] = useState<boolean | null>(null);
  const [error, setError] = useState(urlError || "");
  const [loading, setLoading] = useState(false);

  const pwCheck = validateStrongPassword(newPassword);
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    async function checkRecoverySession() {
      try {
        // Handle implicit hash fallback if Supabase redirects directly with #access_token
        if (typeof window !== "undefined" && window.location.hash.includes("access_token")) {
          const hashParams = new URLSearchParams(window.location.hash.slice(1));
          const accessToken = hashParams.get("access_token");
          const refreshToken = hashParams.get("refresh_token");
          if (accessToken && refreshToken) {
            await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });
          }
        }

        // Handle direct ?code=... if redirected straight to /reset-password
        const code = searchParams.get("code");
        if (code) {
          const { error: exchErr } = await supabase.auth.exchangeCodeForSession(code);
          if (exchErr && active) {
            setError(exchErr.message || "Reset link is invalid or expired.");
            setSessionReady(false);
            return;
          }
        }

        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!active) return;
        if (session) {
          setSessionReady(true);
        } else {
          setSessionReady(false);
          if (!urlError) {
            setError(
              "Your password-reset link is invalid or has expired. Please request a new reset email."
            );
          }
        }
      } catch {
        if (active) {
          setSessionReady(false);
          setError("Unable to verify reset session. Please request a new reset link.");
        }
      }
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY" || (event === "SIGNED_IN" && session)) {
        setSessionReady(true);
        setError("");
      }
    });

    void checkRecoverySession();

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [searchParams, urlError]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!pwCheck.valid) {
      setError(
        "Password must be at least 8 characters and include uppercase, lowercase, a number, and a special character."
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match. Please re-enter both fields.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateError) {
        setError(updateError.message || "Failed to update password. Please try again.");
        return;
      }

      // End recovery session so user signs in cleanly on the login page
      await supabase.auth.signOut();
      router.replace("/login?reset=success");
    } catch {
      setError("Network error while updating your password. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-12">
      <div className="mx-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white">
            <Wallet className="h-4 w-4" />
          </div>
          <div>
            <span className="text-lg font-bold text-slate-900">Set New Password</span>
            <p className="text-xs text-slate-500">CashDoctor Account Recovery</p>
          </div>
        </div>

        {error && (
          <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {sessionReady === null && (
          <div className="mt-6 py-6 text-center text-sm text-slate-500">
            Verifying your password-reset link...
          </div>
        )}

        {sessionReady === false && (
          <div className="mt-6 space-y-4">
            <Link
              href="/forgot-password"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
            >
              Request New Reset Link
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}

        {sessionReady === true && (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
              Reset link verified. Choose a strong new password below.
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                New Password (min 8 chars)
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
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
                Confirm New Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
              {confirmPassword.length > 0 && (
                <p
                  className={`mt-1.5 text-xs ${
                    passwordsMatch ? "text-emerald-600 font-medium" : "text-rose-600"
                  }`}
                >
                  {passwordsMatch ? "Passwords match" : "Passwords do not match"}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading || !pwCheck.valid || !passwordsMatch}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors disabled:opacity-60"
            >
              {loading ? "Updating password..." : "Update Password"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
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

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <ResetPasswordForm />
    </Suspense>
  );
}
