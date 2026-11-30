import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { authorizeTableSession } from "@/lib/sessionAuth";
import type { ChatMessageDTO } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ tableNumber: string }> }
) {
  try {
    const { tableNumber } = await params;
    const auth = await authorizeTableSession(req, tableNumber);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    try {
      const records = await prisma.chatMessage.findMany({
        where: { sessionId: auth.session.sessionId },
        orderBy: { createdAt: "asc" },
      });

      const messages: ChatMessageDTO[] = records.map((r) => ({
        id: r.id,
        sender: r.sender === "user" ? "user" : "waiter",
        content: r.content,
        source: r.source === "text" ? "text" : "voice",
        metadata: r.metadata ? JSON.parse(r.metadata) : null,
        createdAt: r.createdAt.toISOString(),
      }));

      return NextResponse.json({ messages });
    } catch (dbErr) {
      console.warn("[TableChat] ChatMessage query failed (table may be syncing):", dbErr);
      return NextResponse.json({ messages: [] });
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to load chat";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ tableNumber: string }> }
) {
  try {
    const { tableNumber } = await params;
    const auth = await authorizeTableSession(req, tableNumber);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await req.json().catch(() => ({}));
    const rawMessages: Array<{
      sender: "user" | "waiter";
      content: string;
      source?: "voice" | "text";
      metadata?: Record<string, unknown> | null;
      createdAt?: string;
    }> = Array.isArray(body.messages)
      ? body.messages
      : body.message
      ? [body.message]
      : [];

    if (!rawMessages.length) {
      return NextResponse.json({ error: "No messages provided" }, { status: 400 });
    }

    try {
      const created = await Promise.all(
        rawMessages.map((m) =>
          prisma.chatMessage.create({
            data: {
              sessionId: auth.session.sessionId,
              sender: m.sender === "user" ? "user" : "waiter",
              content: m.content.trim(),
              source: m.source === "text" ? "text" : "voice",
              metadata: m.metadata ? JSON.stringify(m.metadata) : null,
              createdAt: m.createdAt ? new Date(m.createdAt) : new Date(),
            },
          })
        )
      );

      return NextResponse.json({ success: true, count: created.length });
    } catch (dbErr) {
      console.warn("[TableChat] Failed to persist chat messages to database:", dbErr);
      // Return 200 with persisted: false so client can still use client-side cache without failing UI
      return NextResponse.json({ success: true, persisted: false });
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to save chat";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
