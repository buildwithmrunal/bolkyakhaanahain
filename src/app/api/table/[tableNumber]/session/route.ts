import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTableRoomName } from "@/lib/livekitEvents";
import {
  attachSessionCookie,
  generateOpaqueSessionToken,
  verifyTableQrSignature,
} from "@/lib/security";
import { getSessionCart } from "@/agent/tools";

export const dynamic = "force-dynamic";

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
              orderBy: { createdAt: "asc" },
              include: {
                items: {
                  include: {
                    menuItem: true,
                    portionVariant: true,
                  },
                },
              },
            },
            bills: {
              orderBy: { createdAt: "desc" },
            },
          },
        },
      },
    });

    if (!table) {
      return NextResponse.json({ error: "Table not found" }, { status: 404 });
    }

    const isValid = verifyTableQrSignature(tableNumber, table.qrSecretKey, timestamp, signature);
    if (!isValid) {
      return NextResponse.json({ error: "Invalid or expired table QR code" }, { status: 401 });
    }

    let session = table.sessions[0];
    if (!session) {
      const created = await prisma.session.create({
        data: {
          tableId: table.id,
          sessionToken: generateOpaqueSessionToken(),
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
      const defaultRoom = getTableRoomName(table.tableNumber, created.id);
      await prisma.session.update({
        where: { id: created.id },
        data: { livekitRoomName: defaultRoom },
      });
      session = { ...created, livekitRoomName: defaultRoom };
    }

    const { cart } = await getSessionCart(session.id);

    const response = NextResponse.json({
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
        partySize: session.partySize,
        vegCount: session.vegCount,
        nonVegCount: session.nonVegCount,
        onboardingCompleted: session.onboardingCompleted,
        cart,
        orders: session.orders,
        bills: session.bills,
      },
    });

    attachSessionCookie(response, req, {
      sessionId: session.id,
      sessionToken: session.sessionToken,
      tableNumber: table.tableNumber,
      issuedAt: Date.now(),
    });

    return response;
  } catch (error) {
    console.error("Table session lookup error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
