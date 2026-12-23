import { NextResponse } from "next/server";
import { generateAiInsight } from "@/lib/ai-assistant";
import { getCurrentUser } from "@/lib/auth";
import { getBootstrapData } from "@/lib/data";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const question = String(body.question || "Give me my monthly financial summary.").trim();
    const data = await getBootstrapData(user);
    const insight = await generateAiInsight(question, data);
    return NextResponse.json(insight);
  } catch (err) {
    console.error("AI Assistant error:", err);
    return NextResponse.json({ error: "Failed to analyze financial data." }, { status: 500 });
  }
}
