import { NextRequest, NextResponse } from "next/server";
import { processCustomerSpeech } from "@/agent/voiceEngine";
import { authorizeTableSession } from "@/lib/sessionAuth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { message, tableNumber, currentCart, conversationHistory } = body;

    if (!message || !tableNumber) {
      return NextResponse.json({ error: "message and tableNumber are required" }, { status: 400 });
    }

    const auth = await authorizeTableSession(req, tableNumber);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const result = await processCustomerSpeech(
      message,
      auth.session.tableNumber,
      currentCart || [],
      undefined,
      conversationHistory || [],
      auth.session.sessionId
    );

    return NextResponse.json(result);
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : "Failed to process speech";
    console.error("Agent chat processing error:", error);
    return NextResponse.json({ error: errMsg }, { status: 500 });
  }
}
