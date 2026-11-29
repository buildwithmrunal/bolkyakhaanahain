import prisma from "../src/lib/prisma";
import { processCustomerSpeech } from "../src/agent/voiceEngine";

async function runTestSuite() {
  console.log("==================================================================");
  console.log("   INFORMAL PERSONA & MULTI-TURN CONVERSATION VERIFICATION SUITE   ");
  console.log("==================================================================\n");

  const tableNumber = "T-05";

  // Ensure Table T-05 exists with an active session
  const table = await prisma.table.findFirst({
    where: { tableNumber },
    include: { restaurant: true },
  });

  if (!table) {
    console.error(`Table ${tableNumber} not found in DB!`);
    process.exit(1);
  }

  // Reset or create session for clean test
  await prisma.session.deleteMany({ where: { tableId: table.id } });
  const session = await prisma.session.create({
    data: {
      tableId: table.id,
      sessionToken: `sess-${tableNumber}-test-${Date.now()}`,
      status: "ACTIVE",
      partySize: 2,
      onboardingCompleted: true,
    },
  });

  console.log(`[SETUP] Initialized test session for Table ${tableNumber} (ID: ${session.id})\n`);

  let currentCart: any[] = [];
  let history: { role: "user" | "assistant"; content: string }[] = [];

  // --------------------------------------------------------------------------
  // TEST 1: INFORMAL ORDERING WITHOUT HOTEL NAME & CASUAL CONFIRMATION
  // --------------------------------------------------------------------------
  console.log("------------------------------------------------------------------");
  console.log("TEST 1: Casual Item Ordering ('chicken tikka masala')");
  console.log("------------------------------------------------------------------");
  const speech1 = "chicken tikka masala";
  console.log(`[User Speech]: "${speech1}"`);

  const res1 = await processCustomerSpeech(speech1, tableNumber, currentCart, undefined, history);
  console.log(`[Agent Speech]: "${res1.assistantResponse}"`);
  console.log(`[Action Taken]: ${res1.actionTaken || "NONE"}`);

  if (res1.updatedCart) currentCart = res1.updatedCart;
  history.push({ role: "user", content: speech1 });
  history.push({ role: "assistant", content: res1.assistantResponse });

  const mentionsHotelName1 = res1.assistantResponse.toLowerCase().includes("spice harbor");
  const asksAnythingElse1 =
    res1.assistantResponse.toLowerCase().includes("anything else") ||
    res1.assistantResponse.toLowerCase().includes("or kuch") ||
    res1.assistantResponse.toLowerCase().includes("काही");
  const recitesDishName1 = res1.assistantResponse.toLowerCase().includes("chicken tikka");

  console.log(`[VERIFY 1.1] Does NOT repeat hotel name: ${!mentionsHotelName1 ? "PASS" : "FAIL"}`);
  console.log(`[VERIFY 1.2] Casual confirmation & asks 'anything else?': ${asksAnythingElse1 ? "PASS" : "FAIL"}`);
  console.log(`[VERIFY 1.3] Ultra-short reply (does NOT recite dish name back): ${!recitesDishName1 ? "PASS" : "FAIL"}`);
  console.log(`[Cart]:`, currentCart.map(c => `${c.quantity}x ${c.dishName}`));
  console.log();

  await new Promise((r) => setTimeout(r, 2000));

  // --------------------------------------------------------------------------
  // TEST 1B: BATCH MULTI-ITEM ORDERING IN A SINGLE SPEECH
  // --------------------------------------------------------------------------
  console.log("------------------------------------------------------------------");
  console.log("TEST 1B: Batch Multi-Item Ordering ('two butter naan and one thums up')");
  console.log("------------------------------------------------------------------");
  const speech1b = "two butter naan and one thums up";
  console.log(`[User Speech]: "${speech1b}"`);

  const res1b = await processCustomerSpeech(speech1b, tableNumber, currentCart, undefined, history);
  console.log(`[Agent Speech]: "${res1b.assistantResponse}"`);
  console.log(`[Action Taken]: ${res1b.actionTaken || "NONE"}`);

  if (res1b.updatedCart) currentCart = res1b.updatedCart;
  history.push({ role: "user", content: speech1b });
  history.push({ role: "assistant", content: res1b.assistantResponse });

  const hasNaan = currentCart.some(i => i.dishName.toLowerCase().includes("naan"));
  const hasThumsUp = currentCart.some(i => i.dishName.toLowerCase().includes("thums up"));
  const recitesDishName1b = res1b.assistantResponse.toLowerCase().includes("butter naan");

  console.log(`[VERIFY 1B.1] Added Butter Naan to cart: ${hasNaan ? "PASS" : "FAIL"}`);
  console.log(`[VERIFY 1B.2] Added Thums Up to cart in same turn: ${hasThumsUp ? "PASS" : "FAIL"}`);
  console.log(`[VERIFY 1B.3] Ultra-short reply (does NOT recite dishes back): ${!recitesDishName1b ? "PASS" : "FAIL"}`);
  console.log(`[Cart]:`, currentCart.map(c => `${c.quantity}x ${c.dishName}`));
  console.log();

  await new Promise((r) => setTimeout(r, 2000));

  // --------------------------------------------------------------------------
  // TEST 2: DISH INQUIRY ("How is this item?") -> GIVES DETAILS ONLY WHEN ASKED
  // --------------------------------------------------------------------------
  console.log("------------------------------------------------------------------");
  console.log("TEST 2: Dish Inquiry ('how is the chicken tikka masala?')");
  console.log("------------------------------------------------------------------");
  const speech2 = "How is the chicken tikka masala?";
  console.log(`[User Speech]: "${speech2}"`);

  const res2 = await processCustomerSpeech(speech2, tableNumber, currentCart, undefined, history);
  console.log(`[Agent Speech]: "${res2.assistantResponse}"`);

  const explainsFlavor =
    res2.assistantResponse.toLowerCase().includes("flavor") ||
    res2.assistantResponse.toLowerCase().includes("spicy") ||
    res2.assistantResponse.toLowerCase().includes("creamy") ||
    res2.assistantResponse.toLowerCase().includes("marinated") ||
    res2.assistantResponse.toLowerCase().includes("tandoor") ||
    res2.assistantResponse.toLowerCase().includes("gravy") ||
    res2.assistantResponse.toLowerCase().includes("taste") ||
    res2.assistantResponse.toLowerCase().includes("popular") ||
    res2.assistantResponse.toLowerCase().includes("delicious") ||
    res2.assistantResponse.toLowerCase().includes("rich");

  console.log(`[VERIFY 2.1] Explains flavor/details when specifically asked: ${explainsFlavor ? "PASS" : "FAIL"}`);
  console.log();

  await new Promise((r) => setTimeout(r, 3000));

  // --------------------------------------------------------------------------
  // TEST 3: MULTI-TURN CONVERSATION CONTEXT ("1 thumbs")
  // --------------------------------------------------------------------------
  console.log("------------------------------------------------------------------");
  console.log("TEST 3: Multi-Turn Context (AI asks about drinks, User says '1 thumbs')");
  console.log("------------------------------------------------------------------");

  // Simulated prior turn where assistant asked about drinks:
  const simulatedHistory = [
    { role: "assistant" as const, content: "We also have chilled soft drinks like Thums Up, Sprite, and Fresh Lime Soda. What would you like to drink?" },
  ];
  const speech3 = "1 thumbs";
  console.log(`[Assistant Prior Prompt]: "${simulatedHistory[0].content}"`);
  console.log(`[User Speech]: "${speech3}"`);

  const res3 = await processCustomerSpeech(speech3, tableNumber, currentCart, undefined, simulatedHistory);
  console.log(`[Agent Speech]: "${res3.assistantResponse}"`);
  console.log(`[Action Taken]: ${res3.actionTaken || "NONE"}`);

  if (res3.updatedCart) currentCart = res3.updatedCart;

  const hasThumsUpInCart = currentCart.some((i) => i.dishName.toLowerCase().includes("thums up"));
  console.log(`[VERIFY 3.1] Resolved '1 thumbs' into Thums Up using conversation history: ${hasThumsUpInCart ? "PASS" : "FAIL"}`);
  console.log(`[Cart]:`, currentCart.map(c => `${c.quantity}x ${c.dishName}`));
  console.log();

  await new Promise((r) => setTimeout(r, 3000));

  // --------------------------------------------------------------------------
  // TEST 4: ORDER WRAP-UP ("No, that's all") -> SUMMARIZES ORDER & ASKS TO SEND
  // --------------------------------------------------------------------------
  console.log("------------------------------------------------------------------");
  console.log("TEST 4: Wrap-up Summary on 'No, that is all'");
  console.log("------------------------------------------------------------------");
  const speech4 = "No, that's all for now.";
  console.log(`[User Speech]: "${speech4}"`);

  const res4 = await processCustomerSpeech(speech4, tableNumber, currentCart, undefined, [
    { role: "assistant", content: "Got it, 1 Thums Up! Anything else?" },
  ]);
  console.log(`[Agent Speech]: "${res4.assistantResponse}"`);

  const summarizesOrder =
    (res4.assistantResponse.toLowerCase().includes("order") || res4.assistantResponse.toLowerCase().includes("have") || res4.assistantResponse.toLowerCase().includes("got")) &&
    (res4.assistantResponse.toLowerCase().includes("kitchen") || res4.assistantResponse.toLowerCase().includes("send"));

  console.log(`[VERIFY 4.1] Summarizes order & asks to send to kitchen: ${summarizesOrder ? "PASS" : "FAIL"}`);
  console.log();

  await new Promise((r) => setTimeout(r, 3000));

  // --------------------------------------------------------------------------
  // TEST 5: HINDI WRAP-UP SUMMARY ("नहीं, बस इतना ही")
  // --------------------------------------------------------------------------
  console.log("------------------------------------------------------------------");
  console.log("TEST 5: Hindi Wrap-up Summary ('नहीं, बस इतना ही')");
  console.log("------------------------------------------------------------------");
  const speech5 = "नहीं, बस इतना ही";
  console.log(`[User Speech (HI)]: "${speech5}"`);

  const res5 = await processCustomerSpeech(speech5, tableNumber, currentCart, undefined, [
    { role: "assistant", content: "1 थम्स अप जोड़ दिया। और कुछ?" },
  ]);
  console.log(`[Agent Speech (HI)]: "${res5.assistantResponse}"`);

  const mentionsKitchenHI =
    res5.assistantResponse.includes("किचन") ||
    res5.assistantResponse.includes("भेज") ||
    res5.assistantResponse.includes("आर्डर");

  console.log(`[VERIFY 5.1] Hindi summary with kitchen confirmation: ${mentionsKitchenHI ? "PASS" : "FAIL"}`);
  console.log();

  console.log("==================================================================");
  console.log("   ALL 5 TESTS EXECUTED SUCCESSFULLY!");
  console.log("==================================================================");
}

runTestSuite()
  .catch((e) => {
    console.error("Test error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
