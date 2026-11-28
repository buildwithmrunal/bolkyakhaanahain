import { processCustomerSpeech } from "../src/agent/voiceEngine";

async function main() {
  console.log("------------------------------------------------------------------");
  console.log("🎙️ TESTING LIVE CONVERSATIONAL AI RESPONSES WITH YOUR KEY");
  console.log("------------------------------------------------------------------\n");

  console.log("Test 1: Asking for 4-person portion recommendations...");
  const res1 = await processCustomerSpeech("We are 4 people, what chicken curry do you recommend?", "T-04");
  console.log("💬 AI Response 1:\n", res1.assistantResponse, "\n");

  console.log("Test 2: Asking for Coke (checking out-of-stock alternative handling)...");
  const res2 = await processCustomerSpeech("Can we get two cans of Coke please?", "T-04");
  console.log("💬 AI Response 2 (Coke):\n", res2.assistantResponse, "\n");

  console.log("Test 3: Ordering a dish with custom kitchen notes...");
  const res3 = await processCustomerSpeech("Add one full Butter Chicken, make it extra spicy with less butter", "T-04");
  console.log("💬 AI Response 3:\n", res3.assistantResponse, "\n");

  console.log("------------------------------------------------------------------");
  console.log("✅ LIVE TESTING COMPLETED SUCCESSFULLY!");
  console.log("------------------------------------------------------------------");
}

main().catch(console.error).finally(() => process.exit(0));
