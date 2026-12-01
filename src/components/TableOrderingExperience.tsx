"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  MessageSquare,
  Mic,
  MicOff,
  Receipt,
  RefreshCw,
  Send,
  Sparkles,
  Users,
  Utensils,
  UtensilsCrossed,
  Volume2,
  VolumeX,
} from "lucide-react";
import { AudioOrb, AgentState, HorizonGlowArc } from "@/components/AudioOrb";
import { DisambiguationCarousel } from "@/components/DisambiguationCarousel";
import { OutOfStockAlert } from "@/components/OutOfStockAlert";
import { CartDrawer } from "@/components/CartDrawer";
import { BillModal } from "@/components/BillModal";
import { ServingNotification } from "@/components/ServingNotification";
import { CartItem } from "@/lib/types";
import { useLiveKitVoiceAgent } from "@/hooks/useLiveKitVoiceAgent";

export interface TableOrderingExperienceProps {
  tableNumber: string;
  timestamp?: string;
  signature?: string;
  contained?: boolean;
  onBackToTables?: () => void;
  onSessionSettled?: () => void;
}

export function TableOrderingExperience({
  tableNumber,
  timestamp = "",
  signature = "",
  contained = false,
  onBackToTables,
  onSessionSettled,
}: TableOrderingExperienceProps) {
  // View Mode ("voice" = Ambient Horizon, "chat" = Chat & Orders)
  const [viewMode, setViewMode] = useState<"voice" | "chat">("voice");

  // Session & Restaurant State
  const [loading, setLoading] = useState(true);
  const [tableInfo, setTableInfo] = useState<any>(null);
  const [restaurant, setRestaurant] = useState<any>(null);
  const [session, setSession] = useState<any>(null);

  // Agent State
  const [agentState, setAgentState] = useState<AgentState>("idle");
  const [isMuted, setIsMuted] = useState(false);
  const [caption, setCaption] = useState<string>(
    "Tap the mic to speak naturally or swipe left to order via chat."
  );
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
  const [outOfStockData, setOutOfStockData] = useState<{
    requestedItem: string;
    alternatives: any[];
  } | null>(null);

  // Billing State
  const [billData, setBillData] = useState<any>(null);
  const [isBillModalOpen, setIsBillModalOpen] = useState(false);
  const [isGeneratingBill, setIsGeneratingBill] = useState(false);

  // Waiter Serving Notification
  const [servingAlert, setServingAlert] = useState<{
    dishName: string;
    variantName?: string;
    message?: string;
  } | null>(null);

  // Chat Input & Mic Help
  const [textMessage, setTextMessage] = useState("");
  const [showMicHelp, setShowMicHelp] = useState(false);

  // Swipe-left-to-chat gesture state
  const swipeStartXRef = useRef<number | null>(null);
  const [swipeOffset, setSwipeOffset] = useState(0);

  // Legacy Web Speech API refs
  const recognitionRef = useRef<any>(null);
  const committedSpeechRef = useRef<string>("");
  const accumulatedSpeechRef = useRef<string>("");
  const isListeningRef = useRef<boolean>(false);
  const sessionAbortRef = useRef<AbortController | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  // 1. Fetch Table & Session Details
  const fetchSessionData = async () => {
    sessionAbortRef.current?.abort();
    const controller = new AbortController();
    sessionAbortRef.current = controller;
    const timeoutId = setTimeout(() => controller.abort("timeout"), 20000);

    try {
      const res = await fetch(
        `/api/table/${encodeURIComponent(tableNumber)}/session?t=${encodeURIComponent(
          timestamp
        )}&sig=${encodeURIComponent(signature)}`,
        { signal: controller.signal }
      );
      clearTimeout(timeoutId);

      if (!res.ok) {
        setTableInfo({ tableNumber, capacity: 4 });
        setRestaurant({
          name: "The Spice Harbor & Coastal Grill",
          foodType: "VEG_NON_VEG",
        });
        return;
      }
      const data = await res.json();
      setTableInfo(data.table);
      setRestaurant(data.restaurant);
      setSession(data.session);

      if (data.session?.cart && Array.isArray(data.session.cart)) {
        setCart(data.session.cart);
      }

      if (data.session?.orders) {
        setConfirmedOrders(data.session.orders);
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

      if (
        !data.session?.onboardingCompleted &&
        agentState === "idle" &&
        (caption.startsWith("Tap the mic") || caption.startsWith("Hey there!"))
      ) {
        setCaption(
          `Hey there! How many guests are dining at Table ${tableNumber} today?`
        );
      }

      if (data.session?.bills && data.session.bills.length > 0) {
        const unpaidBill = data.session.bills.find(
          (b: any) => b.paymentStatus === "UNPAID"
        );
        if (unpaidBill) {
          try {
            const snapshot = JSON.parse(unpaidBill.invoiceSnapshot);
            setBillData({ bill: unpaidBill, snapshot });
          } catch {}
        }
      }
    } catch (err: any) {
      clearTimeout(timeoutId);
      if (controller.signal.aborted && controller.signal.reason !== "timeout") {
        return;
      }
      if (err?.name !== "AbortError") {
        console.error("Session fetch error:", err);
      }
      setTableInfo((prev: any) => prev || { tableNumber, capacity: 4 });
      setRestaurant(
        (prev: any) =>
          prev || {
            name: "The Spice Harbor & Coastal Grill",
            foodType: "VEG_NON_VEG",
          }
      );
    } finally {
      if (sessionAbortRef.current === controller) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    setLoading(true);
    fetchSessionData();
    return () => {
      sessionAbortRef.current?.abort();
    };
  }, [tableNumber, timestamp, signature]);

  useEffect(() => {
    return () => {
      isListeningRef.current = false;
      try {
        recognitionRef.current?.stop();
      } catch {}
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Auto-scroll chat feed when new messages arrive
  useEffect(() => {
    if (viewMode === "chat" && chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [conversationHistory, viewMode, suggestedCards, outOfStockData]);

  // 2. Browser Speech Synthesis
  const speakText = (text: string) => {
    if (
      !audioFeedbackEnabled ||
      typeof window === "undefined" ||
      !("speechSynthesis" in window)
    ) {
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

  const fetchWithSession = async (input: string, init?: RequestInit) => {
    let res = await fetch(input, init);
    if (res.status === 401 || res.status === 403) {
      await fetch(
        `/api/table/${encodeURIComponent(tableNumber)}/session?t=${encodeURIComponent(
          timestamp
        )}&sig=${encodeURIComponent(signature)}`
      );
      res = await fetch(input, init);
    }
    return res;
  };

  // 3. Process Input through Agent Brain
  const handleSendMessage = async (msg: string) => {
    if (!msg.trim()) return;

    setAgentState("thinking");
    setCaption(`"${msg}"`);

    const updatedHistory = [
      ...conversationHistory,
      { role: "user" as const, content: msg },
    ];
    setConversationHistory(updatedHistory);

    try {
      const res = await fetchWithSession("/api/agent/chat", {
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
      setCaption(data.assistantResponse);
      speakText(data.assistantResponse);

      setConversationHistory((prev) => [
        ...prev,
        { role: "assistant" as const, content: data.assistantResponse },
      ]);

      if (data.updatedCart) {
        setCart(data.updatedCart);
      }

      if (data.actionTaken === "PARTY_PROFILE_UPDATED") {
        fetchSessionData();
      }

      if (data.actionTaken === "SHOW_MENU_CARDS") {
        const menuRes = await fetch(`/api/menu?q=${encodeURIComponent(msg)}`);
        const menuData = await menuRes.json();
        if (menuData.items && menuData.items.length > 0) {
          setSuggestedCards(menuData.items.slice(0, 5));
          setCarouselTitle(`Options for "${msg}"`);
        }
      }

      if (data.actionTaken === "OUT_OF_STOCK_ALERT") {
        setOutOfStockData({
          requestedItem: data.outOfStockItems?.[0] || "Requested item",
          alternatives: data.alternativeItems || [],
        });
      }

      if (data.placedOrder) {
        setCart([]);
        setConversationHistory([]);
        fetchSessionData();
      }

      if (data.actionTaken === "BILL_GENERATED") {
        fetchSessionData();
        handleOpenBill();
      }
    } catch (err) {
      console.error("Chat error:", err);
      setCaption("Sorry, I had trouble processing that. Please try again.");
      setAgentState("idle");
    }
  };

  const stopListeningAndSubmit = () => {
    isListeningRef.current = false;

    try {
      recognitionRef.current?.stop();
    } catch {}

    const textToSubmit = `${committedSpeechRef.current} ${accumulatedSpeechRef.current}`.trim();
    committedSpeechRef.current = "";
    accumulatedSpeechRef.current = "";

    if (textToSubmit.length >= 2 && !/^[.,?!]+$/.test(textToSubmit)) {
      handleSendMessage(textToSubmit);
    } else {
      setAgentState("idle");
      setCaption("Voice stopped. Tap mic to speak your order.");
    }
  };

  // 4. Toggle Browser SpeechRecognition fallback (Tap to start, tap again to stop)
  const toggleListening = () => {
    if (typeof window === "undefined") return;

    const SpeechRecognition =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setCaption("Voice capture unavailable in this browser. Use chat input below.");
      setViewMode("chat");
      return;
    }

    if (isListeningRef.current) {
      stopListeningAndSubmit();
      return;
    }

    const startRecognitionInstance = () => {
      const recognition = new SpeechRecognition();
      recognition.lang = "en-IN";
      recognition.interimResults = true;
      recognition.continuous = true;

      recognition.onstart = () => {
        if (!isListeningRef.current) return;
        setAgentState("listening");
        setCaption("Listening... tap mic again to stop.");
      };

      recognition.onresult = (event: any) => {
        if (!isListeningRef.current) return;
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

        const currentTurnText = (finalTranscript + interimTranscript).trim();
        accumulatedSpeechRef.current = currentTurnText;
        const combined = `${committedSpeechRef.current} ${currentTurnText}`.trim();
        if (combined.length > 0) {
          setCaption(`"${combined}"`);
        }
      };

      recognition.onerror = (event: any) => {
        if (event.error === "no-speech" || event.error === "aborted") {
          return;
        }
        isListeningRef.current = false;
        committedSpeechRef.current = "";
        accumulatedSpeechRef.current = "";
        setAgentState("idle");
        if (event.error === "not-allowed") {
          setCaption("Microphone blocked on HTTP. Enable mic or use chat.");
          setShowMicHelp(true);
        } else {
          setCaption("Could not capture audio clearly. Tap mic to retry.");
        }
      };

      recognition.onend = () => {
        // Keep listening until user taps the mic again
        if (isListeningRef.current) {
          if (accumulatedSpeechRef.current.trim()) {
            committedSpeechRef.current = `${committedSpeechRef.current} ${accumulatedSpeechRef.current}`.trim();
            accumulatedSpeechRef.current = "";
          }
          try {
            startRecognitionInstance();
          } catch {
            stopListeningAndSubmit();
          }
        } else {
          setAgentState((prev) => (prev === "listening" ? "idle" : prev));
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    };

    try {
      window.speechSynthesis?.cancel();
      committedSpeechRef.current = "";
      accumulatedSpeechRef.current = "";
      isListeningRef.current = true;
      setAgentState("listening");
      setCaption("Listening... tap mic again to stop.");
      startRecognitionInstance();
    } catch (err) {
      console.error("Speech start error:", err);
      isListeningRef.current = false;
      setAgentState("idle");
    }
  };

  // 5. Card Selection from Disambiguation Carousel
  const handleSelectSuggestedItem = async (dish: any, variant: any) => {
    const variantId = variant?.id || dish.variants?.[0]?.id;
    const variantLabel = variant?.variantName || variant?.name || "Regular";

    try {
      const res = await fetchWithSession("/api/cart", {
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
        void livekitVoice.notifyCartSync(
          `Added 1x ${dish.name} (${variantLabel}) via UI`
        );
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

  // 6. Out of Stock Alternative Selection
  const handleSelectAlternative = async (alt: any) => {
    const variant = alt.variants?.[0];
    const variantId = variant?.id;

    try {
      const res = await fetchWithSession("/api/cart", {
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
        void livekitVoice.notifyCartSync(
          `Added alternative ${alt.name} via UI`
        );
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

  // 7. Cart Operations
  const handleUpdateCartQty = async (index: number, newQty: number) => {
    const target = cart[index];
    if (!target) return;

    try {
      const res = await fetchWithSession("/api/cart", {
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
      const res = await fetchWithSession("/api/orders", {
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
      setCaption("Your order is confirmed and sent to the kitchen.");
      if (!livekitVoice.isConnected) {
        speakText("Your order has been sent to the kitchen!");
      } else {
        void livekitVoice.notifyCartSync(
          "Customer confirmed and sent the order to the kitchen via UI"
        );
      }
      fetchSessionData();
    } catch (err) {
      console.error(err);
      alert("Error submitting order");
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  // 8. Generate Bill Action (Instant Modal Preview + Authoritative DB Sync)
  const handleOpenBill = async () => {
    const itemsSnapshot = allConfirmedItems.map((i: any) => ({
      dishName: i.menuItem?.name || i.dishName,
      variantName: i.portionVariant?.variantName || i.variantName || "Regular",
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      totalPrice: i.totalPrice,
      customNotes: i.customNotes,
    }));

    if (itemsSnapshot.length === 0) {
      alert("No confirmed orders to bill yet.");
      return;
    }

    const subTotal = Math.round(
      itemsSnapshot.reduce((s: number, i: any) => s + (i.totalPrice || 0), 0) * 100
    ) / 100;

    // If an up-to-date persisted bill is already loaded, open immediately
    const cachedSubTotal = billData?.snapshot?.subTotal ?? billData?.bill?.subTotal;
    if (billData && cachedSubTotal === subTotal && (billData.upiIntentUri || billData.snapshot?.upiIntentUri)) {
      setIsBillModalOpen(true);
      return;
    }

    // Show instant GST invoice preview immediately while saving official bill in DB
    const gstRate = restaurant?.gstRatePercent || 5.0;
    const cgstAmount = Math.round(((subTotal * (gstRate / 2)) / 100) * 100) / 100;
    const sgstAmount = Math.round(((subTotal * (gstRate / 2)) / 100) * 100) / 100;
    const totalAmount = Math.round((subTotal + cgstAmount + sgstAmount) * 100) / 100;

    setBillData({
      isSyncing: true,
      snapshot: {
        restaurant: {
          name: restaurant?.name || "The Spice Harbor & Coastal Grill",
          address: restaurant?.address || "",
          gstin: restaurant?.gstin || "27AAACG0123M1Z2",
          fssaiLicense: restaurant?.fssaiLicense || "11521019000123",
        },
        tableNumber,
        invoiceNumber: "Generating...",
        items: itemsSnapshot,
        subTotal,
        cgstAmount,
        sgstAmount,
        totalAmount,
        upiVpa: restaurant?.upiVpa || "spiceharbor@icici",
      },
    });
    setIsBillModalOpen(true);

    if (isGeneratingBill) return;
    setIsGeneratingBill(true);
    try {
      const res = await fetchWithSession("/api/billing", {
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
      } else {
        setIsBillModalOpen(false);
        alert(data.error || "No confirmed orders to bill yet.");
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsGeneratingBill(false);
    }
  };

  // 9. Settle Bill & Reset Session after Payment
  const handleSettlePayment = async (): Promise<boolean> => {
    try {
      const res = await fetchWithSession("/api/billing", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableNumber,
          billId: billData?.bill?.id,
          paymentMethod: "UPI",
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.error || "Failed to complete payment settlement.");
        return false;
      }

      // Immediately clear active session items so the UI reflects settled state
      setCart([]);
      setConfirmedOrders([]);
      setConversationHistory([]);
      setSuggestedCards([]);
      setOutOfStockData(null);
      setServingAlert(null);
      setSession(null);
      setViewMode("voice");
      setCaption("Payment complete! Thank you for dining with us.");

      if (livekitVoice.isConnected || livekitVoice.isConnecting) {
        void livekitVoice.stopSession();
      }

      return true;
    } catch (err) {
      console.error("Settle payment error:", err);
      return false;
    }
  };

  const handlePaymentFinished = () => {
    setIsBillModalOpen(false);
    setBillData(null);

    if (onSessionSettled) {
      onSessionSettled();
    } else if (onBackToTables) {
      onBackToTables();
    } else {
      // Standalone /table/[tableNumber] route: start a clean new session
      setLoading(true);
      void fetchSessionData();
    }
  };

  // LiveKit + OpenAI Realtime Voice Assistant
  const livekitVoice = useLiveKitVoiceAgent({
    tableNumber,
    timestamp,
    signature,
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
    },
    onReconnected: () => {
      fetchSessionData();
    },
  });

  // Poll when LiveKit is disconnected
  useEffect(() => {
    if (livekitVoice.isConnected) return;
    const interval = setInterval(fetchSessionData, 5000);
    return () => clearInterval(interval);
  }, [livekitVoice.isConnected, tableNumber, timestamp, signature]);

  const effectiveAgentState: AgentState =
    livekitVoice.isConnected || livekitVoice.isConnecting
      ? livekitVoice.agentState
      : agentState;
  const effectiveCaption =
    livekitVoice.isConnected || livekitVoice.isConnecting
      ? livekitVoice.liveCaption
      : caption;

  const handleVoiceToggle = async () => {
    const preferLegacy = process.env.NEXT_PUBLIC_VOICE_TRANSPORT === "legacy";

    if (livekitVoice.isConnected || livekitVoice.isConnecting) {
      await livekitVoice.stopSession();
      return;
    }

    if (isListeningRef.current) {
      stopListeningAndSubmit();
      return;
    }

    if (!preferLegacy) {
      const success = await livekitVoice.startSession();
      if (success) return;
    }

    toggleListening();
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textMessage.trim()) return;
    const msg = textMessage.trim();
    setTextMessage("");

    if (livekitVoice.isConnected) {
      setConversationHistory((prev) => [...prev, { role: "user", content: msg }]);
      void livekitVoice.sendTextMessage(msg);
      return;
    }

    handleSendMessage(msg);
  };

  // Pointer / Touch swipe handlers for "Swipe left to chat"
  const handleSwipeStart = (clientX: number) => {
    swipeStartXRef.current = clientX;
  };
  const handleSwipeMove = (clientX: number) => {
    if (swipeStartXRef.current === null) return;
    const delta = clientX - swipeStartXRef.current;
    if (delta < 0) {
      setSwipeOffset(Math.max(delta, -120));
    }
  };
  const handleSwipeEnd = () => {
    if (swipeOffset < -45) {
      setViewMode("chat");
    }
    swipeStartXRef.current = null;
    setSwipeOffset(0);
  };

  const allConfirmedItems = confirmedOrders.flatMap((o) => o.items);
  const servedItems = allConfirmedItems.filter(
    (item: any) => item.status === "SERVED" || item.status === "SERVING_NOW"
  );
  const totalCartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const totalCartPrice = cart.reduce((sum, item) => sum + item.totalPrice, 0);
  const confirmedTotalPrice = allConfirmedItems.reduce(
    (sum: number, item: any) => sum + (item.totalPrice || 0),
    0
  );

  const headlineMap: Record<AgentState, { text: string; accent: string }> = {
    idle: { text: "Ready to order", accent: "." },
    listening: { text: "Listening carefully", accent: "..." },
    thinking: { text: "Checking menu", accent: "..." },
    speaking: { text: "Speaking", accent: "..." },
  };

  const wrapperClass = contained
    ? "relative w-full h-full bg-black text-white flex flex-col justify-between overflow-hidden select-none"
    : "relative w-full min-h-[100dvh] h-[100dvh] bg-black text-white flex flex-col justify-between overflow-hidden";

  if (loading) {
    return (
      <div className={`${wrapperClass} items-center justify-center px-6 text-center`}>
        <div className="w-8 h-8 border-2 border-white/80 border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-xs text-neutral-400 font-medium">
          Connecting to Table {tableNumber}...
        </p>
        <button
          onClick={() => {
            setLoading(false);
            setTableInfo({ tableNumber, capacity: 4 });
            setRestaurant({
              name: "The Spice Harbor & Coastal Grill",
              foodType: "VEG_NON_VEG",
            });
          }}
          className="mt-4 px-4 py-2 rounded-full glass-pill text-xs text-neutral-300 hover:text-white transition cursor-pointer"
        >
          Enter Table Directly
        </button>
      </div>
    );
  }

  return (
    <div className={wrapperClass}>
      {/* Waiter Serving Notification Banner */}
      <ServingNotification
        notification={servingAlert}
        onDismiss={() => setServingAlert(null)}
        contained={contained}
      />

      {viewMode === "voice" ? (
        /* ==================== VOICE AI HORIZON: AMBIENT MODE ==================== */
        <>
          {/* Context Header Bar */}
          <header className="relative z-30 px-5 pt-3 pb-1 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {onBackToTables && (
                <button
                  onClick={onBackToTables}
                  aria-label="Back to tables"
                  className="w-8 h-8 rounded-full glass-pill flex items-center justify-center text-neutral-300 hover:text-white transition cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}

              <button
                onClick={() => {
                  setAudioFeedbackEnabled(!audioFeedbackEnabled);
                  if (audioFeedbackEnabled) window.speechSynthesis?.cancel();
                }}
                className="w-8 h-8 rounded-full glass-pill flex items-center justify-center text-neutral-300 hover:text-white transition cursor-pointer"
                title={audioFeedbackEnabled ? "Voice Output Active" : "Voice Output Muted"}
              >
                {audioFeedbackEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-neutral-400" />
                )}
              </button>

              <button
                onClick={fetchSessionData}
                aria-label="Refresh table state"
                className="w-8 h-8 rounded-full glass-pill flex items-center justify-center text-neutral-400 hover:text-white transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Interactive Order Cart Toggle Pill */}
            <button
              aria-label="Open Order Cart"
              onClick={() => setIsCartOpen(true)}
              className="relative flex items-center gap-2 pl-3 pr-2 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 transition active:scale-95 cursor-pointer"
            >
              <Utensils className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-xs font-medium text-white tracking-tight">Cart</span>
              <span className="flex items-center justify-center min-w-[20px] h-[20px] px-1 text-[11px] font-semibold text-black bg-emerald-400 rounded-full shadow-[0_0_10px_rgba(78,222,163,0.6)] tabular-nums">
                {totalCartCount}
              </span>
            </button>
          </header>

          {/* Upper Ambient Space + Horizon Center */}
          <div className="relative z-10 flex-1 overflow-y-auto no-scrollbar px-5 flex flex-col justify-between">
            <section className="relative z-10 pt-3 flex flex-col items-center text-center">
              <div className="flex items-center gap-2 mb-1.5 flex-wrap justify-center">
                <span className="text-[11px] uppercase tracking-[0.2em] font-medium text-emerald-400/90">
                  Table {tableNumber}
                </span>
                {livekitVoice.isConnected && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    {livekitVoice.isReconnecting ? "Reconnecting" : "Live"}
                  </span>
                )}
                {session?.partySize && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-neutral-300 bg-white/5 border border-white/10 px-2 py-0.5 rounded-full">
                    <Users className="w-2.5 h-2.5 text-neutral-400" />
                    {session.partySize}
                    {session.vegCount !== null && session.nonVegCount !== null
                      ? ` (${session.vegCount}V/${session.nonVegCount}NV)`
                      : " Guests"}
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-[28px] font-light tracking-tight text-white/95 leading-tight">
                {headlineMap[effectiveAgentState].text}
                <span className="text-fuchsia-400">
                  {headlineMap[effectiveAgentState].accent}
                </span>
              </h1>

              {/* Live Dining Status Pills */}
              {(totalCartCount > 0 || allConfirmedItems.length > 0) && (
                <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                  {totalCartCount > 0 && (
                    <button
                      onClick={() => setIsCartOpen(true)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-[11px] font-medium text-emerald-300 cursor-pointer"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      {totalCartCount} {totalCartCount === 1 ? "Item" : "Items"} in Cart
                    </button>
                  )}
                  {allConfirmedItems.length > 0 && (
                    <button
                      onClick={() => setViewMode("chat")}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-purple-500/10 border border-purple-500/30 text-[11px] font-medium text-purple-300 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3 h-3 text-purple-300" />
                      {servedItems.length > 0
                        ? `${servedItems.length} Served`
                        : `${allConfirmedItems.length} in Kitchen`}
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* Luminous Horizon Arc + Voice Trigger */}
            <div className="my-auto py-1">
              <AudioOrb
                state={effectiveAgentState}
                isMuted={livekitVoice.isConnected ? livekitVoice.isMuted : isMuted}
                onToggleMic={handleVoiceToggle}
                caption={effectiveCaption}
                compact={suggestedCards.length > 0 || Boolean(outOfStockData)}
              />
            </div>

            {/* Dynamic Disambiguation & Out-of-Stock Cards */}
            {suggestedCards.length > 0 && (
              <DisambiguationCarousel
                title={carouselTitle}
                items={suggestedCards}
                onSelectItem={handleSelectSuggestedItem}
                onClose={() => setSuggestedCards([])}
              />
            )}

            {outOfStockData && (
              <OutOfStockAlert
                requestedItem={outOfStockData.requestedItem}
                alternatives={outOfStockData.alternatives}
                onSelectAlternative={handleSelectAlternative}
                onDismiss={() => setOutOfStockData(null)}
              />
            )}
          </div>

          {/* Bottom State-Aware Controls & Swipe-to-Chat Pill */}
          <footer className="relative z-30 px-5 pb-4 pt-2 flex flex-col gap-2 bg-gradient-to-t from-black via-black/95 to-transparent">
            {cart.length > 0 && (
              <button
                type="button"
                disabled={isSubmittingOrder}
                onClick={handleConfirmOrder}
                className="group relative w-full overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 p-[1px] transition-all shadow-[0_0_24px_rgba(16,185,129,0.25)] hover:shadow-[0_0_28px_rgba(16,185,129,0.45)] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
              >
                <div className="pointer-events-none flex items-center justify-between px-4 py-2.5 bg-[#09120e]/95 group-hover:bg-[#0d1c15] rounded-[15px] transition-colors">
                  <div className="flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-xl bg-emerald-400/20 text-emerald-300 flex items-center justify-center">
                      <UtensilsCrossed className="w-4 h-4" />
                    </span>
                    <div className="text-left">
                      <span className="text-xs font-medium text-white block">
                        {isSubmittingOrder ? "Sending..." : "Send to Kitchen"}
                      </span>
                      <span className="text-[10px] text-emerald-300/80">
                        {totalCartCount} {totalCartCount === 1 ? "item" : "items"} • ₹{totalCartPrice}
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-emerald-300 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </button>
            )}

            {allConfirmedItems.length > 0 && (
              <button
                type="button"
                disabled={isGeneratingBill}
                onClick={handleOpenBill}
                className="group relative w-full rounded-2xl glass-pill border border-purple-500/35 bg-purple-950/25 hover:bg-purple-900/40 hover:border-purple-400/60 px-4 py-2.5 flex items-center justify-between transition active:scale-[0.98] disabled:opacity-60 cursor-pointer"
              >
                <div className="pointer-events-none flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-xl bg-purple-500/20 text-purple-300 flex items-center justify-center">
                    <Receipt className="w-4 h-4" />
                  </span>
                  <div className="text-left">
                    <span className="text-xs font-medium text-white block">
                      {isGeneratingBill ? "Generating Invoice..." : "Generate Invoice Bill"}
                    </span>
                    <span className="text-[10px] text-purple-300/80">
                      {allConfirmedItems.length} confirmed • ₹{confirmedTotalPrice}
                    </span>
                  </div>
                </div>
                <span className="pointer-events-none text-[11px] text-purple-300 flex items-center gap-0.5">
                  {isGeneratingBill ? "Please wait" : "Pay"}
                  <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </button>
            )}

            {/* "Swipe left to chat" Interactive Gesture Pill */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => setViewMode("chat")}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") setViewMode("chat");
              }}
              onTouchStart={(e) => handleSwipeStart(e.changedTouches[0].clientX)}
              onTouchMove={(e) => handleSwipeMove(e.changedTouches[0].clientX)}
              onTouchEnd={handleSwipeEnd}
              onPointerDown={(e) => handleSwipeStart(e.clientX)}
              onPointerMove={(e) => {
                if (e.buttons === 1) handleSwipeMove(e.clientX);
              }}
              onPointerUp={handleSwipeEnd}
              className="relative w-full h-12 rounded-2xl bg-white/[0.04] hover:bg-white/[0.07] border border-white/10 backdrop-blur-xl overflow-hidden cursor-pointer flex items-center justify-between px-3 transition group"
            >
              <div className="flex items-center gap-2 pl-2 pointer-events-none">
                <div className="flex items-center text-neutral-400 group-hover:text-white swipe-chevron-anim">
                  <ChevronLeft className="w-4 h-4" />
                  <ChevronLeft className="w-4 h-4 -ml-2.5 opacity-60" />
                </div>
                <span className="text-xs font-medium tracking-wide text-neutral-300 group-hover:text-white">
                  Swipe left to chat
                </span>
              </div>

              <div
                style={{ transform: `translateX(${swipeOffset}px)` }}
                className="w-9 h-9 rounded-xl bg-white/10 group-hover:bg-white/20 border border-white/20 flex items-center justify-center text-white transition-transform"
              >
                <MessageSquare className="w-4 h-4" />
              </div>
            </div>
          </footer>
        </>
      ) : (
        /* ==================== VOICE AI HORIZON: CHAT & ORDERS MODE ==================== */
        <>
          {/* Chat Navbar */}
          <nav className="relative z-30 px-4 pt-3 pb-2.5 flex items-center justify-between border-b border-white/10 bg-black/80 backdrop-blur-xl">
            <div className="flex items-center gap-2.5">
              <button
                onClick={() => setViewMode("voice")}
                aria-label="Back to Ambient Voice"
                className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/15 border border-white/10 flex items-center justify-center text-neutral-200 transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-medium tracking-tight text-white">
                  Table {tableNumber}
                </h2>
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsCartOpen(true)}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.06] hover:bg-white/10 border border-white/10 text-[11px] text-neutral-200 cursor-pointer"
              >
                <Utensils className="w-3.5 h-3.5 text-emerald-400" />
                <span className="font-medium text-white">{totalCartCount}</span>
              </button>
              <button
                onClick={
                  allConfirmedItems.length > 0
                    ? handleOpenBill
                    : () => setIsCartOpen(true)
                }
                aria-label="Active bill or cart total"
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.06] hover:bg-white/10 border border-white/10 text-[11px] text-neutral-300 cursor-pointer"
              >
                <Receipt className="w-3.5 h-3.5 text-fuchsia-400" />
                <span className="font-medium text-white tabular-nums">
                  ₹{totalCartPrice + confirmedTotalPrice}
                </span>
              </button>
            </div>
          </nav>

          {/* Chat & Live Orders Stream */}
          <div
            ref={chatScrollRef}
            className="relative flex-1 w-full overflow-y-auto no-scrollbar px-4 pt-3 pb-2 flex flex-col justify-between"
          >
            <div className="space-y-3 relative z-10">
              <div className="flex justify-center">
                <span className="text-[10px] uppercase tracking-wider text-neutral-400 bg-white/5 px-2.5 py-0.5 rounded-full border border-white/10">
                  {restaurant?.name || "Spice Harbor"} • Live Table
                </span>
              </div>

              {conversationHistory.length === 0 && (
                <div className="flex flex-col items-start space-y-1 max-w-[92%]">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <div className="w-5 h-5 rounded-full bg-gradient-to-tr from-fuchsia-500 to-indigo-500 flex items-center justify-center">
                      <Sparkles className="w-3 h-3 text-white" />
                    </div>
                    <span className="text-[11px] font-medium text-neutral-400">
                      AI Waiter
                    </span>
                  </div>
                  <div className="bg-white/[0.06] border border-white/10 rounded-2xl rounded-tl-sm p-3.5 backdrop-blur-xl text-[13px] text-neutral-200 leading-relaxed">
                    {effectiveCaption}
                  </div>
                </div>
              )}

              {conversationHistory.map((turn, idx) =>
                turn.role === "user" ? (
                  <div
                    key={idx}
                    className="flex flex-col items-end space-y-1 ml-auto max-w-[85%]"
                  >
                    <div className="bg-gradient-to-br from-fuchsia-600/30 to-purple-600/20 border border-fuchsia-500/30 rounded-2xl rounded-tr-sm px-3.5 py-2.5 backdrop-blur-md">
                      <p className="text-[13px] text-white leading-snug">
                        {turn.content}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div
                    key={idx}
                    className="flex flex-col items-start space-y-1 mr-auto max-w-[92%]"
                  >
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <div className="w-5 h-5 rounded-full bg-gradient-to-tr from-fuchsia-500 to-indigo-500 flex items-center justify-center">
                        <Sparkles className="w-3 h-3 text-white" />
                      </div>
                      <span className="text-[11px] font-medium text-neutral-400">
                        AI Waiter
                      </span>
                    </div>
                    <div className="bg-white/[0.06] border border-white/10 rounded-2xl rounded-tl-sm p-3.5 backdrop-blur-xl text-[13px] text-neutral-200 leading-relaxed">
                      {turn.content}
                    </div>
                  </div>
                )
              )}

              {/* Active Kitchen Orders Breakdown Card */}
              {allConfirmedItems.length > 0 && (
                <div className="bg-white/[0.04] border border-white/10 rounded-2xl p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-white flex items-center gap-1.5">
                      <UtensilsCrossed className="w-3.5 h-3.5 text-emerald-400" />
                      Kitchen Orders ({allConfirmedItems.length})
                    </span>
                    <span className="text-emerald-400 text-[10px] font-medium flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      Live
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {allConfirmedItems.map((item: any, idx: number) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between text-xs py-1.5 px-2.5 rounded-xl bg-black/60 border border-white/5"
                      >
                        <div className="pr-2 truncate">
                          <span className="text-neutral-200 font-medium">
                            {item.quantity}× {item.menuItem?.name || item.dishName}
                          </span>
                          {item.portionVariant?.variantName && (
                            <span className="text-[10px] text-neutral-400 ml-1">
                              ({item.portionVariant.variantName})
                            </span>
                          )}
                          {item.customNotes && (
                            <div className="text-[10px] text-neutral-400 italic mt-0.5 pl-2 border-l border-white/15">
                              {item.customNotes}
                            </div>
                          )}
                        </div>
                        <span
                          className={`text-[9px] font-semibold px-2 py-0.5 rounded-full uppercase shrink-0 ${
                            item.status === "SERVING_NOW" || item.status === "SERVED"
                              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                              : "bg-white/10 text-neutral-300 border border-white/15"
                          }`}
                        >
                          {item.status === "SERVING_NOW" ? "Serving" : item.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Inline Disambiguation & Out-of-Stock Cards */}
              {suggestedCards.length > 0 && (
                <DisambiguationCarousel
                  title={carouselTitle}
                  items={suggestedCards}
                  onSelectItem={handleSelectSuggestedItem}
                  onClose={() => setSuggestedCards([])}
                />
              )}

              {outOfStockData && (
                <OutOfStockAlert
                  requestedItem={outOfStockData.requestedItem}
                  alternatives={outOfStockData.alternatives}
                  onSelectAlternative={handleSelectAlternative}
                  onDismiss={() => setOutOfStockData(null)}
                />
              )}
            </div>

            {/* Subtle Ambient Horizon Arc at bottom of Chat stream */}
            <div className="mt-auto pt-2">
              <HorizonGlowArc state={effectiveAgentState} variant="mini" />
            </div>
          </div>

          {/* Chat Bottom Dock */}
          <footer className="relative z-30 px-4 pb-4 pt-1 flex flex-col gap-2 bg-gradient-to-t from-black via-black/95 to-transparent">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
              {cart.length > 0 && (
                <button
                  type="button"
                  disabled={isSubmittingOrder}
                  onClick={handleConfirmOrder}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-300 text-[11px] font-medium whitespace-nowrap active:scale-95 transition cursor-pointer"
                >
                  <CheckCircle2 className="w-3 h-3 pointer-events-none" />
                  <span className="pointer-events-none">
                    {isSubmittingOrder ? "Sending..." : `Send to Kitchen (${totalCartCount})`}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsCartOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 hover:text-white text-[11px] font-medium whitespace-nowrap active:scale-95 transition cursor-pointer"
              >
                <Utensils className="w-3 h-3 text-emerald-400 pointer-events-none" />
                <span className="pointer-events-none">View Cart</span>
              </button>

              {allConfirmedItems.length > 0 && (
                <button
                  type="button"
                  disabled={isGeneratingBill}
                  onClick={handleOpenBill}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-purple-500/15 hover:bg-purple-500/25 border border-purple-400/35 text-purple-200 hover:text-white text-[11px] font-medium whitespace-nowrap active:scale-95 transition cursor-pointer"
                >
                  <Receipt className="w-3 h-3 text-fuchsia-400 pointer-events-none" />
                  <span className="pointer-events-none">
                    {isGeneratingBill ? "Generating..." : "Generate Invoice Bill"}
                  </span>
                </button>
              )}

              <button
                onClick={() => setViewMode("voice")}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 hover:text-white text-[11px] font-medium whitespace-nowrap active:scale-95 transition cursor-pointer"
              >
                <Mic className="w-3 h-3 text-cyan-400" />
                <span>Horizon Voice</span>
              </button>
            </div>

            <form
              onSubmit={handleChatSubmit}
              className="relative glass-pill rounded-2xl flex items-center pl-2.5 pr-2 py-2 border border-white/15 bg-neutral-950/90 focus-within:border-white/35 transition-all"
            >
              <button
                type="button"
                onClick={handleVoiceToggle}
                aria-label="Voice mode toggle"
                className="relative flex items-center justify-center w-8 h-8 mr-2 rounded-full active:scale-95 transition cursor-pointer shrink-0"
              >
                <span
                  className={`absolute inset-0 rounded-full blur-[3px] ${
                    effectiveAgentState === "listening"
                      ? "bg-emerald-400 opacity-90 animate-pulse"
                      : "bg-gradient-to-tr from-cyan-400 via-fuchsia-500 to-indigo-500 opacity-75"
                  }`}
                />
                <span className="relative w-7 h-7 rounded-full bg-gradient-to-tr from-cyan-400 via-fuchsia-500 to-indigo-600 flex items-center justify-center border border-white/40 text-white">
                  <Mic className="w-3.5 h-3.5" />
                </span>
              </button>

              <input
                type="text"
                value={textMessage}
                onChange={(e) => setTextMessage(e.target.value)}
                placeholder="Order using chat..."
                className="bg-transparent border-0 p-0 text-[13px] text-white placeholder-neutral-500 focus:ring-0 focus:outline-none w-full"
              />

              <button
                type="submit"
                aria-label="Send message"
                className="h-8 w-8 rounded-xl bg-white hover:bg-neutral-200 text-black flex items-center justify-center transition active:scale-95 ml-2 shrink-0 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </footer>
        </>
      )}

      {/* Slide-up Cart Drawer */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        items={cart}
        onUpdateQty={handleUpdateCartQty}
        onConfirmOrder={handleConfirmOrder}
        isSubmitting={isSubmittingOrder}
        tableNumber={tableNumber}
        contained={contained}
        hasConfirmedOrders={allConfirmedItems.length > 0}
        onGenerateBill={handleOpenBill}
      />

      {/* Tax Invoice & UPI Modal */}
      <BillModal
        isOpen={isBillModalOpen}
        onClose={() => setIsBillModalOpen(false)}
        billData={billData}
        onMarkPaid={handleSettlePayment}
        onPaymentComplete={handlePaymentFinished}
        contained={contained}
      />

      {/* Chrome Mic Help Modal */}
      {showMicHelp && (
        <div
          className={`${
            contained ? "absolute" : "fixed"
          } inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4`}
        >
          <div className="bg-neutral-950 border border-white/15 rounded-3xl p-5 max-w-sm w-full shadow-2xl">
            <div className="w-11 h-11 rounded-2xl bg-white/10 text-white flex items-center justify-center mb-3 mx-auto">
              <MicOff className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-medium text-center text-white">
              Microphone Blocked on HTTP
            </h3>
            <p className="text-xs text-neutral-400 text-center mt-1.5 leading-relaxed">
              Chrome disables mic capture on plain{" "}
              <code className="bg-white/10 px-1 py-0.5 rounded text-white">
                http://
              </code>{" "}
              LAN origins. Use HTTPS or enable insecure origin flag, or continue with chat.
            </p>
            <button
              onClick={() => {
                setShowMicHelp(false);
                setViewMode("chat");
              }}
              className="mt-4 w-full py-2.5 rounded-xl bg-white text-black hover:bg-neutral-200 text-xs font-semibold transition cursor-pointer"
            >
              Continue with Chat
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
