import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

// Waiter and Kitchen Management API
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const pin = searchParams.get("pin");
    const expectedPin = process.env.STAFF_PIN || "1234";

    if (pin !== expectedPin) {
      return NextResponse.json({ error: "Invalid staff security PIN" }, { status: 401 });
    }

    const tables = await prisma.table.findMany({
      orderBy: { tableNumber: "asc" },
      include: {
        sessions: {
          where: { status: "ACTIVE" },
          orderBy: { createdAt: "desc" },
          take: 1,
          include: {
            orders: {
              orderBy: { createdAt: "desc" },
              include: {
                items: {
                  include: {
                    menuItem: true,
                    portionVariant: true,
                  },
                },
              },
            },
            bills: true,
          },
        },
      },
    });

    const formattedTables = tables.map((t) => {
      const activeSession = t.sessions[0];
      const orders = activeSession?.orders || [];
      const allItems = orders.flatMap((o) => o.items);
      const bills = activeSession?.bills || [];
      const hasUnpaidBill = bills.some((b) => b.paymentStatus === "UNPAID");

      let status = "IDLE";
      if (hasUnpaidBill) status = "BILL_REQUESTED";
      else if (allItems.some((i) => i.status === "SERVING_NOW")) status = "SERVING";
      else if (allItems.some((i) => i.status === "PLACED" || i.status === "PREPARING")) status = "PREPARING";
      else if (allItems.length > 0) status = "ACTIVE";

      return {
        id: t.id,
        tableNumber: t.tableNumber,
        capacity: t.capacity,
        status,
        session: activeSession
          ? {
              id: activeSession.id,
              createdAt: activeSession.createdAt,
              ordersCount: orders.length,
              itemsCount: allItems.length,
              totalAmount: bills[0]?.totalAmount || allItems.reduce((s, i) => s + i.totalPrice, 0),
              orders,
              bills,
            }
          : null,
      };
    });

    return NextResponse.json({ tables: formattedTables });
  } catch (error) {
    console.error("Staff fetch error:", error);
    return NextResponse.json({ error: "Failed to fetch staff portal data" }, { status: 500 });
  }
}

// Update order item status (e.g. mark "SERVING_NOW" or "SERVED")
export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { itemId, status, billId, markBillPaid } = body;

    if (billId && markBillPaid) {
      const updatedBill = await prisma.bill.update({
        where: { id: billId },
        data: {
          paymentStatus: "PAID",
          paidAt: new Date(),
          paymentMethod: body.paymentMethod || "UPI",
        },
      });

      return NextResponse.json({ success: true, bill: updatedBill });
    }

    if (!itemId || !status) {
      return NextResponse.json({ error: "itemId and status required" }, { status: 400 });
    }

    const updatedItem = await prisma.orderItem.update({
      where: { id: itemId },
      data: {
        status,
        ...(status === "SERVING_NOW" || status === "SERVED" ? { servedAt: new Date() } : {}),
      },
      include: {
        menuItem: true,
        portionVariant: true,
        order: {
          include: {
            session: {
              include: { table: true },
            },
          },
        },
      },
    });

    return NextResponse.json({
      success: true,
      item: {
        id: updatedItem.id,
        status: updatedItem.status,
        dishName: updatedItem.menuItem.name,
        variantName: updatedItem.portionVariant.variantName,
        tableNumber: updatedItem.order.session.table.tableNumber,
        servedAt: updatedItem.servedAt,
      },
      message: `Item marked as ${status}`,
    });
  } catch (error) {
    console.error("Status update error:", error);
    return NextResponse.json({ error: "Failed to update item status" }, { status: 500 });
  }
}
