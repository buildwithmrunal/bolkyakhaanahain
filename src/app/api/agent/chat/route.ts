import { NextRequest, NextResponse } from "next/server";
import { processCustomerSpeech } from "@/agent/voiceEngine";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { message, tableNumber, currentCart, conversationHistory } = body;

    if (!message || !tableNumber) {
      return NextResponse.json({ error: "message and tableNumber are required" }, { status: 400 });
    }

    const result = await processCustomerSpeech(
      message,
      tableNumber,
      currentCart || [],
      undefined,
      conversationHistory || []
    );

    return NextResponse.json(result);
  } catch (error: any) {
    console.error("Agent chat processing error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to process speech" },
      { status: 500 }
    );
  }
}
