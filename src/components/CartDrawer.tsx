"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ShoppingBag, X, Plus, Minus, Utensils, Receipt } from "lucide-react";
import { CartItem } from "@/lib/types";

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQty: (index: number, newQty: number) => void;
  onConfirmOrder: () => void;
  isSubmitting?: boolean;
  tableNumber?: string;
  contained?: boolean;
  hasConfirmedOrders?: boolean;
  onGenerateBill?: () => void;
}

export function CartDrawer({
  isOpen,
  onClose,
  items,
  onUpdateQty,
  onConfirmOrder,
  isSubmitting = false,
  tableNumber,
  contained = false,
  hasConfirmedOrders = false,
  onGenerateBill,
}: CartDrawerProps) {
  const subTotal = items.reduce((sum, item) => sum + item.totalPrice, 0);
  const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const posClass = contained ? "absolute" : "fixed";

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.72 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className={`${posClass} inset-0 bg-black z-40 backdrop-blur-sm`}
          />

          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 260 }}
            className={`${posClass} inset-x-0 bottom-0 top-14 max-w-lg mx-auto rounded-t-[30px] bg-neutral-950/95 backdrop-blur-2xl border-t border-white/15 z-50 flex flex-col justify-between shadow-[0_-20px_60px_rgba(0,0,0,0.95)]`}
          >
            {/* Header */}
            <div className="p-5 pb-3 flex flex-col border-b border-white/10">
              <div className="w-12 h-1 bg-white/25 rounded-full self-center mb-4" />
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-medium text-white tracking-tight flex items-center gap-2">
                    Active Order
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      {totalCount} {totalCount === 1 ? "Item" : "Items"}
                    </span>
                  </h3>
                  {tableNumber && (
                    <p className="text-xs text-neutral-400 mt-0.5">Table {tableNumber}</p>
                  )}
                </div>
                <button
                  onClick={onClose}
                  aria-label="Close Cart"
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Items List */}
            <div className="flex-1 overflow-y-auto px-5 py-3 space-y-2.5 no-scrollbar">
              {items.length === 0 ? (
                <div className="text-center py-12 text-neutral-500">
                  <ShoppingBag className="w-10 h-10 mx-auto mb-2 opacity-30" />
                  <p className="text-sm text-neutral-300">Your cart is empty.</p>
                  <p className="text-xs text-neutral-500 mt-1">
                    Speak or type to add dishes, e.g. &ldquo;Add one Butter Chicken&rdquo;.
                  </p>
                </div>
              ) : (
                items.map((item, idx) => (
                  <div
                    key={`${item.dishName}-${item.variantName}-${idx}`}
                    className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              item.dietary === "VEG" ? "bg-emerald-400" : "bg-rose-400"
                            }`}
                          />
                          <span className="text-sm font-medium text-white">{item.dishName}</span>
                        </div>
                        <p className="text-[11px] text-neutral-400 mt-0.5">
                          {item.variantName} • ₹{item.unitPrice} each
                        </p>
                      </div>
                      <span className="text-sm font-medium text-white tabular-nums">
                        ₹{item.totalPrice}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-1.5 border-t border-white/5 text-xs">
                      <span className="text-[11px] text-neutral-400 italic truncate max-w-[165px]">
                        {item.customNotes ? `Note: "${item.customNotes}"` : "Ready to fire"}
                      </span>

                      <div className="flex items-center space-x-2 bg-white/5 rounded-lg px-2 py-1 border border-white/10">
                        <button
                          onClick={() => onUpdateQty(idx, item.quantity - 1)}
                          aria-label="Decrease quantity"
                          className="text-neutral-400 hover:text-white cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-xs font-semibold text-white px-1 tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() => onUpdateQty(idx, item.quantity + 1)}
                          aria-label="Increase quantity"
                          className="text-neutral-400 hover:text-white cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}

              {items.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/10 flex items-center justify-between text-xs">
                  <span className="text-neutral-400">Cart Subtotal (excl. GST)</span>
                  <span className="text-sm font-semibold text-emerald-400 tabular-nums">
                    ₹{subTotal}
                  </span>
                </div>
              )}
            </div>

            {/* Bottom Actions */}
            <div className="p-5 pt-3 border-t border-white/10 bg-black/80 flex flex-col gap-2">
              {items.length > 0 && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={onConfirmOrder}
                  className="w-full py-3.5 px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-black font-semibold text-xs flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(78,222,163,0.35)] active:scale-[0.98] transition disabled:opacity-50 cursor-pointer"
                >
                  <Utensils className="w-4 h-4 pointer-events-none" />
                  <span className="pointer-events-none">
                    {isSubmitting
                      ? "Sending to Kitchen..."
                      : `Send ${totalCount} ${totalCount === 1 ? "Item" : "Items"} to Kitchen (₹${subTotal})`}
                  </span>
                </button>
              )}

              {hasConfirmedOrders && onGenerateBill && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGenerateBill();
                  }}
                  className="w-full py-2.5 px-4 rounded-xl glass-pill text-neutral-200 hover:text-white hover:bg-white/10 font-medium text-xs flex items-center justify-center gap-2 border border-white/10 active:scale-[0.98] transition cursor-pointer"
                >
                  <Receipt className="w-3.5 h-3.5 text-fuchsia-400 pointer-events-none" />
                  <span className="pointer-events-none">Generate Invoice Bill</span>
                </button>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
