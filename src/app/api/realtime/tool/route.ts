import { NextRequest, NextResponse } from "next/server";
import {
  handleGetRestaurantInfo,
  handleSetPartyProfile,
  handleCheckDishAvailability,
  handleQueryMenu,
  handleAddToCart,
  handleRemoveFromCart,
  handlePlaceOrder,
  handleRequestBill,
  AgentContext,
} from "@/agent/tools";

export const dynamic = "force-dynamic";

/**
 * Executes restaurant tool calls triggered by OpenAI Realtime over WebRTC.
 * Returns the sanitized execution result to send back to Nira, plus UI updates for the cart.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { name, callId, arguments: args, tableNumber, currentCart = [] } = body;

    if (!name) {
      return NextResponse.json({ error: "Tool name is required" }, { status: 400 });
    }

    const ctx: AgentContext = { tableNumber: tableNumber || "T-01" };
    let toolResult: any = {};
    let updatedCart = [...currentCart];
    let actionTaken = "";
    let placedOrder = false;
    let generatedBill: any = null;

    if (name === "getRestaurantInfo") {
      toolResult = await handleGetRestaurantInfo(ctx);
    } else if (name === "setPartyProfile") {
      toolResult = await handleSetPartyProfile(ctx, args);
      actionTaken = "PARTY_PROFILE_UPDATED";
    } else if (name === "checkDishAvailability") {
      toolResult = await handleCheckDishAvailability(ctx, args);
      if (!toolResult.inMenu) {
        actionTaken = "NOT_IN_MENU";
      } else if (!toolResult.isAvailable) {
        actionTaken = "OUT_OF_STOCK_ALERT";
      }
    } else if (name === "queryMenu") {
      toolResult = await handleQueryMenu(ctx, args);
      actionTaken = "SHOW_MENU_CARDS";
    } else if (name === "addToCart") {
      toolResult = await handleAddToCart(ctx, args);
      if (toolResult.outOfStock && (!toolResult.addedItems || toolResult.addedItems.length === 0)) {
        actionTaken = "OUT_OF_STOCK_ALERT";
      } else if (toolResult.success) {
        if (toolResult.addedItems && toolResult.addedItems.length > 0) {
          updatedCart.push(...toolResult.addedItems);
        } else if (toolResult.addedItem) {
          updatedCart.push(toolResult.addedItem);
        }
        actionTaken = "CART_UPDATED";
      }
    } else if (name === "removeFromCart") {
      toolResult = await handleRemoveFromCart(ctx, args, updatedCart);
      if (toolResult.success) {
        actionTaken = "CART_UPDATED";
      }
    } else if (name === "placeOrder") {
      toolResult = await handlePlaceOrder(ctx, updatedCart);
      if (toolResult.success) {
        placedOrder = true;
        updatedCart = [];
        actionTaken = "ORDER_PLACED";
      }
    } else if (name === "requestBill") {
      toolResult = await handleRequestBill(ctx);
      if (toolResult.success) {
        generatedBill = toolResult;
        actionTaken = "BILL_GENERATED";
      }
    }

    return NextResponse.json({
      success: true,
      callId,
      name,
      toolResult,
      updatedCart,
      placedOrder,
      generatedBill,
      actionTaken,
    });
  } catch (error: any) {
    console.error("Realtime tool execution error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to execute tool" },
      { status: 500 }
    );
  }
}
