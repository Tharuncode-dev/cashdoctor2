import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getBootstrapData } from "@/lib/data";
import { getDb } from "@/lib/db";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getDb();
  const payload = await getBootstrapData(user);

  return NextResponse.json({
    ...payload,
    meta: {
      dbMode: db.mode,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY),
    },
  });
}
