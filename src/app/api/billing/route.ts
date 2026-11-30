import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { SESSION_COOKIE_NAME } from "@/lib/security";
import { authorizeTableSession } from "@/lib/sessionAuth";
import { publishRoomEvent } from "@/lib/livekitServer";
import { handleRequestBill } from "@/agent/tools";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { tableNumber } = body;

    const auth = await authorizeTableSession(req, tableNumber);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const result = await handleRequestBill({
      sessionId: auth.session.sessionId,
      tableNumber: auth.session.tableNumber,
      restaurantId: auth.session.restaurantId,
      publishData: async (event) => {
        void publishRoomEvent(auth.session.livekitRoomName, event);
      },
    });

    if (!result.success) {
      return NextResponse.json({ error: result.message }, { status: 400 });
    }

    return NextResponse.json({
      bill: result.bill,
      snapshot: result.snapshot,
      upiIntentUri: result.upiIntentUri,
    });
  } catch (error) {
    console.error("Billing generation error:", error);
    return NextResponse.json({ error: "Failed to generate bill" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { tableNumber, billId, paymentMethod } = body;

    const auth = await authorizeTableSession(req, tableNumber);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const paidAt = new Date();
    const method = typeof paymentMethod === "string" && paymentMethod ? paymentMethod : "UPI";

    const settledBill = await prisma.$transaction(
      async (tx) => {
        const targetBill = billId
          ? await tx.bill.findFirst({
              where: { id: billId, sessionId: auth.session.sessionId },
            })
          : await tx.bill.findFirst({
              where: { sessionId: auth.session.sessionId, paymentStatus: "UNPAID" },
              orderBy: { createdAt: "desc" },
            });

        let updatedBill = null;
        if (targetBill) {
          updatedBill = await tx.bill.update({
            where: { id: targetBill.id },
            data: {
              paymentStatus: "PAID",
              paymentMethod: method,
              paidAt,
            },
          });
        }

        await tx.cartItem.deleteMany({
          where: { sessionId: auth.session.sessionId },
        });

        await tx.session.update({
          where: { id: auth.session.sessionId },
          data: {
            status: "CLOSED",
            closedAt: paidAt,
          },
        });

        return updatedBill;
      },
      { maxWait: 10000, timeout: 20000 }
    );

    if (settledBill) {
      void publishRoomEvent(auth.session.livekitRoomName, {
        type: "BILL_PAID",
        billId: settledBill.id,
        ts: Date.now(),
      });
    }

    const response = NextResponse.json({
      success: true,
      bill: settledBill,
      sessionClosed: true,
    });
    response.cookies.delete(SESSION_COOKIE_NAME);
    return response;
  } catch (error) {
    console.error("Bill settlement error:", error);
    return NextResponse.json({ error: "Failed to settle bill" }, { status: 500 });
  }
}
