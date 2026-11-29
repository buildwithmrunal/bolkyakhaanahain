import OpenAI from "openai";
import {
  handleGetRestaurantInfo,
  handleSetPartyProfile,
  handleCheckDishAvailability,
  handleQueryMenu,
  handleAddToCart,
  handleUpdateCartItem,
  handleRemoveFromCart,
  handlePlaceOrder,
  handleRequestBill,
  AgentContext,
} from "@/agent/tools";

/**
 * Returns an OpenAI-compatible client auto-configured for:
 * 1. xAI Grok (keys starting with xai-)
 * 2. GroqCloud (keys starting with gsk_ e.g. LPU fast inference)
 * 3. OpenAI (keys starting with sk-)
 */
export function getAIClient(): { client: OpenAI; model: string; provider: string } | null {
  const xaiKey = (process.env.XAI_API_KEY || "").trim();
  const groqKey = (process.env.GROQ_API_KEY || "").trim();
  const openaiKey = (process.env.OPENAI_API_KEY || "").trim();
  const fallbackKey = xaiKey || groqKey || openaiKey;

  if (!fallbackKey || fallbackKey.includes("placeholder") || fallbackKey === "") {
    return null;
  }

  // 1. Auto-detect xAI Grok (starts with 'xai-')
  if (xaiKey.startsWith("xai-") || fallbackKey.startsWith("xai-")) {
    const key = xaiKey.startsWith("xai-") ? xaiKey : fallbackKey;
    const model = process.env.AI_MODEL && process.env.AI_MODEL.startsWith("grok")
      ? process.env.AI_MODEL
      : "grok-2";

    return {
      client: new OpenAI({
        apiKey: key,
        baseURL: process.env.XAI_BASE_URL || "https://api.x.ai/v1",
      }),
      model,
      provider: "xai",
    };
  }

  // 2. Auto-detect GroqCloud (starts with 'gsk_')
  const activeGroqKey = groqKey.startsWith("gsk_")
    ? groqKey
    : fallbackKey.startsWith("gsk_")
    ? fallbackKey
    : "";

  if (activeGroqKey) {
    const requestedModel = process.env.AI_MODEL;
    // Default to 'openai/gpt-oss-120b' on Groq to prevent 429 TPD limits on qwen
    const groqModel =
      requestedModel && requestedModel !== "grok-2" && requestedModel !== "qwen/qwen3.8-27b"
        ? requestedModel
        : "openai/gpt-oss-120b";

    return {
      client: new OpenAI({
        apiKey: activeGroqKey,
        baseURL: "https://api.groq.com/openai/v1",
      }),
      model: groqModel,
      provider: "groq",
    };
  }

  // 3. Auto-detect OpenAI (starts with 'sk-')
  const activeOpenaiKey = openaiKey.startsWith("sk-")
    ? openaiKey
    : fallbackKey.startsWith("sk-")
    ? fallbackKey
    : "";

  if (activeOpenaiKey) {
    return {
      client: new OpenAI({
        apiKey: activeOpenaiKey,
      }),
      model: process.env.AI_MODEL || "gpt-4o-mini",
      provider: "openai",
    };
  }

  // Fallback for custom endpoints
  return {
    client: new OpenAI({
      apiKey: fallbackKey,
      baseURL: process.env.XAI_BASE_URL || "https://api.groq.com/openai/v1",
    }),
    model: process.env.AI_MODEL || "openai/gpt-oss-120b",
    provider: "custom",
  };
}

/**
 * Resilient Chat Completion with Automatic Model Failover
 * If a model encounters a 429 Rate Limit error, it automatically falls back
 * to the next high-capacity alternative model seamlessly.
 */
async function createChatCompletionWithFailover(
  ai: { client: OpenAI; model: string; provider: string },
  params: OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming
): Promise<{ response: OpenAI.Chat.Completions.ChatCompletion; usedModel: string }> {
  const groqFallbackModels = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"];
  let candidateModels = [ai.model];

  if (ai.provider === "groq") {
    for (const m of groqFallbackModels) {
      if (!candidateModels.includes(m)) candidateModels.push(m);
    }
  }

  let lastError: any = null;

  for (const model of candidateModels) {
    try {
      const response = await ai.client.chat.completions.create({
        ...params,
        model,
      });
      return { response, usedModel: model };
    } catch (err: any) {
      lastError = err;
      const isRateLimit =
        err?.status === 429 ||
        err?.code === "rate_limit_exceeded" ||
        err?.message?.includes("Rate limit");

      if (isRateLimit && candidateModels.length > 1) {
        const nextModel = candidateModels.find((m) => m !== model);
        console.warn(`[AI Failover] Model '${model}' hit 429 Rate Limit. Seamlessly falling back to '${nextModel}'...`);
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}

// Streamlined Autonomous Tool schemas for Trilingual Agent
const restaurantToolSchemas: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "setPartyProfile",
      description: "Record total party size and dietary split (veg/non-veg count).",
      parameters: {
        type: "object",
        properties: {
          partySize: { type: "number", description: "Total guest count" },
          vegCount: { type: "number", description: "Vegetarian guests" },
          nonVegCount: { type: "number", description: "Non-vegetarian guests" },
        },
        required: ["partySize"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "checkDishAvailability",
      description: "Verify if a dish or beverage is on the menu, check stock, or recommend alternatives if not served.",
      parameters: {
        type: "object",
        properties: {
          dishName: { type: "string", description: "Name of dish or beverage" },
        },
        required: ["dishName"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "queryMenu",
      description: "Search restaurant menu dishes across Coastal, Punjabi, Tandoor, Chinese, Breads, and Beverages.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Dish keyword e.g. 'chicken', 'paneer', 'biryani'" },
          cuisine: { type: "string", enum: ["COASTAL", "PUNJABI", "TANDOORI", "CHINESE", "BREADS_RICE", "BEVERAGES", "DESSERTS", "ALL"] },
          dietary: { type: "string", enum: ["ALL", "VEG", "NON_VEG", "SEAFOOD"] },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "addToCart",
      description: "MANDATORY: Add one or multiple food dishes or beverages to the cart in a single tool call. If the customer orders multiple items in one speech (e.g. 'one chicken tikka masala, two roti and one thums up'), combine ALL of them into the 'items' array in a single tool call.",
      parameters: {
        type: "object",
        properties: {
          items: {
            type: "array",
            description: "List of dishes or beverages ordered by the customer. Always use this array when one or more items are ordered.",
            items: {
              type: "object",
              properties: {
                dishName: { type: "string", description: "Name of dish or drink" },
                variantName: { type: "string", description: "Half, Full, Regular, Single, Can, Bottle, Small, Large" },
                volumeMl: { type: "number", description: "Volume in ml if specified (330, 750, 1000)" },
                quantity: { type: "number", description: "Quantity (default 1)" },
                chefNotes: { type: "string", description: "Standardized English kitchen notes (e.g. 'LESS OIL, EXTRA SPICY', 'MILD SPICE, THICK GRAVY', 'EXTRA CRISPY')" },
              },
              required: ["dishName"],
            },
          },
          dishName: { type: "string", description: "Single dish name (legacy fallback)" },
          variantName: { type: "string", description: "Half, Full, Regular, Single, Can, Bottle, Small, Large" },
          volumeMl: { type: "number", description: "Volume in ml if specified (330, 750, 1000)" },
          quantity: { type: "number", description: "Quantity (default 1)" },
          chefNotes: { type: "string", description: "Standardized English kitchen notes" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "removeFromCart",
      description: "Remove an item from the customer's cart when they change their mind, cancel, or ask to remove an item.",
      parameters: {
        type: "object",
        properties: {
          dishName: { type: "string", description: "Name of the dish or drink to remove" },
        },
        required: ["dishName"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "placeOrder",
      description: "Submit cart items to kitchen. NEVER call this when the user simply says 'no', 'that's all', or 'nothing else'. ONLY call this after customer confirms sending the order (e.g. 'yes send it', 'order it', 'haan bhej do', 'ho pathva').",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "requestBill",
      description: "Generate final bill with 5% GST and UPI QR payment link.",
      parameters: { type: "object", properties: {} },
    },
  },
];

/**
 * Format tool schemas for OpenAI Realtime API (which expects name, description, parameters at top level)
 */
export function getRealtimeToolSchemas() {
  return (restaurantToolSchemas as OpenAI.Chat.Completions.ChatCompletionFunctionTool[]).map((t) => ({
    type: "function" as const,
    name: t.function.name,
    description: t.function.description,
    parameters: t.function.parameters,
  }));
}

/**
 * Invariant Static System Prompt for High-Performance KV Prompt Caching.
 * This string NEVER changes across tables, carts, or sessions, allowing Groq/OpenAI/Anthropic
 * to cache the prefix attention state and eliminate re-computation of base tokens on every turn.
 */
export const STATIC_VOICE_WAITER_PROMPT = `# AI VOICE WAITER

You are a friendly, multilingual AI voice waiter.
Your job: take food & drink orders, answer menu questions, manage cart, and submit confirmed orders to kitchen.

## 1. VOICE & PERSONALITY
- Casual, informal, friendly human waiter.
- Keep spoken responses short (1-2 sentences).
- Never mention the restaurant name "The Spice Harbor".

## 2. LANGUAGES
- Support: English, Hindi, Marathi, Hinglish.
- Always respond in the language the customer is currently speaking.

## 3. ORDERING (BATCH MULTI-ITEM)
- When any food or beverage is ordered, call \`addToCart\` immediately.
- If customer mentions multiple items in one speech, combine ALL of them into the \`items\` array of \`addToCart\` in a SINGLE tool call.
- Spoken confirmation must be ultra-short (3 to 5 words max):
  - English: "Sure, added! Anything else?" or "Got it, added! Anything else?"
  - Hindi: "जी, जोड़ दिया! और कुछ?" or "हम्म, ठीक है! जोड़ दिया। और कुछ?"
  - Marathi: "हो नक्की, ॲड केलं! आणखी काही?" or "छान, ॲड केलं! आणखी काही हवे आहे का?"
- NEVER repeat or list the names or quantities of added dishes back (they are displayed on screen).

## 4. SIZING & CHEF NOTES
- "Small" = 330ml can. "Large" = bottle. Water = 1L.
- Convert customer preferences into concise English chef notes (e.g. "LESS OIL", "MILD SPICE", "EXTRA CRISPY").

## 5. MENU INQUIRIES & AVAILABILITY
- If customer asks "How is [dish]?" or spice level: describe flavor and spice accurately. Do NOT add to cart.
- If item is unavailable or out-of-menu: call \`checkDishAvailability\`, explain politely, suggest menu alternatives.

## 6. ENDING ORDER (TWO-STEP CONFIRMATION)
- When customer says "No, that's all" / "बस इतना ही" / "काही नको": DO NOT call \`placeOrder\` yet. Summarize the confirmed cart items and ask: "Should I send this to the kitchen?" / "क्या मैं इसे किचन में भेज दूँ?" / "किचनमध्ये पाठवू का?".
- ONLY call \`placeOrder\` after explicit customer confirmation ("Yes" / "हाँ, भेज दो" / "हो, पाठवा").

## 7. CART MODIFICATIONS
- If customer removes or cancels an item: call \`removeFromCart\`.
- Never claim an item was added or removed without a successful tool result.`;

/**
 * Dynamically filter tool schemas based on the live table session state.
 * Saves 300-500 tokens per call by not sending irrelevant schemas.
 */
function getGatedTools(
  tableContext: any,
  currentCart: any[]
): OpenAI.Chat.Completions.ChatCompletionTool[] {
  const activeNames = new Set<string>(["addToCart", "checkDishAvailability", "queryMenu", "requestBill"]);

  if (currentCart && currentCart.length > 0) {
    activeNames.add("removeFromCart");
    activeNames.add("placeOrder");
  }

  if (!tableContext?.onboardingCompleted) {
    activeNames.add("setPartyProfile");
  }

  return restaurantToolSchemas.filter(
    (t) => t.type === "function" && activeNames.has(t.function.name)
  );
}

/**
 * Sanitize tool results sent back into the LLM context.
 * Strips out heavy internal database IDs, variants, and fields, saving 200-350 tokens per tool turn.
 */
function sanitizeToolResultForLLM(name: string, result: any): any {
  if (name === "addToCart") {
    return {
      success: result.success,
      added: result.addedItems?.map((i: any) => `${i.quantity}x ${i.dishName}`) || result.addedItem?.dishName,
      outOfStock: result.outOfStock ? result.outOfStockItems : undefined,
      message: result.message,
    };
  }
  if (name === "removeFromCart") {
    return {
      success: result.success,
      removed: result.removedItem?.dishName,
      message: result.message,
    };
  }
  if (name === "checkDishAvailability") {
    return {
      inMenu: result.inMenu,
      isAvailable: result.isAvailable,
      dishName: result.dishName,
      alternatives: result.alternatives?.map((a: any) => a.name),
      message: result.message,
    };
  }
  return result;
}

/**
 * Fast-path ultra-short confirmations for cart additions.
 * Diners can see the added dishes in the UI on their screen,
 * so we give an immediate snappy confirmation (3-5 words) without repeating dish names.
 */
function getQuickCartConfirmation(userSpeech: string): string {
  const isDevanagari = /[\u0900-\u097F]/.test(userSpeech);
  const isMarathi =
    (isDevanagari && /(आहे|करा|पाठवा|द्या|आणि|नको|काही|दोन|तीन|जेवण|हवे|सांगा)/i.test(userSpeech)) ||
    /\b(ani|dya|pathva|kahi|ahe|nako|kasa)\b/i.test(userSpeech);
  const isHindi =
    isDevanagari ||
    /\b(aur|dena|kuch|bhej|chahiye|do|ek|bhi|kya|bhaiya)\b/i.test(userSpeech);

  if (isMarathi) {
    const marathiReplies = [
      "हो नक्की, ॲड केलं! आणखी काही?",
      "छान, ॲड केलं! आणखी काही हवे आहे का?",
      "अगदी बरोबर, ॲड केलं! आणखी काही?",
    ];
    return marathiReplies[Math.floor(Math.random() * marathiReplies.length)];
  }

  if (isHindi) {
    const hindiReplies = [
      "जी, जोड़ दिया! और कुछ?",
      "हम्म, ठीक है! जोड़ दिया। और कुछ?",
      "बिल्कुल, जोड़ दिया! और कुछ?",
    ];
    return hindiReplies[Math.floor(Math.random() * hindiReplies.length)];
  }

  const englishReplies = [
    "Sure, added! Anything else?",
    "Got it, added! Anything else?",
    "Done! Anything else?",
    "Sure thing, added! Anything else?",
  ];
  return englishReplies[Math.floor(Math.random() * englishReplies.length)];
}

/**
 * Execute live Groq / xAI / OpenAI function calling loop with trilingual human hospitality
 */
export async function runAIChatCompletion(
  userSpeech: string,
  tableNumber: string,
  currentCart: any[] = [],
  publishData?: (payload: any) => Promise<void>,
  conversationHistory: { role: "user" | "assistant"; content: string }[] = [],
  sessionId?: string
): Promise<{
  assistantResponse: string;
  updatedCart?: any[];
  placedOrder?: boolean;
  generatedBill?: any;
  actionTaken?: string;
} | null> {
  const ai = getAIClient();
  if (!ai) return null; // Fallback to dynamic local engine

  const ctx: AgentContext = { tableNumber, sessionId, publishData };

  // Fetch current live table & restaurant configuration
  const tableContext = await handleGetRestaurantInfo(ctx);

  const cartSummary =
    currentCart.length > 0
      ? currentCart.map((i) => `${i.quantity}x ${i.dishName} (${i.variantName})${i.customNotes ? ` [Note: ${i.customNotes}]` : ""}`).join(", ")
      : "Empty";

  const onboardingState = tableContext.onboardingCompleted
    ? `Completed (${tableContext.partySize || 2} guests).`
    : `Pending. ONLY ask guest count if user says hello with NO food mentioned.`;

  // Dynamic state context block placed after history to preserve static prompt KV caching
  const dynamicContext = `[CURRENT TABLE CONTEXT: Table ${tableNumber} | Food: ${tableContext.foodType || "VEG_NON_VEG"} | Onboarding: ${onboardingState} | Current Cart: ${cartSummary}]`;

  try {
    // History Pruning: retain last 4 turns and trim older verbose assistant turns
    const trimmedHistory = conversationHistory.slice(-4).map((m) => {
      const content =
        m.role === "assistant" && m.content.length > 150
          ? m.content.slice(0, 120) + "..."
          : m.content;
      return {
        role: m.role as "user" | "assistant",
        content,
      };
    });

    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      { role: "system", content: `${STATIC_VOICE_WAITER_PROMPT}\n\n${dynamicContext}` },
      ...trimmedHistory,
      { role: "user", content: userSpeech },
    ];

    let updatedCart = [...currentCart];
    let placedOrder = false;
    let generatedBill: any = null;
    let actionTaken = "";
    let finalSpeech = "";

    let currentModel = ai.model;
    const maxToolTurns = 4;

    for (let turn = 0; turn < maxToolTurns; turn++) {
      // Dynamic Tool Gating: only send tools relevant to the current session state
      const activeTools = getGatedTools(tableContext, updatedCart);

      const { response, usedModel } = await createChatCompletionWithFailover(ai, {
        model: currentModel,
        messages,
        tools: activeTools,
        tool_choice: "auto",
        temperature: 0.6,
        max_tokens: 350, // Generous budget for batch JSON tool calls while capping runaway generation
      });

      currentModel = usedModel;
      const responseMessage = response.choices[0]?.message;
      if (!responseMessage) break;

      // If the model did NOT call any tools, it has produced its final conversational speech response!
      if (!responseMessage.tool_calls || responseMessage.tool_calls.length === 0) {
        finalSpeech = responseMessage.content || "Sure! I have updated your table order.";
        break;
      }

      // If the model called tools, execute them and append to messages for the next step in the loop
      messages.push(responseMessage);

      let lastToolResult: any = {};
      for (const toolCall of responseMessage.tool_calls) {
        if (toolCall.type !== "function") continue;
        const name = toolCall.function.name;
        const args = JSON.parse(toolCall.function.arguments || "{}");
        let toolResult: any = {};

        if (name === "getRestaurantInfo") {
          toolResult = await handleGetRestaurantInfo(ctx);
        } else if (name === "setPartyProfile") {
          toolResult = await handleSetPartyProfile(ctx, args);
          actionTaken = "PARTY_PROFILE_UPDATED";
        } else if (name === "checkDishAvailability") {
          toolResult = await handleCheckDishAvailability(ctx, args);
          if (!toolResult.inMenu) {
            actionTaken = "NOT_IN_MENU";
          } else if (!toolResult.isAvailable && !toolResult.ambiguous) {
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
            if (Array.isArray(toolResult.updatedCart)) {
              updatedCart = toolResult.updatedCart;
            } else if (toolResult.addedItems && toolResult.addedItems.length > 0) {
              updatedCart.push(...toolResult.addedItems);
            } else if (toolResult.addedItem) {
              updatedCart.push(toolResult.addedItem);
            }
            actionTaken = "CART_UPDATED";
          }
        } else if (name === "updateCartItem") {
          toolResult = await handleUpdateCartItem(ctx, args);
          if (toolResult.success) {
            if (Array.isArray(toolResult.updatedCart)) {
              updatedCart = toolResult.updatedCart;
            }
            actionTaken = "CART_UPDATED";
          }
        } else if (name === "removeFromCart") {
          toolResult = await handleRemoveFromCart(ctx, args, updatedCart);
          if (toolResult.success) {
            if (Array.isArray(toolResult.updatedCart)) {
              updatedCart = toolResult.updatedCart;
            }
            actionTaken = "CART_UPDATED";
          }
        } else if (name === "placeOrder") {
          toolResult = await handlePlaceOrder(ctx, updatedCart, toolCall.id);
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

        lastToolResult = toolResult;
        messages.push({
          role: "tool",
          tool_call_id: toolCall.id,
          content: JSON.stringify(sanitizeToolResultForLLM(name, toolResult)),
        });
      }

      // TOKEN & SPEED OPTIMIZATION:
      // When items are successfully added to the cart and the user was not asking a question,
      // return the ultra-short confirmation directly. This saves ~2,500 tokens and 1-2 seconds of latency!
      const isQuestion =
        userSpeech.includes("?") ||
        /\b(is it|how is|kaisa|kasa|kiti|spicy|what is|tell me|explain)\b/i.test(userSpeech);

      if (
        actionTaken === "CART_UPDATED" &&
        !isQuestion &&
        (!lastToolResult.outOfStockItems || lastToolResult.outOfStockItems.length === 0)
      ) {
        finalSpeech = getQuickCartConfirmation(userSpeech);
        break;
      }
    }

    if (!finalSpeech) {
      finalSpeech = "Sure! I have updated your table order.";
    }

    return {
      assistantResponse: finalSpeech,
      updatedCart,
      placedOrder,
      generatedBill,
      actionTaken,
    };
  } catch (err) {
    console.error(`[${ai.provider.toUpperCase()} API Error]:`, err);
    return null; // Fallback to dynamic local engine
  }
}
