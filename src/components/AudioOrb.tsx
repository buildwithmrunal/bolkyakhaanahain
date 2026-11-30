"use client";

import React, { useId } from "react";
import { Mic, MicOff, Loader2, Volume2 } from "lucide-react";

export type AgentState = "idle" | "listening" | "thinking" | "speaking";

interface AudioOrbProps {
  state: AgentState;
  isMuted: boolean;
  onToggleMic: () => void;
  caption?: string;
  compact?: boolean;
}

/**
 * Minimal luminous curved horizon arc + chromatic aurora glow,
 * inspired by the Voice AI Horizon Stitch design.
 */
export function HorizonGlowArc({
  state = "idle",
  variant = "hero",
}: {
  state?: AgentState;
  variant?: "hero" | "mini";
}) {
  const gradId = useId();
  const occId = useId();
  const isActive = state === "listening" || state === "speaking" || state === "thinking";

  const leftColor =
    state === "listening"
      ? "bg-emerald-500"
      : state === "speaking"
      ? "bg-cyan-500"
      : "bg-blue-600";
  const centerColor =
    state === "listening"
      ? "bg-teal-500"
      : state === "thinking"
      ? "bg-indigo-500"
      : "bg-fuchsia-600";
  const rightColor =
    state === "listening"
      ? "bg-blue-600"
      : state === "speaking"
      ? "bg-fuchsia-500"
      : "bg-rose-600";

  if (variant === "mini") {
    return (
      <div className="relative w-full h-24 flex items-center justify-center overflow-visible select-none pointer-events-none">
        <div
          className={`absolute w-[120%] h-32 -left-[10%] top-0 blur-[36px] mix-blend-screen flex items-center justify-center opacity-60 ${
            isActive ? "aurora-pulse-active" : "aurora-pulse"
          }`}
        >
          <div className={`w-28 h-20 ${leftColor} rounded-full opacity-60 -mr-6`} />
          <div className={`w-40 h-24 ${centerColor} rounded-full opacity-75 scale-105`} />
          <div className={`w-28 h-20 ${rightColor} rounded-full opacity-60 -ml-6`} />
        </div>
        <svg
          className="absolute inset-0 w-full h-full overflow-visible"
          fill="none"
          viewBox="0 0 430 120"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id={gradId} gradientUnits="userSpaceOnUse" x1="20" x2="410" y1="80" y2="80">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.3" />
              <stop offset="25%" stopColor="#818cf8" stopOpacity="0.85" />
              <stop offset="48%" stopColor="#ffffff" stopOpacity="1" />
              <stop offset="52%" stopColor="#ffffff" stopOpacity="1" />
              <stop offset="75%" stopColor="#f43f5e" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#e11d48" stopOpacity="0.25" />
            </linearGradient>
          </defs>
          <path
            className="luminous-arc-path"
            d="M 12,96 C 110,24 320,24 418,96"
            stroke={`url(#${gradId})`}
          />
          <path
            d="M 12,96 C 110,24 320,24 418,96"
            stroke={`url(#${gradId})`}
            strokeOpacity="0.32"
            strokeWidth="3"
            style={{ filter: "blur(5px)" }}
          />
        </svg>
      </div>
    );
  }

  return (
    <>
      {/* Chromatic Underglow Blurs */}
      <div
        className={`absolute w-[120%] h-[230px] -left-[10%] top-4 pointer-events-none blur-[46px] mix-blend-screen flex items-center justify-center transition-opacity duration-500 ${
          isActive ? "aurora-pulse-active opacity-95" : "aurora-pulse opacity-85"
        }`}
      >
        <div className={`w-36 h-28 ${leftColor} rounded-full opacity-65 -mr-8 transition-colors duration-500`} />
        <div className={`w-48 h-40 ${centerColor} rounded-full opacity-90 scale-110 transition-colors duration-500`} />
        <div className={`w-40 h-32 ${rightColor} rounded-full opacity-70 -ml-10 transition-colors duration-500`} />
      </div>

      {/* Luminous Curved Horizon SVG */}
      <svg
        className="absolute inset-0 w-full h-full overflow-visible pointer-events-none"
        fill="none"
        viewBox="0 0 430 280"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={gradId} gradientUnits="userSpaceOnUse" x1="20" x2="410" y1="200" y2="200">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.3" />
            <stop offset="25%" stopColor="#818cf8" stopOpacity="0.85" />
            <stop offset="48%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="52%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="75%" stopColor={state === "listening" ? "#4edea3" : "#f43f5e"} stopOpacity="0.85" />
            <stop offset="100%" stopColor="#e11d48" stopOpacity="0.25" />
          </linearGradient>
          <radialGradient cx="50%" cy="100%" id={occId} r="70%">
            <stop offset="20%" stopColor="#000000" stopOpacity="0.9" />
            <stop offset="90%" stopColor="#000000" stopOpacity="0" />
          </radialGradient>
        </defs>
        <path
          className="luminous-arc-path"
          d="M 12,192 C 110,104 320,104 418,192"
          stroke={`url(#${gradId})`}
        />
        <path
          d="M 12,192 C 110,104 320,104 418,192"
          stroke={`url(#${gradId})`}
          strokeOpacity="0.3"
          strokeWidth="4"
          style={{ filter: "blur(6px)" }}
        />
        <ellipse cx="215" cy="230" fill={`url(#${occId})`} rx="200" ry="72" />
      </svg>
    </>
  );
}

export function AudioOrb({ state, isMuted, onToggleMic, caption, compact = false }: AudioOrbProps) {
  const statusLabel: Record<AgentState, string> = {
    idle: "Tap to speak",
    listening: "Listening · Tap to stop",
    thinking: "Checking menu...",
    speaking: "Speaking...",
  };

  const ringClass =
    state === "listening"
      ? "ring-4 ring-emerald-400/50 border-emerald-400/60"
      : state === "speaking"
      ? "ring-4 ring-fuchsia-400/40 border-white/40"
      : state === "thinking"
      ? "ring-2 ring-indigo-400/50 border-white/30"
      : "border-white/20 group-hover:border-white/40";

  return (
    <div
      className={`relative w-full flex flex-col items-center justify-center overflow-visible select-none ${
        compact ? "h-[190px]" : "h-[240px]"
      }`}
    >
      <HorizonGlowArc state={state} variant="hero" />

      {/* Center Ambient Mic Trigger */}
      <div className={`relative z-20 flex flex-col items-center ${compact ? "mt-14" : "mt-20"}`}>
        <button
          aria-label="Microphone Interaction"
          type="button"
          onClick={onToggleMic}
          className="group relative w-16 h-16 rounded-full flex items-center justify-center transition-all duration-300 focus:outline-none active:scale-95 cursor-pointer"
        >
          <div
            className={`absolute inset-0 rounded-full bg-white/10 glass-pill border transition-all ${ringClass}`}
          />
          <div
            className={`absolute -inset-1.5 rounded-full blur-md transition-opacity ${
              state === "listening"
                ? "bg-gradient-to-r from-emerald-400/40 via-teal-400/40 to-cyan-400/40 opacity-100"
                : state === "speaking"
                ? "bg-gradient-to-r from-cyan-400/40 via-fuchsia-500/40 to-rose-400/40 opacity-100"
                : "bg-gradient-to-r from-purple-500/25 via-pink-500/35 to-emerald-400/25 opacity-70 group-hover:opacity-100"
            }`}
          />

          <span className="relative z-10 text-white/95 group-hover:text-white transition-colors">
            {state === "thinking" ? (
              <Loader2 className="w-6 h-6 animate-spin" />
            ) : state === "speaking" ? (
              <Volume2 className="w-6 h-6 text-white animate-pulse" />
            ) : isMuted && state === "idle" ? (
              <MicOff className="w-6 h-6 text-neutral-300" />
            ) : (
              <Mic className={`w-6 h-6 ${state === "listening" ? "text-emerald-300" : "text-white"}`} />
            )}
          </span>
        </button>

        <span
          className={`text-[12px] font-medium tracking-wide mt-2.5 transition-colors ${
            state === "listening"
              ? "text-emerald-300"
              : state === "speaking"
              ? "text-fuchsia-300"
              : "text-neutral-400"
          }`}
        >
          {isMuted && state !== "idle" ? "Muted — tap to toggle" : statusLabel[state]}
        </span>

        {caption && (
          <p className="mt-2 px-4 text-center text-xs text-neutral-300 max-w-[300px] line-clamp-2 leading-relaxed">
            {caption}
          </p>
        )}
      </div>
    </div>
  );
}
