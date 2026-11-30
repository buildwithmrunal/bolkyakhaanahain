"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ConnectionState, Room, RoomEvent, Track, type RemoteParticipant } from "livekit-client";
import {
  CLIENT_SYNC_TOPIC,
  UI_EVENT_TOPIC,
  type AgentVoiceState,
  type BolkyaRealtimeEvent,
  type ClientSyncEvent,
} from "@/lib/livekitEvents";
import type { BillDTO, CartItem, MenuItemDTO, OrderDTO } from "@/lib/types";

export interface UseLiveKitVoiceAgentOptions {
  tableNumber: string;
  audioFeedbackEnabled: boolean;
  onCartUpdate: (updatedCart: CartItem[]) => void;
  onMenuCardsShown: (title: string, items: MenuItemDTO[]) => void;
  onOutOfStockAlert: (requestedItem: string, alternatives: MenuItemDTO[]) => void;
  onPartyProfileUpdated: (data: {
    partySize: number;
    vegCount?: number | null;
    nonVegCount?: number | null;
  }) => void;
  onOrderPlaced: (order: OrderDTO) => void;
  onBillRequested: (payload: {
    bill: BillDTO;
    snapshot: Record<string, unknown>;
    upiIntentUri: string;
  }) => void;
  onItemServingNow: (payload: {
    orderItemId: string;
    dishName: string;
    variantName?: string;
    status: string;
  }) => void;
  onBillPaid: () => void;
  onReconnected?: () => void;
  onTranscriptionTurn?: (turn: { sender: "user" | "waiter"; text: string }) => void;
  onVoiceFailover?: (reason: string) => void;
}

export function useLiveKitVoiceAgent({
  tableNumber,
  audioFeedbackEnabled,
  onCartUpdate,
  onMenuCardsShown,
  onOutOfStockAlert,
  onPartyProfileUpdated,
  onOrderPlaced,
  onBillRequested,
  onItemServingNow,
  onBillPaid,
  onReconnected,
  onTranscriptionTurn,
  onVoiceFailover,
}: UseLiveKitVoiceAgentOptions) {
  const [isConnected, setIsConnected] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [agentState, setAgentState] = useState<AgentVoiceState>("idle");
  const [liveCaption, setLiveCaption] = useState<string>(
    "Tap the mic to speak your order in Hindi, English, Hinglish, or Marathi."
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isAvailable, setIsAvailable] = useState<boolean | null>(null);

  const roomRef = useRef<Room | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const agentJoinTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callbacksRef = useRef({
    onCartUpdate,
    onMenuCardsShown,
    onOutOfStockAlert,
    onPartyProfileUpdated,
    onOrderPlaced,
    onBillRequested,
    onItemServingNow,
    onBillPaid,
    onReconnected,
    onTranscriptionTurn,
    onVoiceFailover,
  });

  useEffect(() => {
    callbacksRef.current = {
      onCartUpdate,
      onMenuCardsShown,
      onOutOfStockAlert,
      onPartyProfileUpdated,
      onOrderPlaced,
      onBillRequested,
      onItemServingNow,
      onBillPaid,
      onReconnected,
      onTranscriptionTurn,
      onVoiceFailover,
    };
  }, [
    onCartUpdate,
    onMenuCardsShown,
    onOutOfStockAlert,
    onPartyProfileUpdated,
    onOrderPlaced,
    onBillRequested,
    onItemServingNow,
    onBillPaid,
    onReconnected,
    onTranscriptionTurn,
    onVoiceFailover,
  ]);

  // Keep remote agent audio output mute state synced with header toggle
  useEffect(() => {
    if (audioElRef.current) {
      audioElRef.current.muted = !audioFeedbackEnabled;
    }
  }, [audioFeedbackEnabled]);

  const cleanup = useCallback(async () => {
    if (agentJoinTimerRef.current) {
      clearTimeout(agentJoinTimerRef.current);
      agentJoinTimerRef.current = null;
    }
    const room = roomRef.current;
    roomRef.current = null;
    if (room) {
      try {
        await room.disconnect(true);
      } catch {}
    }
    if (audioElRef.current) {
      audioElRef.current.srcObject = null;
      audioElRef.current.remove();
      audioElRef.current = null;
    }
    setIsConnected(false);
    setIsReconnecting(false);
    setIsMuted(false);
    setAgentState("idle");
  }, []);

  useEffect(() => {
    return () => {
      void cleanup();
    };
  }, [cleanup]);

  const handleUiEvent = useCallback(
    (event: BolkyaRealtimeEvent) => {
      const cb = callbacksRef.current;
      switch (event.type) {
        case "CART_UPDATED":
          cb.onCartUpdate(event.cart);
          break;
        case "MENU_CARDS_SHOWN":
          cb.onMenuCardsShown(event.title, event.items);
          break;
        case "OUT_OF_STOCK_ALERT":
          cb.onOutOfStockAlert(event.requestedItem, event.alternatives);
          break;
        case "PARTY_PROFILE_UPDATED":
          cb.onPartyProfileUpdated({
            partySize: event.partySize,
            vegCount: event.vegCount,
            nonVegCount: event.nonVegCount,
          });
          break;
        case "ORDER_PLACED":
          cb.onOrderPlaced(event.order);
          break;
        case "BILL_REQUESTED":
          cb.onBillRequested({
            bill: event.bill,
            snapshot: event.snapshot,
            upiIntentUri: event.bill.upiIntentUri,
          });
          break;
        case "ITEM_SERVING_NOW":
          cb.onItemServingNow({
            orderItemId: event.orderItemId,
            dishName: event.dishName,
            variantName: event.variantName,
            status: event.status,
          });
          break;
        case "BILL_PAID":
          cb.onBillPaid();
          break;
        case "AGENT_STATE_CHANGED":
          setAgentState(event.state);
          break;
        case "TOOL_EXECUTION_STARTED":
          setAgentState("thinking");
          break;
        case "TOOL_EXECUTION_FAILED":
          setErrorMessage(event.error);
          setLiveCaption(`Voice error: ${event.error}`);
          if (
            /rate.*limit|quota|credit|insufficient|balance|429/i.test(event.error) ||
            event.toolName === "realtime_model"
          ) {
            cb.onVoiceFailover?.(
              `Voice paused due to real-time rate limit: ${event.error}. You can continue ordering here via text chat!`
            );
          }
          break;
        case "SESSION_IDLE_CLOSED":
          setLiveCaption(event.message);
          if (event.reason === "realtime_error" || /rate|quota|credit|closed/i.test(event.message)) {
            cb.onVoiceFailover?.(
              event.message || "Voice session ended. You can continue seamlessly in chat."
            );
          }
          void cleanup();
          break;
        default:
          break;
      }
    },
    [cleanup]
  );

  const startSession = useCallback(async (): Promise<boolean> => {
    if (roomRef.current && roomRef.current.state === ConnectionState.Connected) {
      return true;
    }

    try {
      setErrorMessage(null);
      setAgentState("thinking");
      setLiveCaption("Connecting to your table waiter...");

      const tokenRes = await fetch("/api/livekit/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tableNumber }),
      });

      const tokenData = await tokenRes.json();
      if (!tokenRes.ok || tokenData.isMock || !tokenData.token || !tokenData.serverUrl) {
        setIsAvailable(false);
        const msg = tokenData.error || "LiveKit voice service is unavailable.";
        setErrorMessage(msg);
        setAgentState("idle");
        return false;
      }

      setIsAvailable(true);

      const room = new Room({
        adaptiveStream: true,
        dynacast: true,
        audioCaptureDefaults: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      roomRef.current = room;

      const audioEl = document.createElement("audio");
      audioEl.autoplay = true;
      audioEl.muted = !audioFeedbackEnabled;
      audioEl.setAttribute("playsinline", "true");
      audioEl.style.display = "none";
      document.body.appendChild(audioEl);
      audioElRef.current = audioEl;

      room.on(RoomEvent.ParticipantConnected, () => {
        if (agentJoinTimerRef.current) {
          clearTimeout(agentJoinTimerRef.current);
          agentJoinTimerRef.current = null;
        }
        setLiveCaption("Waiter joined! Speak naturally in Hindi, Hinglish, English, or Marathi.");
      });

      room.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === Track.Kind.Audio && audioElRef.current) {
          track.attach(audioElRef.current);
          void audioElRef.current.play().catch(() => {});
        }
      });

      room.on(RoomEvent.TrackUnsubscribed, (track) => {
        if (track.kind === Track.Kind.Audio && audioElRef.current) {
          track.detach(audioElRef.current);
        }
      });

      room.on(RoomEvent.ParticipantAttributesChanged, (changedAttributes, participant) => {
        if (participant.isLocal) return;
        const rawState = changedAttributes["lk.agent.state"];
        if (rawState) {
          if (rawState === "listening" || rawState === "thinking" || rawState === "speaking") {
            setAgentState(rawState);
          } else {
            setAgentState("idle");
          }
        }
      });

      room.on(RoomEvent.DataReceived, (payload, _participant, _kind, topic) => {
        if (topic !== UI_EVENT_TOPIC) return;
        try {
          const decoded = new TextDecoder().decode(payload);
          const event = JSON.parse(decoded) as BolkyaRealtimeEvent;
          handleUiEvent(event);
        } catch (err) {
          console.error("[LiveKit UI Event Parse Error]:", err);
        }
      });

      room.registerTextStreamHandler("lk.transcription", async (reader, participantInfo) => {
        try {
          const isUserTranscript = Boolean(reader.info.attributes?.["lk.transcribed_track_id"]);
          const isLocalIdentity = participantInfo.identity === room.localParticipant.identity;
          const sender: "user" | "waiter" = isUserTranscript || isLocalIdentity ? "user" : "waiter";
          const prefix = sender === "user" ? "You" : "Waiter";
          let buffer = "";
          for await (const chunk of reader) {
            buffer += chunk;
            const clean = buffer.trim();
            if (clean) {
              setLiveCaption(`${prefix}: ${clean}`);
            }
          }
          const finalTurn = buffer.trim();
          if (finalTurn) {
            callbacksRef.current.onTranscriptionTurn?.({
              sender,
              text: finalTurn,
            });
          }
        } catch (err) {
          console.warn("[LiveKit Transcription Stream Error]:", err);
        }
      });

      room.on(RoomEvent.Reconnecting, () => {
        setIsReconnecting(true);
        setLiveCaption("Reconnecting voice connection...");
      });

      room.on(RoomEvent.Reconnected, () => {
        setIsReconnecting(false);
        setLiveCaption("Voice reconnected! Go ahead.");
        callbacksRef.current.onReconnected?.();
      });

      room.on(RoomEvent.Disconnected, () => {
        setIsConnected(false);
        setIsReconnecting(false);
        setAgentState("idle");
      });

      room.on(RoomEvent.MediaDevicesError, (err) => {
        setErrorMessage(err.message || "Microphone permission error");
      });

      await room.connect(tokenData.serverUrl, tokenData.token);
      await room.startAudio();
      await room.localParticipant.setMicrophoneEnabled(true, {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      });

      setIsConnected(true);
      setIsMuted(false);
      setAgentState(room.remoteParticipants.size > 0 ? "listening" : "thinking");
      setLiveCaption(
        room.remoteParticipants.size > 0
          ? "Waiter joined! Speak naturally in Hindi, Hinglish, English, or Marathi."
          : "Connected to table room. Waiting for voice waiter to join..."
      );

      // Check if an agent participant is already present with an attribute state
      room.remoteParticipants.forEach((p: RemoteParticipant) => {
        const s = p.attributes?.["lk.agent.state"];
        if (s === "listening" || s === "thinking" || s === "speaking") {
          setAgentState(s);
        }
      });

      if (room.remoteParticipants.size === 0) {
        agentJoinTimerRef.current = setTimeout(() => {
          if (roomRef.current && roomRef.current.remoteParticipants.size === 0) {
            setErrorMessage("Voice worker did not join the room. Check agent_worker logs.");
            setLiveCaption(
              "Waiter did not join yet. Check Docker agent_worker logs or OpenAI billing."
            );
            callbacksRef.current.onVoiceFailover?.(
              "Voice waiter did not join yet. Switched to instant Text Waiter!"
            );
          }
        }, 10000);
      }

      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to start voice session.";
      console.error("[LiveKit Start Error]:", err);
      await cleanup();
      setErrorMessage(msg);
      setLiveCaption("Could not connect voice. Tap mic to retry or type below.");
      return false;
    }
  }, [tableNumber, audioFeedbackEnabled, handleUiEvent, cleanup]);

  const stopSession = useCallback(async () => {
    await cleanup();
    setLiveCaption("Voice paused. Tap mic anytime to talk to your waiter.");
  }, [cleanup]);

  const toggleMute = useCallback(async () => {
    const room = roomRef.current;
    if (!room || room.state !== ConnectionState.Connected) return;
    const nextMuted = !isMuted;
    await room.localParticipant.setMicrophoneEnabled(!nextMuted, {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    });
    setIsMuted(nextMuted);
    setLiveCaption(nextMuted ? "Mic muted. Tap to unmute." : "Mic active. Go ahead!");
  }, [isMuted]);

  const sendTextMessage = useCallback(async (text: string) => {
    const room = roomRef.current;
    const trimmed = text.trim();
    if (!room || room.state !== ConnectionState.Connected || !trimmed) return;
    setLiveCaption(`You: ${trimmed}`);
    await room.localParticipant.sendText(trimmed, { topic: "lk.chat" });
  }, []);

  const notifyCartSync = useCallback(async (summary: string) => {
    const room = roomRef.current;
    if (!room || room.state !== ConnectionState.Connected) return;
    const syncEvent: ClientSyncEvent = {
      type: "CART_SYNC",
      source: "ui",
      summary,
      ts: Date.now(),
    };
    const encoded = new TextEncoder().encode(JSON.stringify(syncEvent));
    await room.localParticipant.publishData(encoded, {
      reliable: true,
      topic: CLIENT_SYNC_TOPIC,
    });
  }, []);

  return {
    isConnected,
    isReconnecting,
    isMuted,
    agentState,
    liveCaption,
    isAvailable,
    errorMessage,
    startSession,
    stopSession,
    toggleMute,
    sendTextMessage,
    notifyCartSync,
  };
}
