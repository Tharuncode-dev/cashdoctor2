import { NextResponse } from "next/server";
import { createClient as createSupabaseServerClient } from "@/db/utils/supabase/server";
import { clearSession, resolveOrProvisionSupabaseUser } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user: supabaseUser },
      error,
    } = await supabase.auth.getUser();

    if (error || !supabaseUser) {
      return NextResponse.json({ error: "No verified Supabase session found." }, { status: 401 });
    }

    if (!supabaseUser.email_confirmed_at && !supabaseUser.confirmed_at) {
      return NextResponse.json(
        { error: "Email address is not verified yet." },
        { status: 403 }
      );
    }

    let body: { name?: string; occupation?: string; currency?: string } = {};
    try {
      body = await request.json();
    } catch {
      // Optional body
    }

    const user = await resolveOrProvisionSupabaseUser(supabaseUser, {
      name: body.name,
      occupation: body.occupation,
      currency: body.currency,
    });

    if (!user) {
      return NextResponse.json(
        { error: "Unable to provision CashDoctor account." },
        { status: 400 }
      );
    }

    // Clear any stale demo/legacy cookie so Supabase session owns this browser
    await clearSession();

    return NextResponse.json({ user });
  } catch (err) {
    console.error("Sync user error:", err);
    return NextResponse.json({ error: "Failed to link user account." }, { status: 500 });
  }
}
