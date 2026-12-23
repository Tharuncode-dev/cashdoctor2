import { NextResponse } from "next/server";
import { createSession } from "@/lib/auth";
import { OCCUPATION_CONFIGS } from "@/lib/occupations";
import { getOrCreateDemoUser } from "@/lib/seed";
import type { OccupationId } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const occupation = String(body.occupation || "salaried") as OccupationId;
    if (!OCCUPATION_CONFIGS[occupation]) {
      return NextResponse.json({ error: "Unknown occupation." }, { status: 400 });
    }

    const demoUser = await getOrCreateDemoUser(occupation);
    await createSession(demoUser.id);
    return NextResponse.json({ user: demoUser });
  } catch (err) {
    console.error("Demo login error:", err);
    return NextResponse.json({ error: "Unable to launch demo account." }, { status: 500 });
  }
}
