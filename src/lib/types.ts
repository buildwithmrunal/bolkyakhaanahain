export type DietaryType = "VEG" | "NON_VEG" | "SEAFOOD" | "EGG" | "VEGAN";
export type SpicinessType = "MILD" | "MEDIUM" | "SPICY" | "EXTRA_SPICY";
export type CuisineType = "COASTAL" | "PUNJABI" | "TANDOORI" | "CHINESE" | "BREADS_RICE" | "BEVERAGES" | "DESSERTS";

export interface PortionVariantDTO {
  id: string;
  variantName: string;
  price: number;
  servesMin: number;
  servesMax: number;
  calories?: number | null;
  stockCount: number;
}

export interface MenuItemDTO {
  id: string;
  name: string;
  description: string;
  dietary: DietaryType;
  spiciness: SpicinessType;
  cuisine: CuisineType;
  categoryId: string;
  categoryName?: string;
  imageUrl?: string | null;
  tags: string;
  isAvailable: boolean;
  stockQuantity: number;
  suggestedAlts?: string | null;
  variants: PortionVariantDTO[];
}

export interface CartItem {
  id?: string;
  menuItemId: string;
  dishName: string;
  portionVariantId: string;
  variantName: string;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
  customNotes?: string;
  dietary: string;
}

export interface OrderItemDTO {
  id: string;
  menuItemId: string;
  dishName: string;
  variantName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  customNotes?: string | null;
  status: "PLACED" | "PREPARING" | "SERVING_NOW" | "SERVED" | "CANCELLED";
  servedAt?: string | null;
}

export interface OrderDTO {
  id: string;
  orderSeq: number;
  status: string;
  createdAt: string;
  items: OrderItemDTO[];
}

export interface BillDTO {
  id: string;
  invoiceNumber: string;
  subTotal: number;
  cgstAmount: number;
  sgstAmount: number;
  totalAmount: number;
  paymentStatus: "UNPAID" | "PAID";
  paymentMethod?: string | null;
  upiVpa: string;
  upiName: string;
  upiIntentUri: string;
  createdAt: string;
}

export interface ChatMessageDTO {
  id: string;
  sender: "user" | "waiter";
  content: string;
  source: "voice" | "text";
  metadata?: {
    actionTaken?: string;
    cards?: MenuItemDTO[];
    outOfStock?: {
      requestedItem: string;
      alternatives: MenuItemDTO[];
    };
    orderSummary?: string;
    error?: boolean;
  } | null;
  createdAt: string;
}
