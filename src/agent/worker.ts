import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  AgentSessionEventTypes,
  JobContext,
  ServerOptions,
  cli,
  defineAgent,
  llm,
  voice,
} from "@livekit/agents";
import * as openai from "@livekit/agents-plugin-openai";
import { RoomEvent } from "@livekit/rtc-node";
import { z } from "zod";
import {
  getSessionCart,
  handleAddToCart,
  handleCheckDishAvailability,
  handleGetRestaurantInfo,
  handlePlaceOrder,
  handleQueryMenu,
  handleRemoveFromCart,
  handleRequestBill,
  handleSetPartyProfile,
  handleUpdateCartItem,
  type AgentContext,
} from "./tools";
import {
  buildWaiterInstructions,
  resolveRealtimeModel,
  resolveRealtimeVoice,
} from "./realtimePrompt";
import {
  CLIENT_SYNC_TOPIC,
  UI_EVENT_TOPIC,
  type AgentVoiceState,
  type BolkyaRealtimeEvent,
  type ClientSyncEvent,
} from "../lib/livekitEvents";

const AGENT_NAME = (process.env.LIVEKIT_AGENT_NAME || "bolkya-voice-waiter").trim();
const REALTIME_MODEL = resolveRealtimeModel(process.env.OPENAI_REALTIME_MODEL);
const REALTIME_VOICE = resolveRealtimeVoice(process.env.OPENAI_REALTIME_VOICE);
const IDLE_TIMEOUT_SECONDS = Math.max(
  15,
  Number(process.env.LIVEKIT_IDLE_TIMEOUT_SECONDS || "60") || 60
);
const NOISE_REDUCTION_TYPE =
  process.env.OPENAI_NOISE_REDUCTION === "far_field" ? "far_field" : "near_field";
const TRANSCRIPTION_MODEL =
  (process.env.OPENAI_TRANSCRIPTION_MODEL || "gpt-4o-mini-transcribe").trim();

interface DispatchMetadata {
  sessionId?: string;
  tableId?: string;
  tableNumber?: string;
  restaurantId?: string;
}

function parseDispatchMetadata(ctx: JobContext): DispatchMetadata {
  const raw = ctx.job?.metadata || "";
  if (raw) {
    try {
      return JSON.parse(raw) as DispatchMetadata;
    } catch {
      console.warn("[Worker] Failed to parse job metadata JSON; falling back to room name.");
    }
  }
  const roomName = ctx.room?.name || "";
  const match = roomName.match(/^table-([^-]+(?:-[0-9]+)?)/i);
  return {
    tableNumber: match ? match[1] : "T-01",
  };
}

function mapAgentState(state: string): AgentVoiceState {
  if (state === "listening" || state === "thinking" || state === "speaking") return state;
  return "idle";
}

export default defineAgent({
  entry: async (ctx: JobContext) => {
    const meta = parseDispatchMetadata(ctx);
    const tableNumber = meta.tableNumber || "T-01";

    console.log(
      `[VoiceWorker] Joining room="${ctx.room.name}" table="${tableNumber}" session="${meta.sessionId || "auto"}" model="${REALTIME_MODEL}" voice="${REALTIME_VOICE}" idleTimeout=${IDLE_TIMEOUT_SECONDS}s`
    );

    await ctx.connect();
    await ctx.waitForParticipant();

    const publishUiEvent = async (event: BolkyaRealtimeEvent) => {
      try {
        const local = ctx.room.localParticipant;
        if (!local) return;
        const encoded = new TextEncoder().encode(JSON.stringify(event));
        await local.publishData(encoded, {
          reliable: true,
          topic: UI_EVENT_TOPIC,
        });
      } catch (err) {
        console.warn("[VoiceWorker] Failed to publish UI event:", err);
      }
    };

    const agentCtx: AgentContext = {
      tableNumber,
      sessionId: meta.sessionId,
      restaurantId: meta.restaurantId,
      publishData: publishUiEvent,
    };

    const buildFreshInstructions = async () => {
      const info = await handleGetRestaurantInfo(agentCtx);
      if ("error" in info) {
        return buildWaiterInstructions({
          tableNumber,
          foodType: "VEG_NON_VEG",
          tableCapacity: 4,
          onboardingCompleted: false,
          cart: [],
          cartSubTotal: 0,
        });
      }
      return buildWaiterInstructions({
        tableNumber: info.tableNumber,
        foodType: info.foodType,
        tableCapacity: info.tableCapacity,
        onboardingCompleted: info.onboardingCompleted,
        partySize: info.partySize,
        vegCount: info.vegCount,
        nonVegCount: info.nonVegCount,
        cart: info.cart,
        cartSubTotal: info.cartSubTotal,
      });
    };

    const initialInstructions = await buildFreshInstructions();

    const realtimeModel = new openai.realtime.RealtimeModel({
      model: REALTIME_MODEL,
      voice: REALTIME_VOICE,
      inputAudioNoiseReduction: { type: NOISE_REDUCTION_TYPE },
      inputAudioTranscription: { model: TRANSCRIPTION_MODEL },
      turnDetection: {
        type: "semantic_vad",
        eagerness: "medium",
        create_response: true,
        interrupt_response: true,
      },
    });

    const session = new voice.AgentSession({
      llm: realtimeModel,
      userAwayTimeout: IDLE_TIMEOUT_SECONDS,
    });

    let agentRef: voice.Agent | null = null;
    const refreshAgentContext = async () => {
      if (!agentRef) return;
      try {
        const updated = await buildFreshInstructions();
        await agentRef.updateInstructions(updated);
      } catch (err) {
        console.warn("[VoiceWorker] Failed to refresh instructions:", err);
      }
    };

    const runTrackedTool = async <T>(
      callId: string,
      toolName: string,
      fn: () => Promise<T>,
      refreshInstructionsAfter = false
    ): Promise<T> => {
      await publishUiEvent({
        type: "TOOL_EXECUTION_STARTED",
        callId,
        toolName,
        ts: Date.now(),
      });
      try {
        const result = await fn();
        if (refreshInstructionsAfter) {
          await refreshAgentContext();
        }
        await publishUiEvent({
          type: "TOOL_EXECUTION_COMPLETED",
          callId,
          toolName,
          summary:
            typeof result === "object" && result && "message" in result
              ? String((result as { message?: unknown }).message ?? "")
              : undefined,
          ts: Date.now(),
        });
        return result;
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : "Tool execution failed";
        await publishUiEvent({
          type: "TOOL_EXECUTION_FAILED",
          callId,
          toolName,
          error: errorMsg,
          ts: Date.now(),
        });
        throw err;
      }
    };

    const agent = new voice.Agent({
      instructions: initialInstructions,
      tools: {
        setPartyProfile: llm.tool({
          description:
            "Record total guest party size and vegetarian/non-vegetarian split for this table.",
          parameters: z.object({
            partySize: z.number().int().min(1).max(30),
            vegCount: z.number().int().min(0).max(30).optional(),
            nonVegCount: z.number().int().min(0).max(30).optional(),
          }),
          execute: async (args, { toolCallId }) =>
            runTrackedTool(
              toolCallId,
              "setPartyProfile",
              () => handleSetPartyProfile(agentCtx, args),
              true
            ),
        }),

        queryMenu: llm.tool({
          description:
            "Search available restaurant menu dishes, descriptions, spiciness, and portion prices.",
          parameters: z.object({
            query: z.string().optional().describe("Dish keyword e.g. 'paneer', 'dosa', 'biryani'"),
            cuisine: z
              .enum([
                "COASTAL",
                "PUNJABI",
                "TANDOORI",
                "CHINESE",
                "BREADS_RICE",
                "BEVERAGES",
                "DESSERTS",
                "ALL",
              ])
              .optional(),
            dietary: z.enum(["ALL", "VEG", "NON_VEG", "SEAFOOD"]).optional(),
            numberOfPeople: z.number().int().min(1).optional(),
          }),
          execute: async (args, { toolCallId }) =>
            runTrackedTool(toolCallId, "queryMenu", () => handleQueryMenu(agentCtx, args)),
        }),

        checkDishAvailability: llm.tool({
          description:
            "Check if a dish or drink is on the menu, in stock, ambiguous, or get ingredients/prices/alternatives.",
          parameters: z.object({
            dishName: z.string().min(1),
          }),
          execute: async (args, { toolCallId }) =>
            runTrackedTool(toolCallId, "checkDishAvailability", () =>
              handleCheckDishAvailability(agentCtx, args)
            ),
        }),

        addToCart: llm.tool({
          description:
            "Add one or multiple ordered dishes/drinks to the table cart in a single call. If multiple items match ambiguously, ask the guest to clarify instead of guessing.",
          parameters: z.object({
            items: z
              .array(
                z.object({
                  dishName: z.string().min(1),
                  variantName: z
                    .string()
                    .optional()
                    .describe("Half, Full, Regular, Single, Can, Bottle, Small, Large"),
                  volumeMl: z.number().optional(),
                  quantity: z.number().int().min(1).max(25).optional(),
                  chefNotes: z
                    .string()
                    .optional()
                    .describe("Concise English kitchen notes e.g. 'NO ONION', 'EXTRA SPICY'"),
                })
              )
              .optional(),
            dishName: z.string().optional(),
            variantName: z.string().optional(),
            volumeMl: z.number().optional(),
            quantity: z.number().int().min(1).max(25).optional(),
            chefNotes: z.string().optional(),
          }),
          execute: async (args, { toolCallId }) =>
            runTrackedTool(
              toolCallId,
              "addToCart",
              () => handleAddToCart(agentCtx, args),
              true
            ),
        }),

        updateCartItem: llm.tool({
          description:
            "Update quantity or kitchen customization notes (e.g. 'NO ONION', 'MILD SPICE') for an item already in the cart.",
          parameters: z.object({
            dishName: z.string().min(1),
            quantity: z.number().int().min(0).max(25).optional(),
            customNotes: z.string().optional(),
          }),
          execute: async (args, { toolCallId }) =>
            runTrackedTool(
              toolCallId,
              "updateCartItem",
              () => handleUpdateCartItem(agentCtx, args),
              true
            ),
        }),

        removeFromCart: llm.tool({
          description:
            "Remove a dish or drink (or reduce its quantity) from the table's current cart.",
          parameters: z.object({
            dishName: z.string().min(1),
            quantity: z.number().int().min(1).max(25).optional(),
          }),
          execute: async (args, { toolCallId }) =>
            runTrackedTool(
              toolCallId,
              "removeFromCart",
              () => handleRemoveFromCart(agentCtx, args),
              true
            ),
        }),

        getCartSummary: llm.tool({
          description:
            "Read the authoritative current table cart and subtotal before confirming an order.",
          parameters: z.object({}),
          execute: async (_args, { toolCallId }) =>
            runTrackedTool(toolCallId, "getCartSummary", async () => {
              const info = await handleGetRestaurantInfo(agentCtx);
              if ("error" in info) return info;
              if (info.sessionId) {
                const { cart, subTotal } = await getSessionCart(info.sessionId);
                return { success: true, cart, subTotal };
              }
              return { success: true, cart: [], subTotal: 0 };
            }),
        }),

        placeOrder: llm.tool({
          description:
            "Submit the table cart to the kitchen. ONLY call after explicit customer confirmation (e.g. 'yes confirm', 'order confirm kar do', 'haan bhej do'). Never call on 'that is all' alone.",
          parameters: z.object({
            confirmedByCustomer: z
              .boolean()
              .describe("Must be true only after the guest explicitly confirmed placing the order."),
          }),
          execute: async (args, { toolCallId }) => {
            if (!args.confirmedByCustomer) {
              return {
                success: false,
                message: "Ask the customer for explicit confirmation before submitting to the kitchen.",
              };
            }
            return runTrackedTool(
              toolCallId,
              "placeOrder",
              () => handlePlaceOrder(agentCtx, undefined, `lk-${toolCallId}`),
              true
            );
          },
        }),

        requestBill: llm.tool({
          description: "Generate the table's itemized GST invoice and UPI payment link.",
          parameters: z.object({}),
          execute: async (_args, { toolCallId }) =>
            runTrackedTool(toolCallId, "requestBill", () => handleRequestBill(agentCtx)),
        }),
      },
    });
    agentRef = agent;

    let closing = false;
    const shutdownGracefully = async (reason: string, uiMessage?: string) => {
      if (closing) return;
      closing = true;
      if (uiMessage) {
        await publishUiEvent({
          type: "SESSION_IDLE_CLOSED",
          reason,
          message: uiMessage,
          ts: Date.now(),
        });
      }
      try {
        await session.close();
      } catch {}
      ctx.shutdown(reason);
    };

    session.on(AgentSessionEventTypes.AgentStateChanged, (ev) => {
      void publishUiEvent({
        type: "AGENT_STATE_CHANGED",
        state: mapAgentState(ev.newState),
        ts: Date.now(),
      });
    });

    session.on(AgentSessionEventTypes.UserStateChanged, (ev) => {
      if (ev.newState === "away") {
        console.log(
          `[VoiceWorker] Table ${tableNumber} idle for ${IDLE_TIMEOUT_SECONDS}s — closing voice session to save cost.`
        );
        void shutdownGracefully(
          "idle_timeout",
          `Voice paused after ${IDLE_TIMEOUT_SECONDS}s of inactivity. Tap mic anytime to continue.`
        );
      }
    });

    session.on(AgentSessionEventTypes.SessionUsageUpdated, (ev) => {
      console.log(`[VoiceWorker Usage] table=${tableNumber}`, JSON.stringify(ev.usage));
    });

    session.on(AgentSessionEventTypes.Error, (ev) => {
      console.error(`[VoiceWorker Error] table=${tableNumber}`, ev.error);
      const rawErr = ev.error as unknown as {
        message?: string;
        recoverable?: boolean;
        error?: { message?: string; code?: string; body?: { message?: string; code?: string } };
      };
      const errorMsg =
        ev.error instanceof Error
          ? ev.error.message
          : rawErr?.error?.body?.message ||
            rawErr?.error?.message ||
            rawErr?.message ||
            "Voice connection interrupted";
      void publishUiEvent({
        type: "TOOL_EXECUTION_FAILED",
        callId: "realtime-session",
        toolName: "realtime_model",
        error: errorMsg,
        ts: Date.now(),
      });
      if (rawErr?.recoverable === false) {
        void shutdownGracefully("realtime_error", `OpenAI Realtime error: ${errorMsg}`);
      }
    });

    session.on(AgentSessionEventTypes.Close, (ev) => {
      if (ev.error && !closing) {
        const rawErr = ev.error as unknown as {
          message?: string;
          error?: { message?: string; body?: { message?: string } };
        };
        const errorMsg =
          ev.error instanceof Error
            ? ev.error.message
            : rawErr?.error?.body?.message ||
              rawErr?.error?.message ||
              rawErr?.message ||
              "Voice session closed unexpectedly";
        console.error(`[VoiceWorker Closed With Error] table=${tableNumber}:`, errorMsg);
        void publishUiEvent({
          type: "SESSION_IDLE_CLOSED",
          reason: "realtime_error",
          message: `Voice stopped: ${errorMsg}`,
          ts: Date.now(),
        });
      }
    });

    const onRoomData = (
      payload: Uint8Array,
      _participant: unknown,
      _kind: unknown,
      topic?: string
    ) => {
      if (topic !== CLIENT_SYNC_TOPIC) return;
      try {
        const msg = JSON.parse(new TextDecoder().decode(payload)) as ClientSyncEvent;
        if (msg.type === "CART_SYNC") {
          void refreshAgentContext();
        }
      } catch (err) {
        console.warn("[VoiceWorker] Invalid client sync packet:", err);
      }
    };

    ctx.room.on(RoomEvent.DataReceived, onRoomData);
    ctx.addShutdownCallback(async () => {
      ctx.room.off(RoomEvent.DataReceived, onRoomData);
    });

    await session.start({
      agent,
      room: ctx.room,
      inputOptions: {
        audioEnabled: true,
        textEnabled: true,
        closeOnDisconnect: true,
        deleteRoomOnClose: false,
      },
      outputOptions: {
        audioEnabled: true,
        transcriptionEnabled: true,
        syncTranscription: true,
      },
    });

    // Concise welcoming waiter greeting
    session.generateReply({
      instructions:
        "Greet the guest warmly in one short friendly sentence as an Indian restaurant waiter (e.g., 'Namaste! Welcome, what can I get started for you today?').",
    });
  },
});

const entryArg = process.argv[1] ? path.resolve(process.argv[1]).toLowerCase() : "";
const selfPath = path.resolve(fileURLToPath(import.meta.url)).toLowerCase();

if (entryArg && entryArg === selfPath) {
  cli.runApp(
    new ServerOptions({
      agent: fileURLToPath(import.meta.url),
      agentName: AGENT_NAME,
      // The Standard plan doesn't hibernate, but a freshly forked job process still
      // has to load the full rtc-node + OpenAI plugin stack before it's ready; keep
      // the relaxed timeout so that boot isn't racing the @livekit/agents default of 10s.
      initializeProcessTimeout: 60_000,
      // Default is min(availableParallelism(), 4) pre-forked idle processes, each
      // loading the full rtc-node + OpenAI plugin stack. availableParallelism()
      // reflects the host's real core count, not Render's 1 vCPU Standard-plan
      // allotment, so that default can still over-fork relative to what's actually
      // available. Fork on demand instead.
      numIdleProcesses: 0,
      // A job process's native WebRTC/audio memory isn't bounded by --max-old-space-size.
      // Have the framework SIGKILL just that one process before it grows enough to drag
      // the whole 2048MB container down with it (which also kills the web server).
      jobMemoryWarnMB: 600,
      jobMemoryLimitMB: 900,
    })
  );
}
