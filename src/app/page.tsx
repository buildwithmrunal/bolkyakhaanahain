import Link from "next/link";
import {
  Mic,
  QrCode,
  Utensils,
  Receipt,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Users,
} from "lucide-react";
import prisma from "@/lib/prisma";
import { generateTableQrSignature } from "@/lib/security";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const tables = await prisma.table.findMany({
    orderBy: { tableNumber: "asc" },
  });

  const restaurant = await prisma.restaurant.findFirst();

  return (
    <div className="min-h-screen bg-neutral-950 text-white flex flex-col justify-between selection:bg-amber-500 selection:text-black">
      {/* Navigation Header */}
      <nav className="px-6 py-4 border-b border-neutral-800/80 bg-neutral-900/50 backdrop-blur-xl flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-500 to-orange-500 flex items-center justify-center text-black font-black text-sm">
            SH
          </div>
          <div>
            <h1 className="font-extrabold text-base tracking-tight">
              {restaurant?.name || "The Spice Harbor & Coastal Grill"}
            </h1>
            <p className="text-[10px] text-neutral-400 uppercase tracking-widest font-semibold">
              Voice-First Restaurant Architecture
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/staff"
            className="px-3.5 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-semibold text-neutral-200 transition"
          >
            Staff & Kitchen Portal
          </Link>
        </div>
      </nav>

      {/* Hero Section */}
      <main className="flex-1 max-w-5xl mx-auto px-6 py-10 w-full flex flex-col justify-center">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20 mb-4">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Speech-to-Speech WebRTC Ordering System</span>
          </div>

          <h2 className="text-3xl sm:text-5xl font-black tracking-tight text-white leading-tight">
            Order in Seconds with <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-orange-400 to-amber-200">
              Conversational Voice AI
            </span>
          </h2>

          <p className="mt-4 text-sm text-neutral-300 leading-relaxed">
            Eliminate waiter bottlenecks during peak rush. Guests scan the unique table QR code, converse naturally with our intelligent voice assistant, enjoy real-time kitchen status updates, and settle with 1-tap UPI billing.
          </p>
        </div>

        {/* Feature Highlights Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-10">
          <div className="p-4 rounded-2xl bg-neutral-900/60 border border-neutral-800">
            <Mic className="w-6 h-6 text-emerald-400 mb-2" />
            <h3 className="font-bold text-sm text-neutral-100">Speech-to-Speech AI</h3>
            <p className="text-xs text-neutral-400 mt-1">
              Natural voice conversation with portion calculations ("We are 4 people, what's good?").
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-neutral-900/60 border border-neutral-800">
            <Utensils className="w-6 h-6 text-amber-400 mb-2" />
            <h3 className="font-bold text-sm text-neutral-100">Stock & Disambiguation</h3>
            <p className="text-xs text-neutral-400 mt-1">
              Intelligent inventory tracking (Coke out-of-stock suggests Thums Up/Lime Soda) + interactive visual dish cards.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-neutral-900/60 border border-neutral-800">
            <Receipt className="w-6 h-6 text-cyan-400 mb-2" />
            <h3 className="font-bold text-sm text-neutral-100">1-Tap UPI Settlement</h3>
            <p className="text-xs text-neutral-400 mt-1">
              Statutory 5% GST calculation, digital tax invoice, and native UPI intent redirection (GPay/PhonePe).
            </p>
          </div>
        </div>

        {/* Live Table Launcher (Select a table to start session) */}
        <div className="bg-neutral-900/90 border border-neutral-800 rounded-3xl p-6 shadow-2xl">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <QrCode className="w-5 h-5 text-amber-400" />
                Select a Dining Table to Test
              </h3>
              <p className="text-xs text-neutral-400 mt-0.5">
                Simulates scanning the physical cryptographically-signed table QR code.
              </p>
            </div>
            <span className="text-xs bg-neutral-800 text-neutral-300 px-3 py-1 rounded-full font-semibold">
              {tables.length} Tables Active
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {tables.map((table) => {
              const { path } = generateTableQrSignature(table.tableNumber, table.qrSecretKey);

              return (
                <Link
                  key={table.id}
                  href={path}
                  className="p-3.5 rounded-2xl bg-neutral-950 border border-neutral-800 hover:border-amber-500/50 hover:bg-neutral-900 transition-all text-center group flex flex-col items-center justify-between cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-full bg-amber-500/10 text-amber-400 flex items-center justify-center font-bold text-xs mb-2 group-hover:scale-110 transition">
                    {table.tableNumber}
                  </div>
                  <div className="font-bold text-xs text-neutral-200 group-hover:text-amber-400 transition">
                    {table.tableNumber}
                  </div>
                  <div className="text-[10px] text-neutral-500 mt-0.5 flex items-center gap-1">
                    <Users className="w-2.5 h-2.5" />
                    <span>{table.capacity} Guests</span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="py-4 border-t border-neutral-800/80 text-center text-xs text-neutral-500">
        The Spice Harbor Hospitality Pvt. Ltd. • Production-Grade Voice Ordering Architecture
      </footer>
    </div>
  );
}
