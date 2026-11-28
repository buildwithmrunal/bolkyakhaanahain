import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { verifyTableQrSignature } from "@/lib/security";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ tableNumber: string }> }
) {
  try {
    const { tableNumber } = await params;
    const { searchParams } = new URL(req.url);
    const timestamp = searchParams.get("t");
    const signature = searchParams.get("sig");

    const table = await prisma.table.findFirst({
      where: { tableNumber },
      include: {
        restaurant: true,
        sessions: {
          where: { status: "ACTIVE" },
          orderBy: { createdAt: "desc" },
          take: 1,
          include: {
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

    if (!table) {
      return NextResponse.json({ error: "Table not found" }, { status: 404 });
    }

    // Verify cryptographic signature
    const isValid = verifyTableQrSignature(tableNumber, table.qrSecretKey, timestamp, signature);
    if (!isValid) {
      return NextResponse.json({ error: "Invalid or expired table QR code" }, { status: 401 });
    }

    // Find or create active session
    let session = table.sessions[0];
    if (!session) {
      session = await prisma.session.create({
        data: {
          tableId: table.id,
          sessionToken: `sess-${tableNumber}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          status: "ACTIVE",
          partySize: table.capacity,
        },
        include: {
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
    }

    return NextResponse.json({
      table: {
        id: table.id,
        tableNumber: table.tableNumber,
        capacity: table.capacity,
      },
      restaurant: {
        name: table.restaurant.name,
        foodType: table.restaurant.foodType,
        tagline: table.restaurant.tagline,
        address: table.restaurant.address,
        gstin: table.restaurant.gstin,
        fssaiLicense: table.restaurant.fssaiLicense,
        upiVpa: table.restaurant.upiVpa,
        upiPayeeName: table.restaurant.upiPayeeName,
        gstRatePercent: table.restaurant.gstRatePercent,
      },
      session: {
        id: session.id,
        status: session.status,
        sessionToken: session.sessionToken,
        partySize: session.partySize,
        vegCount: session.vegCount,
        nonVegCount: session.nonVegCount,
        onboardingCompleted: session.onboardingCompleted,
        orders: session.orders,
        bills: session.bills,
      },
    });
  } catch (error) {
    console.error("Table session lookup error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
