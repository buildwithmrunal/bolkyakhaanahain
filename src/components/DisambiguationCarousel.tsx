"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Flame, Users, Sparkles } from "lucide-react";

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
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 20 }}
        className="w-full my-3 px-2"
      >
        <div className="flex items-center justify-between mb-2 px-1">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-semibold text-neutral-200 tracking-wide">{title}</h3>
          </div>
          {onClose && (
            <button
              onClick={onClose}
              className="text-xs text-neutral-400 hover:text-white transition"
            >
              Dismiss
            </button>
          )}
        </div>

        {/* Horizontal Scroll Carousel */}
        <div className="flex gap-3 overflow-x-auto pb-2 pt-1 no-scrollbar scroll-smooth">
          {items.map((dish) => {
            const isVeg = dish.dietary === "VEG";
            const isSeafood = dish.dietary === "SEAFOOD";

            return (
              <motion.div
                key={dish.id}
                whileHover={{ y: -2 }}
                className="flex-shrink-0 w-64 bg-neutral-900/95 border border-neutral-800 rounded-2xl p-3.5 shadow-xl flex flex-col justify-between backdrop-blur-md"
              >
                <div>
                  {/* Dietary & Cuisine Tag */}
                  <div className="flex items-center justify-between text-[11px] mb-1.5">
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        isVeg ? "text-emerald-400" : isSeafood ? "text-cyan-400" : "text-rose-400"
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isVeg ? "bg-emerald-400" : isSeafood ? "bg-cyan-400" : "bg-rose-500"
                        }`}
                      />
                      {dish.dietary || "NON_VEG"}
                    </span>
                    {dish.cuisine && (
                      <span className="text-neutral-400 uppercase tracking-wider text-[10px] bg-neutral-800 px-2 py-0.5 rounded-full">
                        {dish.cuisine}
                      </span>
                    )}
                  </div>

                  {/* Dish Name */}
                  <h4 className="font-semibold text-neutral-100 text-sm line-clamp-1">{dish.name}</h4>

                  {/* Portion & Serving Advice if calculated */}
                  {dish.advice && (
                    <div className="mt-1 flex items-start gap-1 text-[11px] text-amber-300/90 bg-amber-500/10 p-1.5 rounded-lg border border-amber-500/20">
                      <Users className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                      <span>{dish.advice}</span>
                    </div>
                  )}
                </div>

                {/* Variants Selection Buttons */}
                <div className="mt-3 space-y-1.5">
                  {dish.variants.map((v, idx) => {
                    const variantName = v.variantName || v.name || "Regular";
                    const servesLabel = v.serves || (v.servesMin ? `Serves ${v.servesMin}${v.servesMax && v.servesMax > v.servesMin ? `-${v.servesMax}` : ""}` : "");

                    return (
                      <button
                        key={idx}
                        onClick={() => onSelectItem(dish, v)}
                        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-neutral-800 hover:bg-amber-600/30 border border-neutral-700/60 hover:border-amber-500/50 transition-all text-xs group cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5">
                          <Plus className="w-3.5 h-3.5 text-neutral-400 group-hover:text-amber-400 transition" />
                          <span className="text-neutral-200 font-medium">{variantName}</span>
                          {servesLabel && (
                            <span className="text-[10px] text-neutral-400">({servesLabel})</span>
                          )}
                        </div>
                        <span className="font-bold text-amber-400">₹{v.price}</span>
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
