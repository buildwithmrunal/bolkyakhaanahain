import { NextRequest, NextResponse } from "next/server";
import { STATIC_VOICE_WAITER_PROMPT, getRealtimeToolSchemas } from "@/lib/aiProvider";
import { handleGetRestaurantInfo } from "@/agent/tools";

export const dynamic = "force-dynamic";

/**
 * Creates an ephemeral OpenAI Realtime session token for browser WebRTC connection.
 * Configured with the official Hindi/English natural voice "nira".
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const tableNumber = body.tableNumber || "T-01";

    const apiKey = (process.env.OPENAI_API_KEY || "").trim();
    if (!apiKey || apiKey.includes("placeholder")) {
      return NextResponse.json(
        {
          available: false,
          error: "OPENAI_API_KEY is not configured in .env. Please provide your OpenAI API key to use OpenAI Realtime with Nira voice.",
        },
        { status: 200 }
      );
    }

    // Get live restaurant & table context
    const tableInfo = await handleGetRestaurantInfo({ tableNumber });

    const instructions = `${STATIC_VOICE_WAITER_PROMPT}

[LIVE CONTEXT: Table ${tableNumber} | Food Type: ${tableInfo.foodType || "VEG_NON_VEG"} | Capacity: ${tableInfo.tableCapacity || 4} Guests]
Remember: Your name is Nira, a friendly, warm, multilingual voice waiter. Speak casually with natural Indian English, Hindi, or Marathi hospitality as the customer speaks.`;

    const realtimeModel =
      process.env.OPENAI_REALTIME_MODEL || "gpt-4o-realtime-preview-2024-12-17";

    // Request ephemeral session token from OpenAI Realtime API
    const response = await fetch("https://api.openai.com/v1/realtime/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: realtimeModel,
        voice: "nira", // Requested voice: "nira"
        modalities: ["audio", "text"],
        instructions,
        tools: getRealtimeToolSchemas(),
        tool_choice: "auto",
        input_audio_transcription: {
          model: "whisper-1",
        },
        turn_detection: {
          type: "server_vad",
          threshold: 0.5,
          prefix_padding_ms: 300,
          silence_duration_ms: 500, // 500ms natural silence threshold for fast responses
          create_response: true,
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error("[OpenAI Realtime Session Error]:", response.status, errText);
      return NextResponse.json(
        {
          available: false,
          error: `OpenAI Realtime error (${response.status}): ${errText}`,
        },
        { status: 500 }
      );
    }

    const data = await response.json();

    return NextResponse.json({
      available: true,
      client_secret: data.client_secret,
      sessionId: data.id,
      model: data.model,
      voice: data.voice,
      tableNumber,
    });
  } catch (error: any) {
    console.error("Realtime session initialization error:", error);
    return NextResponse.json(
      { available: false, error: error.message || "Failed to create Realtime session" },
      { status: 500 }
    );
  }
}
