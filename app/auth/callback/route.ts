import { type EmailOtpType } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/db/utils/supabase/server";
import { clearSession, resolveOrProvisionSupabaseUser } from "@/lib/auth";

function sanitizeNextPath(raw: string | null, fallback: string): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return fallback;
  }
  return raw;
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const isRecovery = type === "recovery" || searchParams.get("next") === "/reset-password";
  const defaultNext = isRecovery ? "/reset-password" : "/dashboard";
  const nextPath = sanitizeNextPath(searchParams.get("next"), defaultNext);
  const authError = searchParams.get("error_description") || searchParams.get("error");

  if (authError) {
    const fallbackRoute = isRecovery ? "/reset-password" : "/login";
    const target = new URL(fallbackRoute, origin);
    target.searchParams.set("error", authError);
    return NextResponse.redirect(target);
  }

  const supabase = await createClient();

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      if (!isRecovery) {
        await resolveOrProvisionSupabaseUser(data.user);
        await clearSession();
      }
      return NextResponse.redirect(new URL(nextPath, origin));
    }

    // Handle cross-browser PKCE case where user registered on desktop and clicked link on phone
    const errMsg = error?.message || "";
    if (!isRecovery && errMsg.toLowerCase().includes("code verifier")) {
      const loginUrl = new URL("/login", origin);
      loginUrl.searchParams.set("verified", "check");
      return NextResponse.redirect(loginUrl);
    }

    const fallbackRoute = isRecovery ? "/reset-password" : "/login";
    const target = new URL(fallbackRoute, origin);
    target.searchParams.set("error", errMsg || "Verification link is invalid or expired.");
    return NextResponse.redirect(target);
  }

  if (tokenHash && type) {
    const { data, error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    if (!error && data.user) {
      if (!isRecovery) {
        await resolveOrProvisionSupabaseUser(data.user);
        await clearSession();
      }
      return NextResponse.redirect(new URL(nextPath, origin));
    }

    const fallbackRoute = isRecovery ? "/reset-password" : "/login";
    const target = new URL(fallbackRoute, origin);
    target.searchParams.set(
      "error",
      error?.message || "Verification link is invalid or has expired."
    );
    return NextResponse.redirect(target);
  }

  const fallbackRoute = isRecovery ? "/reset-password" : "/login";
  const target = new URL(fallbackRoute, origin);
  target.searchParams.set("error", "Invalid or incomplete verification link. Please try again.");
  return NextResponse.redirect(target);
}
