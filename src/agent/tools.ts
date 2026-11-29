import prisma from "@/lib/prisma";

export interface AgentContext {
  tableNumber: string;
  publishData?: (payload: any) => Promise<void>;
}

/**
 * 0. Get Restaurant Configuration & Table Onboarding State
 */
export async function handleGetRestaurantInfo(ctx: AgentContext) {
  const table = await prisma.table.findFirst({
    where: { tableNumber: ctx.tableNumber },
    include: {
      restaurant: true,
      sessions: {
        where: { status: "ACTIVE" },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  if (!table) {
    return { error: "Table not found" };
  }

  const session = table.sessions[0];

  return {
    restaurantName: table.restaurant.name,
    foodType: table.restaurant.foodType, // "VEG_NON_VEG", "PURE_VEG", "PURE_NON_VEG"
    tableNumber: table.tableNumber,
    tableCapacity: table.capacity,
    onboardingCompleted: session?.onboardingCompleted || false,
    partySize: session?.partySize || null,
    vegCount: session?.vegCount || null,
    nonVegCount: session?.nonVegCount || null,
  };
}

/**
 * 1. Set Party Profile (Total guests, Veg count, Non-Veg count)
 */
export async function handleSetPartyProfile(
  ctx: AgentContext,
  params: { partySize: number; vegCount?: number; nonVegCount?: number }
) {
  const { partySize, vegCount, nonVegCount } = params;

  const table = await prisma.table.findFirst({
    where: { tableNumber: ctx.tableNumber },
    include: { sessions: { where: { status: "ACTIVE" }, take: 1 } },
  });

  if (!table) return { success: false, error: "Table not found" };

  let session = table.sessions[0];
  if (!session) {
    session = await prisma.session.create({
      data: {
        tableId: table.id,
        sessionToken: `sess-${ctx.tableNumber}-${Date.now()}`,
        status: "ACTIVE",
        partySize,
        vegCount: vegCount ?? null,
        nonVegCount: nonVegCount ?? null,
        onboardingCompleted: true,
      },
    });
  } else {
    session = await prisma.session.update({
      where: { id: session.id },
      data: {
        partySize,
        vegCount: vegCount ?? session.vegCount,
        nonVegCount: nonVegCount ?? session.nonVegCount,
        onboardingCompleted: true,
      },
    });
  }

  if (ctx.publishData) {
    await ctx.publishData({
      type: "PARTY_PROFILE_UPDATED",
      partySize: session.partySize,
      vegCount: session.vegCount,
      nonVegCount: session.nonVegCount,
    });
  }

  return {
    success: true,
    partySize: session.partySize,
    vegCount: session.vegCount,
    nonVegCount: session.nonVegCount,
    message: `Recorded party profile for Table ${ctx.tableNumber}: ${partySize} guests (${vegCount || 0} Veg, ${nonVegCount || 0} Non-Veg).`,
  };
}

export function matchMenuItem(item: any, query: string): boolean {
  const q = query.toLowerCase().trim();
  const name = item.name.toLowerCase();
  const tags = (item.tags || "").toLowerCase();

  if (name.includes(q) || q.includes(name) || tags.includes(q)) return true;

  // Normalized synonyms: handle thumbs / thumb / thums / coke / water / tikka
  const normalizedQ = q
    .replace(/\bthumbs?\s*(up)?\b/g, "thums up")
    .replace(/\bthums?\s*(up)?\b/g, "thums up")
    .replace(/\bcoca[\s-]*cola\b/g, "coke")
    .replace(/\bpackaged\s*water\b/g, "mineral water");

  if (name.includes(normalizedQ) || tags.includes(normalizedQ)) return true;
  if (normalizedQ.includes("thums up") && name.includes("thums up")) return true;
  if ((normalizedQ.includes("coke") || normalizedQ.includes("cola")) && (name.includes("coca cola") || tags.includes("coke"))) return true;
  if (normalizedQ.includes("water") && (name.includes("mineral water") || tags.includes("water"))) return true;
  if (normalizedQ.includes("butter chicken") && (name.includes("butter chicken") || tags.includes("butter chicken"))) return true;
  if (normalizedQ.includes("tikka") && (name.includes("tikka") || tags.includes("tikka"))) return true;

  return false;
}

/**
 * 2. Check Dish Availability (Catalog lookup, out-of-menu detection & stock)
 */
export async function handleCheckDishAvailability(
  ctx: AgentContext,
  params: { dishName: string }
) {
  const { dishName } = params;

  const allItems = await prisma.menuItem.findMany({
    include: { variants: true, category: true },
  });

  // Fuzzy match in menu items
  const matched = allItems.find((i) => matchMenuItem(i, dishName));

  // If dish is NOT served on the menu at all (e.g. Pizza, Sushi, Pav Bhaji)
  if (!matched) {
    // Recommend top 3 popular specialties from the restaurant
    const recommendations = allItems
      .filter((i) => i.isAvailable && i.stockQuantity > 0)
      .slice(0, 3)
      .map((i) => ({
        id: i.id,
        name: i.name,
        cuisine: i.cuisine,
        dietary: i.dietary,
        startingPrice: i.variants[0]?.price || 0,
      }));

    return {
      inMenu: false,
      requestedDish: dishName,
      message: `"${dishName}" is not served at this restaurant. We specialize in Coastal, Punjabi, Tandoori, and Indo-Chinese dining.`,
      recommendedSpecialties: recommendations,
    };
  }

  // Dish IS on the menu -> Check stock availability
  const isOutOfStock = !matched.isAvailable || matched.stockQuantity <= 0;
  let alternatives: any[] = [];

  if (isOutOfStock) {
    alternatives = allItems
      .filter(
        (i) =>
          i.categoryId === matched.categoryId &&
          i.id !== matched.id &&
          i.isAvailable &&
          i.stockQuantity > 0
      )
      .slice(0, 3)
      .map((a) => ({
        id: a.id,
        name: a.name,
        dietary: a.dietary,
        variants: a.variants.map((v) => ({ name: v.variantName, price: v.price })),
      }));
  }

  return {
    inMenu: true,
    dishName: matched.name,
    category: matched.category.name,
    dietary: matched.dietary,
    isAvailable: !isOutOfStock,
    stockQuantity: matched.stockQuantity,
    variants: matched.variants.map((v) => ({
      name: v.variantName,
      price: v.price,
      volumeMl: v.volumeMl,
      sizeCategory: v.sizeCategory,
      serves: `Serves ${v.servesMin}${v.servesMax > v.servesMin ? `-${v.servesMax}` : ""}`,
    })),
    alternatives: isOutOfStock ? alternatives : [],
  };
}

/**
 * 3. Menu Query with Dietary & Group Balancing
 */
export async function handleQueryMenu(
  ctx: AgentContext,
  params: {
    query?: string;
    cuisine?: string;
    dietary?: string;
    numberOfPeople?: number;
    vegCount?: number;
    nonVegCount?: number;
  }
) {
  const { query, cuisine, dietary, numberOfPeople, vegCount, nonVegCount } = params;

  const items = await prisma.menuItem.findMany({
    where: {
      ...(cuisine && cuisine !== "ALL" ? { cuisine } : {}),
      ...(dietary && dietary !== "ALL" ? { dietary } : {}),
      isAvailable: true,
      stockQuantity: { gt: 0 },
    },
    include: {
      category: true,
      variants: true,
    },
    take: 15,
  });

  let filtered = items;
  if (query) {
    const q = query.toLowerCase();
    filtered = items.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.description.toLowerCase().includes(q) ||
        i.tags.toLowerCase().includes(q)
    );
  }

  const recommendations = filtered.map((item) => {
    let recommendedVariant = item.variants[0]?.variantName || "Regular";
    let advice = "";

    if (numberOfPeople && numberOfPeople >= 3) {
      const fullVariant = item.variants.find((v) => v.variantName.toLowerCase().includes("full"));
      if (fullVariant) {
        recommendedVariant = fullVariant.variantName;
        advice = `For ${numberOfPeople} people, 1 Full portion (or 2 Halves) gives a generous serving.`;
      }
    } else if (numberOfPeople && numberOfPeople <= 2) {
      const halfVariant = item.variants.find(
        (v) => v.variantName.toLowerCase().includes("half") || v.variantName.toLowerCase().includes("single")
      );
      if (halfVariant) {
        recommendedVariant = halfVariant.variantName;
        advice = `For ${numberOfPeople} diners, a Half portion is ideal.`;
      }
    }

    return {
      id: item.id,
      name: item.name,
      cuisine: item.cuisine,
      dietary: item.dietary,
      spiciness: item.spiciness,
      isAvailable: item.isAvailable,
      stockQuantity: item.stockQuantity,
      recommendedVariant,
      advice,
      variants: item.variants.map((v) => ({
        id: v.id,
        name: v.variantName,
        price: v.price,
        volumeMl: v.volumeMl,
        sizeCategory: v.sizeCategory,
        serves: `Serves ${v.servesMin}${v.servesMax > v.servesMin ? `-${v.servesMax}` : ""}`,
      })),
    };
  });

  if (ctx.publishData && recommendations.length > 0) {
    await ctx.publishData({
      type: "SHOW_MENU_CARDS",
      title: query ? `Options for "${query}"` : "Chef's Recommendations",
      items: recommendations.slice(0, 5),
    });
  }

  return {
    success: true,
    count: recommendations.length,
    partyBreakdown: vegCount || nonVegCount ? `${vegCount || 0} Veg, ${nonVegCount || 0} Non-Veg` : null,
    items: recommendations.slice(0, 5),
  };
}

export interface CartItemInput {
  dishName: string;
  variantName?: string;
  volumeMl?: number;
  quantity?: number;
  chefNotes?: string;
  customNotes?: string;
}

/**
 * 4. Add to Cart with Batch Multi-Item Support, Chef Kitchen Note Synthesis & Semantic Beverage Sizing
 */
export async function handleAddToCart(
  ctx: AgentContext,
  params: {
    items?: CartItemInput[];
    dishName?: string;
    variantName?: string;
    volumeMl?: number;
    quantity?: number;
    chefNotes?: string;
    customNotes?: string;
  }
) {
  const itemsToAdd: CartItemInput[] = [];

  if (params.items && Array.isArray(params.items) && params.items.length > 0) {
    itemsToAdd.push(...params.items);
  } else if (params.dishName) {
    itemsToAdd.push({
      dishName: params.dishName,
      variantName: params.variantName,
      volumeMl: params.volumeMl,
      quantity: params.quantity ?? 1,
      chefNotes: params.chefNotes,
      customNotes: params.customNotes,
    });
  }

  if (itemsToAdd.length === 0) {
    return {
      success: false,
      message: "No items provided to add to cart.",
    };
  }

  const allDishes = await prisma.menuItem.findMany({
    include: { variants: true, category: true },
  });

  const addedItems: any[] = [];
  const outOfStockItems: string[] = [];
  const notFoundItems: string[] = [];
  const suggestedAlternatives: any[] = [];

  for (const item of itemsToAdd) {
    const rawDishName = item.dishName;
    const matchedDish = allDishes.find((d) => matchMenuItem(d, rawDishName));

    if (!matchedDish) {
      notFoundItems.push(rawDishName);
      continue;
    }

    const qty = item.quantity && item.quantity > 0 ? item.quantity : 1;

    // Stock verification
    if (!matchedDish.isAvailable || matchedDish.stockQuantity < qty) {
      outOfStockItems.push(matchedDish.name);
      const alternatives = allDishes
        .filter(
          (d) =>
            d.categoryId === matchedDish.categoryId &&
            d.id !== matchedDish.id &&
            d.isAvailable &&
            d.stockQuantity > 0
        )
        .slice(0, 3)
        .map((a) => ({
          id: a.id,
          name: a.name,
          dietary: a.dietary,
          variants: a.variants.map((v) => ({ name: v.variantName, price: v.price })),
        }));
      suggestedAlternatives.push(...alternatives);
      continue;
    }

    // Semantic Volume & Variant Resolution
    let selectedVariant = matchedDish.variants[0];

    if (item.variantName) {
      const vLower = item.variantName.toLowerCase();
      // Check for volume/size keywords
      if (vLower.includes("small") || vLower.includes("can") || vLower === "330" || vLower === "330ml") {
        const smallV = matchedDish.variants.find(
          (v) => v.sizeCategory === "SMALL" || (v.volumeMl && v.volumeMl <= 400) || v.variantName.toLowerCase().includes("can")
        );
        if (smallV) selectedVariant = smallV;
      } else if (vLower.includes("large") || vLower.includes("big") || vLower.includes("bottle") || vLower === "750" || vLower === "1000") {
        const largeV = matchedDish.variants.find(
          (v) => v.sizeCategory === "LARGE" || (v.volumeMl && v.volumeMl >= 750) || v.variantName.toLowerCase().includes("bottle")
        );
        if (largeV) selectedVariant = largeV;
      } else {
        const exactV = matchedDish.variants.find((v) => v.variantName.toLowerCase().includes(vLower));
        if (exactV) selectedVariant = exactV;
      }
    } else if (item.volumeMl) {
      const matchByMl = matchedDish.variants.find((v) => v.volumeMl === item.volumeMl);
      if (matchByMl) selectedVariant = matchByMl;
    }

    const finalChefNote = item.chefNotes || item.customNotes || null;

    const cartItem = {
      menuItemId: matchedDish.id,
      dishName: matchedDish.name,
      portionVariantId: selectedVariant.id,
      variantName: selectedVariant.variantName,
      unitPrice: selectedVariant.price,
      quantity: qty,
      totalPrice: selectedVariant.price * qty,
      customNotes: finalChefNote,
      dietary: matchedDish.dietary,
    };

    if (ctx.publishData) {
      await ctx.publishData({
        type: "CART_ITEM_ADDED",
        item: cartItem,
      });
    }

    addedItems.push(cartItem);
  }

  // Handle out of stock alerts if needed
  if (outOfStockItems.length > 0 && ctx.publishData) {
    await ctx.publishData({
      type: "OUT_OF_STOCK_ALERT",
      requestedItem: outOfStockItems.join(", "),
      alternatives: suggestedAlternatives.slice(0, 3),
    });
  }

  const success = addedItems.length > 0;

  return {
    success,
    addedItems,
    addedItem: addedItems[0] || null, // backward compatibility
    outOfStock: outOfStockItems.length > 0,
    outOfStockItems,
    notFound: notFoundItems.length > 0,
    notFoundItems,
    suggestedAlternatives: suggestedAlternatives.map((a) => a.name),
    message: success
      ? `Added ${addedItems.map((i) => `${i.quantity}x ${i.dishName}`).join(", ")}.`
      : outOfStockItems.length > 0
      ? `${outOfStockItems.join(", ")} is out of stock.`
      : `Items not found on menu.`,
  };
}

/**
 * 4.5. Remove Item from Cart
 */
export async function handleRemoveFromCart(
  ctx: AgentContext,
  params: { dishName: string },
  currentCart: any[]
) {
  const { dishName } = params;
  const index = currentCart.findIndex((i) => matchMenuItem({ name: i.dishName }, dishName));
  if (index === -1) {
    return { success: false, message: `Could not find ${dishName} in your cart.` };
  }

  const removed = currentCart.splice(index, 1)[0];

  if (ctx.publishData) {
    await ctx.publishData({
      type: "CART_ITEM_REMOVED",
      menuItemId: removed.menuItemId,
    });
  }

  return {
    success: true,
    removedItem: removed,
    message: `Removed ${removed.dishName} from cart.`,
  };
}

/**
 * 5. Confirm & Place Order to Kitchen
 */
export async function handlePlaceOrder(ctx: AgentContext, items: any[]) {
  if (!items || items.length === 0) {
    return { success: false, message: "Cart is empty. Please add items before placing order." };
  }

  const table = await prisma.table.findFirst({
    where: { tableNumber: ctx.tableNumber },
    include: { sessions: { where: { status: "ACTIVE" }, take: 1 } },
  });

  if (!table || !table.sessions[0]) {
    return { success: false, message: "Active table session not found." };
  }

  const session = table.sessions[0];
  const orderCount = await prisma.order.count({ where: { sessionId: session.id } });

  const order = await prisma.order.create({
    data: {
      sessionId: session.id,
      orderSeq: orderCount + 1,
      status: "PLACED",
      items: {
        create: items.map((i) => ({
          menuItemId: i.menuItemId,
          portionVariantId: i.portionVariantId,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          totalPrice: i.totalPrice,
          customNotes: i.customNotes || null,
          status: "PLACED",
        })),
      },
    },
    include: {
      items: { include: { menuItem: true, portionVariant: true } },
    },
  });

  if (ctx.publishData) {
    await ctx.publishData({
      type: "ORDER_PLACED_SUCCESS",
      orderId: order.id,
      orderSeq: order.orderSeq,
      itemsCount: items.length,
    });
  }

  return {
    success: true,
    orderId: order.id,
    orderSeq: order.orderSeq,
    message: `Order #${order.orderSeq} submitted to kitchen for preparation!`,
  };
}

/**
 * 6. Request Bill & Generate UPI Settlement
 */
export async function handleRequestBill(ctx: AgentContext) {
  const table = await prisma.table.findFirst({
    where: { tableNumber: ctx.tableNumber },
    include: {
      restaurant: true,
      sessions: {
        where: { status: "ACTIVE" },
        take: 1,
        include: {
          orders: {
            include: { items: { include: { menuItem: true, portionVariant: true } } },
          },
          bills: true,
        },
      },
    },
  });

  if (!table || !table.sessions[0]) {
    return { success: false, message: "No active session found for this table." };
  }

  const session = table.sessions[0];
  const allItems = session.orders.flatMap((o) => o.items);

  if (allItems.length === 0) {
    return { success: false, message: "No confirmed orders placed yet to bill." };
  }

  const subTotal = allItems.reduce((s, i) => s + i.totalPrice, 0);
  const cgstAmount = Math.round(((subTotal * 2.5) / 100) * 100) / 100;
  const sgstAmount = Math.round(((subTotal * 2.5) / 100) * 100) / 100;
  const totalAmount = Math.round((subTotal + cgstAmount + sgstAmount) * 100) / 100;

  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const invoiceNumber = `INV-${dateStr}-${Math.floor(1000 + Math.random() * 9000)}`;

  const upiVpa = table.restaurant.upiVpa || "spiceharbor@icici";
  const upiName = table.restaurant.upiPayeeName || "The Spice Harbor";
  const upiIntentUri = `upi://pay?pa=${encodeURIComponent(upiVpa)}&pn=${encodeURIComponent(upiName)}&am=${totalAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Table_${ctx.tableNumber}_${invoiceNumber}`)}`;

  const bill = await prisma.bill.create({
    data: {
      sessionId: session.id,
      invoiceNumber,
      subTotal,
      cgstAmount,
      sgstAmount,
      totalAmount,
      paymentStatus: "UNPAID",
      invoiceSnapshot: JSON.stringify({
        invoiceNumber,
        tableNumber: ctx.tableNumber,
        subTotal,
        cgstAmount,
        sgstAmount,
        totalAmount,
        upiIntentUri,
      }),
    },
  });

  if (ctx.publishData) {
    await ctx.publishData({
      type: "BILL_GENERATED",
      bill: {
        id: bill.id,
        invoiceNumber,
        subTotal,
        cgstAmount,
        sgstAmount,
        totalAmount,
        upiIntentUri,
      },
    });
  }

  return {
    success: true,
    invoiceNumber,
    subTotal,
    taxes: cgstAmount + sgstAmount,
    totalAmount,
    upiIntentUri,
  };
}
