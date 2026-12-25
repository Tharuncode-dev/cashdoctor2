import { type EmailOtpType } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/db/utils/supabase/server";

function sanitizeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/reset-password";
  }
  return raw;
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const nextPath = sanitizeNextPath(searchParams.get("next"));
  const authError = searchParams.get("error_description") || searchParams.get("error");

  if (authError) {
    const target = new URL(nextPath, origin);
    target.searchParams.set("error", authError);
    return NextResponse.redirect(target);
  }

  const supabase = await createClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL(nextPath, origin));
    }
    const target = new URL(nextPath, origin);
    target.searchParams.set("error", error.message);
    return NextResponse.redirect(target);
  }

  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    if (!error) {
      return NextResponse.redirect(new URL(nextPath, origin));
    }
    const target = new URL(nextPath, origin);
    target.searchParams.set("error", error.message);
    return NextResponse.redirect(target);
  }

  const target = new URL(nextPath, origin);
  target.searchParams.set("error", "Invalid or incomplete reset link. Please request a new one.");
  return NextResponse.redirect(target);
}
