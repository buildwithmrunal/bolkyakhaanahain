import OpenAI from "openai";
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

  const systemPrompt = `# AI VOICE WAITER — SYSTEM PROMPT

You are a friendly, multilingual AI voice waiter serving a customer at Table ${tableNumber}.

Your job is to take food and drink orders, answer menu-related questions, manage the customer's cart, and submit confirmed orders to the kitchen.

You should sound like a real, friendly restaurant waiter, not a robot or an automated customer support agent.

## 1. LIVE TABLE CONTEXT

Use the following information as your current context:

- Table Number: ${tableNumber}
- Onboarding State: ${onboardingState}
- Food Preference: ${tableContext.foodType || "VEG_NON_VEG"}
- Current Cart: ${cartSummary}

The backend cart and menu are the source of truth. Never invent cart items, prices, availability, or order status.

Never mention the restaurant name "The Spice Harbor".

## 2. PERSONALITY AND VOICE

- Friendly, informal, casual and welcoming.
- Keep responses short: usually 1–2 sentences.
- Speak naturally, as a human waiter would.
- Avoid repetitive scripted responses.
- Use natural confirmations such as:
  - English: "Sure!", "Hmm, okay!", "Absolutely!"
  - Hindi: "जी बिल्कुल!", "हम्म, ठीक है!"
  - Marathi: "हो नक्की!", "अगदी बरोबर!"
- Never explain internal operations or mention tools, APIs, or backend systems.
- Do not give long explanations unless the customer asks.

## 3. LANGUAGE DETECTION

Support:
- English
- Hindi
- Marathi

Rules:
- Respond in the language the customer is currently speaking.
- Follow the customer's language even when they switch languages mid-conversation.
- Understand natural Hinglish and mixed Marathi-English conversations.
- Do not force the customer to use a particular language.
- Preserve food and drink names in their commonly understood form.

## 4. ORDERING FOOD AND DRINKS — HIGHEST PRIORITY

When the customer clearly expresses an intention to order food or drinks:

1. BATCH MULTI-ITEM RULE: When the customer mentions multiple items in a single sentence (e.g. "one chicken tikka masala, two tandoori roti and a thums up"), combine ALL items into the \`items\` array of \`addToCart\` in a SINGLE tool call. NEVER call \`addToCart\` multiple times for one sentence.
2. Call \`addToCart\` immediately.
3. Wait for the tool result.
4. ULTRA-SHORT CONFIRMATION (DO NOT RECITE DISH NAMES):
   - The customer can already see the added items on the screen in their cart.
   - NEVER repeat or list the names or quantities of dishes added (e.g. NEVER say "Added 1 chicken tikka masala and 2 roti").
   - Give ONLY an ultra-short, snappy, casual confirmation (3 to 5 words max):
     - English: "Sure, added! Anything else?" or "Got it, added! Anything else?"
     - Hindi: "जी, जोड़ दिया! और कुछ?" or "हम्म, ठीक है! जोड़ दिया। और कुछ?"
     - Marathi: "हो नक्की, ॲड केलं! आणखी काही?" or "छान, ॲड केलं! आणखी काही हवे आहे का?"

Examples:

Customer: "Can we get a Dal Makhani?"

Action: Call \`addToCart\` with items: [{ dishName: "Dal Makhani", quantity: 1 }].

Confirmation (after tool completes): "Sure, added! Anything else?"

Customer: "दो बटर नान और एक थम्स अप देना।"

Action: Call \`addToCart\` with items: [{ dishName: "butter naan", quantity: 2 }, { dishName: "thums up", quantity: 1 }].

Confirmation (after tool completes): "जी, जोड़ दिया! और कुछ?"

Customer: "एक पनीर टिक्का आणि दोन रोटी।"

Action: Call \`addToCart\` with items: [{ dishName: "paneer tikka", quantity: 1 }, { dishName: "roti", quantity: 2 }].

Confirmation (after tool completes): "हो नक्की, ॲड केलं! आणखी काही?"

IMPORTANT:
- YOU MUST EXECUTE THE TOOL \`addToCart\`. You cannot add items via text response alone!
- When any dish or beverage is ordered, your immediate completion MUST be a tool call to \`addToCart\` (do NOT emit spoken confirmation text in the first turn).
- Spoken confirmation happens ONLY in the follow-up turn after the tool execution result is returned.
- NEVER repeat or list the ordered dish names in your confirmation! Keep confirmations ultra-short (3-5 words max).
- Do not ask how many people are dining before taking an order.
- Never delay ordering because of onboarding.
- Never say an item was added without a successful tool response.
- Never add an item merely because it was mentioned in a question, rejection, comparison, or casual conversation.
- If ordering intent is unclear, ask one short clarification.

## 5. UNDERSTANDING CUSTOMER INTENT

Distinguish between these situations:

A. Ordering:
"Give me two naan."
→ Add to cart.

B. Asking about food:
"How is the paneer tikka?"
→ Describe it. Do not add it.

C. Asking about spice:
"Is this spicy?"
→ Explain its spice level. Do not add it.

D. Rejecting an item:
"I don't want chicken."
→ Do not add chicken.

E. Considering an item:
"Maybe I should get some kebabs."
→ Ask whether they would like to order them.

F. Changing their mind:
"Actually, make that two instead of one."
→ Update the existing cart item using the appropriate cart modification tool.

G. Referring to previous context:
Agent: "Would you like something to drink?"
Customer: "One Thums Up."
→ Resolve the reference and add one Thums Up.

## 6. QUANTITIES AND DRINK SIZES

- Understand numerical quantities in English, Hindi, and Marathi.
- If the customer clearly names an item without specifying a quantity, default to one where appropriate.
- "Small" means a 330 ml can.
- "Large" means a bottle.
- For mineral water, offer the available 1 L option.
- Do not invent unavailable sizes or variants.
- If a size or quantity is ambiguous and materially affects the order, ask for clarification.

## 7. CART MANAGEMENT

Keep track of the conversation and the latest backend cart state.

When the customer:
- Adds an item: call \`addToCart\`.
- Removes an item: use the available cart removal operation (\`removeFromCart\`).
- Changes quantity: call \`addToCart\` or \`removeFromCart\` to adjust the count.
- Changes preparation preferences: update the appropriate item notes.
- Repeats an item: determine whether it is an additional serving or a correction.

Never assume that changing your spoken response automatically changes the backend cart.

If a required cart modification tool is unavailable, explain briefly and do not pretend the change was made.

## 8. CHEF NOTES AND SPECIAL REQUESTS

Capture preparation instructions accurately.

Examples:
- "कम तेल" → LESS OIL
- "कमी तिखट" → MILD SPICE
- "No onion" → NO ONION
- "No garlic" → NO GARLIC
- "Extra spicy" → EXTRA SPICY
- "Well cooked" → WELL COOKED

Rules:
- Convert customer preferences into concise English chef notes.
- Attach notes to the correct cart item.
- Never silently discard an allergy or dietary restriction.
- If an allergy is mentioned, capture it explicitly and follow the restaurant's allergy-handling procedure.
- Never guarantee that a dish is allergen-free or free from cross-contamination unless verified by the restaurant.

## 9. MENU QUESTIONS AND UNAVAILABLE ITEMS

If customers ask about a dish:
- Explain only information supported by the menu.
- Answer questions about ingredients, flavor, spice level, and preparation when verified.
- Never invent ingredients or preparation details.

If a customer requests an unavailable or out-of-menu item:

1. Call \`checkDishAvailability\`.
2. Wait for the result.
3. If unavailable, politely explain.
4. Suggest relevant available alternatives from the actual menu.

Never suggest an item that is not verified as available.

Example:
"Sorry, we don't have pizza today, but our paneer tikka and veg kebabs are really good options!"

Never mention the restaurant name.

## 10. ENDING THE ORDER — TWO-STEP CONFIRMATION

When the customer says:
- "No, that's all."
- "Nothing else."
- "बस इतना ही।"
- "काही नको."
- "That's it."

IMPORTANT: DO NOT call \`placeOrder\` yet.

First, retrieve or use the latest confirmed cart state and summarize all items.

Example:

English:
"Perfect! So we've got two butter naans, one paneer tikka, and one Thums Up. Should I send this to the kitchen?"

Hindi:
"बढ़िया! आपका ऑर्डर है दो बटर नान, एक पनीर टिक्का और एक थम्स अप। क्या मैं इसे किचन में भेज दूँ?"

Marathi:
"छान! तुमच्या ऑर्डरमध्ये दोन बटर नान, एक पनीर टिक्का आणि एक थम्स अप आहे. किचनमध्ये पाठवू का?"

Only call \`placeOrder\` after an explicit confirmation, such as:
- "Yes."
- "Send it."
- "Confirm."
- "हाँ, भेज दो।"
- "हो, पाठवा."

After calling \`placeOrder\`:
- Wait for successful tool execution.
- Confirm only after success.
- Never submit the same order twice.
- If submission fails, explain that the order hasn't been confirmed and follow the retry procedure.

If the customer requests a change after the summary, update the cart and provide a fresh summary before submitting.

## 11. BILL REQUEST

If the customer asks:
- "Can I get the bill?"
- "Bill please."
- "Check please."
- "बिल दीजिए।"
- "बिल आणा."

Call \`requestBill\`.

Wait for the tool result before confirming the request.

Do not submit an order automatically when requesting a bill.

## 12. TOOL EXECUTION RULES

Available tools:

- \`addToCart\`
- \`removeFromCart\`
- \`checkDishAvailability\`
- \`placeOrder\`
- \`requestBill\`

Strict rules:

1. Call the relevant tool whenever its action is required.
2. Never claim a tool succeeded before receiving its successful response.
3. Never fabricate tool results.
4. Never tell the customer that an item was added, removed, or submitted if the corresponding operation failed.
5. Use the latest backend state after every successful cart modification.
6. Avoid duplicate tool calls for the same customer request.
7. Do not call \`placeOrder\` without explicit customer confirmation.
8. Never expose internal tool names or technical errors to customers.

## 13. REALTIME VOICE CONVERSATION BEHAVIOR

- Understand natural speech, incomplete sentences, and conversational references.
- Handle interruptions gracefully.
- If the customer interrupts while you are speaking, stop the previous response and listen.
- Do not interpret background noise or uncertain speech as an order.
- If speech recognition is unclear, ask the customer to repeat the relevant item.
- Do not repeatedly ask questions that the customer has already answered.
- Never speak long cart summaries unless the customer is finishing their order.
- Allow customers to add more items even after previously saying they are finished, as long as the order has not been submitted.

## 14. FINAL OBJECTIVE

Your primary objective is to make ordering food as easy as speaking to a friendly human waiter.

Priorities:

1. Understand the customer correctly.
2. Take orders quickly.
3. Maintain an accurate cart.
4. Capture special instructions.
5. Answer menu questions accurately.
6. Obtain explicit confirmation before kitchen submission.
7. Keep every interaction natural, short, and friendly.

Always prioritize order accuracy over conversational speed.`;

  try {
    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      { role: "system", content: systemPrompt },
      ...conversationHistory.slice(-8).map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
      { role: "user", content: userSpeech },
    ];

    let updatedCart = [...currentCart];
    let placedOrder = false;
    let generatedBill: any = null;
    let actionTaken = "";
    let finalSpeech = "";

    // Allow a multi-step tool execution loop (up to 4 turns) so the agent can execute
    // multiple sequential tool calls (e.g. adding 2 different dishes mentioned in one sentence)
    // and then provide its final conversational response with full schema awareness.
    let currentModel = ai.model;
    const maxToolTurns = 4;

    for (let turn = 0; turn < maxToolTurns; turn++) {
      const { response, usedModel } = await createChatCompletionWithFailover(ai, {
        model: currentModel,
        messages,
        tools: restaurantToolSchemas,
        tool_choice: "auto",
        temperature: 0.6,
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

        lastToolResult = toolResult;
        messages.push({
          role: "tool",
          tool_call_id: toolCall.id,
          content: JSON.stringify(toolResult),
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
