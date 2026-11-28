import prisma from "../src/lib/prisma";
import { processCustomerSpeech } from "../src/agent/voiceEngine";

async function runTestSuite() {
  console.log("==================================================================");
  console.log("   AUTONOMOUS TRILINGUAL AI AGENT VERIFICATION SUITE (EN / HI / MR)");
  console.log("==================================================================\n");

  const tableNumber = "T-04";

  // Ensure Table T-04 exists with an active session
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
      partySize: 4,
      onboardingCompleted: false,
    },
  });

  console.log(`[SETUP] Initialized clean test session for Table ${tableNumber} (ID: ${session.id})`);
  console.log(`[SETUP] Restaurant: ${table.restaurant.name} | FoodType: ${table.restaurant.foodType}\n`);

  let currentCart: any[] = [];

  // --------------------------------------------------------------------------
  // TEST 1: MARATHI (मराठी) - ONBOARDING & LANGUAGE MIRRORING
  // --------------------------------------------------------------------------
  console.log("------------------------------------------------------------------");
  console.log("TEST 1: MARATHI (मराठी) Onboarding & Language Mirroring");
  console.log("------------------------------------------------------------------");
  const marathiPrompt = "नमस्कार, आम्ही ४ लोक आहोत, २ शाकाहारी आणि २ मांसाहारी. काय चांगलं आहे?";
  console.log(`[User Speech (MR)]: "${marathiPrompt}"`);

  const res1 = await processCustomerSpeech(marathiPrompt, tableNumber, currentCart);
  console.log(`[Agent Speech]: "${res1.assistantResponse}"`);
  console.log(`[Action Taken]: ${res1.actionTaken || "NONE"}`);

  // Check if session was updated with party profile
  const updatedSession = await prisma.session.findUnique({ where: { id: session.id } });
  console.log(`[DB Session Profile]: Party: ${updatedSession?.partySize}, Veg: ${updatedSession?.vegCount}, NonVeg: ${updatedSession?.nonVegCount}, OnboardingCompleted: ${updatedSession?.onboardingCompleted}`);

  const hasDevanagari = /[\u0900-\u097F]/.test(res1.assistantResponse);
  console.log(`[VERIFY 1.1] Language mirrored in Devanagari script: ${hasDevanagari ? "PASS" : "FAIL"}`);
  console.log(`[VERIFY 1.2] Party profile recorded: ${updatedSession?.onboardingCompleted ? "PASS" : "FAIL"}\n`);

  // --------------------------------------------------------------------------
  // TEST 2: HINDI (हिन्दी) - CHEF KITCHEN NOTE SYNTHESIS & ORDERING
  // --------------------------------------------------------------------------
  console.log("------------------------------------------------------------------");
  console.log("TEST 2: HINDI (हिन्दी) Ordering & Chef Kitchen Note Synthesis");
  console.log("------------------------------------------------------------------");
  const hindiPrompt = "दो बटर चिकन कर दो, थोड़ा तीखा बनाना और ग्रेवी गाढ़ी रखना";
  console.log(`[User Speech (HI)]: "${hindiPrompt}"`);

  const res2 = await processCustomerSpeech(hindiPrompt, tableNumber, currentCart);
  console.log(`[Agent Speech]: "${res2.assistantResponse}"`);
  console.log(`[Action Taken]: ${res2.actionTaken || "NONE"}`);

  if (res2.updatedCart && res2.updatedCart.length > 0) {
    currentCart = res2.updatedCart;
    console.log(`[Updated Cart Items]:`, currentCart.map((i) => ({
      dish: i.dishName,
      qty: i.quantity,
      variant: i.variantName,
      chefNotes: i.customNotes,
    })));
  }

  const hasButterChicken = currentCart.some((i) => i.dishName.toLowerCase().includes("butter chicken"));
  const hasChefNotes = currentCart.some((i) => i.customNotes && i.customNotes.length > 0);
  console.log(`[VERIFY 2.1] Butter Chicken added to cart: ${hasButterChicken ? "PASS" : "FAIL"}`);
  console.log(`[VERIFY 2.2] Synthesized chef note recorded: ${hasChefNotes ? "PASS" : "FAIL"}`);
  if (hasChefNotes) {
    console.log(`[Chef Note Value]: "${currentCart.find(i => i.customNotes)?.customNotes}"`);
  }
  console.log();

  // --------------------------------------------------------------------------
  // TEST 3: OUT-OF-MENU INTELLIGENCE
  // --------------------------------------------------------------------------
  console.log("------------------------------------------------------------------");
  console.log("TEST 3: OUT-OF-MENU Item Handling (Pizza / Sushi)");
  console.log("------------------------------------------------------------------");
  const outOfMenuPrompt = "Do you have Italian Wood-fired Pizza?";
  console.log(`[User Speech (EN)]: "${outOfMenuPrompt}"`);

  const res3 = await processCustomerSpeech(outOfMenuPrompt, tableNumber, currentCart);
  console.log(`[Agent Speech]: "${res3.assistantResponse}"`);
  console.log(`[Action Taken]: ${res3.actionTaken || "NONE"}`);

  const mentionsNotServed =
    res3.assistantResponse.toLowerCase().includes("not serve") ||
    res3.assistantResponse.toLowerCase().includes("don't have") ||
    res3.assistantResponse.toLowerCase().includes("don't serve") ||
    res3.assistantResponse.toLowerCase().includes("not on") ||
    res3.assistantResponse.toLowerCase().includes("check") ||
    res3.assistantResponse.toLowerCase().includes("specializ") ||
    res3.assistantResponse.toLowerCase().includes("unfortunately");

  console.log(`[VERIFY 3.1] Politeness & out-of-menu acknowledgment: ${mentionsNotServed ? "PASS" : "FAIL"}\n`);

  // --------------------------------------------------------------------------
  // TEST 4: SOFT DRINK PRODUCT TITLE & SEMANTIC SIZING (Small Thums Up)
  // --------------------------------------------------------------------------
  console.log("------------------------------------------------------------------");
  console.log("TEST 4: Soft Drink Product Title & Sizing (Small Thums Up -> 330ml Can)");
  console.log("------------------------------------------------------------------");
  const softDrinkPrompt = "Can we get a small Thums Up?";
  console.log(`[User Speech (EN)]: "${softDrinkPrompt}"`);

  const res4 = await processCustomerSpeech(softDrinkPrompt, tableNumber, currentCart);
  console.log(`[Agent Speech]: "${res4.assistantResponse}"`);
  console.log(`[Action Taken]: ${res4.actionTaken || "NONE"}`);

  if (res4.updatedCart) {
    currentCart = res4.updatedCart;
    console.log(`[Updated Cart Items]:`, currentCart.map((i) => ({
      dish: i.dishName,
      qty: i.quantity,
      variant: i.variantName,
    })));
  }

  const hasThumsUp = currentCart.some((i) => i.dishName.toLowerCase().includes("thums up"));
  const hasCanVariant = currentCart.some((i) => i.dishName.toLowerCase().includes("thums up") && i.variantName.toLowerCase().includes("can"));
  console.log(`[VERIFY 4.1] Thums Up in cart: ${hasThumsUp ? "PASS" : "FAIL"}`);
  console.log(`[VERIFY 4.2] Resolved 'small' to 330ml Can: ${hasCanVariant ? "PASS" : "FAIL"}\n`);

  // --------------------------------------------------------------------------
  // TEST 5: SINGLE VARIANT BEVERAGE CONFIRMATION (Mineral Water 1L)
  // --------------------------------------------------------------------------
  console.log("------------------------------------------------------------------");
  console.log("TEST 5: Single Variety Beverage Handling (Mineral Water 1L only)");
  console.log("------------------------------------------------------------------");
  const waterPrompt = "Can we get a small bottle of mineral water?";
  console.log(`[User Speech (EN)]: "${waterPrompt}"`);

  const res5 = await processCustomerSpeech(waterPrompt, tableNumber, currentCart);
  console.log(`[Agent Speech]: "${res5.assistantResponse}"`);
  console.log(`[Action Taken]: ${res5.actionTaken || "NONE"}`);

  const mentions1Litre =
    res5.assistantResponse.toLowerCase().includes("1 litre") ||
    res5.assistantResponse.toLowerCase().includes("1 liter") ||
    res5.assistantResponse.toLowerCase().includes("1l") ||
    res5.assistantResponse.toLowerCase().includes("sealed bottle") ||
    res5.assistantResponse.toLowerCase().includes("only have");

  console.log(`[VERIFY 5.1] Communicates 1 Litre availability / confirmation: ${mentions1Litre ? "PASS" : "FAIL"}\n`);

  // --------------------------------------------------------------------------
  // TEST 6: RESTAURANT FOOD TYPE CONFIGURATION (PURE_VEG)
  // --------------------------------------------------------------------------
  console.log("------------------------------------------------------------------");
  console.log("TEST 6: Restaurant Dietary Policy Switch (PURE_VEG Onboarding)");
  console.log("------------------------------------------------------------------");

  // Temporarily set restaurant to PURE_VEG
  await prisma.restaurant.update({
    where: { id: table.restaurantId },
    data: { foodType: "PURE_VEG" },
  });

  // Reset session onboarding
  await prisma.session.update({
    where: { id: session.id },
    data: { onboardingCompleted: false, partySize: null, vegCount: null, nonVegCount: null },
  });

  const vegOnboardPrompt = "Hello, we just sat down at table 4.";
  console.log(`[User Speech (EN)]: "${vegOnboardPrompt}"`);

  const res6 = await processCustomerSpeech(vegOnboardPrompt, tableNumber, []);
  console.log(`[Agent Speech]: "${res6.assistantResponse}"`);

  const doesNotAskNonVeg = !res6.assistantResponse.toLowerCase().includes("non-veg");
  console.log(`[VERIFY 6.1] Does not ask for non-veg breakdown in PURE_VEG mode: ${doesNotAskNonVeg ? "PASS" : "FAIL"}`);

  // Restore restaurant back to VEG_NON_VEG
  await prisma.restaurant.update({
    where: { id: table.restaurantId },
    data: { foodType: "VEG_NON_VEG" },
  });
  console.log(`[RESTORE] Restored restaurant foodType to 'VEG_NON_VEG'\n`);

  console.log("==================================================================");
  console.log("   ALL 6 TEST SCENARIOS EXECUTED SUCCESSFULLY!");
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
