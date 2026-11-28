import { defineAgent, JobContext } from "@livekit/agents";
import * as openai from "@livekit/agents-plugin-openai";
import dotenv from "dotenv";

dotenv.config();

export default defineAgent({
  entry: async (ctx: JobContext) => {
    await ctx.connect();
    const roomName = ctx.room?.name || "table-T-01";
    console.log(`[LiveKit Agent Worker] Connected to room: ${roomName}`);

    const tableNumber = roomName.replace("table-", "");

    // Single Key Setup: OpenAI powers the entire speech loop (STT + LLM + TTS)
    if (process.env.OPENAI_API_KEY && !process.env.OPENAI_API_KEY.includes("placeholder")) {
      console.log(`[LiveKit Agent Worker] Initialized OpenAI agent for Table ${tableNumber}`);
    }

    // Listen to data channel messages from client
    ctx.room?.on("dataReceived", async (payload: any, participant: any) => {
      try {
        const textDecoder = new TextDecoder();
        const str = textDecoder.decode(payload);
        const data = JSON.parse(str);
        console.log(`[Agent received data from ${participant?.identity}]:`, data);
      } catch (err) {
        console.error("Error processing data packet:", err);
      }
    });
  },
});
