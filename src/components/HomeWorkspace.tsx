"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { ExternalLink, QrCode, Users, Wifi } from "lucide-react";
import { HorizonGlowArc } from "@/components/AudioOrb";
import { TableOrderingExperience } from "@/components/TableOrderingExperience";

export interface ConfiguredTableQR {
  id: string;
  tableNumber: string;
  capacity: number;
  timestamp: string;
  signature: string;
  path: string;
  fullUrl: string;
}

interface HomeWorkspaceProps {
  restaurantName: string;
  restaurantTagline?: string | null;
  tables: ConfiguredTableQR[];
}

export function HomeWorkspace({
  restaurantName,
  restaurantTagline,
  tables,
}: HomeWorkspaceProps) {
  const [selectedTable, setSelectedTable] = useState<ConfiguredTableQR | null>(null);
  const [origin, setOrigin] = useState<string>("");
  const [clock, setClock] = useState<string>("9:41");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const host = window.location.hostname;
      if (host !== "localhost" && host !== "127.0.0.1") {
        setOrigin(window.location.origin);
      } else {
        setOrigin("");
      }
    }

    const updateClock = () => {
      const now = new Date();
      setClock(
        now.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        })
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 30000);
    return () => clearInterval(timer);
  }, []);

  const getScannableUrl = (table: ConfiguredTableQR) => {
    if (origin) return `${origin}${table.path}`;
    if (table.fullUrl && !table.fullUrl.startsWith("/")) return table.fullUrl;
    if (typeof window !== "undefined") return `${window.location.origin}${table.path}`;
    return table.path;
  };

  // On mobile viewports (< 1024px), once a table is selected render full-bleed without iPhone frame
  if (selectedTable) {
    return (
      <>
        {/* Mobile Full-Bleed Ordering Experience (No iPhone Body Frame) */}
        <div className="lg:hidden min-h-[100dvh] w-full bg-black">
          <TableOrderingExperience
            key={`mobile-${selectedTable.tableNumber}`}
            tableNumber={selectedTable.tableNumber}
            timestamp={selectedTable.timestamp}
            signature={selectedTable.signature}
            contained={false}
            onBackToTables={() => setSelectedTable(null)}
            onSessionSettled={() => setSelectedTable(null)}
          />
        </div>

        {/* Desktop 50/50 Split Workspace */}
        <DesktopSplitLayout
          restaurantName={restaurantName}
          restaurantTagline={restaurantTagline}
          tables={tables}
          selectedTable={selectedTable}
          onSelectTable={setSelectedTable}
          getScannableUrl={getScannableUrl}
          clock={clock}
        />
      </>
    );
  }

  return (
    <>
      {/* Mobile Table QR Selector (No iPhone Body Frame) */}
      <div className="lg:hidden min-h-[100dvh] w-full bg-black text-white flex flex-col">
        <header className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div>
            <h1 className="text-sm font-medium tracking-tight text-white">
              {restaurantName}
            </h1>
            <p className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">
              Voice AI Horizon
            </p>
          </div>
          <Link
            href="/staff"
            className="px-3 py-1.5 rounded-full glass-pill text-xs text-neutral-200 hover:text-white transition"
          >
            Staff Portal
          </Link>
        </header>

        <main className="flex-1 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-light tracking-tight text-white">
                Select or Scan a Table
              </h2>
              <p className="text-xs text-neutral-400">
                Tap any table card to launch voice ordering
              </p>
            </div>
            <span className="text-[11px] px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-neutral-300">
              {tables.length} Tables
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {tables.map((table) => (
              <button
                key={table.id}
                onClick={() => setSelectedTable(table)}
                className="p-3.5 rounded-2xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 flex flex-col items-center text-center transition active:scale-[0.98] cursor-pointer"
              >
                <div className="bg-white p-2 rounded-xl mb-2.5">
                  <QRCodeSVG
                    value={getScannableUrl(table)}
                    size={96}
                    bgColor="#ffffff"
                    fgColor="#000000"
                    level="M"
                  />
                </div>
                <span className="text-sm font-medium text-white">
                  {table.tableNumber}
                </span>
                <span className="text-[11px] text-neutral-400 mt-0.5 flex items-center gap-1">
                  <Users className="w-3 h-3" />
                  {table.capacity} Guests
                </span>
              </button>
            ))}
          </div>
        </main>
      </div>

      {/* Desktop 50/50 Split Workspace */}
      <DesktopSplitLayout
        restaurantName={restaurantName}
        restaurantTagline={restaurantTagline}
        tables={tables}
        selectedTable={null}
        onSelectTable={setSelectedTable}
        getScannableUrl={getScannableUrl}
        clock={clock}
      />
    </>
  );
}

interface DesktopSplitLayoutProps {
  restaurantName: string;
  restaurantTagline?: string | null;
  tables: ConfiguredTableQR[];
  selectedTable: ConfiguredTableQR | null;
  onSelectTable: (table: ConfiguredTableQR | null) => void;
  getScannableUrl: (table: ConfiguredTableQR) => string;
  clock: string;
}

function DesktopSplitLayout({
  restaurantName,
  restaurantTagline,
  tables,
  selectedTable,
  onSelectTable,
  getScannableUrl,
  clock,
}: DesktopSplitLayoutProps) {
  return (
    <div className="hidden lg:flex flex-col h-screen w-full bg-black text-white overflow-hidden">
      {/* Minimal Top Bar */}
      <header className="h-14 shrink-0 px-6 border-b border-white/10 flex items-center justify-between bg-black">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded-lg bg-white text-black font-bold text-xs flex items-center justify-center tracking-tight">
            SH
          </div>
          <div>
            <h1 className="text-sm font-medium tracking-tight text-white leading-none">
              {restaurantName}
            </h1>
            <p className="text-[10px] text-neutral-500 uppercase tracking-[0.2em] mt-1">
              {restaurantTagline || "Voice AI Horizon • Live Table QR Simulator"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {selectedTable && (
            <span className="text-xs px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Active: {selectedTable.tableNumber}
            </span>
          )}
          <Link
            href="/staff"
            className="px-3.5 py-1.5 rounded-full glass-pill hover:bg-white/10 text-xs font-medium text-neutral-200 hover:text-white transition"
          >
            Staff &amp; Kitchen Portal
          </Link>
        </div>
      </header>

      {/* 50 / 50 Split Main Workspace */}
      <div className="flex-1 grid grid-cols-2 min-h-0">
        {/* LEFT 50%: Scannable Table QR Code Grid */}
        <section className="border-r border-white/10 flex flex-col min-h-0 bg-black">
          <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <QrCode className="w-4 h-4 text-white/80" />
              <div>
                <h2 className="text-sm font-medium text-white tracking-tight">
                  Table QR Codes
                </h2>
                <p className="text-[11px] text-neutral-400">
                  Scan with a phone or click a table to simulate on the right
                </p>
              </div>
            </div>
            <span className="text-xs px-2.5 py-1 rounded-full bg-white/[0.05] border border-white/10 text-neutral-300 tabular-nums">
              {tables.length} Configured
            </span>
          </div>

          <div className="flex-1 overflow-y-auto no-scrollbar p-6">
            <div className="grid grid-cols-2 xl:grid-cols-3 gap-4">
              {tables.map((table) => {
                const isSelected = selectedTable?.tableNumber === table.tableNumber;
                const scanUrl = getScannableUrl(table);

                return (
                  <div
                    key={table.id}
                    onClick={() => onSelectTable(table)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectTable(table);
                      }
                    }}
                    className={`group relative p-4 rounded-2xl border transition-all flex flex-col items-center text-center cursor-pointer ${
                      isSelected
                        ? "bg-white/[0.08] border-emerald-400/70 shadow-[0_0_24px_rgba(78,222,163,0.18)]"
                        : "bg-white/[0.02] hover:bg-white/[0.05] border-white/10 hover:border-white/25"
                    }`}
                  >
                    {/* Direct standalone open link in corner */}
                    <Link
                      href={table.path}
                      target="_blank"
                      onClick={(e) => e.stopPropagation()}
                      title={`Open ${table.tableNumber} in new tab`}
                      className="absolute top-2.5 right-2.5 p-1 rounded-lg text-neutral-500 hover:text-white hover:bg-white/10 transition"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>

                    {/* Scannable QR Code */}
                    <div className="bg-white p-2.5 rounded-xl mb-3 shadow-md group-hover:scale-[1.02] transition-transform">
                      <QRCodeSVG
                        value={scanUrl}
                        size={112}
                        bgColor="#ffffff"
                        fgColor="#000000"
                        level="M"
                      />
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-medium tracking-tight text-white">
                        {table.tableNumber}
                      </span>
                      {isSelected && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      )}
                    </div>
                    <div className="text-[11px] text-neutral-400 mt-0.5 flex items-center gap-1">
                      <Users className="w-3 h-3 text-neutral-500" />
                      <span>{table.capacity} Guests</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* RIGHT 50%: Static Mobile Simulator Viewport */}
        <section className="flex items-center justify-center p-6 bg-black relative overflow-hidden">
          {/* Subtle ambient radial studio glow behind phone simulator */}
          <div className="absolute w-[420px] h-[420px] rounded-full bg-fuchsia-600/5 blur-[110px] pointer-events-none" />

          {/* Static Decorative iPhone Chassis (physical buttons non-functional, screen interactive) */}
          <div className="simulator-chassis w-[380px] h-[min(780px,calc(100vh-5.5rem))] bg-black rounded-[50px] p-[10px] shadow-[0_0_70px_rgba(0,0,0,0.95),0_0_0_10px_#141416,0_0_0_11px_#27272a] border border-white/10 flex flex-col">
            <div className="relative flex-1 w-full h-full bg-black rounded-[40px] overflow-hidden flex flex-col justify-between">
              {/* Static Decorative iOS Status Bar & Dynamic Island */}
              <div className="relative z-40 pt-3 px-6 pb-1.5 flex items-center justify-between text-white text-xs shrink-0 pointer-events-none select-none bg-black">
                <span className="text-[13px] font-medium tracking-tight text-neutral-100 tabular-nums">
                  {clock}
                </span>

                {/* Dynamic Island */}
                <div className="absolute left-1/2 -translate-x-1/2 top-2.5 min-w-[116px] h-[30px] px-3 bg-neutral-950 rounded-full flex items-center justify-between gap-2 border border-white/10">
                  {selectedTable ? (
                    <>
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      <span className="text-[10px] font-mono tracking-wider text-emerald-300">
                        {selectedTable.tableNumber}
                      </span>
                    </>
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-[#090d1f] border border-blue-950/60 ml-auto" />
                  )}
                </div>

                <div className="flex items-center gap-1.5 text-neutral-200">
                  <Wifi className="w-3.5 h-3.5" />
                  <div className="w-5 h-2.5 border border-white/70 rounded-[3px] p-[1.5px] flex items-center">
                    <div className="h-full w-full bg-white rounded-[1px]" />
                  </div>
                </div>
              </div>

              {/* Interactive Screen Area */}
              <div className="relative flex-1 min-h-0 flex flex-col">
                {selectedTable ? (
                  <TableOrderingExperience
                    key={selectedTable.tableNumber}
                    tableNumber={selectedTable.tableNumber}
                    timestamp={selectedTable.timestamp}
                    signature={selectedTable.signature}
                    contained={true}
                    onSessionSettled={() => onSelectTable(null)}
                  />
                ) : (
                  /* Waiting Idle Screen: Voice AI Horizon - Ambient Interface */
                  <div className="relative w-full h-full bg-black flex flex-col justify-between px-6 py-6 select-none overflow-hidden">
                    <div className="pt-8 flex flex-col items-center text-center">
                      <span className="text-[10px] uppercase tracking-[0.22em] text-neutral-500 mb-2">
                        Voice AI Horizon
                      </span>
                      <h2 className="text-[28px] font-light tracking-tight text-white leading-tight">
                        Select a Table<span className="text-fuchsia-400">.</span>
                      </h2>
                      <p className="text-xs text-neutral-400 mt-2 max-w-[230px] leading-relaxed">
                        Click any table QR code on the left to begin voice or chat ordering.
                      </p>
                    </div>

                    <div className="relative w-full h-[230px] flex items-center justify-center my-auto">
                      <HorizonGlowArc state="idle" variant="hero" />
                      <div className="relative z-20 mt-20 flex flex-col items-center">
                        <div className="w-14 h-14 rounded-full glass-pill border border-white/15 flex items-center justify-center text-neutral-400">
                          <QrCode className="w-6 h-6" />
                        </div>
                        <span className="text-[11px] text-neutral-500 mt-2.5 tracking-wide">
                          Waiting for table selection
                        </span>
                      </div>
                    </div>

                    <div className="pb-2">
                      <div className="glass-pill rounded-2xl px-4 py-3 border border-white/10 text-center text-xs text-neutral-500">
                        Scan a QR or tap a table card to start
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Static Decorative iOS Home Indicator */}
              <div className="shrink-0 bg-black pt-1 pb-2 flex justify-center pointer-events-none select-none">
                <div className="w-28 h-1 bg-white/35 rounded-full" />
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
