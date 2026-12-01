import type { Prisma } from "@prisma/client";
import prisma from "../lib/prisma";
import { getTableRoomName, type BolkyaRealtimeEvent } from "../lib/livekitEvents";
import { generateOpaqueSessionToken } from "../lib/security";
import type { BillDTO, CartItem, MenuItemDTO, OrderDTO } from "../lib/types";

export interface AgentContext {
  tableNumber: string;
  sessionId?: string;
  restaurantId?: string;
  publishData?: (payload: BolkyaRealtimeEvent) => Promise<void>;
}

export interface CartItemInput {
  dishName: string;
  variantName?: string;
  volumeMl?: number;
  quantity?: number;
  chefNotes?: string;
  customNotes?: string;
}

const MENU_SYNONYMS: Array<[RegExp, string]> = [
  [/\bthumbs?\s*(up)?\b/g, "thums up"],
  [/\bthums?\s*(up)?\b/g, "thums up"],
  [/\bcoca[\s-]*cola\b/g, "coca cola"],
  [/\bcoke\b/g, "coca cola"],
  [/\bpackaged\s*water\b/g, "mineral water"],
  [/\bdrinking\s*water\b/g, "mineral water"],
  [/\bpaani\b|\bpani\b/g, "mineral water"],
  [/\bbutter\s*chicken\b/g, "murgh makhani"],
  [/\bseekh\s*kabab\b/g, "seekh kebab"],
  [/\bdahi\s*kabab\b/g, "dahi ke kebab"],
];

function normalizeQueryText(input: string): string {
  let out = input.toLowerCase().trim().replace(/\s+/g, " ");
  for (const [pattern, replacement] of MENU_SYNONYMS) {
    out = out.replace(pattern, replacement);
  }
  return out.trim();
}

function allowedDietariesForFoodType(foodType: string): Set<string> | null {
  if (foodType === "PURE_VEG") return new Set(["VEG", "VEGAN"]);
  if (foodType === "PURE_NON_VEG") return new Set(["NON_VEG", "SEAFOOD", "EGG"]);
  return null;
}

function sanitizeChefNotes(note?: string | null): string | null {
  if (!note) return null;
  const trimmed = note.trim().slice(0, 200);
  return trimmed.length > 0 ? trimmed : null;
}

type MenuItemWithRelations = Prisma.MenuItemGetPayload<{
  include: { variants: true; category: true };
}>;

function toMenuItemDTO(item: MenuItemWithRelations): MenuItemDTO {
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    dietary: item.dietary as MenuItemDTO["dietary"],
    spiciness: item.spiciness as MenuItemDTO["spiciness"],
    cuisine: item.cuisine as MenuItemDTO["cuisine"],
    categoryId: item.categoryId,
    categoryName: item.category?.name,
    imageUrl: item.imageUrl,
    tags: item.tags,
    isAvailable: item.isAvailable,
    stockQuantity: item.stockQuantity,
    suggestedAlts: item.suggestedAlts,
    variants: item.variants.map((v) => ({
      id: v.id,
      variantName: v.variantName,
      price: v.price,
      servesMin: v.servesMin,
      servesMax: v.servesMax,
      calories: v.calories,
      stockCount: v.stockCount,
    })),
  };
}

/**
 * Resolves and isolates the active dining session for the given context.
 * When ctx.sessionId is supplied, verifies strict ownership against ctx.tableNumber.
 */
export async function resolveActiveSession(
  ctx: AgentContext,
  options: { createIfMissing?: boolean } = {}
) {
  if (ctx.sessionId) {
    const session = await prisma.session.findUnique({
      where: { id: ctx.sessionId },
      include: {
        table: { include: { restaurant: true } },
      },
    });
    if (!session || session.status !== "ACTIVE" || session.table.tableNumber !== ctx.tableNumber) {
      return null;
    }
    return session;
  }

  const table = await prisma.table.findFirst({
    where: {
      tableNumber: ctx.tableNumber,
      ...(ctx.restaurantId ? { restaurantId: ctx.restaurantId } : {}),
    },
    include: {
      restaurant: true,
      sessions: {
        where: { status: "ACTIVE" },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  if (!table) return null;

  let session = table.sessions[0];
  if (!session && options.createIfMissing) {
    session = await prisma.session.create({
      data: {
        tableId: table.id,
        sessionToken: generateOpaqueSessionToken(),
        status: "ACTIVE",
        partySize: table.capacity,
      },
    });
    await prisma.session.update({
      where: { id: session.id },
      data: { livekitRoomName: getTableRoomName(table.tableNumber, session.id) },
    });
  }

  if (!session) return null;

  return {
    ...session,
    table: {
      ...table,
      restaurant: table.restaurant,
    },
  };
}

/**
 * Fetches the authoritative DB-backed cart for a session, computing prices strictly from PortionVariant.
 */
export async function getSessionCart(sessionId: string): Promise<{
  cart: CartItem[];
  subTotal: number;
}> {
  const rows = await prisma.cartItem.findMany({
    where: { sessionId },
    include: {
      menuItem: true,
      portionVariant: true,
    },
    orderBy: { createdAt: "asc" },
  });

  const cart: CartItem[] = rows.map((row) => ({
    id: row.id,
    menuItemId: row.menuItemId,
    dishName: row.menuItem.name,
    portionVariantId: row.portionVariantId,
    variantName: row.portionVariant.variantName,
    unitPrice: row.portionVariant.price,
    quantity: row.quantity,
    totalPrice: Math.round(row.portionVariant.price * row.quantity * 100) / 100,
    customNotes: row.customNotes ?? undefined,
    dietary: row.menuItem.dietary,
  }));

  const subTotal = Math.round(cart.reduce((sum, item) => sum + item.totalPrice, 0) * 100) / 100;
  return { cart, subTotal };
}

export function matchMenuItem(item: { name: string; tags?: string | null }, query: string): boolean {
  const q = normalizeQueryText(query);
  if (!q) return false;
  const name = item.name.toLowerCase();
  const tags = (item.tags || "").toLowerCase();

  if (name === q || name.includes(q) || q.includes(name) || tags.includes(q)) return true;

  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  if (tokens.length > 0 && tokens.every((t) => name.includes(t) || tags.includes(t))) {
    return true;
  }

  if (q.includes("water") && (name.includes("mineral water") || tags.includes("water"))) return true;
  if (q.includes("coca cola") && (name.includes("coca cola") || tags.includes("coke"))) return true;
  if (q.includes("thums up") && name.includes("thums up")) return true;

  return false;
}

function findBestMenuMatches(
  allItems: MenuItemWithRelations[],
  rawQuery: string
):
  | { kind: "exact"; item: MenuItemWithRelations }
  | { kind: "ambiguous"; items: MenuItemWithRelations[] }
  | { kind: "none" } {
  const q = normalizeQueryText(rawQuery);
  if (!q) return { kind: "none" };

  // 1. Exact or near-exact full name match
  const exact = allItems.find((i) => {
    const n = i.name.toLowerCase();
    return n === q || n.replace(/\s*\([^)]*\)/g, "").trim() === q;
  });
  if (exact) return { kind: "exact", item: exact };

  // 2. Score all matching items
  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  const scored = allItems
    .map((item) => {
      const name = item.name.toLowerCase();
      const tags = (item.tags || "").toLowerCase();
      let score = 0;

      if (name.includes(q)) score += 100;
      else if (q.includes(name.replace(/\s*\([^)]*\)/g, "").trim())) score += 95;
      else if (tags.split(",").map((t) => t.trim()).includes(q)) score += 80;
      else if (tokens.length > 0 && tokens.every((t) => name.includes(t))) score += 70;
      else if (tokens.length > 0 && tokens.every((t) => name.includes(t) || tags.includes(t))) score += 50;
      else if (matchMenuItem(item, rawQuery)) score += 30;

      return { item, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) return { kind: "none" };
  if (scored.length === 1) return { kind: "exact", item: scored[0].item };

  const topScore = scored[0].score;
  const topTied = scored.filter((x) => x.score >= topScore - 10);

  // If the top match is significantly stronger (e.g. name contains full phrase), use it
  if (topTied.length === 1 || topScore >= 90) {
    return { kind: "exact", item: scored[0].item };
  }

  return { kind: "ambiguous", items: topTied.slice(0, 4).map((x) => x.item) };
}

function resolvePortionVariant(item: MenuItemWithRelations, input: CartItemInput) {
  let selectedVariant = item.variants[0];
  if (!selectedVariant) return null;

  if (input.variantName) {
    const vLower = input.variantName.toLowerCase().trim();
    if (vLower.includes("small") || vLower.includes("can") || vLower === "330" || vLower === "330ml") {
      const smallV = item.variants.find(
        (v) =>
          v.sizeCategory === "SMALL" ||
          (v.volumeMl && v.volumeMl <= 400) ||
          v.variantName.toLowerCase().includes("can")
      );
      if (smallV) selectedVariant = smallV;
    } else if (
      vLower.includes("large") ||
      vLower.includes("big") ||
      vLower.includes("bottle") ||
      vLower === "750" ||
      vLower === "1000"
    ) {
      const largeV = item.variants.find(
        (v) =>
          v.sizeCategory === "LARGE" ||
          (v.volumeMl && v.volumeMl >= 750) ||
          v.variantName.toLowerCase().includes("bottle")
      );
      if (largeV) selectedVariant = largeV;
    } else {
      const exactV = item.variants.find((v) => v.variantName.toLowerCase().includes(vLower));
      if (exactV) selectedVariant = exactV;
    }
  } else if (input.volumeMl) {
    const matchByMl = item.variants.find((v) => v.volumeMl === input.volumeMl);
    if (matchByMl) selectedVariant = matchByMl;
  }

  return selectedVariant;
}

async function emitCartUpdate(ctx: AgentContext, sessionId: string) {
  const { cart, subTotal } = await getSessionCart(sessionId);
  if (ctx.publishData) {
    await ctx.publishData({
      type: "CART_UPDATED",
      sessionId,
      cart,
      subTotal,
      ts: Date.now(),
    });
  }
  return { cart, subTotal };
}

/**
 * 0. Get Restaurant Configuration, Table Onboarding State & Current DB Cart
 */
export async function handleGetRestaurantInfo(ctx: AgentContext) {
  const session = await resolveActiveSession(ctx, { createIfMissing: false });
  if (!session) {
    const table = await prisma.table.findFirst({
      where: { tableNumber: ctx.tableNumber },
      include: { restaurant: true },
    });
    if (!table) return { error: "Table not found" };
    return {
      restaurantId: table.restaurantId,
      restaurantName: table.restaurant.name,
      foodType: table.restaurant.foodType,
      tableNumber: table.tableNumber,
      tableCapacity: table.capacity,
      onboardingCompleted: false,
      partySize: null,
      vegCount: null,
      nonVegCount: null,
      cart: [] as CartItem[],
      cartSubTotal: 0,
    };
  }

  const { cart, subTotal } = await getSessionCart(session.id);

  return {
    sessionId: session.id,
    restaurantId: session.table.restaurantId,
    restaurantName: session.table.restaurant.name,
    foodType: session.table.restaurant.foodType,
    tableNumber: session.table.tableNumber,
    tableCapacity: session.table.capacity,
    onboardingCompleted: session.onboardingCompleted,
    partySize: session.partySize,
    vegCount: session.vegCount,
    nonVegCount: session.nonVegCount,
    cart,
    cartSubTotal: subTotal,
  };
}

/**
 * 1. Set Party Profile (Total guests, Veg count, Non-Veg count)
 */
export async function handleSetPartyProfile(
  ctx: AgentContext,
  params: { partySize: number; vegCount?: number; nonVegCount?: number }
) {
  const partySize = Math.max(1, Math.min(30, Math.trunc(params.partySize || 1)));
  const vegCount = params.vegCount !== undefined ? Math.max(0, Math.trunc(params.vegCount)) : undefined;
  const nonVegCount =
    params.nonVegCount !== undefined ? Math.max(0, Math.trunc(params.nonVegCount)) : undefined;

  const session = await resolveActiveSession(ctx, { createIfMissing: true });
  if (!session) return { success: false, error: "Table or active session not found" };

  const updated = await prisma.session.update({
    where: { id: session.id },
    data: {
      partySize,
      vegCount: vegCount ?? session.vegCount,
      nonVegCount: nonVegCount ?? session.nonVegCount,
      onboardingCompleted: true,
    },
  });

  if (ctx.publishData) {
    await ctx.publishData({
      type: "PARTY_PROFILE_UPDATED",
      sessionId: updated.id,
      partySize: updated.partySize ?? partySize,
      vegCount: updated.vegCount,
      nonVegCount: updated.nonVegCount,
      ts: Date.now(),
    });
  }

  return {
    success: true,
    partySize: updated.partySize,
    vegCount: updated.vegCount,
    nonVegCount: updated.nonVegCount,
    message: `Recorded party profile for Table ${ctx.tableNumber}: ${partySize} guests.`,
  };
}

/**
 * 2. Check Dish Availability (Catalog lookup, ambiguity, dietary policy & stock)
 */
export async function handleCheckDishAvailability(
  ctx: AgentContext,
  params: { dishName: string }
) {
  const session = await resolveActiveSession(ctx, { createIfMissing: false });
  const restaurantId = session?.table.restaurantId ?? ctx.restaurantId;
  const foodType = session?.table.restaurant.foodType ?? "VEG_NON_VEG";
  const allowedDietaries = allowedDietariesForFoodType(foodType);

  const allItems = await prisma.menuItem.findMany({
    where: restaurantId ? { category: { restaurantId } } : undefined,
    include: { variants: true, category: true },
  });

  const matchResult = findBestMenuMatches(allItems, params.dishName);

  if (matchResult.kind === "none") {
    const recommendations = allItems
      .filter(
        (i) =>
          i.isAvailable &&
          i.stockQuantity > 0 &&
          (!allowedDietaries || allowedDietaries.has(i.dietary))
      )
      .slice(0, 3);

    return {
      inMenu: false,
      requestedDish: params.dishName,
      message: `"${params.dishName}" is not served on our menu. We serve Coastal, Punjabi, Tandoori, and Indo-Chinese dishes.`,
      recommendedSpecialties: recommendations.map((i) => ({
        id: i.id,
        name: i.name,
        cuisine: i.cuisine,
        dietary: i.dietary,
        startingPrice: i.variants[0]?.price || 0,
      })),
    };
  }

  if (matchResult.kind === "ambiguous") {
    const compliant = matchResult.items.filter(
      (i) => !allowedDietaries || allowedDietaries.has(i.dietary)
    );
    const candidates = (compliant.length > 0 ? compliant : matchResult.items).map((m) => ({
      id: m.id,
      name: m.name,
      description: m.description,
      spiciness: m.spiciness,
      dietary: m.dietary,
      isAvailable: m.isAvailable && m.stockQuantity > 0,
      variants: m.variants.map((v) => ({
        id: v.id,
        name: v.variantName,
        price: v.price,
      })),
    }));

    if (ctx.publishData && compliant.length > 0) {
      await ctx.publishData({
        type: "MENU_CARDS_SHOWN",
        title: `Which "${params.dishName}" would you like?`,
        items: compliant.map(toMenuItemDTO),
        ts: Date.now(),
      });
    }

    return {
      inMenu: true,
      ambiguous: true,
      requestedDish: params.dishName,
      candidates,
      message: `Multiple dishes match "${params.dishName}": ${candidates.map((c) => c.name).join(", ")}. Ask the guest which one they prefer.`,
    };
  }

  const matched = matchResult.item;
  if (allowedDietaries && !allowedDietaries.has(matched.dietary)) {
    const alternatives = allItems
      .filter((i) => i.isAvailable && i.stockQuantity > 0 && allowedDietaries.has(i.dietary))
      .slice(0, 3);
    return {
      inMenu: false,
      blockedByDietaryPolicy: true,
      requestedDish: matched.name,
      message: `This restaurant operates in ${foodType} mode, so ${matched.name} (${matched.dietary}) is not served.`,
      recommendedSpecialties: alternatives.map((a) => ({
        id: a.id,
        name: a.name,
        dietary: a.dietary,
        startingPrice: a.variants[0]?.price || 0,
      })),
    };
  }

  const isOutOfStock = !matched.isAvailable || matched.stockQuantity <= 0;
  let alternatives: MenuItemWithRelations[] = [];

  if (isOutOfStock) {
    alternatives = allItems
      .filter(
        (i) =>
          i.categoryId === matched.categoryId &&
          i.id !== matched.id &&
          i.isAvailable &&
          i.stockQuantity > 0 &&
          (!allowedDietaries || allowedDietaries.has(i.dietary))
      )
      .slice(0, 3);

    if (ctx.publishData && alternatives.length > 0) {
      await ctx.publishData({
        type: "OUT_OF_STOCK_ALERT",
        requestedItem: matched.name,
        alternatives: alternatives.map(toMenuItemDTO),
        ts: Date.now(),
      });
    }
  }

  return {
    inMenu: true,
    dishName: matched.name,
    description: matched.description,
    spiciness: matched.spiciness,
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
    alternatives: isOutOfStock
      ? alternatives.map((a) => ({
          id: a.id,
          name: a.name,
          dietary: a.dietary,
          variants: a.variants.map((v) => ({ id: v.id, name: v.variantName, price: v.price })),
        }))
      : [],
  };
}

/**
 * 3. Menu Query with Full Catalog Search, Dietary Policy & Group Balancing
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
  const session = await resolveActiveSession(ctx, { createIfMissing: false });
  const restaurantId = session?.table.restaurantId ?? ctx.restaurantId;
  const foodType = session?.table.restaurant.foodType ?? "VEG_NON_VEG";
  const allowedDietaries = allowedDietariesForFoodType(foodType);

  // Fetch all matching available items for the restaurant BEFORE slicing
  const items = await prisma.menuItem.findMany({
    where: {
      ...(restaurantId ? { category: { restaurantId } } : {}),
      ...(cuisine && cuisine !== "ALL" ? { cuisine } : {}),
      ...(dietary && dietary !== "ALL" ? { dietary } : {}),
      isAvailable: true,
      stockQuantity: { gt: 0 },
    },
    include: {
      category: true,
      variants: true,
    },
    orderBy: { name: "asc" },
  });

  let filtered = items.filter((i) => !allowedDietaries || allowedDietaries.has(i.dietary));

  if (query && query.trim()) {
    const normalizedQ = normalizeQueryText(query);
    const tokens = normalizedQ.split(/\s+/).filter((t) => t.length >= 2);
    filtered = filtered.filter((item) => {
      const haystack = `${item.name} ${item.description} ${item.tags} ${item.category.name}`.toLowerCase();
      if (haystack.includes(normalizedQ)) return true;
      return tokens.length > 0 && tokens.every((t) => haystack.includes(t));
    });
  }

  const recommendations = filtered.slice(0, 6).map((item) => {
    let recommendedVariant = item.variants[0]?.variantName || "Regular";
    let advice = "";

    if (numberOfPeople && numberOfPeople >= 3) {
      const fullVariant = item.variants.find((v) => v.variantName.toLowerCase().includes("full"));
      if (fullVariant) {
        recommendedVariant = fullVariant.variantName;
        advice = `For ${numberOfPeople} people, 1 Full portion (or 2 Halves) is ideal.`;
      }
    } else if (numberOfPeople && numberOfPeople <= 2) {
      const halfVariant = item.variants.find(
        (v) =>
          v.variantName.toLowerCase().includes("half") ||
          v.variantName.toLowerCase().includes("single")
      );
      if (halfVariant) {
        recommendedVariant = halfVariant.variantName;
        advice = `For ${numberOfPeople} guests, a Half portion works well.`;
      }
    }

    return {
      ...toMenuItemDTO(item),
      recommendedVariant,
      advice,
      variants: item.variants.map((v) => ({
        id: v.id,
        name: v.variantName,
        variantName: v.variantName,
        price: v.price,
        volumeMl: v.volumeMl,
        sizeCategory: v.sizeCategory,
        servesMin: v.servesMin,
        servesMax: v.servesMax,
        stockCount: v.stockCount,
        serves: `Serves ${v.servesMin}${v.servesMax > v.servesMin ? `-${v.servesMax}` : ""}`,
      })),
    };
  });

  if (ctx.publishData && recommendations.length > 0) {
    await ctx.publishData({
      type: "MENU_CARDS_SHOWN",
      title: query ? `Options for "${query}"` : "Chef's Recommendations",
      items: recommendations.slice(0, 5),
      ts: Date.now(),
    });
  }

  return {
    success: true,
    count: recommendations.length,
    partyBreakdown:
      vegCount || nonVegCount ? `${vegCount || 0} Veg, ${nonVegCount || 0} Non-Veg` : null,
    items: recommendations.slice(0, 5).map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      cuisine: r.cuisine,
      dietary: r.dietary,
      spiciness: r.spiciness,
      recommendedVariant: r.recommendedVariant,
      advice: r.advice,
      variants: r.variants.map((v) => ({
        id: v.id,
        name: v.variantName,
        price: v.price,
        serves: v.serves,
      })),
    })),
  };
}

/**
 * 4. Add to Cart (Persisted in Prisma CartItem, Batch Multi-Item, Ambiguity & Stock Guarded)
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
    return { success: false, message: "No items provided to add to cart." };
  }

  const session = await resolveActiveSession(ctx, { createIfMissing: true });
  if (!session) {
    return { success: false, message: "Active table session not found." };
  }

  const allowedDietaries = allowedDietariesForFoodType(session.table.restaurant.foodType);
  const allDishes = await prisma.menuItem.findMany({
    where: { category: { restaurantId: session.table.restaurantId } },
    include: { variants: true, category: true },
  });

  const existingCartRows = await prisma.cartItem.findMany({
    where: { sessionId: session.id },
  });

  const addedItems: CartItem[] = [];
  const outOfStockItems: string[] = [];
  const notFoundItems: string[] = [];
  const ambiguousItems: Array<{ query: string; candidates: string[] }> = [];
  const blockedItems: string[] = [];
  const suggestedAlternatives: MenuItemWithRelations[] = [];

  for (const item of itemsToAdd) {
    const match = findBestMenuMatches(allDishes, item.dishName);

    if (match.kind === "none") {
      notFoundItems.push(item.dishName);
      continue;
    }

    if (match.kind === "ambiguous") {
      const compliant = match.items.filter(
        (d) => !allowedDietaries || allowedDietaries.has(d.dietary)
      );
      const candidates = compliant.length > 0 ? compliant : match.items;
      ambiguousItems.push({
        query: item.dishName,
        candidates: candidates.map((c) => c.name),
      });
      if (ctx.publishData && candidates.length > 0) {
        await ctx.publishData({
          type: "MENU_CARDS_SHOWN",
          title: `Select "${item.dishName}" option`,
          items: candidates.map(toMenuItemDTO),
          ts: Date.now(),
        });
      }
      continue;
    }

    const matchedDish = match.item;

    if (allowedDietaries && !allowedDietaries.has(matchedDish.dietary)) {
      blockedItems.push(matchedDish.name);
      continue;
    }

    const qty = item.quantity && item.quantity > 0 ? Math.min(25, Math.trunc(item.quantity)) : 1;
    const alreadyInCartQty = existingCartRows
      .filter((r) => r.menuItemId === matchedDish.id)
      .reduce((sum, r) => sum + r.quantity, 0);

    if (!matchedDish.isAvailable || matchedDish.stockQuantity < alreadyInCartQty + qty) {
      outOfStockItems.push(matchedDish.name);
      const alternatives = allDishes
        .filter(
          (d) =>
            d.categoryId === matchedDish.categoryId &&
            d.id !== matchedDish.id &&
            d.isAvailable &&
            d.stockQuantity > 0 &&
            (!allowedDietaries || allowedDietaries.has(d.dietary))
        )
        .slice(0, 3);
      suggestedAlternatives.push(...alternatives);
      continue;
    }

    const selectedVariant = resolvePortionVariant(matchedDish, item);
    if (!selectedVariant) {
      notFoundItems.push(item.dishName);
      continue;
    }

    const finalChefNote = sanitizeChefNotes(item.chefNotes || item.customNotes);

    const existingMatchingRow = await prisma.cartItem.findFirst({
      where: {
        sessionId: session.id,
        menuItemId: matchedDish.id,
        portionVariantId: selectedVariant.id,
        customNotes: finalChefNote,
      },
    });

    const savedRow = existingMatchingRow
      ? await prisma.cartItem.update({
          where: { id: existingMatchingRow.id },
          data: { quantity: existingMatchingRow.quantity + qty },
        })
      : await prisma.cartItem.create({
          data: {
            sessionId: session.id,
            menuItemId: matchedDish.id,
            portionVariantId: selectedVariant.id,
            quantity: qty,
            customNotes: finalChefNote,
          },
        });

    addedItems.push({
      id: savedRow.id,
      menuItemId: matchedDish.id,
      dishName: matchedDish.name,
      portionVariantId: selectedVariant.id,
      variantName: selectedVariant.variantName,
      unitPrice: selectedVariant.price,
      quantity: qty,
      totalPrice: Math.round(selectedVariant.price * qty * 100) / 100,
      customNotes: finalChefNote ?? undefined,
      dietary: matchedDish.dietary,
    });
  }

  const { cart, subTotal } = await getSessionCart(session.id);

  if (ctx.publishData) {
    if (addedItems.length > 0) {
      await ctx.publishData({
        type: "ITEM_ADDED",
        sessionId: session.id,
        items: addedItems,
        ts: Date.now(),
      });
      await ctx.publishData({
        type: "CART_UPDATED",
        sessionId: session.id,
        cart,
        subTotal,
        ts: Date.now(),
      });
    }
    if (outOfStockItems.length > 0) {
      await ctx.publishData({
        type: "OUT_OF_STOCK_ALERT",
        requestedItem: outOfStockItems.join(", "),
        alternatives: suggestedAlternatives.slice(0, 3).map(toMenuItemDTO),
        ts: Date.now(),
      });
    }
  }

  const success = addedItems.length > 0;
  let message = "Items not found on menu.";
  if (success) {
    message = `Added ${addedItems.map((i) => `${i.quantity}x ${i.dishName} (${i.variantName})`).join(", ")}.`;
  } else if (ambiguousItems.length > 0) {
    message = `Clarification needed for ${ambiguousItems
      .map((a) => `${a.query} (options: ${a.candidates.join(" or ")})`)
      .join("; ")}.`;
  } else if (outOfStockItems.length > 0) {
    message = `${outOfStockItems.join(", ")} is currently out of stock. Available alternatives: ${suggestedAlternatives
      .slice(0, 3)
      .map((a) => a.name)
      .join(", ")}.`;
  } else if (blockedItems.length > 0) {
    message = `${blockedItems.join(", ")} cannot be served in ${session.table.restaurant.foodType} mode.`;
  }

  return {
    success,
    addedItems,
    addedItem: addedItems[0] || null,
    updatedCart: cart,
    subTotal,
    ambiguous: ambiguousItems.length > 0,
    ambiguousItems,
    outOfStock: outOfStockItems.length > 0,
    outOfStockItems,
    blockedItems,
    notFound: notFoundItems.length > 0,
    notFoundItems,
    suggestedAlternatives: suggestedAlternatives.slice(0, 3).map((a) => a.name),
    alternativeItems: suggestedAlternatives.slice(0, 3).map(toMenuItemDTO),
    message,
  };
}

/**
 * 4.2. Direct Variant Addition (Used by DisambiguationCarousel / OutOfStockAlert UI clicks)
 */
export async function handleAddCartVariantById(
  ctx: AgentContext,
  params: {
    menuItemId: string;
    portionVariantId: string;
    quantity?: number;
    customNotes?: string;
  }
) {
  const session = await resolveActiveSession(ctx, { createIfMissing: false });
  if (!session) return { success: false, error: "Active table session not found." };

  const dish = await prisma.menuItem.findFirst({
    where: {
      id: params.menuItemId,
      category: { restaurantId: session.table.restaurantId },
    },
    include: { variants: true },
  });

  if (!dish) return { success: false, error: "Dish not found." };
  const variant = dish.variants.find((v) => v.id === params.portionVariantId) ?? dish.variants[0];
  if (!variant) return { success: false, error: "Portion variant not found." };

  const qty = Math.max(1, Math.min(25, Math.trunc(params.quantity ?? 1)));
  if (!dish.isAvailable || dish.stockQuantity < qty) {
    return { success: false, error: `${dish.name} is out of stock.` };
  }

  const notes = sanitizeChefNotes(params.customNotes);
  const existing = await prisma.cartItem.findFirst({
    where: {
      sessionId: session.id,
      menuItemId: dish.id,
      portionVariantId: variant.id,
      customNotes: notes,
    },
  });

  if (existing) {
    await prisma.cartItem.update({
      where: { id: existing.id },
      data: { quantity: existing.quantity + qty },
    });
  } else {
    await prisma.cartItem.create({
      data: {
        sessionId: session.id,
        menuItemId: dish.id,
        portionVariantId: variant.id,
        quantity: qty,
        customNotes: notes,
      },
    });
  }

  const { cart, subTotal } = await emitCartUpdate(ctx, session.id);
  return { success: true, updatedCart: cart, subTotal };
}

/**
 * 4.4. Update Quantity or Custom Notes on an Existing Cart Item
 */
export async function handleUpdateCartItem(
  ctx: AgentContext,
  params: {
    cartItemId?: string;
    dishName?: string;
    quantity?: number;
    customNotes?: string;
  }
) {
  const session = await resolveActiveSession(ctx, { createIfMissing: false });
  if (!session) return { success: false, message: "Active table session not found." };

  const rows = await prisma.cartItem.findMany({
    where: { sessionId: session.id },
    include: { menuItem: true, portionVariant: true },
  });

  const target = params.cartItemId
    ? rows.find((r) => r.id === params.cartItemId)
    : params.dishName
    ? rows.find((r) => matchMenuItem({ name: r.menuItem.name, tags: r.menuItem.tags }, params.dishName!))
    : undefined;

  if (!target) {
    return {
      success: false,
      message: `Could not find ${params.dishName || "that item"} in your cart.`,
    };
  }

  if (params.quantity !== undefined && params.quantity <= 0) {
    await prisma.cartItem.delete({ where: { id: target.id } });
    const { cart, subTotal } = await emitCartUpdate(ctx, session.id);
    if (ctx.publishData) {
      await ctx.publishData({
        type: "ITEM_REMOVED",
        sessionId: session.id,
        menuItemId: target.menuItemId,
        dishName: target.menuItem.name,
        ts: Date.now(),
      });
    }
    return {
      success: true,
      updatedCart: cart,
      subTotal,
      message: `Removed ${target.menuItem.name} from cart.`,
    };
  }

  const nextQty =
    params.quantity !== undefined ? Math.min(25, Math.trunc(params.quantity)) : target.quantity;
  if (nextQty > target.menuItem.stockQuantity) {
    return {
      success: false,
      message: `Only ${target.menuItem.stockQuantity} portions of ${target.menuItem.name} are left in stock.`,
    };
  }

  const nextNotes =
    params.customNotes !== undefined ? sanitizeChefNotes(params.customNotes) : target.customNotes;

  await prisma.cartItem.update({
    where: { id: target.id },
    data: {
      quantity: nextQty,
      customNotes: nextNotes,
    },
  });

  const { cart, subTotal } = await emitCartUpdate(ctx, session.id);
  return {
    success: true,
    updatedCart: cart,
    subTotal,
    message: `Updated ${target.menuItem.name} (${nextQty}x${nextNotes ? `, note: ${nextNotes}` : ""}).`,
  };
}

/**
 * 4.5. Remove Item (or Reduce Quantity) from Cart
 */
export async function handleRemoveFromCart(
  ctx: AgentContext,
  params: { dishName: string; quantity?: number },
  legacyCart?: CartItem[]
) {
  const session = await resolveActiveSession(ctx, { createIfMissing: false });

  if (!session && legacyCart) {
    const index = legacyCart.findIndex((i) => matchMenuItem({ name: i.dishName }, params.dishName));
    if (index === -1) {
      return { success: false, message: `Could not find ${params.dishName} in your cart.` };
    }
    const removed = legacyCart.splice(index, 1)[0];
    return {
      success: true,
      removedItem: removed,
      updatedCart: legacyCart,
      message: `Removed ${removed.dishName} from cart.`,
    };
  }

  if (!session) {
    return { success: false, message: "Active table session not found." };
  }

  const rows = await prisma.cartItem.findMany({
    where: { sessionId: session.id },
    include: { menuItem: true, portionVariant: true },
  });

  const target = rows.find((r) =>
    matchMenuItem({ name: r.menuItem.name, tags: r.menuItem.tags }, params.dishName)
  );
  if (!target) {
    return { success: false, message: `Could not find ${params.dishName} in your cart.` };
  }

  const removeQty = params.quantity && params.quantity > 0 ? Math.trunc(params.quantity) : null;
  if (removeQty && removeQty < target.quantity) {
    await prisma.cartItem.update({
      where: { id: target.id },
      data: { quantity: target.quantity - removeQty },
    });
  } else {
    await prisma.cartItem.delete({ where: { id: target.id } });
  }

  const { cart, subTotal } = await emitCartUpdate(ctx, session.id);

  if (ctx.publishData) {
    await ctx.publishData({
      type: "ITEM_REMOVED",
      sessionId: session.id,
      menuItemId: target.menuItemId,
      dishName: target.menuItem.name,
      ts: Date.now(),
    });
  }

  return {
    success: true,
    removedItem: {
      menuItemId: target.menuItemId,
      dishName: target.menuItem.name,
    },
    updatedCart: cart,
    subTotal,
    message:
      removeQty && removeQty < target.quantity
        ? `Reduced ${target.menuItem.name} by ${removeQty}.`
        : `Removed ${target.menuItem.name} from cart.`,
  };
}

/**
 * 5. Confirm & Place Order to Kitchen (Atomic Stock Verification, DB Pricing & Idempotency)
 */
export async function handlePlaceOrder(
  ctx: AgentContext,
  legacyItems?: Array<{
    menuItemId: string;
    portionVariantId: string;
    quantity: number;
    customNotes?: string;
  }>,
  idempotencyKey?: string
) {
  const session = await resolveActiveSession(ctx, { createIfMissing: false });
  if (!session) {
    return { success: false, message: "Active table session not found." };
  }

  const txResult = await prisma.$transaction(
    async (tx) => {
      if (idempotencyKey) {
        const existingOrder = await tx.order.findUnique({
          where: { idempotencyKey },
          include: { items: { include: { menuItem: true, portionVariant: true } } },
        });
        if (existingOrder) {
          return { duplicate: true as const, order: existingOrder };
        }
      }

      const dbCartRows = await tx.cartItem.findMany({
        where: { sessionId: session.id },
        include: { menuItem: true, portionVariant: true },
      });

      const sourceItems =
        dbCartRows.length > 0
          ? dbCartRows.map((r) => ({
              menuItemId: r.menuItemId,
              portionVariantId: r.portionVariantId,
              quantity: r.quantity,
              customNotes: r.customNotes ?? undefined,
            }))
          : legacyItems || [];

      if (sourceItems.length === 0) {
        return { empty: true as const };
      }

      const uniqueMenuIds = [...new Set(sourceItems.map((i) => i.menuItemId))];
      const dishes = await tx.menuItem.findMany({
        where: {
          id: { in: uniqueMenuIds },
          category: { restaurantId: session.table.restaurantId },
        },
        include: { variants: true },
      });
      const dishById = new Map(dishes.map((d) => [d.id, d]));

      const verifiedItems: Array<{
        menuItemId: string;
        portionVariantId: string;
        quantity: number;
        unitPrice: number;
        totalPrice: number;
        customNotes: string | null;
      }> = [];

      const stockDecrements = new Map<string, number>();

      for (const item of sourceItems) {
        const dish = dishById.get(item.menuItemId);

        if (!dish) {
          return { invalidItem: true as const, reason: "Menu item not found for restaurant." };
        }

        const variant = dish.variants.find((v) => v.id === item.portionVariantId) ?? dish.variants[0];
        if (!variant) {
          return { invalidItem: true as const, reason: `Variant not found for ${dish.name}.` };
        }

        const qty = Math.max(1, Math.trunc(item.quantity || 1));
        const pendingTotalQty = (stockDecrements.get(dish.id) ?? 0) + qty;
        if (!dish.isAvailable || dish.stockQuantity < pendingTotalQty) {
          const alternatives = await tx.menuItem.findMany({
            where: {
              categoryId: dish.categoryId,
              isAvailable: true,
              stockQuantity: { gt: 0 },
              id: { not: dish.id },
            },
            include: { variants: true, category: true },
            take: 3,
          });
          return {
            outOfStock: true as const,
            dishName: dish.name,
            availableStock: dish.stockQuantity,
            alternatives,
          };
        }

        stockDecrements.set(dish.id, pendingTotalQty);

        const unitPrice = variant.price;
        verifiedItems.push({
          menuItemId: dish.id,
          portionVariantId: variant.id,
          quantity: qty,
          unitPrice,
          totalPrice: Math.round(unitPrice * qty * 100) / 100,
          customNotes: sanitizeChefNotes(item.customNotes),
        });
      }

      const [orderCount] = await Promise.all([
        tx.order.count({ where: { sessionId: session.id } }),
        ...Array.from(stockDecrements.entries()).map(([dishId, decQty]) => {
          const dish = dishById.get(dishId)!;
          return tx.menuItem.update({
            where: { id: dishId },
            data: {
              stockQuantity: { decrement: decQty },
              isAvailable: dish.stockQuantity - decQty > 0,
            },
          });
        }),
      ]);

      const order = await tx.order.create({
        data: {
          sessionId: session.id,
          orderSeq: orderCount + 1,
          idempotencyKey: idempotencyKey || undefined,
          status: "PLACED",
          items: {
            create: verifiedItems.map((i) => ({
              menuItemId: i.menuItemId,
              portionVariantId: i.portionVariantId,
              quantity: i.quantity,
              unitPrice: i.unitPrice,
              totalPrice: i.totalPrice,
              customNotes: i.customNotes,
              status: "PLACED",
            })),
          },
        },
        include: {
          items: { include: { menuItem: true, portionVariant: true } },
        },
      });

      await tx.cartItem.deleteMany({ where: { sessionId: session.id } });

      return { duplicate: false as const, order };
    },
    { maxWait: 10000, timeout: 20000 }
  );

  if ("empty" in txResult && txResult.empty) {
    return {
      success: false,
      message: "Cart is empty. Please add items before placing an order.",
    };
  }

  if ("invalidItem" in txResult && txResult.invalidItem) {
    return { success: false, message: txResult.reason };
  }

  if ("outOfStock" in txResult && txResult.outOfStock) {
    if (ctx.publishData) {
      await ctx.publishData({
        type: "OUT_OF_STOCK_ALERT",
        requestedItem: txResult.dishName,
        alternatives: txResult.alternatives.map(toMenuItemDTO),
        ts: Date.now(),
      });
    }
    return {
      success: false,
      outOfStock: true,
      dishName: txResult.dishName,
      availableStock: txResult.availableStock,
      alternatives: txResult.alternatives.map(toMenuItemDTO),
      message: `${txResult.dishName} is currently out of stock.`,
    };
  }

  const orderDTO: OrderDTO = {
    id: txResult.order.id,
    orderSeq: txResult.order.orderSeq,
    status: txResult.order.status,
    createdAt: txResult.order.createdAt.toISOString(),
    items: txResult.order.items.map((item) => ({
      id: item.id,
      menuItemId: item.menuItemId,
      dishName: item.menuItem.name,
      variantName: item.portionVariant.variantName,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      totalPrice: item.totalPrice,
      customNotes: item.customNotes,
      status: item.status as OrderDTO["items"][number]["status"],
      servedAt: item.servedAt ? item.servedAt.toISOString() : null,
    })),
  };

  if (ctx.publishData) {
    await ctx.publishData({
      type: "ORDER_PLACED",
      sessionId: session.id,
      order: orderDTO,
      ts: Date.now(),
    });
    await ctx.publishData({
      type: "CART_UPDATED",
      sessionId: session.id,
      cart: [],
      subTotal: 0,
      ts: Date.now(),
    });
  }

  return {
    success: true,
    duplicatePrevented: txResult.duplicate,
    orderId: orderDTO.id,
    orderSeq: orderDTO.orderSeq,
    order: orderDTO,
    updatedCart: [],
    message: `Order #${orderDTO.orderSeq} submitted to kitchen for preparation!`,
  };
}

/**
 * 6. Request Bill & Generate Statutory GST + NPCI UPI Settlement (Idempotent)
 */
export async function handleRequestBill(ctx: AgentContext) {
  let targetSessionId = ctx.sessionId;
  if (!targetSessionId) {
    const session = await resolveActiveSession(ctx, { createIfMissing: false });
    if (!session) {
      return { success: false, message: "No active session found for this table." };
    }
    targetSessionId = session.id;
  }

  const fullSession = await prisma.session.findUnique({
    where: { id: targetSessionId },
    include: {
      table: { include: { restaurant: true } },
      orders: {
        include: { items: { include: { menuItem: true, portionVariant: true } } },
      },
      bills: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!fullSession || fullSession.status !== "ACTIVE" || fullSession.table.tableNumber !== ctx.tableNumber) {
    return { success: false, message: "No active session found for this table." };
  }

  const allItems = fullSession.orders.flatMap((o) => o.items);
  if (allItems.length === 0) {
    return { success: false, message: "No confirmed orders placed yet to bill." };
  }

  const subTotal = Math.round(allItems.reduce((s, i) => s + i.totalPrice, 0) * 100) / 100;
  const gstRate = fullSession.table.restaurant.gstRatePercent || 5.0;
  const cgstRate = gstRate / 2;
  const sgstRate = gstRate / 2;
  const cgstAmount = Math.round(((subTotal * cgstRate) / 100) * 100) / 100;
  const sgstAmount = Math.round(((subTotal * sgstRate) / 100) * 100) / 100;
  const totalAmount = Math.round((subTotal + cgstAmount + sgstAmount) * 100) / 100;

  const upiVpa = fullSession.table.restaurant.upiVpa || "spiceharbor@icici";
  const upiName = fullSession.table.restaurant.upiPayeeName || "The Spice Harbor";

  const existingUnpaid = fullSession.bills.find((b) => b.paymentStatus === "UNPAID");

  // Reuse existing unpaid bill if totals still match; otherwise update it with new orders
  if (existingUnpaid && existingUnpaid.subTotal === subTotal) {
    const existingSnapshot = JSON.parse(existingUnpaid.invoiceSnapshot) as Record<string, unknown>;
    const existingUpiUri =
      (existingSnapshot.upiIntentUri as string) ||
      `upi://pay?pa=${encodeURIComponent(upiVpa)}&pn=${encodeURIComponent(upiName)}&am=${totalAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Table_${ctx.tableNumber}_${existingUnpaid.invoiceNumber}`)}`;

    const billDTO: BillDTO = {
      id: existingUnpaid.id,
      invoiceNumber: existingUnpaid.invoiceNumber,
      subTotal: existingUnpaid.subTotal,
      cgstAmount: existingUnpaid.cgstAmount,
      sgstAmount: existingUnpaid.sgstAmount,
      totalAmount: existingUnpaid.totalAmount,
      paymentStatus: existingUnpaid.paymentStatus as BillDTO["paymentStatus"],
      paymentMethod: existingUnpaid.paymentMethod,
      upiVpa,
      upiName,
      upiIntentUri: existingUpiUri,
      createdAt: existingUnpaid.createdAt.toISOString(),
    };

    if (ctx.publishData) {
      await ctx.publishData({
        type: "BILL_REQUESTED",
        sessionId: fullSession.id,
        bill: billDTO,
        snapshot: existingSnapshot,
        ts: Date.now(),
      });
    }

    return {
      success: true,
      bill: billDTO,
      snapshot: existingSnapshot,
      invoiceNumber: billDTO.invoiceNumber,
      subTotal: billDTO.subTotal,
      taxes: Math.round((billDTO.cgstAmount + billDTO.sgstAmount) * 100) / 100,
      totalAmount: billDTO.totalAmount,
      upiIntentUri: existingUpiUri,
    };
  }

  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const invoiceNumber =
    existingUnpaid?.invoiceNumber ||
    `INV-${dateStr}-${Math.floor(1000 + Math.random() * 9000)}-${Date.now().toString().slice(-3)}`;

  const transactionNote = `Table_${fullSession.table.tableNumber}_${invoiceNumber}`;
  const upiIntentUri = `upi://pay?pa=${encodeURIComponent(upiVpa)}&pn=${encodeURIComponent(upiName)}&am=${totalAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(transactionNote)}`;

  const snapshot = {
    restaurant: {
      name: fullSession.table.restaurant.name,
      legalEntityName: fullSession.table.restaurant.legalEntityName,
      address: fullSession.table.restaurant.address,
      gstin: fullSession.table.restaurant.gstin,
      fssaiLicense: fullSession.table.restaurant.fssaiLicense,
    },
    tableNumber: fullSession.table.tableNumber,
    invoiceNumber,
    items: allItems.map((i) => ({
      dishName: i.menuItem.name,
      variantName: i.portionVariant.variantName,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      totalPrice: i.totalPrice,
      customNotes: i.customNotes,
    })),
    subTotal,
    cgstRate,
    cgstAmount,
    sgstRate,
    sgstAmount,
    totalAmount,
    upiVpa,
    upiIntentUri,
    generatedAt: new Date().toISOString(),
  };

  const bill = existingUnpaid
    ? await prisma.bill.update({
        where: { id: existingUnpaid.id },
        data: {
          subTotal,
          cgstAmount,
          sgstAmount,
          totalAmount,
          invoiceSnapshot: JSON.stringify(snapshot),
        },
      })
    : await prisma.bill.create({
        data: {
          sessionId: fullSession.id,
          invoiceNumber,
          subTotal,
          cgstAmount,
          sgstAmount,
          totalAmount,
          paymentStatus: "UNPAID",
          invoiceSnapshot: JSON.stringify(snapshot),
        },
      });

  const billDTO: BillDTO = {
    id: bill.id,
    invoiceNumber: bill.invoiceNumber,
    subTotal: bill.subTotal,
    cgstAmount: bill.cgstAmount,
    sgstAmount: bill.sgstAmount,
    totalAmount: bill.totalAmount,
    paymentStatus: bill.paymentStatus as BillDTO["paymentStatus"],
    paymentMethod: bill.paymentMethod,
    upiVpa,
    upiName,
    upiIntentUri,
    createdAt: bill.createdAt.toISOString(),
  };

  if (ctx.publishData) {
    await ctx.publishData({
      type: "BILL_REQUESTED",
      sessionId: fullSession.id,
      bill: billDTO,
      snapshot,
      ts: Date.now(),
    });
  }

  return {
    success: true,
    bill: billDTO,
    snapshot,
    invoiceNumber,
    subTotal,
    taxes: Math.round((cgstAmount + sgstAmount) * 100) / 100,
    totalAmount,
    upiIntentUri,
  };
}
