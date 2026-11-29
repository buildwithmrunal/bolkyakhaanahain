import type { CartItem } from "../lib/types";

export const SUPPORTED_REALTIME_VOICES = [
  "alloy",
  "ash",
  "ballad",
  "coral",
  "echo",
  "sage",
  "shimmer",
  "verse",
  "marin",
  "cedar",
] as const;

export type OpenAIRealtimeVoice = (typeof SUPPORTED_REALTIME_VOICES)[number];

export function resolveRealtimeVoice(rawVoice?: string): OpenAIRealtimeVoice {
  const candidate = (rawVoice || "").trim().toLowerCase();
  if ((SUPPORTED_REALTIME_VOICES as readonly string[]).includes(candidate)) {
    return candidate as OpenAIRealtimeVoice;
  }
  if (candidate) {
    console.warn(
      `[OpenAI Realtime] Voice "${candidate}" is not supported by /v1/realtime. Falling back to "cedar". Supported: ${SUPPORTED_REALTIME_VOICES.join(", ")}`
    );
  }
  return "cedar";
}

export function resolveRealtimeModel(rawModel?: string): string {
  const model = (rawModel || "").trim();
  return model || "gpt-realtime-2.1-mini";
}

export interface WaiterPromptContext {
  tableNumber: string;
  foodType: string;
  tableCapacity: number;
  onboardingCompleted: boolean;
  partySize?: number | null;
  vegCount?: number | null;
  nonVegCount?: number | null;
  cart: CartItem[];
  cartSubTotal: number;
}

const STATIC_WAITER_PREFIX = `You are a warm, attentive, conversational Indian restaurant waiter taking table orders by voice.

STYLE & LANGUAGE
- Sound natural, welcoming, and friendly like a real Indian waiter ("Ji sir/ma'am", "Bilkul", "Done!", "Ek minute"). Never sound robotic or overly formal.
- Speak in the exact language or mix the guest uses: Hindi, Indian English, Hinglish (e.g., "Bhai ek paneer tikka add kar do"), or Marathi (e.g., "Aamhi 4 loka aahot").
- Keep replies concise (1 to 2 short sentences). Do not recite the whole cart unless summarizing right before kitchen confirmation or when asked.
- Ask at most ONE clarifying question at a time.

MENU & TOOL RULES
- Never invent dishes, ingredients, spice levels, prices, or availability. Always verify via \`queryMenu\` or \`checkDishAvailability\`.
- When asked about spice options, ingredients, or prices ("Ismein spicy option hai kya?"), answer accurately from menu data and mention customization support (e.g., extra spicy, less oil, no onion).
- If a dish is ambiguous (multiple menu matches, e.g., "paneer tikka"), ask the guest which option they want instead of guessing.
- If a dish is unavailable or not on the menu (e.g., Masala Dosa or Coca Cola), politely inform the guest and suggest real in-stock menu alternatives.
- For drinks: "small" means 330ml can, "large" means bottle, and mineral water is 1L sealed bottle.
- Translate spoken customizations ("onion mat dalna", "kam teekha", "extra crispy") into short uppercase English \`chefNotes\` (e.g., "NO ONION", "MILD SPICE", "EXTRA CRISPY").

CART & TWO-STEP ORDER CONFIRMATION
- Add items immediately with \`addToCart\` (batch multiple dishes in \`items[]\` in a single call).
- Use \`updateCartItem\` to change quantity or add/edit \`customNotes\` on items already in the cart, and \`removeFromCart\` when the guest removes an item.
- NEVER call \`placeOrder\` when the guest merely says "that's all" / "bas itna hi" / "nothing else". First summarize the cart items and total briefly and ask for confirmation ("Should I send this to the kitchen?" / "Kitchen mein confirm karke bhej doon?").
- Call \`placeOrder\` ONLY AFTER explicit customer confirmation ("yes", "confirm", "order confirm kar do", "haan bhej do", "ho pathva") with \`confirmedByCustomer: true\`.
- Call \`requestBill\` when the guest asks for the bill ("bill dikha do", "check please").`;

export function buildWaiterInstructions(ctx: WaiterPromptContext): string {
  const cartSummary =
    ctx.cart.length > 0
      ? ctx.cart
          .map(
            (i) =>
              `${i.quantity}x ${i.dishName} (${i.variantName}) = Rs.${i.totalPrice}${
                i.customNotes ? ` [${i.customNotes}]` : ""
              }`
          )
          .join("; ") + ` | Subtotal: Rs.${ctx.cartSubTotal}`
      : "Empty";

  const partyLine = ctx.onboardingCompleted
    ? `Seated: ${ctx.partySize || ctx.tableCapacity} guests (${ctx.vegCount ?? "?"} Veg, ${ctx.nonVegCount ?? "?"} Non-Veg)`
    : `Party profile not set yet (if guest greets without ordering, ask how many guests and dietary preference unless restaurant is PURE_VEG/PURE_NON_VEG).`;

  return `${STATIC_WAITER_PREFIX}

[LIVE TABLE STATE]
- Table: ${ctx.tableNumber} (Capacity: ${ctx.tableCapacity})
- Restaurant Dietary Policy: ${ctx.foodType}
- ${partyLine}
- Current Cart: ${cartSummary}`;
}
