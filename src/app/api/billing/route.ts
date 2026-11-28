import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { sessionId, tableNumber } = body;

    let session = null;
    if (sessionId) {
      session = await prisma.session.findUnique({
        where: { id: sessionId },
        include: {
          table: { include: { restaurant: true } },
          orders: {
            include: {
              items: {
                include: {
                  menuItem: true,
                  portionVariant: true,
                },
              },
            },
          },
          bills: true,
        },
      });
    } else if (tableNumber) {
      const table = await prisma.table.findFirst({
        where: { tableNumber },
        include: {
          restaurant: true,
          sessions: {
            where: { status: "ACTIVE" },
            take: 1,
            include: {
              table: { include: { restaurant: true } },
              orders: {
                include: {
                  items: {
                    include: {
                      menuItem: true,
                      portionVariant: true,
                    },
                  },
                },
              },
              bills: true,
            },
          },
        },
      });
      session = table?.sessions[0];
    }

    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    // If an unpaid bill already exists, return it
    const existingBill = session.bills.find((b) => b.paymentStatus === "UNPAID");
    if (existingBill) {
      const snapshot = JSON.parse(existingBill.invoiceSnapshot);
      return NextResponse.json({ bill: existingBill, snapshot });
    }

    // Collect all order items
    const allItems = session.orders.flatMap((o) => o.items);
    if (allItems.length === 0) {
      return NextResponse.json({ error: "No orders placed yet to bill" }, { status: 400 });
    }

    const subTotal = allItems.reduce((sum, item) => sum + item.totalPrice, 0);
    const gstRate = session.table.restaurant.gstRatePercent || 5.0; // 5%
    const cgstRate = gstRate / 2; // 2.5%
    const sgstRate = gstRate / 2; // 2.5%

    const cgstAmount = Math.round(((subTotal * cgstRate) / 100) * 100) / 100;
    const sgstAmount = Math.round(((subTotal * sgstRate) / 100) * 100) / 100;
    const totalAmount = Math.round((subTotal + cgstAmount + sgstAmount) * 100) / 100;

    // Generate deterministic invoice number: INV-YYYYMMDD-XXXX
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const invoiceNumber = `INV-${dateStr}-${randomSuffix}`;

    const upiVpa = session.table.restaurant.upiVpa || "spiceharbor@icici";
    const upiPayeeName = session.table.restaurant.upiPayeeName || "The Spice Harbor";
    const transactionNote = `Table_${session.table.tableNumber}_${invoiceNumber}`;
    
    // Standard NPCI UPI URI Specification
    const upiIntentUri = `upi://pay?pa=${encodeURIComponent(upiVpa)}&pn=${encodeURIComponent(upiPayeeName)}&am=${totalAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(transactionNote)}`;

    const snapshot = {
      restaurant: {
        name: session.table.restaurant.name,
        legalEntityName: session.table.restaurant.legalEntityName,
        address: session.table.restaurant.address,
        gstin: session.table.restaurant.gstin,
        fssaiLicense: session.table.restaurant.fssaiLicense,
      },
      tableNumber: session.table.tableNumber,
      invoiceNumber,
      items: allItems.map((i) => ({
        dishName: i.menuItem.name,
        variantName: i.portionVariant.variantName,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        totalPrice: i.totalPrice,
        customNotes: i.customNotes,
      })),
      subTotal,
      cgstRate,
      cgstAmount,
      sgstRate,
      sgstAmount,
      totalAmount,
      upiVpa,
      upiIntentUri,
      generatedAt: new Date().toISOString(),
    };

    const bill = await prisma.bill.create({
      data: {
        sessionId: session.id,
        invoiceNumber,
        subTotal,
        cgstAmount,
        sgstAmount,
        totalAmount,
        paymentStatus: "UNPAID",
        invoiceSnapshot: JSON.stringify(snapshot),
      },
    });

    return NextResponse.json({
      bill: {
        id: bill.id,
        invoiceNumber: bill.invoiceNumber,
        subTotal: bill.subTotal,
        cgstAmount: bill.cgstAmount,
        sgstAmount: bill.sgstAmount,
        totalAmount: bill.totalAmount,
        paymentStatus: bill.paymentStatus,
        createdAt: bill.createdAt,
      },
      snapshot,
      upiIntentUri,
    });
  } catch (error) {
    console.error("Billing generation error:", error);
    return NextResponse.json({ error: "Failed to generate bill" }, { status: 500 });
  }
}
