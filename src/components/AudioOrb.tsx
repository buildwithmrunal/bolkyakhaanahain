"use client";

import React from "react";
import { motion } from "framer-motion";
import { Mic, MicOff, Loader2, Sparkles, Volume2 } from "lucide-react";

export type AgentState = "idle" | "listening" | "thinking" | "speaking";

interface AudioOrbProps {
  state: AgentState;
  isMuted: boolean;
  onToggleMic: () => void;
  caption?: string;
}

export function AudioOrb({ state, isMuted, onToggleMic, caption }: AudioOrbProps) {
  // Gradient definitions based on state
  const stateGradients = {
    idle: "from-amber-500/20 via-orange-500/10 to-transparent",
    listening: "from-emerald-500/30 via-teal-500/20 to-transparent",
    thinking: "from-amber-400/30 via-yellow-500/20 to-transparent",
    speaking: "from-cyan-500/30 via-blue-500/20 to-transparent",
  };

  const orbColors = {
    idle: "bg-gradient-to-tr from-amber-600 via-orange-500 to-amber-400 shadow-orange-500/30",
    listening: "bg-gradient-to-tr from-emerald-600 via-teal-500 to-emerald-400 shadow-emerald-500/40",
    thinking: "bg-gradient-to-tr from-amber-500 via-yellow-500 to-amber-300 shadow-amber-500/40",
    speaking: "bg-gradient-to-tr from-cyan-600 via-blue-500 to-indigo-400 shadow-cyan-500/40",
  };

  const statusLabel = {
    idle: "Tap mic to speak",
    listening: "Listening to you...",
    thinking: "Thinking & checking menu...",
    speaking: "The Spice Harbor AI speaking",
  };

  return (
    <div className="flex flex-col items-center justify-center py-6 px-4 select-none">
      {/* Outer Pulsing Waves */}
      <div className="relative flex items-center justify-center w-56 h-56 sm:w-64 sm:h-64">
        {state === "listening" && (
          <>
            <motion.div
              animate={{ scale: [1, 1.35, 1], opacity: [0.3, 0.7, 0.3] }}
              transition={{ repeat: Infinity, duration: 2.2, ease: "easeInOut" }}
              className={`absolute inset-0 rounded-full bg-gradient-to-r ${stateGradients.listening} blur-xl`}
            />
            <motion.div
              animate={{ scale: [1, 1.5, 1], opacity: [0.15, 0.45, 0.15] }}
              transition={{ repeat: Infinity, duration: 2.8, ease: "easeInOut", delay: 0.3 }}
              className="absolute -inset-4 rounded-full border border-emerald-500/30 blur-sm"
            />
          </>
        )}

        {state === "speaking" && (
          <motion.div
            animate={{ scale: [1, 1.25, 1.05, 1.3, 1], opacity: [0.4, 0.8, 0.5, 0.9, 0.4] }}
            transition={{ repeat: Infinity, duration: 1.8, ease: "easeInOut" }}
            className={`absolute inset-0 rounded-full bg-gradient-to-r ${stateGradients.speaking} blur-xl`}
          />
        )}

        {state === "thinking" && (
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ repeat: Infinity, duration: 3, ease: "linear" }}
            className="absolute inset-2 rounded-full border-2 border-dashed border-amber-400/40"
          />
        )}

        {/* Central Clickable Orb */}
        <motion.button
          onClick={onToggleMic}
          whileTap={{ scale: 0.94 }}
          whileHover={{ scale: 1.03 }}
          className={`relative z-10 w-28 h-28 sm:w-32 sm:h-32 rounded-full flex flex-col items-center justify-center text-white shadow-2xl transition-all duration-500 cursor-pointer ${
            orbColors[state]
          } ${isMuted ? "grayscale opacity-80" : ""}`}
        >
          {state === "listening" ? (
            <motion.div
              animate={{ scale: [1, 1.15, 1] }}
              transition={{ repeat: Infinity, duration: 1.2 }}
              className="flex items-center justify-center"
            >
              <Mic className="w-10 h-10 sm:w-12 sm:h-12" />
            </motion.div>
          ) : state === "thinking" ? (
            <Loader2 className="w-10 h-10 sm:w-12 sm:h-12 animate-spin" />
          ) : state === "speaking" ? (
            <Volume2 className="w-10 h-10 sm:w-12 sm:h-12" />
          ) : isMuted ? (
            <MicOff className="w-9 h-9" />
          ) : (
            <Mic className="w-10 h-10 sm:w-12 sm:h-12" />
          )}

          <span className="text-[10px] font-semibold tracking-wider uppercase mt-1 opacity-90">
            {isMuted ? "Unmute" : state.toUpperCase()}
          </span>
        </motion.button>

        {/* Live Audio Level Bars (when listening/speaking) */}
        {(state === "listening" || state === "speaking") && (
          <div className="absolute -bottom-2 flex items-center gap-1">
            {[0.4, 0.8, 1, 0.6, 0.9, 0.5, 0.7].map((heightRatio, i) => (
              <motion.div
                key={i}
                animate={{
                  height: state === "speaking" ? [8, 24 * heightRatio, 8] : [6, 18 * heightRatio, 6],
                }}
                transition={{
                  repeat: Infinity,
                  duration: 0.6 + i * 0.1,
                  ease: "easeInOut",
                }}
                className={`w-1 rounded-full ${
                  state === "speaking" ? "bg-cyan-400" : "bg-emerald-400"
                }`}
              />
            ))}
          </div>
        )}
      </div>

      {/* State Text & Feedback Caption */}
      <div className="mt-3 text-center max-w-sm">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-neutral-800/80 text-neutral-300 border border-neutral-700/60 backdrop-blur-sm">
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          <span>{statusLabel[state]}</span>
        </div>

        {caption && (
          <motion.p
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-2.5 text-sm text-neutral-200 font-medium leading-relaxed bg-neutral-900/70 border border-neutral-800 px-4 py-2 rounded-xl backdrop-blur-sm"
          >
            "{caption}"
          </motion.p>
        )}
      </div>
    </div>
  );
}
