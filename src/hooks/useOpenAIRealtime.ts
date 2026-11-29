"use client";

import { useRef, useState, useCallback, useEffect } from "react";

export interface UseOpenAIRealtimeOptions {
  tableNumber: string;
  currentCartRef: React.MutableRefObject<any[]>;
  onCartUpdate: (updatedCart: any[]) => void;
  onAction: (actionTaken: string, payload?: any) => void;
  onOrderPlaced: () => void;
  onBillGenerated: (bill: any) => void;
}

export function useOpenAIRealtime({
  tableNumber,
  currentCartRef,
  onCartUpdate,
  onAction,
  onOrderPlaced,
  onBillGenerated,
}: UseOpenAIRealtimeOptions) {
  const [isConnected, setIsConnected] = useState(false);
  const [agentState, setAgentState] = useState<"idle" | "listening" | "thinking" | "speaking">("idle");
  const [liveCaption, setLiveCaption] = useState<string>("Tap mic to connect to Nira (OpenAI Realtime)");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isAvailable, setIsAvailable] = useState<boolean | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const assistantSpeechBufferRef = useRef<string>("");

  // Initialize audio output element
  useEffect(() => {
    if (typeof window !== "undefined") {
      const el = new Audio();
      el.autoplay = true;
      audioElRef.current = el;
    }
    return () => {
      cleanup();
    };
  }, []);

  const cleanup = useCallback(() => {
    if (dcRef.current) {
      try {
        dcRef.current.close();
      } catch {}
      dcRef.current = null;
    }

    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {}
      pcRef.current = null;
    }

    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((t) => t.stop());
      audioStreamRef.current = null;
    }

    if (audioElRef.current) {
      audioElRef.current.srcObject = null;
    }

    setIsConnected(false);
    setAgentState("idle");
  }, []);

  /**
   * Handle server-side tool execution over WebRTC Data Channel
   */
  const handleFunctionCall = useCallback(
    async (callId: string, name: string, argsStr: string) => {
      setAgentState("thinking");
      let args = {};
      try {
        args = JSON.parse(argsStr || "{}");
      } catch (e) {
        console.error("Failed to parse function call arguments:", argsStr);
      }

      try {
        const res = await fetch("/api/realtime/tool", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            callId,
            name,
            arguments: args,
            tableNumber,
            currentCart: currentCartRef.current,
          }),
        });

        const data = await res.json();

        // Update local React UI cart
        if (data.updatedCart) {
          onCartUpdate(data.updatedCart);
        }

        if (data.actionTaken) {
          onAction(data.actionTaken, data);
        }

        if (data.placedOrder) {
          onOrderPlaced();
        }

        if (data.actionTaken === "BILL_GENERATED" && data.generatedBill) {
          onBillGenerated(data.generatedBill);
        }

        // Return tool output to OpenAI Realtime over the Data Channel
        if (dcRef.current && dcRef.current.readyState === "open") {
          const functionOutputEvent = {
            type: "conversation.item.create",
            item: {
              type: "function_call_output",
              call_id: callId,
              output: JSON.stringify(data.toolResult || { success: true }),
            },
          };
          dcRef.current.send(JSON.stringify(functionOutputEvent));

          // Instruct model to generate spoken confirmation using Nira's voice
          dcRef.current.send(JSON.stringify({ type: "response.create" }));
        }
      } catch (err) {
        console.error("Error executing realtime tool:", err);
        if (dcRef.current && dcRef.current.readyState === "open") {
          dcRef.current.send(
            JSON.stringify({
              type: "conversation.item.create",
              item: {
                type: "function_call_output",
                call_id: callId,
                output: JSON.stringify({ error: "Failed to execute restaurant tool" }),
              },
            })
          );
          dcRef.current.send(JSON.stringify({ type: "response.create" }));
        }
      }
    },
    [tableNumber, currentCartRef, onCartUpdate, onAction, onOrderPlaced, onBillGenerated]
  );

  /**
   * Connect to OpenAI Realtime using WebRTC and Nira voice
   */
  const startSession = useCallback(async () => {
    try {
      setErrorMessage(null);
      setAgentState("thinking");
      setLiveCaption("Connecting to Nira...");

      // 1. Get ephemeral token from Next.js server route
      const tokenRes = await fetch("/api/realtime/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tableNumber }),
      });

      const tokenData = await tokenRes.json();
      if (!tokenData.available || !tokenData.client_secret) {
        setIsAvailable(false);
        const errMsg = tokenData.error || "OpenAI Realtime is not configured.";
        setErrorMessage(errMsg);
        setLiveCaption(errMsg);
        setAgentState("idle");
        return false;
      }

      setIsAvailable(true);
      const ephemeralKey = tokenData.client_secret.value;

      // 2. Capture client microphone audio with Acoustic Echo Cancellation (AEC)
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      audioStreamRef.current = stream;

      // 3. Create WebRTC Peer Connection
      const pc = new RTCPeerConnection();
      pcRef.current = pc;

      // When remote audio track arrives (Nira's voice), stream it to HTML5 Audio element
      pc.ontrack = (event) => {
        if (audioElRef.current) {
          audioElRef.current.srcObject = event.streams[0];
        }
      };

      // Add local microphone audio track to WebRTC connection
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      // 4. Create bidirectional Data Channel for events & transcripts
      const dc = pc.createDataChannel("oai-events");
      dcRef.current = dc;

      dc.onopen = () => {
        setIsConnected(true);
        setAgentState("idle");
        setLiveCaption("Connected to Nira! Say 'Hello' or name any dish to order.");
      };

      dc.onclose = () => {
        setIsConnected(false);
        setAgentState("idle");
      };

      dc.onerror = (e) => {
        console.error("Realtime DataChannel error:", e);
      };

      dc.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);

          // User started speaking -> instant barge-in interruption!
          if (msg.type === "input_audio_buffer.speech_started") {
            setAgentState("listening");
            assistantSpeechBufferRef.current = "";
          }

          // User finished speaking -> thinking state
          if (msg.type === "input_audio_buffer.speech_stopped") {
            setAgentState("thinking");
          }

          // User speech transcription completed
          if (msg.type === "conversation.item.input_audio_transcription.completed") {
            const transcript = msg.transcript?.trim();
            if (transcript) {
              setLiveCaption(`You: "${transcript}"`);
            }
          }

          // Model speech delta (Nira speaking tokens)
          if (msg.type === "response.audio_transcript.delta") {
            assistantSpeechBufferRef.current += msg.delta || "";
            setLiveCaption(`Nira: "${assistantSpeechBufferRef.current}"`);
            setAgentState("speaking");
          }

          // Model finished speaking turn
          if (msg.type === "response.done") {
            setAgentState("idle");
          }

          // Function call emitted by OpenAI Realtime
          if (msg.type === "response.function_call_arguments.done") {
            handleFunctionCall(msg.call_id, msg.name, msg.arguments);
          }
        } catch (err) {
          console.error("Error processing data channel message:", err);
        }
      };

      // 5. Create local SDP Offer
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      // 6. Post SDP offer to OpenAI Realtime endpoint
      const baseUrl = "https://api.openai.com/v1/realtime";
      const model = tokenData.model || "gpt-4o-realtime-preview-2024-12-17";

      const sdpResponse = await fetch(`${baseUrl}?model=${encodeURIComponent(model)}`, {
        method: "POST",
        body: offer.sdp,
        headers: {
          Authorization: `Bearer ${ephemeralKey}`,
          "Content-Type": "application/sdp",
        },
      });

      if (!sdpResponse.ok) {
        const errorText = await sdpResponse.text();
        throw new Error(`OpenAI SDP handshake failed: ${sdpResponse.statusText} - ${errorText}`);
      }

      // 7. Receive SDP Answer and finalize WebRTC peer connection
      const answerSdp = await sdpResponse.text();
      await pc.setRemoteDescription({
        type: "answer",
        sdp: answerSdp,
      });

      return true;
    } catch (err: any) {
      console.error("Failed to start OpenAI Realtime session:", err);
      cleanup();
      setErrorMessage(err.message || "Failed to connect to OpenAI Realtime.");
      setLiveCaption("Could not connect to Nira. Tap to retry.");
      return false;
    }
  }, [tableNumber, handleFunctionCall, cleanup]);

  const stopSession = useCallback(() => {
    cleanup();
    setLiveCaption("Disconnected from Nira. Tap mic to speak.");
  }, [cleanup]);

  /**
   * Optionally send text message directly through the data channel
   */
  const sendTextMessage = useCallback((text: string) => {
    if (dcRef.current && dcRef.current.readyState === "open" && text.trim()) {
      const textEvent = {
        type: "conversation.item.create",
        item: {
          type: "message",
          role: "user",
          content: [{ type: "input_text", text: text.trim() }],
        },
      };
      dcRef.current.send(JSON.stringify(textEvent));
      dcRef.current.send(JSON.stringify({ type: "response.create" }));
      setLiveCaption(`You: "${text.trim()}"`);
    }
  }, []);

  return {
    isConnected,
    agentState,
    liveCaption,
    isAvailable,
    errorMessage,
    startSession,
    stopSession,
    sendTextMessage,
  };
}
