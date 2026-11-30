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
        initial={{ opacity: 0, scale: 0.96, y: -8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: -8 }}
        className="w-full my-2 p-3.5 rounded-2xl bg-neutral-950/90 border border-rose-500/30 shadow-xl backdrop-blur-xl"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-full bg-rose-500/15 border border-rose-500/35 flex items-center justify-center text-rose-400 shrink-0">
              <AlertTriangle className="w-3.5 h-3.5" />
            </div>
            <div>
              <h4 className="text-xs font-medium text-white">
                &ldquo;{requestedItem}&rdquo; is Out of Stock
              </h4>
              <p className="text-[11px] text-neutral-400 mt-0.5">
                Available alternatives ready to serve:
              </p>
            </div>
          </div>
          <button
            onClick={onDismiss}
            className="text-neutral-400 hover:text-white p-1 rounded-lg transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="mt-2.5 grid grid-cols-1 gap-1.5">
          {alternatives.map((alt) => {
            const price = alt.variants[0]?.price || 60;
            return (
              <motion.button
                key={alt.id}
                whileTap={{ scale: 0.98 }}
                onClick={() => onSelectAlternative(alt)}
                className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 hover:border-emerald-400/40 transition text-left cursor-pointer group"
              >
                <div>
                  <div className="text-xs font-medium text-white group-hover:text-emerald-300 transition">
                    {alt.name}
                  </div>
                  <div className="text-[10px] text-neutral-400">In Stock • Ready to Serve</div>
                </div>
                <div className="flex items-center gap-2 ml-2">
                  <span className="text-xs font-semibold text-white tabular-nums">₹{price}</span>
                  <div className="w-6 h-6 rounded-full bg-emerald-500/20 flex items-center justify-center text-emerald-400 group-hover:bg-emerald-400 group-hover:text-black transition">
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
