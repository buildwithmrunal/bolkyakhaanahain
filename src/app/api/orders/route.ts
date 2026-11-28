import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";

// Place a new order with atomic stock verification
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { tableNumber, sessionId, items } = body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: "Cart is empty" }, { status: 400 });
    }

    let session = null;
    if (sessionId) {
      session = await prisma.session.findUnique({ where: { id: sessionId } });
    } else if (tableNumber) {
      const table = await prisma.table.findFirst({
        where: { tableNumber },
        include: { sessions: { where: { status: "ACTIVE" }, take: 1 } },
      });
      session = table?.sessions[0];
    }

    if (!session) {
      return NextResponse.json({ error: "No active session found for table" }, { status: 404 });
    }

    // Atomic stock check and order placement in transaction
    const result = await prisma.$transaction(async (tx) => {
      // 1. Verify and reserve stock for each item
      for (const item of items) {
        const dish = await tx.menuItem.findUnique({
          where: { id: item.menuItemId },
          include: { variants: true },
        });

        if (!dish) {
          throw new Error(`Item ${item.menuItemId} does not exist`);
        }

        if (!dish.isAvailable || dish.stockQuantity < item.quantity) {
          // Fetch alternatives
          const alternatives = await tx.menuItem.findMany({
            where: {
              categoryId: dish.categoryId,
              isAvailable: true,
              stockQuantity: { gt: 0 },
              id: { not: dish.id },
            },
            include: { variants: true },
            take: 3,
          });

          return {
            outOfStock: true,
            dishName: dish.name,
            availableStock: dish.stockQuantity,
            alternatives: alternatives.map((a) => ({
              id: a.id,
              name: a.name,
              dietary: a.dietary,
              variants: a.variants,
            })),
          };
        }

        // Decrement stock
        await tx.menuItem.update({
          where: { id: dish.id },
          data: {
            stockQuantity: { decrement: item.quantity },
            isAvailable: dish.stockQuantity - item.quantity > 0,
          },
        });
      }

      // Count prior orders in this session
      const existingOrderCount = await tx.order.count({
        where: { sessionId: session.id },
      });

      // 2. Create the order
      const order = await tx.order.create({
        data: {
          sessionId: session.id,
          orderSeq: existingOrderCount + 1,
          status: "PLACED",
          items: {
            create: items.map((i: any) => ({
              menuItemId: i.menuItemId,
              portionVariantId: i.portionVariantId,
              quantity: i.quantity,
              unitPrice: i.unitPrice,
              totalPrice: i.unitPrice * i.quantity,
              customNotes: i.customNotes || null,
              status: "PLACED",
            })),
          },
        },
        include: {
          items: {
            include: {
              menuItem: true,
              portionVariant: true,
            },
          },
        },
      });

      return { outOfStock: false, order };
    });

    if (result.outOfStock) {
      return NextResponse.json(
        {
          error: "OUT_OF_STOCK",
          message: `${result.dishName} is currently out of stock`,
          dishName: result.dishName,
          availableStock: result.availableStock,
          alternatives: result.alternatives,
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      order: result.order,
      message: "Order placed successfully and sent to kitchen!",
    });
  } catch (error: any) {
    console.error("Order creation error:", error);
    return NextResponse.json({ error: error.message || "Failed to place order" }, { status: 500 });
  }
}
