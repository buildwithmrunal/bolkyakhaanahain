import { generateTableQrSignature } from "../src/lib/security";
import prisma from "../src/lib/prisma";

async function main() {
  const tables = await prisma.table.findMany({
    orderBy: { tableNumber: "asc" },
  });

  console.log("\n==================================================================");
  console.log("🎟️ RESTAURANT TABLE QR CODES & ACCESS URLS (Ready for Testing)");
  console.log("==================================================================\n");

  for (const table of tables) {
    const { signature, timestamp, fullUrl } = generateTableQrSignature(
      table.tableNumber,
      table.qrSecretKey
    );

    console.log(`📍 Table: ${table.tableNumber} (Capacity: ${table.capacity} guests)`);
    console.log(`   URL: ${fullUrl}`);
    console.log(`   Direct Path: /table/${table.tableNumber}?t=${timestamp}&sig=${signature}\n`);
  }

  console.log("💡 Tip: Click or open any of the above URLs in your browser to start a table session.");
  console.log("==================================================================\n");
}

main().finally(async () => {
  await prisma.$disconnect();
});
