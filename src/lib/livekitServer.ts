import { AgentDispatchClient, DataPacket_Kind, RoomServiceClient } from "livekit-server-sdk";
import { UI_EVENT_TOPIC, type BolkyaRealtimeEvent } from "./livekitEvents";

function getLiveKitHttpUrl(): string | null {
  const raw = (process.env.LIVEKIT_URL || "").trim();
  if (!raw || raw.includes("your-project")) return null;
  if (raw.startsWith("wss://")) return raw.replace(/^wss:\/\//, "https://");
  if (raw.startsWith("ws://")) return raw.replace(/^ws:\/\//, "http://");
  return raw;
}

export function isLiveKitConfigured(): boolean {
  const url = getLiveKitHttpUrl();
  const apiKey = (process.env.LIVEKIT_API_KEY || "").trim();
  const apiSecret = (process.env.LIVEKIT_API_SECRET || "").trim();
  return Boolean(
    url &&
      apiKey &&
      apiSecret &&
      apiKey !== "devkey" &&
      !apiKey.includes("placeholder") &&
      !apiKey.includes("your-livekit") &&
      !apiSecret.includes("placeholder") &&
      !apiSecret.includes("your-livekit")
  );
}

let cachedRoomService: RoomServiceClient | null = null;
let cachedDispatchClient: AgentDispatchClient | null = null;

export function getRoomServiceClient(): RoomServiceClient | null {
  if (!isLiveKitConfigured()) return null;
  if (!cachedRoomService) {
    cachedRoomService = new RoomServiceClient(
      getLiveKitHttpUrl()!,
      process.env.LIVEKIT_API_KEY!.trim(),
      process.env.LIVEKIT_API_SECRET!.trim()
    );
  }
  return cachedRoomService;
}

export function getAgentDispatchClient(): AgentDispatchClient | null {
  if (!isLiveKitConfigured()) return null;
  if (!cachedDispatchClient) {
    cachedDispatchClient = new AgentDispatchClient(
      getLiveKitHttpUrl()!,
      process.env.LIVEKIT_API_KEY!.trim(),
      process.env.LIVEKIT_API_SECRET!.trim()
    );
  }
  return cachedDispatchClient;
}

/**
 * Publishes a reliable real-time UI event into an active LiveKit room.
 * Safely no-ops if LiveKit is unconfigured or the room is not currently open.
 */
export async function publishRoomEvent(
  roomName: string | null | undefined,
  event: BolkyaRealtimeEvent
): Promise<boolean> {
  if (!roomName) return false;
  const client = getRoomServiceClient();
  if (!client) return false;

  try {
    const payload = new TextEncoder().encode(JSON.stringify(event));
    await client.sendData(roomName, payload, DataPacket_Kind.RELIABLE, {
      topic: UI_EVENT_TOPIC,
    });
    return true;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    // Expected when the table hasn't opened a live voice room (e.g. text-only/idle)
    if (!msg.toLowerCase().includes("not found") && !msg.toLowerCase().includes("404")) {
      console.warn(`[LiveKit publishRoomEvent] room=${roomName}:`, msg);
    }
    return false;
  }
}
