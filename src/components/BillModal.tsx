"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Receipt, X, ArrowUpRight, QrCode, CheckCircle2, ShieldCheck } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";

interface BillModalProps {
  isOpen: boolean;
  onClose: () => void;
  billData: any;
  onMarkPaid?: () => Promise<boolean> | boolean | void;
  onPaymentComplete?: () => void;
  contained?: boolean;
}

export function BillModal({
  isOpen,
  onClose,
  billData,
  onMarkPaid,
  onPaymentComplete,
  contained = false,
}: BillModalProps) {
  const [showQr, setShowQr] = useState(false);
  const [isPaid, setIsPaid] = useState(false);
  const [isSettling, setIsSettling] = useState(false);

  const billId = billData?.bill?.id;
  useEffect(() => {
    if (isOpen) {
      setIsPaid(billData?.bill?.paymentStatus === "PAID");
      setShowQr(false);
      setIsSettling(false);
    }
  }, [isOpen, billId, billData?.bill?.paymentStatus]);

  useEffect(() => {
    if (!isOpen || !isPaid || !onPaymentComplete) return;
    const timer = setTimeout(() => {
      onPaymentComplete();
    }, 1600);
    return () => clearTimeout(timer);
  }, [isOpen, isPaid, onPaymentComplete]);

  if (!isOpen || !billData) return null;

  const snapshot = billData.snapshot || billData;
  const restaurant = snapshot.restaurant || {};
  const items = snapshot.items || [];
  const upiIntentUri = billData.upiIntentUri || snapshot.upiIntentUri || "";
  const isSyncing = Boolean(billData.isSyncing && !upiIntentUri);
  const posClass = contained ? "absolute" : "fixed";

  const handlePayViaUpi = () => {
    if (upiIntentUri) {
      window.location.href = upiIntentUri;
    }
  };

  const handleSimulatePayment = async () => {
    if (isSettling || isPaid) return;
    setIsSettling(true);
    try {
      const ok = onMarkPaid ? await onMarkPaid() : true;
      if (ok !== false) {
        setIsPaid(true);
      }
    } finally {
      setIsSettling(false);
    }
  };

  const handleCloseAction = () => {
    if (isPaid && onPaymentComplete) {
      onPaymentComplete();
    } else {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      <div
        className={`${posClass} inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-md`}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 10 }}
          className="w-full max-w-md bg-neutral-950 border border-white/15 rounded-3xl p-5 shadow-2xl flex flex-col max-h-[92%]"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-white/10 border border-white/15 text-white flex items-center justify-center">
                <Receipt className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-medium text-white text-sm">Tax Invoice</h3>
                <p className="text-[11px] text-neutral-400">
                  Table {snapshot.tableNumber} • {snapshot.invoiceNumber}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleCloseAction}
              className="w-7 h-7 rounded-full bg-white/5 hover:bg-white/15 text-neutral-400 hover:text-white flex items-center justify-center transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Invoice Body */}
          <div className="flex-1 overflow-y-auto py-3 space-y-3 no-scrollbar text-xs">
            <div className="text-center p-3 rounded-2xl bg-white/[0.03] border border-white/10">
              <h4 className="font-medium text-white text-sm">
                {restaurant.name || "The Spice Harbor & Coastal Grill"}
              </h4>
              <p className="text-[11px] text-neutral-400 mt-0.5">{restaurant.address}</p>
              <div className="flex items-center justify-center gap-3 mt-2 text-[10px] text-neutral-500 font-mono">
                <span>GSTIN: {restaurant.gstin || "27AAACG0123M1Z2"}</span>
                <span>FSSAI: {restaurant.fssaiLicense || "11521019000123"}</span>
              </div>
            </div>

            <div className="space-y-1.5 border-t border-b border-white/10 py-2.5">
              <div className="flex justify-between font-medium text-neutral-400 pb-1 text-[11px]">
                <span>Item</span>
                <span>Qty &amp; Rate</span>
                <span>Amount</span>
              </div>
              {items.map((item: any, i: number) => (
                <div key={i} className="flex justify-between text-neutral-300 py-0.5">
                  <div className="flex-1 pr-2">
                    <span className="font-medium text-white">{item.dishName}</span>
                    <span className="text-[10px] text-neutral-400 block">({item.variantName})</span>
                  </div>
                  <span className="text-neutral-400 px-2 tabular-nums">
                    {item.quantity} × ₹{item.unitPrice}
                  </span>
                  <span className="font-medium text-white tabular-nums">₹{item.totalPrice}</span>
                </div>
              ))}
            </div>

            <div className="space-y-1 text-neutral-300 bg-white/[0.03] p-3 rounded-xl border border-white/10 font-mono">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>₹{snapshot.subTotal}</span>
              </div>
              <div className="flex justify-between text-[11px] text-neutral-400">
                <span>CGST (2.5%)</span>
                <span>₹{snapshot.cgstAmount}</span>
              </div>
              <div className="flex justify-between text-[11px] text-neutral-400">
                <span>SGST (2.5%)</span>
                <span>₹{snapshot.sgstAmount}</span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-white/10 text-sm font-semibold text-white">
                <span>Grand Total (Inc. 5% GST)</span>
                <span className="text-emerald-400">₹{snapshot.totalAmount}</span>
              </div>
            </div>

            {showQr && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                className="flex flex-col items-center justify-center p-4 bg-white rounded-2xl"
              >
                <QRCodeSVG value={upiIntentUri} size={160} />
                <p className="text-[11px] text-black font-semibold mt-2">
                  Scan with GPay, PhonePe, Paytm or BHIM
                </p>
                <p className="text-[10px] text-neutral-500 font-mono">VPA: {snapshot.upiVpa}</p>
              </motion.div>
            )}

            {isPaid && (
              <div className="p-3 bg-emerald-500/15 border border-emerald-500/40 rounded-2xl flex items-center gap-2 text-emerald-300">
                <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
                <span className="font-medium text-xs">
                  Payment Received! Thank you for dining with us.
                </span>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="pt-3 border-t border-white/10 space-y-2">
            {!isPaid ? (
              <>
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={handlePayViaUpi}
                  className="w-full py-3 px-4 rounded-xl bg-white hover:bg-neutral-200 disabled:opacity-60 text-black font-semibold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <ArrowUpRight className="w-4 h-4 pointer-events-none" />
                  <span className="pointer-events-none">
                    {isSyncing ? "Preparing UPI Settlement..." : "Pay via UPI (GPay / PhonePe)"}
                  </span>
                </button>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={isSyncing}
                    onClick={() => setShowQr(!showQr)}
                    className="flex-1 py-2.5 px-3 rounded-xl glass-pill text-neutral-200 hover:text-white disabled:opacity-50 font-medium text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5 pointer-events-none" />
                    <span className="pointer-events-none">{showQr ? "Hide QR" : "UPI QR"}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSettling}
                    onClick={handleSimulatePayment}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-60 border border-emerald-500/30 text-emerald-300 font-medium text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 pointer-events-none" />
                    <span className="pointer-events-none">
                      {isSettling ? "Settling..." : "Simulate Paid"}
                    </span>
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={handleCloseAction}
                className="w-full py-3 rounded-xl bg-white text-black font-semibold text-xs hover:bg-neutral-200 cursor-pointer"
              >
                Finish &amp; Return
              </button>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
