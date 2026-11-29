import type { BillDTO, CartItem, MenuItemDTO, OrderDTO } from "./types";

export const UI_EVENT_TOPIC = "bolkya.ui.events";
export const CLIENT_SYNC_TOPIC = "bolkya.client.sync";

/**
 * Deterministic, session-isolated LiveKit room name for a dining table session.
 */
export function getTableRoomName(tableNumber: string, sessionId: string): string {
  const safeTable = tableNumber.replace(/[^a-zA-Z0-9_-]/g, "");
  const shortSession = sessionId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 12);
  return `table-${safeTable}-${shortSession}`;
}

export type AgentVoiceState = "idle" | "listening" | "thinking" | "speaking";

export type BolkyaRealtimeEvent =
  | {
      type: "CART_UPDATED";
      sessionId: string;
      cart: CartItem[];
      subTotal: number;
      ts: number;
    }
  | {
      type: "ITEM_ADDED";
      sessionId: string;
      items: CartItem[];
      ts: number;
    }
  | {
      type: "ITEM_REMOVED";
      sessionId: string;
      menuItemId: string;
      dishName: string;
      ts: number;
    }
  | {
      type: "ORDER_PLACED";
      sessionId: string;
      order: OrderDTO;
      ts: number;
    }
  | {
      type: "BILL_REQUESTED";
      sessionId: string;
      bill: BillDTO;
      snapshot: Record<string, unknown>;
      ts: number;
    }
  | {
      type: "AGENT_STATE_CHANGED";
      state: AgentVoiceState;
      ts: number;
    }
  | {
      type: "TOOL_EXECUTION_STARTED";
      callId: string;
      toolName: string;
      ts: number;
    }
  | {
      type: "TOOL_EXECUTION_COMPLETED";
      callId: string;
      toolName: string;
      summary?: string;
      ts: number;
    }
  | {
      type: "TOOL_EXECUTION_FAILED";
      callId: string;
      toolName: string;
      error: string;
      ts: number;
    }
  | {
      type: "MENU_CARDS_SHOWN";
      title: string;
      items: MenuItemDTO[];
      ts: number;
    }
  | {
      type: "OUT_OF_STOCK_ALERT";
      requestedItem: string;
      alternatives: MenuItemDTO[];
      ts: number;
    }
  | {
      type: "PARTY_PROFILE_UPDATED";
      sessionId: string;
      partySize: number;
      vegCount?: number | null;
      nonVegCount?: number | null;
      ts: number;
    }
  | {
      type: "ITEM_SERVING_NOW";
      orderItemId: string;
      dishName: string;
      variantName?: string;
      status: string;
      ts: number;
    }
  | {
      type: "BILL_PAID";
      billId: string;
      ts: number;
    }
  | {
      type: "SESSION_IDLE_CLOSED";
      reason: string;
      message: string;
      ts: number;
    };

export type ClientSyncEvent =
  | {
      type: "CART_SYNC";
      source: "ui";
      summary: string;
      ts: number;
    }
  | {
      type: "USER_TEXT";
      text: string;
      ts: number;
    };
