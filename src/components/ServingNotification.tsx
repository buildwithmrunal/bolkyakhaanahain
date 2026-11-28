"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Utensils, X, Bell } from "lucide-react";

interface ServingNotificationProps {
  notification: {
    dishName: string;
    variantName?: string;
    message?: string;
  } | null;
  onDismiss: () => void;
}

export function ServingNotification({ notification, onDismiss }: ServingNotificationProps) {
  if (!notification) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: -40 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -40 }}
        className="fixed top-4 left-4 right-4 max-w-md mx-auto z-50 p-4 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 text-white shadow-2xl flex items-center justify-between border border-emerald-400/30 backdrop-blur-md"
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center text-white">
            <Utensils className="w-5 h-5 animate-bounce" />
          </div>
          <div>
            <div className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-emerald-100">
              <Bell className="w-3 h-3" />
              <span>Waiter is Serving Now</span>
            </div>
            <h4 className="text-sm font-extrabold text-white">
              {notification.dishName} {notification.variantName ? `(${notification.variantName})` : ""}
            </h4>
            <p className="text-[11px] text-emerald-100 mt-0.5">
              {notification.message || "Freshly prepared from our kitchen. Enjoy your meal!"}
            </p>
          </div>
        </div>

        <button
          onClick={onDismiss}
          className="p-1 rounded-full text-white/80 hover:text-white hover:bg-white/20 transition"
        >
          <X className="w-4 h-4" />
        </button>
      </motion.div>
    </AnimatePresence>
  );
}
