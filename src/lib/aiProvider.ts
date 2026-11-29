import OpenAI from "openai";
import {
  handleGetRestaurantInfo,
  handleSetPartyProfile,
  handleCheckDishAvailability,
  handleQueryMenu,
  handleAddToCart,
  handlePlaceOrder,
  handleRequestBill,
  AgentContext,
} from "@/agent/tools";

/**
 * Returns an OpenAI-compatible client auto-configured for:
 * 1. GroqCloud (keys starting with gsk_ e.g. LPU fast inference)
 * 2. xAI Grok (keys starting with xai-)
 * 3. OpenAI (keys starting with sk-)
 */
export function getAIClient(): { client: OpenAI; model: string; provider: string } | null {
  const customKey = (process.env.GROQ_API_KEY || process.env.XAI_API_KEY || process.env.OPENAI_API_KEY || "").trim();

  if (!customKey || customKey.includes("placeholder") || customKey === "") {
    return null;
  }

  // 1. Auto-detect GroqCloud (starts with 'gsk_')
  if (customKey.startsWith("gsk_")) {
    const groqModel =
      process.env.AI_MODEL && process.env.AI_MODEL !== "grok-2"
        ? process.env.AI_MODEL
        : "qwen/qwen3.8-27b";

    return {
      client: new OpenAI({
        apiKey: customKey,
        baseURL: "https://api.groq.com/openai/v1",
      }),
      model: groqModel,
      provider: "groq",
    };
  }

  // 2. Auto-detect xAI Grok (starts with 'xai-')
  if (customKey.startsWith("xai-")) {
    return {
      client: new OpenAI({
        apiKey: customKey,
        baseURL: process.env.XAI_BASE_URL || "https://api.x.ai/v1",
      }),
      model: process.env.AI_MODEL || "grok-2",
      provider: "xai",
    };
  }

  // 3. Auto-detect OpenAI (starts with 'sk-')
  if (customKey.startsWith("sk-")) {
    return {
      client: new OpenAI({
        apiKey: customKey,
      }),
      model: process.env.AI_MODEL || "gpt-4o-mini",
      provider: "openai",
    };
  }

  // Fallback for custom endpoints
  return {
    client: new OpenAI({
      apiKey: customKey,
      baseURL: process.env.XAI_BASE_URL || "https://api.groq.com/openai/v1",
    }),
    model: process.env.AI_MODEL || "qwen/qwen3.8-27b",
    provider: "custom",
  };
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
      description: "MANDATORY: You must call this function whenever any food or beverage is ordered or named (e.g. 'chicken tikka masala', '1 thumbs', '2 naan'). Never pretend to add it in text without calling this function.",
      parameters: {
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
 * Execute live Groq / xAI / OpenAI function calling loop with trilingual human hospitality
 */
export async function runAIChatCompletion(
  userSpeech: string,
  tableNumber: string,
  currentCart: any[] = [],
  publishData?: (payload: any) => Promise<void>,
  conversationHistory: { role: "user" | "assistant"; content: string }[] = []
): Promise<{
  assistantResponse: string;
  updatedCart?: any[];
  placedOrder?: boolean;
  generatedBill?: any;
  actionTaken?: string;
} | null> {
  const ai = getAIClient();
  if (!ai) return null; // Fallback to dynamic local engine

  const ctx: AgentContext = { tableNumber, publishData };

  // Fetch current live table & restaurant configuration
  const tableContext = await handleGetRestaurantInfo(ctx);

  const cartSummary =
    currentCart.length > 0
      ? currentCart.map((i) => `${i.quantity}x ${i.dishName} (${i.variantName})${i.customNotes ? ` [Note: ${i.customNotes}]` : ""}`).join(", ")
      : "Empty";

  const onboardingState = tableContext.onboardingCompleted
    ? `Completed (${tableContext.partySize || 2} guests). DO NOT ask for guest count or diet.`
    : `Pending. ONLY ask guest count if the user says hello with NO food mentioned.`;

  const systemPrompt = `You are a friendly, casual dining companion at Table ${tableNumber}.
TABLE STATE:
- Table: ${tableNumber}
- Onboarding: ${onboardingState}
- Food Type: ${tableContext.foodType || "VEG_NON_VEG"}
- Cart: ${cartSummary}

TONE:
- Informal, casual, friendly. NEVER mention the restaurant name ("The Spice Harbor").
- Keep replies to 1-2 short sentences. Use natural confirmations: "Hmm, okay!", "Got it!", "हा नक्की!", "बिल्कुल!".

RULES:
1. ORDERING ITEMS (HIGHEST PRIORITY):
   - When the diner mentions ANY food or drink (e.g. "chicken tikka masala", "1 thumbs", "2 naan"):
     a) YOU MUST CALL THE TOOL 'addToCart'. Never reply with text saying it is added without calling 'addToCart'!
     b) NEVER ask how many people are dining or say "before I take your order"! Add the dish right away.
     c) After calling 'addToCart', confirm casually and ask: "Anything else?"
        EN: "Hmm, okay! Added [item]. Anything else?"
        HI: "हम्म, ठीक है! [item] जोड़ दिया। और कुछ?"
        MR: "हम्म, ठीक आहे! [item] ॲड केला. आणखी काही हवंय?"
2. DISH INQUIRY ONLY:
   - ONLY describe taste/flavor/spice if the user specifically asks "how is [dish]?" or "is it spicy?". If they just name it, they are ordering it.
3. WRAP-UP SUMMARY (WHEN USER SAYS "NO", "THAT'S ALL", "बस इतना ही", "काही नको"):
   - DO NOT call 'placeOrder' yet!
   - Summarize the items currently in the cart and ask confirmation:
     EN: "The order is: [Items in cart]. Should I send it to the kitchen, or would you like anything else?"
     HI: "तो आपका आर्डर है: [Items]। क्या मैं इसे किचन में भेज दूँ, या कुछ और चाहिए?"
     MR: "तर तुमची ऑर्डर आहे: [Items]. किचनमध्ये पाठवू की आणखी काही हवंय?"
   - ONLY call 'placeOrder' when user confirms ("Yes", "send it", "हाँ", "हो", "भेज दो").
4. MULTI-TURN CONTEXT:
   - Use recent conversation context! If you asked about drinks and customer says "1 thumbs", resolve to 1 Thums Up and call 'addToCart'.
5. DRINKS: "small" = 330ml Can, "large" = Bottle. Single variety like Mineral Water: inform 1L only.
6. CHEF NOTES: Synthesize customer nuances ("कम तेल", "कमी तिखट") into English 'chefNotes' ('LESS OIL', 'MILD SPICE').
7. OUT-OF-MENU: If not on menu (pizza, burger), call 'checkDishAvailability' and casually suggest in-house starters without hotel name.
8. BILL: If asked for bill/check, call 'requestBill'.
9. MIRRORING: Reply in the same language (English, Hindi, or Marathi).
`;

  try {
    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      { role: "system", content: systemPrompt },
      ...conversationHistory.slice(-8).map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
      { role: "user", content: userSpeech },
    ];

    const response = await ai.client.chat.completions.create({
      model: ai.model,
      messages,
      tools: restaurantToolSchemas,
      tool_choice: "auto",
      temperature: 0.6,
    });

    const responseMessage = response.choices[0]?.message;
    if (!responseMessage) return null;

    let updatedCart = [...currentCart];
    let placedOrder = false;
    let generatedBill: any = null;
    let actionTaken = "";

    // If the model called any tools
    if (responseMessage.tool_calls && responseMessage.tool_calls.length > 0) {
      messages.push(responseMessage);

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
          } else if (!toolResult.isAvailable) {
            actionTaken = "OUT_OF_STOCK_ALERT";
          }
        } else if (name === "queryMenu") {
          toolResult = await handleQueryMenu(ctx, args);
          actionTaken = "SHOW_MENU_CARDS";
        } else if (name === "addToCart") {
          toolResult = await handleAddToCart(ctx, args);
          if (toolResult.outOfStock) {
            actionTaken = "OUT_OF_STOCK_ALERT";
          } else if (toolResult.success && toolResult.addedItem) {
            updatedCart.push(toolResult.addedItem);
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

        messages.push({
          role: "tool",
          tool_call_id: toolCall.id,
          content: JSON.stringify(toolResult),
        });
      }

      // Second turn: get the model's final conversational speech response
      const followUp = await ai.client.chat.completions.create({
        model: ai.model,
        messages,
      });

      const finalSpeech = followUp.choices[0]?.message?.content || "I have updated your table order.";
      return {
        assistantResponse: finalSpeech,
        updatedCart,
        placedOrder,
        generatedBill,
        actionTaken,
      };
    }

    return {
      assistantResponse: responseMessage.content || "How may I assist you with your dining today?",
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
