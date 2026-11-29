"use client";

import React, { useState, useEffect } from "react";
import {
  Utensils,
  Bell,
  CheckCircle2,
  Lock,
  RefreshCw,
  Users,
  Clock,
  ArrowRight,
  ShieldCheck,
  Receipt,
} from "lucide-react";

export default function StaffPortalPage() {
  const [pin, setPin] = useState("1234");
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [tables, setTables] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<"all" | "active">("active");

  const fetchStaffData = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/staff", {
        headers: { "x-staff-pin": pin },
      });
      if (res.status === 401) {
        setIsAuthenticated(false);
        return;
      }
      const data = await res.json();
      setTables(data.tables || []);
      setIsAuthenticated(true);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchStaffData();
      const interval = setInterval(fetchStaffData, 4000);
      return () => clearInterval(interval);
    }
  }, [isAuthenticated]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    fetchStaffData();
  };

  const handleUpdateItemStatus = async (itemId: string, newStatus: string) => {
    try {
      const res = await fetch("/api/staff", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-staff-pin": pin,
        },
        body: JSON.stringify({ itemId, status: newStatus }),
      });
      if (res.ok) fetchStaffData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleMarkBillPaid = async (billId: string) => {
    try {
      const res = await fetch("/api/staff", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-staff-pin": pin,
        },
        body: JSON.stringify({ billId, markBillPaid: true, paymentMethod: "UPI" }),
      });
      if (res.ok) fetchStaffData();
    } catch (err) {
      console.error(err);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-neutral-950 flex items-center justify-center p-4">
        <div className="w-full max-w-sm bg-neutral-900 border border-neutral-800 rounded-3xl p-6 shadow-2xl text-white">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto mb-4">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-center">Staff & Kitchen Portal</h2>
          <p className="text-xs text-neutral-400 text-center mt-1">
            Enter staff PIN to access active table tickets and waiter serving actions.
          </p>

          <form onSubmit={handleLogin} className="mt-5 space-y-3">
            <input
              type="password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Enter PIN (Default: 1234)"
              className="w-full bg-neutral-950 border border-neutral-800 rounded-2xl px-4 py-3 text-center text-lg font-mono text-white focus:outline-none focus:border-amber-500"
            />
            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-white font-bold text-sm hover:from-amber-600 hover:to-orange-600 transition cursor-pointer"
            >
              Access Dashboard
            </button>
            <p className="text-[11px] text-neutral-500 text-center">Demo PIN: 1234</p>
          </form>
        </div>
      </div>
    );
  }

  const activeTables = tables.filter((t) => t.status !== "IDLE");
  const displayedTables = activeTab === "active" ? activeTables : tables;

  return (
    <div className="min-h-screen bg-neutral-950 text-white flex flex-col">
      {/* Top Header */}
      <header className="px-6 py-4 border-b border-neutral-800 bg-neutral-900/60 backdrop-blur-md sticky top-0 z-30 flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Utensils className="w-5 h-5 text-amber-400" />
            <h1 className="font-extrabold text-base tracking-tight">Staff & Kitchen Live Operations</h1>
          </div>
          <p className="text-xs text-neutral-400">
            Real-time table tickets, order queue & 1-tap "Serving Now" dispatch
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex bg-neutral-900 border border-neutral-800 rounded-xl p-1 text-xs">
            <button
              onClick={() => setActiveTab("active")}
              className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                activeTab === "active" ? "bg-amber-500 text-black" : "text-neutral-400 hover:text-white"
              }`}
            >
              Active ({activeTables.length})
            </button>
            <button
              onClick={() => setActiveTab("all")}
              className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                activeTab === "all" ? "bg-amber-500 text-black" : "text-neutral-400 hover:text-white"
              }`}
            >
              All Tables ({tables.length})
            </button>
          </div>

          <button
            onClick={fetchStaffData}
            className="p-2 rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </header>

      {/* Main Table Grid */}
      <main className="flex-1 p-6 max-w-7xl mx-auto w-full">
        {displayedTables.length === 0 ? (
          <div className="text-center py-20 text-neutral-500">
            <Users className="w-12 h-12 mx-auto mb-2 opacity-30" />
            <p className="text-base font-semibold">No active tables at the moment.</p>
            <p className="text-xs text-neutral-400 mt-1">
              Tables will light up here automatically when guests scan their table QR code and order!
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {displayedTables.map((table) => {
              const orders = table.session?.orders || [];
              const allItems = orders.flatMap((o: any) => o.items);
              const unpaidBill = table.session?.bills?.find((b: any) => b.paymentStatus === "UNPAID");

              const statusColors: Record<string, string> = {
                IDLE: "border-neutral-800 bg-neutral-900/40 text-neutral-500",
                ACTIVE: "border-blue-500/30 bg-blue-950/20 text-blue-300",
                PREPARING: "border-amber-500/40 bg-amber-950/30 text-amber-300",
                SERVING: "border-emerald-500/40 bg-emerald-950/30 text-emerald-300",
                BILL_REQUESTED: "border-purple-500/50 bg-purple-950/40 text-purple-300",
              };

              return (
                <div
                  key={table.id}
                  className={`rounded-3xl border p-5 flex flex-col justify-between transition-all ${
                    statusColors[table.status] || "border-neutral-800 bg-neutral-900"
                  }`}
                >
                  <div>
                    {/* Table Title Bar */}
                    <div className="flex items-center justify-between pb-3 border-b border-neutral-800/80">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-lg font-black text-white">{table.tableNumber}</h3>
                          <span className="text-xs text-neutral-400">({table.capacity} guests)</span>
                        </div>
                        <p className="text-[11px] text-neutral-400">
                          {orders.length} orders placed • Total: ₹{table.session?.totalAmount || 0}
                        </p>
                      </div>

                      <span className="text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full border border-current tracking-wider">
                        {table.status.replace("_", " ")}
                      </span>
                    </div>

                    {/* Bill Alert if Requested */}
                    {unpaidBill && (
                      <div className="mt-3 p-3 rounded-2xl bg-purple-900/40 border border-purple-500/40 flex items-center justify-between">
                        <div>
                          <div className="text-xs font-bold text-purple-200 flex items-center gap-1.5">
                            <Receipt className="w-4 h-4 text-purple-400" />
                            <span>Bill Requested: ₹{unpaidBill.totalAmount}</span>
                          </div>
                          <span className="text-[10px] text-purple-300 font-mono">
                            {unpaidBill.invoiceNumber}
                          </span>
                        </div>
                        <button
                          onClick={() => handleMarkBillPaid(unpaidBill.id)}
                          className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs flex items-center gap-1 shadow transition cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Mark Paid</span>
                        </button>
                      </div>
                    )}

                    {/* Ordered Items List */}
                    <div className="mt-3 space-y-2 max-h-56 overflow-y-auto no-scrollbar">
                      {allItems.length === 0 ? (
                        <p className="text-xs text-neutral-500 py-3 text-center">Table seated, ordering in progress...</p>
                      ) : (
                        allItems.map((item: any) => {
                          const isServing = item.status === "SERVING_NOW";
                          const isServed = item.status === "SERVED";

                          return (
                            <div
                              key={item.id}
                              className="p-2.5 rounded-xl bg-neutral-900/90 border border-neutral-800 flex items-center justify-between"
                            >
                              <div className="flex-1 pr-2">
                                <div className="text-xs font-bold text-neutral-200">
                                  {item.quantity}x {item.menuItem.name}
                                </div>
                                <div className="text-[10px] text-neutral-400">
                                  Portion: {item.portionVariant.variantName}
                                  {item.customNotes && (
                                    <span className="text-amber-300 ml-1.5 font-semibold">
                                      • Note: "{item.customNotes}"
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Status Action Buttons */}
                              <div>
                                {isServed ? (
                                  <span className="text-[10px] font-bold text-emerald-400 flex items-center gap-1">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Served
                                  </span>
                                ) : isServing ? (
                                  <button
                                    onClick={() => handleUpdateItemStatus(item.id, "SERVED")}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[10px] transition cursor-pointer"
                                  >
                                    Mark Served
                                  </button>
                                ) : (
                                  <button
                                    onClick={() => handleUpdateItemStatus(item.id, "SERVING_NOW")}
                                    className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-[10px] flex items-center gap-1 transition cursor-pointer shadow-md"
                                  >
                                    <Bell className="w-3 h-3" />
                                    <span>Serving This Now</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Open Table Link */}
                  <div className="mt-4 pt-3 border-t border-neutral-800/80 flex items-center justify-between">
                    <span className="text-[10px] text-neutral-500">Live WebRTC Session Active</span>
                    <a
                      href={`/table/${table.tableNumber}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-amber-400 hover:underline flex items-center gap-1"
                    >
                      <span>Open Customer View</span>
                      <ArrowRight className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
