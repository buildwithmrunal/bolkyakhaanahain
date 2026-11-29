import { NextRequest, NextResponse } from "next/server";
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
        await publishRoomEvent(auth.session.livekitRoomName, event);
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
