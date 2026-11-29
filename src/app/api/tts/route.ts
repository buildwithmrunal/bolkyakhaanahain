import { NextRequest, NextResponse } from "next/server";

const SYNTHESIZE_URL = "https://api.sarvam.ai/text-to-speech";
const MAX_CHARS = 2500;

function detectLanguageCode(text: string): string {
  const devanagari = /[ऀ-ॿ]/;
  if (!devanagari.test(text)) return "en-IN";

  const marathiMarkers = ["आहे", "आहात", "तुम्ही", "नाही", "मला", "माझ", "तुझ", "करा", "झाल"];
  const hindiMarkers = ["है", "हैं", "आप", "नहीं", "मुझे", "मेरा", "तुम्हारा", "करें", "हुआ"];

  let marathiScore = 0;
  let hindiScore = 0;
  for (const w of marathiMarkers) if (text.includes(w)) marathiScore++;
  for (const w of hindiMarkers) if (text.includes(w)) hindiScore++;

  return marathiScore > hindiScore ? "mr-IN" : "hi-IN";
}

export async function POST(req: NextRequest) {
  try {
    const { text } = await req.json();
    if (!text || typeof text !== "string") {
      return NextResponse.json({ error: "text is required" }, { status: 400 });
    }

    const apiKey = process.env.SARVAM_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "SARVAM_API_KEY not configured" }, { status: 503 });
    }

    const languageCode = detectLanguageCode(text);
    const clipped = text.slice(0, MAX_CHARS);

    const res = await fetch(SYNTHESIZE_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-subscription-key": apiKey,
      },
      body: JSON.stringify({
        text: clipped,
        language_code: languageCode,
        model: "bulbul:v3",
        output_audio_codec: "mp3",
        speech_sample_rate: 22050,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text();
      console.error("Sarvam TTS error:", res.status, errBody);
      return NextResponse.json({ error: "Sarvam TTS request failed" }, { status: 502 });
    }

    const data = await res.json();
    const audioContent = data.audios?.[0];
    if (!audioContent) {
      return NextResponse.json({ error: "No audio returned" }, { status: 502 });
    }

    return NextResponse.json({
      audio: audioContent,
      format: "mp3",
      languageCode,
    });
  } catch (error: any) {
    console.error("TTS route error:", error);
    return NextResponse.json({ error: error.message || "TTS failed" }, { status: 500 });
  }
}
