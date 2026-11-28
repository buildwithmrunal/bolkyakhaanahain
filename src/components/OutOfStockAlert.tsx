"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { AlertTriangle, Plus, X } from "lucide-react";

interface AltItem {
  id: string;
  name: string;
  dietary?: string;
  variants: Array<{ name?: string; variantName?: string; price: number }>;
}

interface OutOfStockAlertProps {
  requestedItem: string;
  alternatives: AltItem[];
  onSelectAlternative: (item: AltItem) => void;
  onDismiss: () => void;
}

export function OutOfStockAlert({
  requestedItem,
  alternatives,
  onSelectAlternative,
  onDismiss,
}: OutOfStockAlertProps) {
  if (!requestedItem) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: -10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: -10 }}
        className="w-full my-3 p-4 rounded-2xl bg-gradient-to-r from-red-950/70 via-neutral-900 to-amber-950/60 border border-red-500/30 shadow-2xl backdrop-blur-md"
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-full bg-red-500/20 border border-red-500/40 flex items-center justify-center text-red-400">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-red-200">
                "{requestedItem}" is Currently Out of Stock
              </h4>
              <p className="text-xs text-neutral-300 mt-0.5">
                We apologize for the inconvenience. Here are available alternatives from the same section:
              </p>
            </div>
          </div>
          <button
            onClick={onDismiss}
            className="text-neutral-400 hover:text-white p-1 rounded-lg transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Alternative Items Carousel */}
        <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
          {alternatives.map((alt) => {
            const price = alt.variants[0]?.price || 60;
            return (
              <motion.button
                key={alt.id}
                whileTap={{ scale: 0.97 }}
                onClick={() => onSelectAlternative(alt)}
                className="flex items-center justify-between p-2.5 rounded-xl bg-neutral-800/80 hover:bg-emerald-600/20 border border-neutral-700/60 hover:border-emerald-500/40 transition text-left cursor-pointer group"
              >
                <div>
                  <div className="text-xs font-semibold text-neutral-100 group-hover:text-emerald-300 transition">
                    {alt.name}
                  </div>
                  <div className="text-[10px] text-neutral-400">In Stock • Ready to Serve</div>
                </div>
                <div className="flex items-center gap-1.5 ml-2">
                  <span className="text-xs font-bold text-amber-400">₹{price}</span>
                  <div className="w-6 h-6 rounded-full bg-emerald-500/20 flex items-center justify-center text-emerald-400 group-hover:bg-emerald-500 group-hover:text-black transition">
                    <Plus className="w-3.5 h-3.5" />
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
