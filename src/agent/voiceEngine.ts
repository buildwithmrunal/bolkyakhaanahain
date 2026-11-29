import { AgentContext } from "./tools";
import { runAIChatCompletion } from "@/lib/aiProvider";

export interface VoiceEngineMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

/**
 * Universal Autonomous Conversational Brain:
 * Directly delegates speech understanding, reasoning, language mirroring (EN/HI/MR),
 * and tool actions to the AI model.
 */
export async function processCustomerSpeech(
  speechText: string,
  tableNumber: string,
  currentCart: any[] = [],
  publishData?: (payload: any) => Promise<void>,
  conversationHistory: { role: "user" | "assistant"; content: string }[] = [],
  sessionId?: string
): Promise<{
  assistantResponse: string;
  updatedCart?: any[];
  placedOrder?: boolean;
  generatedBill?: any;
  actionTaken?: string;
}> {
  // 1. Direct LLM Reasoning & Function Calling (100% Autonomous Trilingual Brain with Context)
  const liveAIResult = await runAIChatCompletion(
    speechText,
    tableNumber,
    currentCart,
    publishData,
    conversationHistory,
    sessionId
  );

  if (liveAIResult) {
    return liveAIResult;
  }

  // 2. Multilingual Graceful Fallback (Only active if no AI API key is configured or offline)
  const isMarathi = /[\u0900-\u097F]/.test(speechText) && (speechText.includes("आम्ही") || speechText.includes("आहे") || speechText.includes("द्या"));
  const isHindi = /[\u0900-\u097F]/.test(speechText) && (speechText.includes("हम") || speechText.includes("है") || speechText.includes("कर दो"));

  let fallbackResponse = "I'm having a brief connection issue with my AI brain. Please tap again or ask your waiter for assistance.";
  if (isMarathi) {
    fallbackResponse = "माझ्या AI सेवेमध्ये थोडी अडचण येत आहे. कृपया पुन्हा प्रयत्न करा किंवा वेटरला सांगा.";
  } else if (isHindi) {
    fallbackResponse = "मेरे AI सिस्टम से संपर्क नहीं हो पा रहा है। कृपया दोबारा बोलें या वेटर की सहायता लें।";
  }

  return {
    assistantResponse: fallbackResponse,
    updatedCart: currentCart,
  };
}
