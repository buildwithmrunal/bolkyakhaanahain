import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const cuisine = searchParams.get("cuisine");
    const dietary = searchParams.get("dietary");
    const query = searchParams.get("q")?.toLowerCase();
    const inStockOnly = searchParams.get("inStock") === "true";

    const categories = await prisma.category.findMany({
      orderBy: { displayOrder: "asc" },
      include: {
        items: {
          where: {
            ...(cuisine && cuisine !== "ALL" ? { cuisine } : {}),
            ...(dietary && dietary !== "ALL" ? { dietary } : {}),
            ...(inStockOnly ? { isAvailable: true, stockQuantity: { gt: 0 } } : {}),
          },
          include: {
            variants: true,
          },
        },
      },
    });

    let allItems = categories.flatMap((cat) =>
      cat.items.map((item) => ({
        ...item,
        categoryName: cat.name,
      }))
    );

    if (query) {
      allItems = allItems.filter(
        (item) =>
          item.name.toLowerCase().includes(query) ||
          item.description.toLowerCase().includes(query) ||
          item.tags.toLowerCase().includes(query)
      );
    }

    return NextResponse.json({
      categories: categories.map((cat) => ({
        id: cat.id,
        name: cat.name,
        cuisine: cat.cuisine,
      })),
      items: allItems,
      totalCount: allItems.length,
    });
  } catch (error) {
    console.error("Menu fetch error:", error);
    return NextResponse.json({ error: "Failed to fetch menu" }, { status: 500 });
  }
}
