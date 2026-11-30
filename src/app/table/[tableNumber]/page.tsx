"use client";

import React, { useState, useEffect, useRef } from "react";
import { useParams, useSearchParams } from "next/navigation";
import {
  Sparkles,
  ShoppingBag,
  Receipt,
  Keyboard,
  Send,
  Users,
  UtensilsCrossed,
  CheckCircle2,
  RefreshCw,
  Volume2,
  VolumeX,
  MicOff,
  Mic,
  MessageSquare,
} from "lucide-react";
import { AudioOrb, AgentState } from "@/components/AudioOrb";
import { DisambiguationCarousel } from "@/components/DisambiguationCarousel";
import { OutOfStockAlert } from "@/components/OutOfStockAlert";
import { CartDrawer } from "@/components/CartDrawer";
import { BillModal } from "@/components/BillModal";
import { ServingNotification } from "@/components/ServingNotification";
import { TableChatView } from "@/components/TableChatView";
import { CartItem, ChatMessageDTO } from "@/lib/types";
import { useLiveKitVoiceAgent } from "@/hooks/useLiveKitVoiceAgent";

function TableOrderingContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const tableNumber = (params?.tableNumber as string) || "T-01";
  const timestamp = searchParams?.get("t") || "";
  const signature = searchParams?.get("sig") || "";

  // State Management
  const [loading, setLoading] = useState(true);
  const [tableInfo, setTableInfo] = useState<any>(null);
  const [restaurant, setRestaurant] = useState<any>(null);
  const [session, setSession] = useState<any>(null);

  // Agent State
  const [agentState, setAgentState] = useState<AgentState>("idle");
  const [isMuted, setIsMuted] = useState(false);
  const [caption, setCaption] = useState<string>("Hey there! Tap the mic to order or ask anything.");
  const [audioFeedbackEnabled, setAudioFeedbackEnabled] = useState(true);
  const [conversationHistory, setConversationHistory] = useState<
    Array<{ role: "user" | "assistant"; content: string }>
  >([]);

  // Cart & Orders State
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [confirmedOrders, setConfirmedOrders] = useState<any[]>([]);

  // Disambiguation & Alerts State
  const [suggestedCards, setSuggestedCards] = useState<any[]>([]);
  const [carouselTitle, setCarouselTitle] = useState("Recommended for You");
  const [outOfStockData, setOutOfStockData] = useState<{ requestedItem: string; alternatives: any[] } | null>(null);

  // Billing State
  const [billData, setBillData] = useState<any>(null);
  const [isBillModalOpen, setIsBillModalOpen] = useState(false);

  // Waiter Serving Notification
  const [servingAlert, setServingAlert] = useState<{ dishName: string; variantName?: string; message?: string } | null>(null);

  // Keyboard Fallback Chat
  const [showTextInput, setShowTextInput] = useState(false);
  const [textMessage, setTextMessage] = useState("");
  const [showMicHelp, setShowMicHelp] = useState(false);

  // Mode Switcher & Persistent Chat State
  const [activeTab, setActiveTab] = useState<"voice" | "chat">("voice");
  const [chatMessages, setChatMessages] = useState<ChatMessageDTO[]>([]);
  const [voiceFailoverNotice, setVoiceFailoverNotice] = useState<string | null>(null);
  const [isChatThinking, setIsChatThinking] = useState(false);

  const recognitionRef = useRef<any>(null);
  const silenceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const accumulatedSpeechRef = useRef<string>("");
  const isListeningRef = useRef<boolean>(false);

  // Helper for persistent session storage
  const getStorageKey = (sessionId?: string) =>
    `bolkya_chat_${tableNumber}_${sessionId || session?.id || "active"}`;

  const appendChatMessage = (
    msg: Omit<ChatMessageDTO, "id" | "createdAt"> & { id?: string; createdAt?: string }
  ) => {
    const fullMsg: ChatMessageDTO = {
      id: msg.id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      sender: msg.sender,
      content: msg.content,
      source: msg.source,
      metadata: msg.metadata || null,
      createdAt: msg.createdAt || new Date().toISOString(),
    };

    setChatMessages((prev) => {
      const isDuplicate = prev.some(
        (p) =>
          p.id === fullMsg.id ||
          (p.sender === fullMsg.sender &&
            p.content.trim() === fullMsg.content.trim() &&
            Math.abs(new Date(p.createdAt).getTime() - new Date(fullMsg.createdAt).getTime()) < 3000)
      );
      if (isDuplicate) return prev;
      const updated = [...prev, fullMsg];
      if (typeof window !== "undefined") {
        try {
          sessionStorage.setItem(getStorageKey(), JSON.stringify(updated.slice(-50)));
        } catch {}
      }
      return updated;
    });

    void fetch(`/api/table/${tableNumber}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: fullMsg }),
    }).catch(() => {});
  };

  const fetchChatHistory = async (sessionId?: string) => {
    const key = getStorageKey(sessionId);
    if (typeof window !== "undefined") {
      try {
        const cached = sessionStorage.getItem(key);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setChatMessages(parsed);
          }
        }
      } catch {}
    }

    try {
      const res = await fetch(`/api/table/${tableNumber}/chat`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.messages) && data.messages.length > 0) {
          setChatMessages(data.messages);
          if (typeof window !== "undefined") {
            try {
              sessionStorage.setItem(key, JSON.stringify(data.messages.slice(-50)));
            } catch {}
          }
        }
      }
    } catch (err) {
      console.warn("Chat history fetch error:", err);
    }
  };

  // 1. Fetch Table & Session Details
  const fetchSessionData = async () => {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      const res = await fetch(`/api/table/${tableNumber}/session?t=${timestamp}&sig=${signature}`, {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!res.ok) {
        console.warn(`Table session response: ${res.status}. Initializing fallback table state.`);
        setTableInfo({ tableNumber, capacity: 4 });
        setRestaurant({ name: "The Spice Harbor & Coastal Grill", foodType: "VEG_NON_VEG" });
        return;
      }
      const data = await res.json();
      setTableInfo(data.table);
      setRestaurant(data.restaurant);
      setSession(data.session);
      void fetchChatHistory(data.session?.id);

      if (data.session?.cart && Array.isArray(data.session.cart)) {
        setCart(data.session.cart);
      }

      if (data.session?.orders) {
        setConfirmedOrders(data.session.orders);

        // Check if any item was marked "SERVING_NOW" recently
        const allItems = data.session.orders.flatMap((o: any) => o.items);
        const servingItem = allItems.find((i: any) => i.status === "SERVING_NOW");
        if (servingItem && !servingAlert) {
          setServingAlert({
            dishName: servingItem.menuItem.name,
            variantName: servingItem.portionVariant?.variantName,
            message: `Waiter is serving your ${servingItem.menuItem.name} now!`,
          });
        }
      }

      // Initial onboarding greeting prompt if party profile is pending
      if (!data.session?.onboardingCompleted && agentState === "idle" && (caption.startsWith("Welcome to") || caption.startsWith("Hey there!"))) {
        const welcomeText = `Hey there! How many guests are dining at Table ${tableNumber} today?`;
        setCaption(welcomeText);
      }

      if (data.session?.bills && data.session.bills.length > 0) {
        const unpaidBill = data.session.bills.find((b: any) => b.paymentStatus === "UNPAID");
        if (unpaidBill) {
          try {
            const snapshot = JSON.parse(unpaidBill.invoiceSnapshot);
            setBillData({ bill: unpaidBill, snapshot });
          } catch {}
        }
      }
    } catch (err) {
      console.error("Session fetch error:", err);
      // Ensure fallback so screen is never frozen
      setTableInfo((prev: any) => prev || { tableNumber, capacity: 4 });
      setRestaurant((prev: any) => prev || { name: "The Spice Harbor & Coastal Grill", foodType: "VEG_NON_VEG" });
    } finally {
      setLoading(false);
    }
  };

  // Note: polling interval is wired below only when LiveKit real-time room is disconnected.
  useEffect(() => {
    fetchSessionData();
  }, [tableNumber, timestamp, signature]);

  // 2. Browser Speech Synthesis (Agent Speaking Voice)
  const speakText = (text: string) => {
    if (!audioFeedbackEnabled || typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.0;
    utterance.pitch = 1.0;

    utterance.onstart = () => setAgentState("speaking");
    utterance.onend = () => setAgentState("idle");
    utterance.onerror = () => setAgentState("idle");

    window.speechSynthesis.speak(utterance);
  };

  // 3. Process Input through Agent Brain
  const handleSendMessage = async (msg: string) => {
    if (!msg.trim()) return;

    appendChatMessage({
      sender: "user",
      content: msg,
      source: "text",
    });

    setIsChatThinking(true);
    setAgentState("thinking");
    setCaption(`"${msg}"`);

    const updatedHistory = [
      ...conversationHistory,
      { role: "user" as const, content: msg },
    ];
    setConversationHistory(updatedHistory);

    try {
      const res = await fetch("/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: msg,
          tableNumber,
          currentCart: cart,
          conversationHistory: updatedHistory.slice(-8),
        }),
      });

      const data = await res.json();
      setIsChatThinking(false);

      // Update response caption & speak it if in voice tab
      setCaption(data.assistantResponse);
      if (activeTab === "voice") {
        speakText(data.assistantResponse);
      }

      // Record assistant turn in conversation context
      setConversationHistory((prev) => [
        ...prev,
        { role: "assistant" as const, content: data.assistantResponse },
      ]);

      let cardsToAdd: any[] = [];
      // Handle Disambiguation Cards
      if (data.actionTaken === "SHOW_MENU_CARDS") {
        const menuRes = await fetch(`/api/menu?q=${encodeURIComponent(msg)}`);
        const menuData = await menuRes.json();
        if (menuData.items && menuData.items.length > 0) {
          cardsToAdd = menuData.items.slice(0, 5);
          setSuggestedCards(cardsToAdd);
          setCarouselTitle(`Options for "${msg}"`);
        }
      }

      // Append assistant message to persistent chat thread
      appendChatMessage({
        sender: "waiter",
        content: data.assistantResponse,
        source: "text",
        metadata: {
          actionTaken: data.actionTaken,
          cards: cardsToAdd.length > 0 ? cardsToAdd : undefined,
          outOfStock:
            data.actionTaken === "OUT_OF_STOCK_ALERT"
              ? {
                  requestedItem: data.outOfStockItems?.[0] || "Requested item",
                  alternatives: data.alternativeItems || [],
                }
              : undefined,
        },
      });

      // Handle Cart Updates
      if (data.updatedCart) {
        setCart(data.updatedCart);
      }

      // Handle Party Profile update
      if (data.actionTaken === "PARTY_PROFILE_UPDATED") {
        fetchSessionData();
      }

      // Handle Out of Stock Alert
      if (data.actionTaken === "OUT_OF_STOCK_ALERT") {
        setOutOfStockData({
          requestedItem: data.outOfStockItems?.[0] || "Requested item",
          alternatives: data.alternativeItems || [],
        });
      }

      // Handle Placed Order
      if (data.placedOrder) {
        setCart([]);
        setConversationHistory([]);
        fetchSessionData();
      }

      // Handle Generated Bill
      if (data.actionTaken === "BILL_GENERATED") {
        fetchSessionData();
        handleOpenBill();
      }
    } catch (err) {
      console.error("Chat error:", err);
      setIsChatThinking(false);
      const fallbackText = "Sorry, I had trouble processing that. Please try again.";
      setCaption(fallbackText);
      setAgentState("idle");
      appendChatMessage({
        sender: "waiter",
        content: fallbackText,
        source: "text",
        metadata: { error: true },
      });
    }
  };

  // Stop speech recognition and send the accumulated utterance to the AI
  const stopListeningAndSubmit = () => {
    isListeningRef.current = false;
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }

    try {
      recognitionRef.current?.stop();
    } catch {}

    const textToSubmit = accumulatedSpeechRef.current.trim();
    // Ignore accidental clicks, stray audio pops, or pure punctuation
    if (textToSubmit.length >= 2 && !/^[.,?!]+$/.test(textToSubmit)) {
      accumulatedSpeechRef.current = "";
      handleSendMessage(textToSubmit);
    } else {
      setAgentState("idle");
      setCaption("Tap mic to speak your order.");
    }
  };

  // 4. Toggle Voice Recognition with Continuous Listening & Pause Detection
  const toggleListening = () => {
    if (typeof window === "undefined") return;

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert("Voice recognition is not supported in this browser. Please use the keyboard input.");
      setShowTextInput(true);
      return;
    }

    // If currently listening, manual click immediately finishes and submits
    if (isListeningRef.current) {
      stopListeningAndSubmit();
      return;
    }

    try {
      window.speechSynthesis?.cancel();
      accumulatedSpeechRef.current = "";
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }

      const recognition = new SpeechRecognition();
      recognition.lang = "en-IN";
      recognition.interimResults = true;
      recognition.continuous = true;

      recognition.onstart = () => {
        isListeningRef.current = true;
        setAgentState("listening");
        setCaption("Listening continuously... speak freely, then pause when done.");
      };

      recognition.onresult = (event: any) => {
        let finalTranscript = "";
        let interimTranscript = "";

        for (let i = 0; i < event.results.length; i++) {
          const result = event.results[i];
          if (result.isFinal) {
            finalTranscript += result[0].transcript + " ";
          } else {
            interimTranscript += result[0].transcript;
          }
        }

        const fullSpokenText = (finalTranscript + interimTranscript).trim();
        if (fullSpokenText.length > 0) {
          accumulatedSpeechRef.current = fullSpokenText;
          setCaption(`Listening: "${fullSpokenText}"`);

          // Reset silence timer on every spoken word (1.6s natural pause threshold)
          if (silenceTimerRef.current) {
            clearTimeout(silenceTimerRef.current);
          }

          silenceTimerRef.current = setTimeout(() => {
            // User paused speaking! Process full turn
            stopListeningAndSubmit();
          }, 1600);
        }
      };

      recognition.onerror = (event: any) => {
        console.error("Speech recognition error:", event.error);
        if (event.error !== "no-speech") {
          isListeningRef.current = false;
          setAgentState("idle");
          if (event.error === "not-allowed") {
            setCaption("Chrome blocked microphone on HTTP. Tap to see how to enable it or type below.");
            setShowTextInput(true);
            setShowMicHelp(true);
          } else {
            setCaption("Could not capture audio clearly. Tap mic to retry.");
          }
        }
      };

      recognition.onend = () => {
        if (isListeningRef.current && accumulatedSpeechRef.current.trim().length > 0) {
          stopListeningAndSubmit();
        } else {
          isListeningRef.current = false;
          setAgentState((prev) => (prev === "listening" ? "idle" : prev));
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      console.error("Speech start error:", err);
      isListeningRef.current = false;
      setAgentState("idle");
    }
  };

  // 5. Card Selection from Disambiguation Carousel (persisted in DB + synced to LiveKit)
  const handleSelectSuggestedItem = async (dish: any, variant: any) => {
    const variantId = variant?.id || dish.variants?.[0]?.id;
    const variantLabel = variant?.variantName || variant?.name || "Regular";

    try {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableNumber,
          menuItemId: dish.id,
          portionVariantId: variantId,
          quantity: 1,
        }),
      });
      const data = await res.json();
      if (res.ok && data.updatedCart) {
        setCart(data.updatedCart);
        void livekitVoice.notifyCartSync(`Added 1x ${dish.name} (${variantLabel}) via UI`);
      } else {
        alert(data.error || "Failed to add item");
        return;
      }
    } catch (err) {
      console.error("Failed to add suggested item:", err);
      return;
    }

    setCaption(`Added ${variantLabel} ${dish.name} to your order.`);
    if (!livekitVoice.isConnected) {
      speakText(`Added ${variantLabel} ${dish.name}.`);
    }
    setSuggestedCards([]);
  };

  // 6. Out of Stock Alternative Selection (fixed variant ID + DB cart persistence)
  const handleSelectAlternative = async (alt: any) => {
    const variant = alt.variants?.[0];
    const variantId = variant?.id;

    try {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          variantId
            ? {
                tableNumber,
                menuItemId: alt.id,
                portionVariantId: variantId,
                quantity: 1,
              }
            : {
                tableNumber,
                dishName: alt.name,
                quantity: 1,
              }
        ),
      });
      const data = await res.json();
      if (res.ok && data.updatedCart) {
        setCart(data.updatedCart);
        void livekitVoice.notifyCartSync(`Added alternative ${alt.name} via UI`);
      } else {
        alert(data.error || "Failed to add alternative");
        return;
      }
    } catch (err) {
      console.error("Failed to add alternative:", err);
      return;
    }

    setOutOfStockData(null);
    setCaption(`Added ${alt.name} to your order.`);
    if (!livekitVoice.isConnected) {
      speakText(`Added ${alt.name}.`);
    }
  };

  // 7. Cart Operations (persisted in DB + synced to LiveKit)
  const handleUpdateCartQty = async (index: number, newQty: number) => {
    const target = cart[index];
    if (!target) return;

    try {
      const res = await fetch("/api/cart", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableNumber,
          cartItemId: target.id,
          dishName: target.dishName,
          quantity: newQty,
        }),
      });
      const data = await res.json();
      if (res.ok && data.updatedCart) {
        setCart(data.updatedCart);
        void livekitVoice.notifyCartSync(
          `Updated ${target.dishName} quantity to ${newQty} via UI`
        );
      } else if (data.message || data.error) {
        alert(data.message || data.error);
      }
    } catch (err) {
      console.error("Failed to update cart quantity:", err);
    }
  };

  const handleConfirmOrder = async () => {
    if (cart.length === 0) return;
    setIsSubmittingOrder(true);

    try {
      const idempotencyKey = `ui-${tableNumber}-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`;
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableNumber,
          sessionId: session?.id,
          items: cart,
          idempotencyKey,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        alert(data.message || data.error || "Failed to place order");
        return;
      }

      setCart([]);
      setIsCartOpen(false);
      setCaption("Your order is confirmed and sent to the kitchen! We are preparing it now.");
      if (!livekitVoice.isConnected) {
        speakText("Your order has been sent to the kitchen!");
      } else {
        void livekitVoice.notifyCartSync("Customer confirmed and sent the order to the kitchen via UI");
      }
      fetchSessionData();
    } catch (err) {
      console.error(err);
      alert("Error submitting order");
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  // 8. Generate Bill Action
  const handleOpenBill = async () => {
    try {
      const res = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableNumber,
          sessionId: session?.id,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setBillData(data);
        setIsBillModalOpen(true);
      } else {
        alert(data.error || "No confirmed orders to bill yet.");
      }
    } catch (err) {
      console.error(err);
    }
  };

  // LiveKit + OpenAI Realtime Voice Assistant
  const livekitVoice = useLiveKitVoiceAgent({
    tableNumber,
    audioFeedbackEnabled,
    onCartUpdate: (updatedCart) => {
      setCart(updatedCart);
    },
    onMenuCardsShown: (title, items) => {
      if (items && items.length > 0) {
        setSuggestedCards(items);
        setCarouselTitle(title || "Recommended Dishes");
      }
    },
    onOutOfStockAlert: (requestedItem, alternatives) => {
      setOutOfStockData({
        requestedItem: requestedItem || "Item",
        alternatives: alternatives || [],
      });
    },
    onPartyProfileUpdated: () => {
      fetchSessionData();
    },
    onOrderPlaced: () => {
      setCart([]);
      setConversationHistory([]);
      fetchSessionData();
    },
    onBillRequested: (payload) => {
      setBillData(payload);
      setIsBillModalOpen(true);
      fetchSessionData();
    },
    onItemServingNow: (ev) => {
      if (ev.status === "SERVING_NOW") {
        setServingAlert({
          dishName: ev.dishName,
          variantName: ev.variantName,
          message: `Waiter is serving your ${ev.dishName} now!`,
        });
      }
      fetchSessionData();
    },
    onBillPaid: () => {
      fetchSessionData();
      setChatMessages([]);
      if (typeof window !== "undefined") {
        try {
          sessionStorage.removeItem(getStorageKey());
        } catch {}
      }
    },
    onReconnected: () => {
      fetchSessionData();
    },
    onTranscriptionTurn: (turn) => {
      appendChatMessage({
        sender: turn.sender,
        content: turn.text,
        source: "voice",
      });
    },
    onVoiceFailover: (reason) => {
      setVoiceFailoverNotice(reason);
      setActiveTab("chat");
    },
  });

  // Only poll as a fallback when LiveKit real-time room is NOT connected
  useEffect(() => {
    if (livekitVoice.isConnected) return;
    const interval = setInterval(fetchSessionData, 5000);
    return () => clearInterval(interval);
  }, [livekitVoice.isConnected, tableNumber, timestamp, signature]);

  const effectiveAgentState = livekitVoice.isConnected ? livekitVoice.agentState : agentState;
  const effectiveCaption = livekitVoice.isConnected ? livekitVoice.liveCaption : caption;

  const handleVoiceToggle = async () => {
    const preferLegacy = process.env.NEXT_PUBLIC_VOICE_TRANSPORT === "legacy";

    if (livekitVoice.isConnected) {
      await livekitVoice.stopSession();
      return;
    }

    if (!preferLegacy) {
      const success = await livekitVoice.startSession();
      if (success) return;
    }

    // Fallback to browser SpeechRecognition + /api/agent/chat (Groq/xAI) if LiveKit is unavailable
    toggleListening();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-neutral-950 flex flex-col items-center justify-center text-white px-4 text-center">
        <div className="w-10 h-10 border-2 border-amber-500 border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-sm text-neutral-400 font-medium">Connecting to Table {tableNumber}...</p>
        <button
          onClick={() => {
            setLoading(false);
            setTableInfo({ tableNumber, capacity: 4 });
            setRestaurant({ name: "The Spice Harbor & Coastal Grill", foodType: "VEG_NON_VEG" });
          }}
          className="mt-4 px-4 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-xs text-neutral-400 hover:text-white transition cursor-pointer"
        >
          Taking longer than usual? Tap to enter directly
        </button>
      </div>
    );
  }

  const allConfirmedItems = confirmedOrders.flatMap((o) => o.items);
  const totalCartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const totalCartPrice = cart.reduce((sum, item) => sum + item.totalPrice, 0);

  return (
    <div className="min-h-screen bg-neutral-950 text-white flex flex-col justify-between selection:bg-amber-500 selection:text-black">
      {/* 1. Real-time Waiter Notification Banner */}
      <ServingNotification
        notification={servingAlert}
        onDismiss={() => setServingAlert(null)}
      />

      {/* 2. Top Header Bar */}
      <header className="px-5 py-4 border-b border-neutral-800/80 bg-neutral-950/70 backdrop-blur-xl sticky top-0 z-30 flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="font-extrabold text-base tracking-tight text-neutral-100">
              {restaurant?.name || "The Spice Harbor"}
            </h1>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">
              Table {tableNumber}
            </span>
            {restaurant?.foodType === "PURE_VEG" && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                Pure Veg
              </span>
            )}
            {restaurant?.foodType === "PURE_NON_VEG" && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30">
                Non-Veg Only
              </span>
            )}
            {session?.partySize && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-neutral-800 text-neutral-300 border border-neutral-700">
                <Users className="w-3 h-3 text-amber-400" />
                {session.partySize} {session.partySize === 1 ? "Guest" : "Guests"}
                {session.vegCount !== null && session.nonVegCount !== null && (
                  <span className="text-neutral-400">
                    ({session.vegCount}V / {session.nonVegCount}NV)
                  </span>
                )}
              </span>
            )}
          </div>
          <p className="text-[11px] text-neutral-400 font-medium">
            Coastal, Punjabi, Tandoori & Asian Flavors
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Audio Mute/Unmute */}
          <button
            onClick={() => {
              setAudioFeedbackEnabled(!audioFeedbackEnabled);
              if (audioFeedbackEnabled) window.speechSynthesis?.cancel();
            }}
            className="p-2 rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white transition"
            title={audioFeedbackEnabled ? "Voice Output Active" : "Voice Output Muted"}
          >
            {audioFeedbackEnabled ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4" />}
          </button>

          {/* Refresh Button */}
          <button
            onClick={fetchSessionData}
            className="p-2 rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white transition"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* 2.5 Mode Switcher: Voice Orb vs Smart Chat */}
      <div className="px-5 pt-3 pb-1 max-w-lg mx-auto w-full flex items-center justify-center">
        <div className="bg-neutral-900/90 border border-neutral-800 p-1 rounded-2xl flex items-center gap-1 w-full shadow-lg backdrop-blur-md">
          <button
            type="button"
            onClick={() => setActiveTab("voice")}
            className={`flex-1 py-1.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              activeTab === "voice"
                ? "bg-amber-500 text-black shadow-md shadow-amber-500/20"
                : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Voice Waiter</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("chat")}
            className={`flex-1 py-1.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer relative ${
              activeTab === "chat"
                ? "bg-amber-500 text-black shadow-md shadow-amber-500/20"
                : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Smart Chat</span>
            {chatMessages.length > 0 && activeTab !== "chat" && (
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse ml-0.5" />
            )}
          </button>
        </div>
      </div>

      {/* 3. Main Content: Voice-First Orb OR Dedicated Smart Chat */}
      {activeTab === "chat" ? (
        <main className="flex-1 flex flex-col items-center justify-start px-2 max-w-lg mx-auto w-full">
          <TableChatView
            tableNumber={tableNumber}
            messages={chatMessages}
            isThinking={isChatThinking}
            onSendMessage={handleSendMessage}
            onSelectDish={handleSelectSuggestedItem}
            onOpenBill={handleOpenBill}
            onSwitchToVoice={() => {
              setActiveTab("voice");
              void livekitVoice.startSession();
            }}
            voiceFailoverNotice={voiceFailoverNotice}
            onClearFailoverNotice={() => setVoiceFailoverNotice(null)}
          />
        </main>
      ) : (
        <main className="flex-1 flex flex-col items-center justify-center px-4 max-w-lg mx-auto w-full">
          {/* LiveKit + OpenAI Realtime Indicator */}
          {livekitVoice.isConnected && (
            <div className="mb-3 px-3 py-1 rounded-full bg-emerald-950/80 border border-emerald-800/80 flex items-center gap-2 text-xs font-semibold text-emerald-400 backdrop-blur-md animate-in fade-in zoom-in duration-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>
                {livekitVoice.isReconnecting
                  ? "Reconnecting Voice..."
                  : "LiveKit Voice • OpenAI Realtime"}
              </span>
            </div>
          )}

          {/* Animated Audio Orb */}
          <AudioOrb
            state={effectiveAgentState}
            isMuted={livekitVoice.isConnected ? livekitVoice.isMuted : isMuted}
            onToggleMic={handleVoiceToggle}
            caption={effectiveCaption}
          />

          {/* Dynamic Disambiguation Dish Cards */}
          {suggestedCards.length > 0 && (
            <DisambiguationCarousel
              title={carouselTitle}
              items={suggestedCards}
              onSelectItem={handleSelectSuggestedItem}
              onClose={() => setSuggestedCards([])}
            />
          )}

          {/* Dynamic Out of Stock Alert (e.g. Coke) */}
          {outOfStockData && (
            <OutOfStockAlert
              requestedItem={outOfStockData.requestedItem}
              alternatives={outOfStockData.alternatives}
              onSelectAlternative={handleSelectAlternative}
              onDismiss={() => setOutOfStockData(null)}
            />
          )}

          {/* Confirmed Orders Live Status Pill */}
          {allConfirmedItems.length > 0 && (
            <div className="w-full mt-4 p-3.5 rounded-2xl bg-neutral-900/80 border border-neutral-800/90 backdrop-blur-md">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-bold text-neutral-200 flex items-center gap-1.5">
                  <UtensilsCrossed className="w-3.5 h-3.5 text-amber-400" />
                  Active Kitchen Orders ({allConfirmedItems.length})
                </span>
                <span className="text-emerald-400 font-semibold text-[11px] flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Kitchen Live
                </span>
              </div>

              <div className="space-y-1.5 max-h-32 overflow-y-auto no-scrollbar">
                {allConfirmedItems.map((item: any, idx: number) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between text-xs py-1.5 px-2 rounded-lg bg-neutral-950/60"
                  >
                    <div className="pr-2 truncate">
                      <span className="text-neutral-300 font-medium truncate">
                        {item.quantity}x {item.menuItem?.name || item.dishName} ({item.portionVariant?.variantName})
                      </span>
                      {item.customNotes && (
                        <div className="text-[10px] text-amber-400/90 italic font-mono">
                          Chef Note: "{item.customNotes}"
                        </div>
                      )}
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                        item.status === "SERVING_NOW"
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                          : "bg-amber-500/10 text-amber-300 border border-amber-500/20"
                      }`}
                    >
                      {item.status === "SERVING_NOW" ? "Serving Now" : item.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Keyboard Input Fallback Drawer */}
          {showTextInput && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!textMessage.trim()) return;
                if (livekitVoice.isConnected) {
                  void livekitVoice.sendTextMessage(textMessage);
                  setTextMessage("");
                  return;
                }
                const msg = textMessage;
                setTextMessage("");
                handleSendMessage(msg);
              }}
              className="w-full mt-4 flex gap-2"
            >
              <input
                type="text"
                value={textMessage}
                onChange={(e) => setTextMessage(e.target.value)}
                placeholder="e.g. 'Add 1 full Butter Chicken', 'What rice options?'"
                className="flex-1 bg-neutral-900 border border-neutral-800 rounded-2xl px-4 py-3 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-amber-500 transition"
              />
              <button
                type="submit"
                className="p-3 bg-amber-500 hover:bg-amber-600 rounded-2xl text-black font-bold flex items-center justify-center transition cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          )}
        </main>
      )}

      {/* 4. Bottom Sticky Action Bar */}
      <footer className="p-4 border-t border-neutral-800/80 bg-neutral-950/80 backdrop-blur-xl sticky bottom-0 z-30">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-3">
          {/* Switch Mode Button */}
          <button
            onClick={() => setActiveTab(activeTab === "voice" ? "chat" : "voice")}
            className="p-3 rounded-2xl bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white transition cursor-pointer"
            title={activeTab === "voice" ? "Switch to Smart Chat" : "Switch to Voice Waiter"}
          >
            {activeTab === "voice" ? <MessageSquare className="w-5 h-5 text-amber-400" /> : <Mic className="w-5 h-5 text-amber-400" />}
          </button>

          {/* View Order Cart Button */}
          <button
            onClick={() => setIsCartOpen(true)}
            className={`flex-1 py-3 px-4 rounded-2xl font-bold text-xs flex items-center justify-between border transition cursor-pointer ${
              totalCartCount > 0
                ? "bg-neutral-900 border-amber-500/50 text-white shadow-lg shadow-amber-500/10"
                : "bg-neutral-900 border-neutral-800 text-neutral-400"
            }`}
          >
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-amber-400" />
              <span>{totalCartCount > 0 ? `${totalCartCount} in Order` : "View Order"}</span>
            </div>
            {totalCartPrice > 0 && (
              <span className="font-extrabold text-amber-400">₹{totalCartPrice}</span>
            )}
          </button>

          {/* Generate Bill Button (Available once order is placed) */}
          <button
            onClick={handleOpenBill}
            className={`py-3 px-4 rounded-2xl font-bold text-xs flex items-center gap-1.5 transition cursor-pointer ${
              allConfirmedItems.length > 0
                ? "bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-500/20"
                : "bg-neutral-900 border border-neutral-800 text-neutral-500 opacity-60"
            }`}
          >
            <Receipt className="w-4 h-4" />
            <span>Generate Bill</span>
          </button>
        </div>
      </footer>

      {/* 5. Modals & Slide-overs */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        items={cart}
        onUpdateQty={handleUpdateCartQty}
        onConfirmOrder={handleConfirmOrder}
        isSubmitting={isSubmittingOrder}
      />

      <BillModal
        isOpen={isBillModalOpen}
        onClose={() => setIsBillModalOpen(false)}
        billData={billData}
        onMarkPaid={fetchSessionData}
      />

      {/* 6. Chrome Mic Permission Guide Modal */}
      {showMicHelp && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-neutral-900 border border-neutral-700 rounded-3xl p-6 max-w-sm w-full shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center mb-4 mx-auto">
              <MicOff className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-center text-white">Chrome Mic Blocked on HTTP</h3>
            <p className="text-xs text-neutral-300 text-center mt-2 leading-relaxed">
              Google Chrome automatically disables microphone access on plain <code className="bg-neutral-800 px-1 py-0.5 rounded text-amber-300">http://</code> LAN addresses.
            </p>
            <div className="mt-4 p-3 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-2 text-xs">
              <div className="font-semibold text-amber-400">⚡ Option A (Easiest - Use HTTPS Link):</div>
              <p className="text-neutral-400">
                Open via HTTPS to enable mic automatically:
              </p>
              <a
                href={`https://spice-harbor-mobile.loca.lt/table/${tableNumber}`}
                className="block text-center bg-amber-500 hover:bg-amber-600 text-black font-bold py-2 px-3 rounded-xl transition"
              >
                Open via Secure HTTPS Link
              </a>
            </div>
            <div className="mt-3 p-3 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-1.5 text-xs">
              <div className="font-semibold text-neutral-300">🛠️ Option B (Enable in Chrome in 15s):</div>
              <ol className="list-decimal list-inside text-neutral-400 space-y-1">
                <li>Open a new tab and go to: <span className="text-cyan-400 select-all font-mono text-[10px]">chrome://flags/#unsafely-treat-insecure-origin-as-secure</span></li>
                <li>Tap <b>Enabled</b> and enter your PC IP: <span className="text-amber-300 font-mono text-[10px]">http://172.19.130.163:3000</span></li>
                <li>Tap <b>Relaunch</b> at bottom right. Done!</li>
              </ol>
            </div>
            <button
              onClick={() => setShowMicHelp(false)}
              className="mt-4 w-full py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold transition cursor-pointer"
            >
              Got it, continue with Keyboard
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TableOrderingPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen bg-neutral-950 flex items-center justify-center text-white">
          <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin mr-3" />
          <span>Connecting to dining table...</span>
        </div>
      }
    >
      <TableOrderingContent />
    </React.Suspense>
  );
}
