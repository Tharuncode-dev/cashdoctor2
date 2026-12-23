import { NextResponse } from "next/server";
import { createClient as createSupabaseServerClient } from "@/db/utils/supabase/server";
import { clearSession } from "@/lib/auth";

export async function POST() {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    try {
      const supabase = await createSupabaseServerClient();
      await supabase.auth.signOut();
    } catch {
      // Ignore if no Supabase session
    }
  }
  await clearSession();
  return NextResponse.json({ ok: true });
}
