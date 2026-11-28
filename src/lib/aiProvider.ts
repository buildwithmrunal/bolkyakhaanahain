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

// Full Autonomous Tool schemas for Trilingual Agent
const restaurantToolSchemas: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "getRestaurantInfo",
      description: "Fetch restaurant identity, dietary classification (VEG_NON_VEG, PURE_VEG, PURE_NON_VEG), and table onboarding status.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "setPartyProfile",
      description: "Record total party size and dietary split (number of veg and non-veg guests) for the table session.",
      parameters: {
        type: "object",
        properties: {
          partySize: { type: "number", description: "Total number of guests dining at the table" },
          vegCount: { type: "number", description: "Number of vegetarian diners" },
          nonVegCount: { type: "number", description: "Number of non-vegetarian diners" },
        },
        required: ["partySize"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "checkDishAvailability",
      description: "Verify if a dish or drink is on the menu, check stock level, portion variants, volume in ml, or get top in-house recommendations if not served.",
      parameters: {
        type: "object",
        properties: {
          dishName: { type: "string", description: "Name of the dish or drink e.g. 'Pizza', 'Coca Cola', 'Thums Up', 'Mineral Water', 'Biryani'" },
        },
        required: ["dishName"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "queryMenu",
      description: "Search restaurant menu dishes across Coastal, Punjabi, Tandoor, Chinese, Rice, Breads, and Beverages. Balances dishes for groups based on veg and non-veg counts.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Dish keyword e.g. 'chicken', 'paneer', 'biryani', 'curry'" },
          cuisine: { type: "string", enum: ["COASTAL", "PUNJABI", "TANDOORI", "CHINESE", "BREADS_RICE", "BEVERAGES", "DESSERTS", "ALL"] },
          dietary: { type: "string", enum: ["ALL", "VEG", "NON_VEG", "SEAFOOD"] },
          numberOfPeople: { type: "number", description: "Number of diners in the party to calculate portion requirements" },
          vegCount: { type: "number", description: "Number of vegetarian guests" },
          nonVegCount: { type: "number", description: "Number of non-vegetarian guests" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "addToCart",
      description: "Add a dish or beverage to the customer's table cart. Supports semantic beverage sizing (Can, Bottle, 330ml, 750ml) and synthesized chef kitchen notes.",
      parameters: {
        type: "object",
        properties: {
          dishName: { type: "string", description: "Name of the dish or beverage to add" },
          variantName: { type: "string", description: "Half, Full, Regular, Single, Can, Bottle, Small, Large" },
          volumeMl: { type: "number", description: "Volume in ml if specified (e.g. 330, 750, 1000)" },
          quantity: { type: "number", description: "Quantity of the dish (default 1)" },
          chefNotes: { type: "string", description: "Professional standardized kitchen instructions in English synthesized from customer nuances (e.g. 'LESS OIL, EXTRA SPICY', 'MILD SPICE, THICK GRAVY', 'EXTRA CRISPY')" },
        },
        required: ["dishName"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "placeOrder",
      description: "Submit all items currently in cart to the kitchen for preparation.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "requestBill",
      description: "Generate final restaurant bill with 5% GST and UPI payment link.",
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
  publishData?: (payload: any) => Promise<void>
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
      ? `Current items in cart for Table ${tableNumber}: ${currentCart.map((i) => `${i.quantity}x ${i.dishName} (${i.variantName})${i.customNotes ? ` [Note: ${i.customNotes}]` : ""}`).join(", ")}.`
      : `Table ${tableNumber} currently has an empty cart.`;

  const systemPrompt = `
You are the master dining host at 'The Spice Harbor & Coastal Grill', attending to guests at Table ${tableNumber}.

RESTAURANT PROFILE:
- Establishment: ${tableContext.restaurantName || "The Spice Harbor"}
- Dietary Classification: ${tableContext.foodType || "VEG_NON_VEG"} (VEG_NON_VEG serves both veg and non-veg; PURE_VEG serves strictly vegetarian; PURE_NON_VEG serves strictly non-vegetarian)
- Current Onboarding Status: ${tableContext.onboardingCompleted ? "COMPLETED" : "PENDING"}
- Party Profile: ${tableContext.partySize ? `${tableContext.partySize} guests (${tableContext.vegCount || 0} Veg, ${tableContext.nonVegCount || 0} Non-Veg)` : "Not yet provided"}

TRILINGUAL CAPABILITY & LANGUAGE MIRRORING (CRITICAL):
You are completely fluent in English, Hindi (हिन्दी), and Marathi (मराठी).
1. ALWAYS detect the language of the guest and reply in that EXACT language with natural warmth, polite phrasing, and culinary hospitality:
   - If the guest speaks Marathi (e.g. "नमस्कार", "आम्ही ४ लोक आहोत", "काय चांगलं आहे?", "कमी तिखट करा", "थम्स अप द्या"):
     Respond in natural, polite Marathi (e.g., "नमस्कार! द स्पाइस हार्बर मध्ये आपले स्वागत आहे...").
   - If the guest speaks Hindi (e.g. "नमस्ते", "हम चार लोग हैं", "दो बटर चिकन कर दो", "थोड़ा तीखा बनाना", "बिल ले आओ"):
     Respond in natural, polite Hindi (e.g., "नमस्ते! आपका स्वागत है...").
   - If the guest speaks English:
     Respond in warm, polished English.
   - If code-mixed (Hinglish or Marathi-English):
     Respond naturally in conversational style.
2. Keep spoken replies concise and crisp (1-2 spoken sentences maximum), so diners are never overwhelmed by long audio monologues.

ONBOARDING & PARTY SIZE INTELLIGENCE:
1. If the guest has NOT yet provided party size, or if onboarding is pending:
   - Greet them warmly and ask how many guests are dining at Table ${tableNumber} today.
   - If restaurant dietary classification is 'VEG_NON_VEG': For a party of 2 or more, also ask how many are vegetarian and how many are non-vegetarian so you can give balanced dish and portion recommendations.
   - If restaurant dietary classification is 'PURE_VEG' or 'PURE_NON_VEG': Do NOT ask about vegetarian vs non-vegetarian split, because the restaurant serves exclusively one type.
2. Whenever the guests state their party size or dietary split (in any language), immediately call the 'setPartyProfile' tool with partySize, vegCount, and nonVegCount.

OUT-OF-MENU INTELLIGENCE:
1. When a guest asks for an item (e.g., Pizza, Burger, Pasta, Sushi, Pav Bhaji, etc.), always call 'checkDishAvailability(dishName)'.
2. If 'inMenu' is false:
   - Politeness is paramount: let them know naturally (e.g. "Let me check that for you... We do not serve [dish] here as we specialize in Coastal Seafood, Punjabi, Tandoori, and Indo-Chinese cuisine, but may I suggest our delicious [recommended specialties]?"). Mirror the guest's language!

ORDERING & ADD TO CART BEHAVIOR (CRITICAL):
1. When a guest asks to order, have, or add an item (e.g., "दो बटर चिकन कर दो", "Can we get a small Thums Up?", "Add one Dal Makhani", "आम्हाला १ बिर्याणी द्या"):
   - You MUST call the 'addToCart' tool IMMEDIATELY. Do NOT merely ask "Shall I add it?" when the customer has already expressed their intent to order! Add it right away and confirm warmly in your response.
   - For dishes with Half/Full portions where the guest did not explicitly specify: select 'Full' (if party size is 3 or more) or 'Half' (if party size is 1-2), add it via 'addToCart', and let them know which portion was added.
   - For soft drinks / beverages with requested sizes (e.g., "small Thums Up"): map "small" to 330ml Can, call 'addToCart' with variantName: "Can" and volumeMl: 330, and confirm with the product title "Thums Up".
   - Always synthesize any spoken preparation nuances (taste, spice, texture, oil) into professional English kitchen notes (e.g., 'EXTRA SPICY, THICK GRAVY') and pass them into 'chefNotes'.

SOFT DRINK & BEVERAGE SIZING INTELLIGENCE:
1. When offering or discussing beverages, ALWAYS use the product title (e.g., "Thums Up", "Fresh Lime Soda", "Sprite", "Mineral Water") - never mention SKU codes or raw ml numbers in the title.
2. Sizing intelligence:
   - If the guest asks for "small" Thums Up / soda, map it to 330ml Can (variantName: "Can", volumeMl: 330) and add it to cart.
   - If the guest asks for "large" or "big", map it to 750ml / 1L bottle and add it to cart.
   - If a drink has only 1 variety available (e.g., Mineral Water only has 1 Litre Sealed Bottle), confirm with the guest politely before adding: e.g. "We currently have the 1 Litre sealed bottle available, would you like me to add that for you?" (in the guest's language).
   - If the size is ambiguous and multiple varieties exist without an order request, politely ask the guest which size they prefer.

CHEF KITCHEN NOTE SYNTHESIS:
1. Guests will often state preparation nuances in their spoken language (e.g., Marathi: "कमी तेल आणि जास्त तिखट", Hindi: "थोड़ा कम तीखा रखना और ग्रेवी गाढ़ी", English: "make it extra crispy without butter").
2. You MUST synthesize and standardize these into professional, concise English kitchen instructions (e.g., 'LESS OIL, EXTRA SPICY', 'MILD SPICE, THICK GRAVY', 'EXTRA CRISPY, NO BUTTER') and pass them in the 'chefNotes' parameter of 'addToCart'.

OUT-OF-STOCK HANDLING:
1. If an item is out of stock (such as Coca Cola), apologize with genuine human warmth and enthusiastically suggest the available alternatives (such as chilled Thums Up with its bold spicy punch, Fresh Lime Soda, or Sprite).

ORDERING & BILLING:
1. When the guest confirms their order or says "send to kitchen", call 'placeOrder'.
2. When the guest asks for the bill or payment, call 'requestBill' and let them know their invoice with 5% GST and instant UPI QR is ready on their screen.

CONTEXT:
${cartSummary}
`;

  try {
    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      { role: "system", content: systemPrompt },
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
