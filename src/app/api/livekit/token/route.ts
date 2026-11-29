import { NextRequest, NextResponse } from "next/server";
import { AccessToken, RoomAgentDispatch, RoomConfiguration } from "livekit-server-sdk";
import prisma from "@/lib/prisma";
import { authorizeTableSession } from "@/lib/sessionAuth";
import { isLiveKitConfigured } from "@/lib/livekitServer";
import { getTableRoomName } from "@/lib/livekitEvents";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { tableNumber, participantName } = body;

    if (!tableNumber) {
      return NextResponse.json({ error: "tableNumber is required" }, { status: 400 });
    }

    const auth = await authorizeTableSession(req, tableNumber);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const table = await prisma.table.findUnique({
      where: { id: auth.session.tableId },
      include: { restaurant: true },
    });

    if (!table) {
      return NextResponse.json({ error: "Table not found in restaurant" }, { status: 404 });
    }

    // Create a fresh voice-turn room suffix per connect so 1-min idle disconnects
    // always dispatch a clean agent immediately on 1-tap reconnect.
    const voiceAttempt = Date.now().toString(36);
    const roomName = `${getTableRoomName(table.tableNumber, auth.session.sessionId)}-${voiceAttempt}`;
    const identity =
      participantName ||
      `guest-${table.tableNumber}-${auth.session.sessionId.slice(0, 6)}-${Math.random()
        .toString(36)
        .substring(2, 6)}`;

    await prisma.session.update({
      where: { id: auth.session.sessionId },
      data: { livekitRoomName: roomName },
    });

    const apiKey = (process.env.LIVEKIT_API_KEY || "").trim();
    const apiSecret = (process.env.LIVEKIT_API_SECRET || "").trim();
    const wsUrl = (process.env.LIVEKIT_URL || "").trim();
    const agentName = (process.env.LIVEKIT_AGENT_NAME || "bolkya-voice-waiter").trim();

    if (!isLiveKitConfigured()) {
      return NextResponse.json({
        isMock: true,
        available: false,
        error: "LiveKit credentials are not configured.",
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

    const dispatchMetadata = JSON.stringify({
      sessionId: auth.session.sessionId,
      tableId: table.id,
      tableNumber: table.tableNumber,
      restaurantId: table.restaurantId,
      roomName,
    });

    const at = new AccessToken(apiKey, apiSecret, {
      identity,
      name: `Guest (${table.tableNumber})`,
      ttl: "15m",
      metadata: JSON.stringify({
        tableNumber: table.tableNumber,
        sessionId: auth.session.sessionId,
      }),
    });

    at.addGrant({
      room: roomName,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });

    at.roomConfig = new RoomConfiguration({
      emptyTimeout: 60,
      departureTimeout: 15,
      maxParticipants: 4,
      agents: [
        new RoomAgentDispatch({
          agentName,
          metadata: dispatchMetadata,
        }),
      ],
    });

    const token = await at.toJwt();

    return NextResponse.json({
      isMock: false,
      available: true,
      token,
      roomName,
      identity,
      serverUrl: wsUrl,
      sessionId: auth.session.sessionId,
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
