import { NextResponse } from "next/server";
import { createClient as createSupabaseServerClient } from "@/db/utils/supabase/server";
import { clearSession, resolveOrProvisionSupabaseUser } from "@/lib/auth";

export async function POST(request: Request) {
  let step = "supabase.getUser";
  const hasDatabaseUrl = Boolean((process.env.DATABASE_URL || "").trim());

  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user: supabaseUser },
      error,
    } = await supabase.auth.getUser();

    if (error || !supabaseUser) {
      console.warn("[CashDoctor SyncUser] Unauthorized session check:", {
        step,
        hasError: Boolean(error),
        errorCode: error?.code || null,
      });
      return NextResponse.json({ error: "No verified Supabase session found." }, { status: 401 });
    }

    if (!supabaseUser.email_confirmed_at && !supabaseUser.confirmed_at) {
      return NextResponse.json(
        { error: "Email address is not verified yet." },
        { status: 403 }
      );
    }

    step = "parseBody";
    let body: { name?: string; occupation?: string; currency?: string } = {};
    try {
      body = await request.json();
    } catch {
      // Optional body
    }

    step = "resolveOrProvisionSupabaseUser";
    const user = await resolveOrProvisionSupabaseUser(supabaseUser, {
      name: body.name,
      occupation: body.occupation,
      currency: body.currency,
    });

    if (!user) {
      console.warn("[CashDoctor SyncUser] Missing email on Supabase user:", {
        step,
        supabaseUserId: supabaseUser.id,
      });
      return NextResponse.json(
        { error: "Unable to provision CashDoctor account." },
        { status: 400 }
      );
    }

    // Clear any stale demo/legacy cookie so Supabase session owns this browser
    step = "clearSession";
    await clearSession();

    return NextResponse.json({ user });
  } catch (err) {
    const errObj = err as { code?: string; message?: string; name?: string; detail?: string };
    console.error("[CashDoctor SyncUser] Failed:", {
      step,
      hasDatabaseUrl,
      dbSsl: process.env.DATABASE_SSL || "unset",
      errorName: errObj?.name || "Error",
      errorCode: errObj?.code || null,
      errorMessage: errObj?.message || String(err),
    });

    const isReadOnlyFs = errObj?.code === "EROFS" || (errObj?.message || "").includes("EROFS");
    const clientMessage = isReadOnlyFs
      ? "Database connection is not configured (DATABASE_URL missing on server)."
      : "Failed to link user account.";

    return NextResponse.json({ error: clientMessage }, { status: 500 });
  }
}
