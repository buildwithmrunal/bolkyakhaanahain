import { NextRequest, NextResponse } from "next/server";
import { AccessToken } from "livekit-server-sdk";
import prisma from "@/lib/prisma";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { tableNumber, participantName } = body;

    if (!tableNumber) {
      return NextResponse.json({ error: "tableNumber is required" }, { status: 400 });
    }

    const table = await prisma.table.findFirst({
      where: { tableNumber },
      include: { restaurant: true },
    });

    if (!table) {
      return NextResponse.json({ error: "Table not found in restaurant" }, { status: 404 });
    }

    const roomName = `table-${tableNumber}`;
    const identity = participantName || `guest-${tableNumber}-${Math.random().toString(36).substring(2, 7)}`;

    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;
    const wsUrl = process.env.LIVEKIT_URL;

    // Check if LiveKit Cloud credentials are real or placeholder
    const isMock = !apiKey || !apiSecret || apiKey === "devkey" || apiKey.includes("placeholder");

    if (isMock) {
      return NextResponse.json({
        isMock: true,
        token: `simulated-token-${identity}`,
        roomName,
        identity,
        serverUrl: wsUrl || "wss://your-project.livekit.cloud",
        table: {
          id: table.id,
          tableNumber: table.tableNumber,
          capacity: table.capacity,
        },
        restaurant: {
          name: table.restaurant.name,
          logoUrl: table.restaurant.logoUrl,
          gstin: table.restaurant.gstin,
        },
      });
    }

    // Generate real LiveKit JWT Access Token
    const at = new AccessToken(apiKey, apiSecret, {
      identity,
      name: `Guest (${tableNumber})`,
      metadata: JSON.stringify({
        tableNumber,
        tableId: table.id,
        restaurantId: table.restaurantId,
      }),
    });

    at.addGrant({
      room: roomName,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });

    const token = await at.toJwt();

    return NextResponse.json({
      isMock: false,
      token,
      roomName,
      identity,
      serverUrl: wsUrl,
      table: {
        id: table.id,
        tableNumber: table.tableNumber,
        capacity: table.capacity,
      },
      restaurant: {
        name: table.restaurant.name,
        logoUrl: table.restaurant.logoUrl,
        gstin: table.restaurant.gstin,
      },
    });
  } catch (error) {
    console.error("LiveKit token generation error:", error);
    return NextResponse.json({ error: "Failed to generate session token" }, { status: 500 });
  }
}
