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
  contained?: boolean;
}

export function ServingNotification({
  notification,
  onDismiss,
  contained = false,
}: ServingNotificationProps) {
  if (!notification) return null;

  const posClass = contained ? "absolute" : "fixed";

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: -30 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -30 }}
        className={`${posClass} top-3 left-3 right-3 max-w-md mx-auto z-50 p-3.5 rounded-2xl bg-neutral-950/95 text-white shadow-2xl flex items-center justify-between border border-emerald-400/40 backdrop-blur-xl`}
      >
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
            <Utensils className="w-4 h-4 animate-bounce" />
          </div>
          <div>
            <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
              <Bell className="w-3 h-3" />
              <span>Waiter Serving Now</span>
            </div>
            <h4 className="text-xs font-medium text-white">
              {notification.dishName}{" "}
              {notification.variantName ? `(${notification.variantName})` : ""}
            </h4>
            <p className="text-[11px] text-neutral-400 mt-0.5">
              {notification.message || "Freshly prepared from our kitchen."}
            </p>
          </div>
        </div>

        <button
          onClick={onDismiss}
          className="p-1 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </motion.div>
    </AnimatePresence>
  );
}
