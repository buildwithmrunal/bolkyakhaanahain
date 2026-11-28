"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Receipt, X, ArrowUpRight, QrCode, CheckCircle2, ShieldCheck, Sparkles } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";

interface BillModalProps {
  isOpen: boolean;
  onClose: () => void;
  billData: any;
  onMarkPaid?: () => void;
}

export function BillModal({ isOpen, onClose, billData, onMarkPaid }: BillModalProps) {
  const [showQr, setShowQr] = useState(false);
  const [isPaid, setIsPaid] = useState(false);

  if (!isOpen || !billData) return null;

  const snapshot = billData.snapshot || billData;
  const restaurant = snapshot.restaurant || {};
  const items = snapshot.items || [];
  const upiIntentUri = billData.upiIntentUri || snapshot.upiIntentUri || "";

  const handlePayViaUpi = () => {
    if (upiIntentUri) {
      window.location.href = upiIntentUri;
    }
  };

  const handleSimulatePayment = () => {
    setIsPaid(true);
    if (onMarkPaid) onMarkPaid();
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-3xl p-6 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center">
                <Receipt className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-white text-sm">Tax Invoice & Settlement</h3>
                <p className="text-[11px] text-neutral-400">
                  Table {snapshot.tableNumber} • {snapshot.invoiceNumber}
                </p>
              </div>
            </div>
            <button onClick={onClose} className="p-1 rounded-full text-neutral-400 hover:text-white">
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Invoice Body */}
          <div className="flex-1 overflow-y-auto py-3 space-y-3 no-scrollbar text-xs">
            {/* Restaurant Info */}
            <div className="text-center p-3 rounded-2xl bg-neutral-950/60 border border-neutral-800/80">
              <h4 className="font-bold text-neutral-100 text-sm">
                {restaurant.name || "The Spice Harbor & Coastal Grill"}
              </h4>
              <p className="text-[11px] text-neutral-400 mt-0.5">{restaurant.address}</p>
              <div className="flex items-center justify-center gap-3 mt-2 text-[10px] text-neutral-400 font-mono">
                <span>GSTIN: {restaurant.gstin || "27AAACG0123M1Z2"}</span>
                <span>FSSAI: {restaurant.fssaiLicense || "11521019000123"}</span>
              </div>
            </div>

            {/* Itemized Order Breakdown */}
            <div className="space-y-1.5 border-t border-b border-neutral-800/80 py-2.5">
              <div className="flex justify-between font-semibold text-neutral-400 pb-1">
                <span>Item</span>
                <span>Qty & Rate</span>
                <span>Amount</span>
              </div>
              {items.map((item: any, i: number) => (
                <div key={i} className="flex justify-between text-neutral-300 py-0.5">
                  <div className="flex-1 pr-2">
                    <span className="font-medium text-neutral-100">{item.dishName}</span>
                    <span className="text-[10px] text-neutral-400 block">({item.variantName})</span>
                  </div>
                  <span className="text-neutral-400 px-2">{item.quantity} × ₹{item.unitPrice}</span>
                  <span className="font-medium text-neutral-200">₹{item.totalPrice}</span>
                </div>
              ))}
            </div>

            {/* Statutory Tax Calculations */}
            <div className="space-y-1 text-neutral-300 bg-neutral-950/40 p-3 rounded-xl border border-neutral-800/60 font-mono">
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
              <div className="flex justify-between pt-1 border-t border-neutral-800 text-sm font-bold text-amber-400">
                <span>Grand Total (Inc. 5% GST)</span>
                <span>₹{snapshot.totalAmount}</span>
              </div>
            </div>

            {/* QR Code Toggle Section */}
            {showQr && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                className="flex flex-col items-center justify-center p-4 bg-white rounded-2xl"
              >
                <QRCodeSVG value={upiIntentUri} size={180} />
                <p className="text-[11px] text-black font-semibold mt-2">
                  Scan with GPay, PhonePe, Paytm or BHIM
                </p>
                <p className="text-[10px] text-neutral-500 font-mono">VPA: {snapshot.upiVpa}</p>
              </motion.div>
            )}

            {isPaid && (
              <div className="p-3 bg-emerald-500/20 border border-emerald-500/40 rounded-2xl flex items-center gap-2 text-emerald-300">
                <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
                <span className="font-semibold text-xs">
                  Payment Received! Thank you for dining with us.
                </span>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="pt-3 border-t border-neutral-800 space-y-2">
            {!isPaid && (
              <>
                <button
                  onClick={handlePayViaUpi}
                  className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition cursor-pointer"
                >
                  <ArrowUpRight className="w-4 h-4" />
                  <span>Pay via UPI (GPay / PhonePe / Paytm)</span>
                </button>

                <div className="flex gap-2">
                  <button
                    onClick={() => setShowQr(!showQr)}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-medium text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>{showQr ? "Hide QR" : "Show UPI QR"}</span>
                  </button>

                  <button
                    onClick={handleSimulatePayment}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-neutral-800 hover:bg-emerald-800/40 text-emerald-400 font-medium text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Simulate Paid</span>
                  </button>
                </div>
              </>
            )}

            {isPaid && (
              <button
                onClick={onClose}
                className="w-full py-3 rounded-xl bg-neutral-800 text-white font-medium text-xs hover:bg-neutral-700"
              >
                Close Receipt
              </button>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
