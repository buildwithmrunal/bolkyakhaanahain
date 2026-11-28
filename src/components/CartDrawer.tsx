"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ShoppingBag, X, Plus, Minus, Send, CheckCircle2 } from "lucide-react";
import { CartItem } from "@/lib/types";

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQty: (index: number, newQty: number) => void;
  onConfirmOrder: () => void;
  isSubmitting?: boolean;
}

export function CartDrawer({
  isOpen,
  onClose,
  items,
  onUpdateQty,
  onConfirmOrder,
  isSubmitting = false,
}: CartDrawerProps) {
  const subTotal = items.reduce((sum, item) => sum + item.totalPrice, 0);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.6 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black z-40 backdrop-blur-sm"
          />

          {/* Drawer Container */}
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 25, stiffness: 220 }}
            className="fixed bottom-0 left-0 right-0 max-w-lg mx-auto bg-neutral-900 border-t border-neutral-800 rounded-t-3xl z-50 p-5 shadow-2xl flex flex-col max-h-[85vh]"
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-amber-400" />
                <h3 className="text-base font-bold text-white">Your Table Order</h3>
                <span className="text-xs bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full font-medium">
                  {items.length} {items.length === 1 ? "item" : "items"}
                </span>
              </div>
              <button
                onClick={onClose}
                className="p-1 rounded-full text-neutral-400 hover:text-white bg-neutral-800/60"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Items List */}
            <div className="flex-1 overflow-y-auto py-3 space-y-3 no-scrollbar">
              {items.length === 0 ? (
                <div className="text-center py-10 text-neutral-500">
                  <ShoppingBag className="w-12 h-12 mx-auto mb-2 opacity-30" />
                  <p className="text-sm">Your cart is currently empty.</p>
                  <p className="text-xs text-neutral-600 mt-1">
                    Speak to the AI to add dishes e.g. "Add one full Butter Chicken"
                  </p>
                </div>
              ) : (
                items.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between p-3 rounded-2xl bg-neutral-800/60 border border-neutral-700/50"
                  >
                    <div className="flex-1 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            item.dietary === "VEG" ? "bg-emerald-400" : "bg-rose-400"
                          }`}
                        />
                        <h4 className="text-sm font-semibold text-neutral-100">{item.dishName}</h4>
                      </div>
                      <div className="text-xs text-neutral-400 mt-0.5">
                        Portion: <span className="text-neutral-200">{item.variantName}</span> • ₹{item.unitPrice} each
                      </div>
                      {item.customNotes && (
                        <div className="text-[11px] text-amber-300/80 mt-1 italic">
                          Note: "{item.customNotes}"
                        </div>
                      )}
                    </div>

                    {/* Quantity controls */}
                    <div className="flex items-center gap-2">
                      <div className="flex items-center bg-neutral-900 border border-neutral-700 rounded-xl px-1.5 py-1">
                        <button
                          onClick={() => onUpdateQty(idx, item.quantity - 1)}
                          className="p-1 text-neutral-400 hover:text-white"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-6 text-center text-xs font-bold text-white">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() => onUpdateQty(idx, item.quantity + 1)}
                          className="p-1 text-neutral-400 hover:text-white"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <span className="w-16 text-right font-bold text-sm text-amber-400">
                        ₹{item.totalPrice}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer Summary & Confirm Button */}
            {items.length > 0 && (
              <div className="pt-3 border-t border-neutral-800 space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-neutral-400">Estimated Subtotal</span>
                  <span className="text-lg font-bold text-white">₹{subTotal}</span>
                </div>

                <button
                  disabled={isSubmitting}
                  onClick={onConfirmOrder}
                  className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-orange-500/25 transition disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? (
                    <span>Sending to Kitchen...</span>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Confirm & Send to Kitchen</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
