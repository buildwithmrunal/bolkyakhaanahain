"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Users, Sparkles } from "lucide-react";

interface Variant {
  id?: string;
  name?: string;
  variantName?: string;
  price: number;
  serves?: string;
  servesMin?: number;
  servesMax?: number;
}

interface DishCard {
  id: string;
  name: string;
  cuisine?: string;
  dietary?: string;
  spiciness?: string;
  variants: Variant[];
  advice?: string;
}

interface DisambiguationCarouselProps {
  title?: string;
  items: DishCard[];
  onSelectItem: (item: DishCard, variant: Variant) => void;
  onClose?: () => void;
}

export function DisambiguationCarousel({
  title = "Suggested Dishes",
  items,
  onSelectItem,
  onClose,
}: DisambiguationCarouselProps) {
  if (!items || items.length === 0) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 12 }}
        className="w-full my-2"
      >
        <div className="flex items-center justify-between mb-2 px-1">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-fuchsia-400" />
            <h3 className="text-xs font-medium text-neutral-200 tracking-wide">{title}</h3>
          </div>
          {onClose && (
            <button
              onClick={onClose}
              className="text-[11px] text-neutral-400 hover:text-white transition cursor-pointer"
            >
              Dismiss
            </button>
          )}
        </div>

        <div className="flex gap-2.5 overflow-x-auto pb-1.5 pt-0.5 no-scrollbar scroll-smooth">
          {items.map((dish) => {
            const isVeg = dish.dietary === "VEG";
            const isSeafood = dish.dietary === "SEAFOOD";

            return (
              <motion.div
                key={dish.id}
                whileHover={{ y: -2 }}
                className="flex-shrink-0 w-56 bg-white/[0.04] border border-white/10 rounded-2xl p-3 flex flex-col justify-between backdrop-blur-xl"
              >
                <div>
                  <div className="flex items-center justify-between text-[10px] mb-1">
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        isVeg ? "text-emerald-400" : isSeafood ? "text-cyan-400" : "text-rose-400"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isVeg ? "bg-emerald-400" : isSeafood ? "bg-cyan-400" : "bg-rose-400"
                        }`}
                      />
                      {dish.dietary || "NON_VEG"}
                    </span>
                    {dish.cuisine && (
                      <span className="text-neutral-400 uppercase tracking-wider text-[9px] bg-white/5 px-1.5 py-0.5 rounded-full border border-white/10">
                        {dish.cuisine}
                      </span>
                    )}
                  </div>

                  <h4 className="font-medium text-white text-xs line-clamp-1">{dish.name}</h4>

                  {dish.advice && (
                    <div className="mt-1.5 flex items-start gap-1 text-[10px] text-neutral-300 bg-white/5 p-1.5 rounded-lg border border-white/10">
                      <Users className="w-3 h-3 flex-shrink-0 mt-0.5 text-emerald-400" />
                      <span>{dish.advice}</span>
                    </div>
                  )}
                </div>

                <div className="mt-2.5 space-y-1.5">
                  {dish.variants.map((v, idx) => {
                    const variantName = v.variantName || v.name || "Regular";
                    const servesLabel =
                      v.serves ||
                      (v.servesMin
                        ? `Serves ${v.servesMin}${v.servesMax && v.servesMax > v.servesMin ? `-${v.servesMax}` : ""}`
                        : "");

                    return (
                      <button
                        key={idx}
                        onClick={() => onSelectItem(dish, v)}
                        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-black/70 hover:bg-white/10 border border-white/10 hover:border-white/25 transition-all text-[11px] group cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 truncate pr-1">
                          <Plus className="w-3 h-3 text-neutral-400 group-hover:text-emerald-400 transition shrink-0" />
                          <span className="text-white font-medium truncate">{variantName}</span>
                          {servesLabel && (
                            <span className="text-[9px] text-neutral-500 shrink-0">
                              ({servesLabel})
                            </span>
                          )}
                        </div>
                        <span className="font-semibold text-emerald-400 tabular-nums">
                          ₹{v.price}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            );
          })}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
