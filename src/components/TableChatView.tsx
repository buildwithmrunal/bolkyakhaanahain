"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Send,
  Sparkles,
  UtensilsCrossed,
  Receipt,
  AlertCircle,
  Plus,
  Mic,
  CheckCircle2,
} from "lucide-react";
import type { ChatMessageDTO, MenuItemDTO, PortionVariantDTO } from "@/lib/types";

export interface TableChatViewProps {
  tableNumber: string;
  messages: ChatMessageDTO[];
  isThinking: boolean;
  onSendMessage: (text: string) => void;
  onSelectDish: (dish: MenuItemDTO, variant: PortionVariantDTO) => void;
  onOpenBill: () => void;
  onSwitchToVoice: () => void;
  voiceFailoverNotice?: string | null;
  onClearFailoverNotice?: () => void;
}

const QUICK_PROMPTS = [
  "✨ Chef's Specials",
  "🌶️ Coastal Seafood options",
  "🌱 Best Veg Starters",
  "🍲 Biryani & Breads",
  "🥤 Beverages & Coolers",
  "🧾 What is our bill?",
];

export function TableChatView({
  tableNumber,
  messages,
  isThinking,
  onSendMessage,
  onSelectDish,
  onOpenBill,
  onSwitchToVoice,
  voiceFailoverNotice,
  onClearFailoverNotice,
}: TableChatViewProps) {
  const [inputText, setInputText] = useState("");
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const scrollToBottom = (behavior: ScrollBehavior = "smooth") => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  };

  useEffect(() => {
    scrollToBottom("smooth");
  }, [messages, isThinking]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || isThinking) return;
    const msg = inputText.trim();
    setInputText("");
    onSendMessage(msg);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-140px)] max-w-lg mx-auto w-full">
      {/* 1. Voice Failover / Notice Banner */}
      <AnimatePresence>
        {voiceFailoverNotice && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="mb-2 mx-3 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 backdrop-blur-md flex items-start gap-2.5 text-xs text-amber-200"
          >
            <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold text-amber-300">Voice Session Paused</p>
              <p className="text-[11px] text-neutral-300 mt-0.5 leading-relaxed">
                {voiceFailoverNotice}
              </p>
              <div className="flex items-center gap-2 mt-2">
                <button
                  type="button"
                  onClick={onSwitchToVoice}
                  className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-black font-bold text-[10px] transition cursor-pointer"
                >
                  Reconnect Voice
                </button>
                {onClearFailoverNotice && (
                  <button
                    type="button"
                    onClick={onClearFailoverNotice}
                    className="text-[10px] text-neutral-400 hover:text-white transition"
                  >
                    Dismiss
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2. Message History Thread */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3.5 no-scrollbar">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-neutral-400">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mb-3">
              <Sparkles className="w-6 h-6" />
            </div>
            <h3 className="font-bold text-sm text-neutral-200">Table {tableNumber} AI Assistant</h3>
            <p className="text-xs text-neutral-400 mt-1 max-w-xs leading-relaxed">
              Order dishes, customize spice levels, ask for dietary recommendations, or request the bill anytime.
            </p>
          </div>
        ) : (
          messages.map((m) => {
            const isUser = m.sender === "user";
            const cards = m.metadata?.cards;
            const outOfStock = m.metadata?.outOfStock;
            const actionTaken = m.metadata?.actionTaken;

            return (
              <motion.div
                key={m.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
              >
                {/* Bubble Container */}
                <div
                  className={`max-w-[85%] rounded-2xl p-3.5 text-xs leading-relaxed shadow-md backdrop-blur-md ${
                    isUser
                      ? "bg-amber-500/20 border border-amber-500/40 text-neutral-100 rounded-br-sm"
                      : "bg-neutral-900/90 border border-neutral-800 text-neutral-200 rounded-bl-sm"
                  }`}
                >
                  {/* Spoken badge if origin was voice transcription */}
                  {m.source === "voice" && (
                    <div className="flex items-center gap-1 text-[9px] font-semibold text-neutral-400 mb-1">
                      <Mic className="w-2.5 h-2.5 text-amber-400" />
                      <span>{isUser ? "Spoken by you" : "Spoken by Waiter"}</span>
                    </div>
                  )}

                  <p className="whitespace-pre-wrap">{m.content}</p>

                  {/* Metadata Tag / Action pill */}
                  {actionTaken === "ORDER_PLACED" && (
                    <div className="mt-2 inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Order sent to Kitchen</span>
                    </div>
                  )}

                  {actionTaken === "BILL_GENERATED" && (
                    <button
                      type="button"
                      onClick={onOpenBill}
                      className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-bold text-[10px] shadow-sm cursor-pointer"
                    >
                      <Receipt className="w-3 h-3" />
                      <span>View & Pay Bill (UPI)</span>
                    </button>
                  )}
                </div>

                {/* In-Chat Interactive Dish Cards */}
                {cards && cards.length > 0 && (
                  <div className="w-full mt-2 space-y-2 max-w-sm">
                    <p className="text-[10px] font-semibold text-neutral-400 px-1 flex items-center gap-1">
                      <UtensilsCrossed className="w-3 h-3 text-amber-400" />
                      Recommended Items:
                    </p>
                    <div className="space-y-1.5">
                      {cards.map((dish) => {
                        const isVeg = dish.dietary === "VEG";
                        const variant = dish.variants?.[0] || {
                          id: "default",
                          variantName: "Regular",
                          price: 200,
                          servesMin: 1,
                          servesMax: 2,
                          stockCount: 50,
                        };

                        return (
                          <div
                            key={dish.id}
                            className="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-between gap-2 shadow-sm"
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`w-2 h-2 rounded-full ${
                                    isVeg ? "bg-emerald-400" : "bg-rose-500"
                                  }`}
                                />
                                <span className="font-semibold text-xs text-neutral-100 truncate">
                                  {dish.name}
                                </span>
                              </div>
                              <p className="text-[10px] text-neutral-400 mt-0.5">
                                {variant.variantName} • ₹{variant.price}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onSelectDish(dish, variant)}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-black font-bold text-[10px] flex items-center gap-1 transition cursor-pointer flex-shrink-0"
                            >
                              <Plus className="w-3 h-3" />
                              Add
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Out of stock alternative suggestions */}
                {outOfStock && outOfStock.alternatives?.length > 0 && (
                  <div className="w-full mt-2 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs">
                    <p className="font-bold text-[11px] text-rose-300">
                      &ldquo;{outOfStock.requestedItem}&rdquo; is out of stock. Try these instead:
                    </p>
                    <div className="mt-1.5 space-y-1">
                      {outOfStock.alternatives.map((alt) => (
                        <div
                          key={alt.id}
                          className="flex items-center justify-between text-[11px] py-1 border-t border-rose-500/20"
                        >
                          <span>{alt.name}</span>
                          <button
                            type="button"
                            onClick={() =>
                              onSelectDish(
                                alt,
                                alt.variants?.[0] || {
                                  id: "default",
                                  variantName: "Regular",
                                  price: 150,
                                  servesMin: 1,
                                  servesMax: 2,
                                  stockCount: 20,
                                }
                              )
                            }
                            className="px-2 py-0.5 rounded bg-rose-500 text-white font-bold text-[10px]"
                          >
                            + Add
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Time stamp */}
                <span className="text-[9px] text-neutral-500 mt-1 px-1">
                  {new Date(m.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </motion.div>
            );
          })
        )}

        {/* Thinking Indicator */}
        {isThinking && (
          <motion.div
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-2 p-3 rounded-2xl bg-neutral-900 border border-neutral-800 text-neutral-400 text-xs w-28"
          >
            <div className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />
            <div className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping delay-150" />
            <div className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping delay-300" />
            <span className="text-[10px] font-medium text-neutral-400 ml-1">Thinking...</span>
          </motion.div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* 3. Quick-Reply Suggestion Chips */}
      <div className="px-4 py-1.5 flex gap-1.5 overflow-x-auto no-scrollbar scroll-smooth flex-shrink-0">
        {QUICK_PROMPTS.map((prompt, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => onSendMessage(prompt.replace(/^[^\w\s]+/, "").trim())}
            className="px-2.5 py-1 rounded-full bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-[10px] font-medium text-neutral-300 whitespace-nowrap transition cursor-pointer flex-shrink-0 active:scale-95"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* 4. Chat Input Box */}
      <div className="p-3 bg-neutral-950/80 backdrop-blur-md border-t border-neutral-800/80 flex-shrink-0">
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          {/* Quick Mic Switcher inside Chat */}
          <button
            type="button"
            onClick={onSwitchToVoice}
            className="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-amber-400 hover:bg-neutral-800 transition cursor-pointer"
            title="Switch back to hands-free Voice Waiter"
          >
            <Mic className="w-4 h-4" />
          </button>

          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Type your order, ask questions, or request bill..."
            disabled={isThinking}
            className="flex-1 bg-neutral-900 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-amber-500 transition disabled:opacity-50"
          />

          <button
            type="submit"
            disabled={!inputText.trim() || isThinking}
            className="p-2.5 bg-amber-500 hover:bg-amber-600 disabled:opacity-40 disabled:hover:bg-amber-500 rounded-xl text-black font-bold flex items-center justify-center transition cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
