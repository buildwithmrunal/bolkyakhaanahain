import { NextRequest, NextResponse } from "next/server";
import { authorizeTableSession } from "@/lib/sessionAuth";
import { publishRoomEvent } from "@/lib/livekitServer";
import { handlePlaceOrder } from "@/agent/tools";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { tableNumber, items, idempotencyKey } = body;

    const auth = await authorizeTableSession(req, tableNumber);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const result = await handlePlaceOrder(
      {
        sessionId: auth.session.sessionId,
        tableNumber: auth.session.tableNumber,
        restaurantId: auth.session.restaurantId,
        publishData: async (event) => {
          await publishRoomEvent(auth.session.livekitRoomName, event);
        },
      },
      Array.isArray(items) ? items : undefined,
      typeof idempotencyKey === "string" ? idempotencyKey : undefined
    );

    if (!result.success) {
      if ("outOfStock" in result && result.outOfStock) {
        return NextResponse.json(
          {
            error: "OUT_OF_STOCK",
            message: result.message,
            dishName: result.dishName,
            availableStock: result.availableStock,
            alternatives: result.alternatives,
          },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: result.message }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      order: result.order,
      duplicatePrevented: result.duplicatePrevented,
      message: result.message,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to place order";
    console.error("Order creation error:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
