import prisma from "@/lib/prisma";
import { generateTableQrSignature } from "@/lib/security";
import { HomeWorkspace, type ConfiguredTableQR } from "@/components/HomeWorkspace";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [tables, restaurant] = await Promise.all([
    prisma.table.findMany({
      where: { isActive: true },
      orderBy: { tableNumber: "asc" },
    }),
    prisma.restaurant.findFirst(),
  ]);

  const configuredTables: ConfiguredTableQR[] = tables.map((table) => {
    const { timestamp, signature, path, fullUrl } = generateTableQrSignature(
      table.tableNumber,
      table.qrSecretKey
    );

    return {
      id: table.id,
      tableNumber: table.tableNumber,
      capacity: table.capacity,
      timestamp: String(timestamp),
      signature,
      path,
      fullUrl,
    };
  });

  return (
    <HomeWorkspace
      restaurantName={restaurant?.name || "The Spice Harbor & Coastal Grill"}
      restaurantTagline={restaurant?.tagline}
      tables={configuredTables}
    />
  );
}
