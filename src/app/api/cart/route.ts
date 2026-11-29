import { NextRequest, NextResponse } from "next/server";
import { authorizeTableSession } from "@/lib/sessionAuth";
import { publishRoomEvent } from "@/lib/livekitServer";
import {
  getSessionCart,
  handleAddCartVariantById,
  handleAddToCart,
  handleRemoveFromCart,
  handleUpdateCartItem,
  type AgentContext,
} from "@/agent/tools";

export const dynamic = "force-dynamic";

function makeCtx(session: {
  sessionId: string;
  tableNumber: string;
  restaurantId: string;
  livekitRoomName: string | null;
}): AgentContext {
  return {
    sessionId: session.sessionId,
    tableNumber: session.tableNumber,
    restaurantId: session.restaurantId,
    publishData: async (event) => {
      await publishRoomEvent(session.livekitRoomName, event);
    },
  };
}

export async function GET(req: NextRequest) {
  const auth = await authorizeTableSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { cart, subTotal } = await getSessionCart(auth.session.sessionId);
  return NextResponse.json({ cart, subTotal });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const auth = await authorizeTableSession(req, body.tableNumber);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const ctx = makeCtx(auth.session);
    if (body.menuItemId && body.portionVariantId) {
      const result = await handleAddCartVariantById(ctx, {
        menuItemId: body.menuItemId,
        portionVariantId: body.portionVariantId,
        quantity: body.quantity,
        customNotes: body.customNotes,
      });
      return NextResponse.json(result, { status: result.success ? 200 : 400 });
    }

    const result = await handleAddToCart(ctx, body);
    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to update cart";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const auth = await authorizeTableSession(req, body.tableNumber);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const result = await handleUpdateCartItem(makeCtx(auth.session), {
      cartItemId: body.cartItemId,
      dishName: body.dishName,
      quantity: body.quantity,
      customNotes: body.customNotes,
    });
    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to update cart item";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const body = await req.json();
    const auth = await authorizeTableSession(req, body.tableNumber);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const result = await handleRemoveFromCart(makeCtx(auth.session), {
      dishName: body.dishName,
      quantity: body.quantity,
    });
    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to remove cart item";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
