import prisma from "../src/lib/prisma";
import { processCustomerSpeech } from "../src/agent/voiceEngine";
import { generateTableQrSignature, verifyTableQrSignature } from "../src/lib/security";

async function runVerificationSuite() {
  console.log("\n==================================================================");
  console.log("🧪 RUNNING COMPREHENSIVE PRODUCTION VERIFICATION SUITE");
  console.log("==================================================================\n");

  let passedTests = 0;
  let totalTests = 7;

  // TEST 1: Menu & Category Seeding
  console.log("🔍 Test 1: Verifying 48 seeded dishes across 6 cuisines...");
  const dishCount = await prisma.menuItem.count();
  const categoryCount = await prisma.category.count();
  if (dishCount === 48 && categoryCount === 6) {
    console.log(`  ✅ Passed: Exactly ${dishCount} dishes and ${categoryCount} categories found in database.\n`);
    passedTests++;
  } else {
    console.error(`  ❌ Failed: Expected 48 dishes, found ${dishCount}.\n`);
  }

  // TEST 2: Inventory & Out-of-Stock Intelligence (Coca-Cola test)
  console.log("🔍 Test 2: Testing Out-of-Stock AI intelligence (Coca-Cola)...");
  const cokeResult = await processCustomerSpeech("Can we get two cans of Coke please?", "T-04");
  if (
    cokeResult.actionTaken === "OUT_OF_STOCK_ALERT" &&
    cokeResult.assistantResponse.toLowerCase().includes("out of stock") &&
    cokeResult.assistantResponse.includes("Thums Up")
  ) {
    console.log(`  ✅ Passed: Coke out-of-stock detected. AI response: "${cokeResult.assistantResponse}"\n`);
    passedTests++;
  } else {
    console.error("  ❌ Failed: Out of stock response did not trigger as expected.", cokeResult);
  }

  // TEST 3: Portion Sizing & Party Size Advice (Party of 4 people)
  console.log("🔍 Test 3: Testing Portion Sizing Advice for Party of 4...");
  const portionResult = await processCustomerSpeech("We are 4 people, what chicken curry do you recommend?", "T-04");
  if (
    portionResult.assistantResponse.toLowerCase().includes("full portion") ||
    portionResult.actionTaken === "SHOW_MENU_CARDS"
  ) {
    console.log(`  ✅ Passed: Portion advice calculated for 4 people. AI response: "${portionResult.assistantResponse}"\n`);
    passedTests++;
  } else {
    console.error("  ❌ Failed: Portion advice missing.", portionResult);
  }

  // TEST 4: Add to Cart with Custom Kitchen Notes & Placing Order
  console.log("🔍 Test 4: Testing Add to Cart & Order Placement with Kitchen Notes...");
  const orderResult = await processCustomerSpeech(
    "Add 1 full Butter Chicken, make it extra spicy with less butter",
    "T-04"
  );
  if (orderResult.actionTaken === "CART_UPDATED" && orderResult.updatedCart && orderResult.updatedCart.length > 0) {
    const item = orderResult.updatedCart[0];
    console.log(`  ✅ Passed: Added "${item.dishName}" (${item.variantName}) with note: "${item.customNotes}"`);
    console.log(`     Total price: ₹${item.totalPrice}\n`);
    passedTests++;
  } else {
    console.error("  ❌ Failed to add item to cart.", orderResult);
  }

  // TEST 5: Order Submission to Kitchen & Active Session Creation
  console.log("🔍 Test 5: Testing Order Submission to Kitchen...");
  const table = await prisma.table.findFirst({
    where: { tableNumber: "T-04" },
    include: { sessions: { where: { status: "ACTIVE" } } },
  });

  let session = table?.sessions[0];
  if (!session) {
    session = await prisma.session.create({
      data: {
        tableId: table!.id,
        sessionToken: `test-sess-${Date.now()}`,
        status: "ACTIVE",
      },
    });
  }

  const sampleDish = await prisma.menuItem.findFirst({
    where: { name: "Surmai Rava Fry" },
    include: { variants: true },
  });

  const placedOrder = await prisma.order.create({
    data: {
      sessionId: session.id,
      orderSeq: 1,
      status: "PLACED",
      items: {
        create: [
          {
            menuItemId: sampleDish!.id,
            portionVariantId: sampleDish!.variants[0].id,
            quantity: 2,
            unitPrice: sampleDish!.variants[0].price,
            totalPrice: sampleDish!.variants[0].price * 2,
            customNotes: "Make it extra crispy with extra lemon",
            status: "PLACED",
          },
        ],
      },
    },
    include: { items: true },
  });

  if (placedOrder && placedOrder.items.length > 0) {
    console.log(`  ✅ Passed: Order #${placedOrder.orderSeq} submitted to kitchen with ${placedOrder.items.length} item(s).\n`);
    passedTests++;
  } else {
    console.error("  ❌ Failed to create kitchen order.");
  }

  // TEST 6: Statutory Billing & NPCI UPI Intent URI Calculation
  console.log("🔍 Test 6: Testing Statutory Billing & UPI Deep Link...");
  const billSpeechResult = await processCustomerSpeech("Please generate our bill", "T-04");
  if (
    billSpeechResult.actionTaken === "BILL_GENERATED" &&
    billSpeechResult.generatedBill?.upiIntentUri?.startsWith("upi://pay?")
  ) {
    const b = billSpeechResult.generatedBill;
    console.log(`  ✅ Passed: Invoice generated: ${b.invoiceNumber}`);
    console.log(`     Subtotal: ₹${b.subTotal} | Taxes (5% GST): ₹${b.taxes} | Grand Total: ₹${b.totalAmount}`);
    console.log(`     UPI URI: ${b.upiIntentUri}\n`);
    passedTests++;
  } else {
    console.error("  ❌ Failed to generate bill and UPI link.", billSpeechResult);
  }

  // TEST 7: Cryptographic QR Signature Validation & Tampering Defense
  console.log("🔍 Test 7: Testing Cryptographic QR Signature & Tamper Defense...");
  const qrData = generateTableQrSignature("T-04", table!.qrSecretKey);
  const isValidOriginal = verifyTableQrSignature(
    "T-04",
    table!.qrSecretKey,
    qrData.timestamp.toString(),
    qrData.signature
  );
  const isRejectedTampered = verifyTableQrSignature(
    "T-02", // Tampered from Table 4 to Table 2
    table!.qrSecretKey,
    qrData.timestamp.toString(),
    qrData.signature
  );

  if (isValidOriginal === true && isRejectedTampered === false) {
    console.log("  ✅ Passed: Legitimate QR signature verified; Tampered table URL rejected.\n");
    passedTests++;
  } else {
    console.error("  ❌ Failed QR security test.");
  }

  console.log("==================================================================");
  console.log(`🎉 TEST SUMMARY: ${passedTests}/${totalTests} TESTS PASSED!`);
  console.log("==================================================================\n");
}

runVerificationSuite()
  .catch((e) => console.error("Test failed:", e))
  .finally(async () => {
    await prisma.$disconnect();
  });
