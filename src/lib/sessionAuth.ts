import type { NextRequest } from "next/server";
import prisma from "./prisma";
import { SESSION_COOKIE_NAME, verifySessionCookie } from "./security";

export interface AuthorizedTableSession {
  sessionId: string;
  sessionToken: string;
  tableId: string;
  tableNumber: string;
  restaurantId: string;
  livekitRoomName: string | null;
}

/**
 * Validates the signed HttpOnly session cookie against the database and verifies
 * that the session is ACTIVE and matches the requested tableNumber (if given).
 */
export async function authorizeTableSession(
  req: NextRequest,
  expectedTableNumber?: string | null
): Promise<
  | { ok: true; session: AuthorizedTableSession }
  | { ok: false; status: number; error: string }
> {
  const rawCookie = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const claims = verifySessionCookie(rawCookie);

  if (!claims) {
    return {
      ok: false,
      status: 401,
      error: "Missing or invalid table session. Please scan your table QR code again.",
    };
  }

  if (expectedTableNumber && claims.tableNumber !== expectedTableNumber) {
    return {
      ok: false,
      status: 403,
      error: "Session does not match the requested table.",
    };
  }

  const dbSession = await prisma.session.findUnique({
    where: { id: claims.sessionId },
    include: { table: true },
  });

  if (
    !dbSession ||
    dbSession.status !== "ACTIVE" ||
    dbSession.sessionToken !== claims.sessionToken ||
    dbSession.table.tableNumber !== claims.tableNumber
  ) {
    return {
      ok: false,
      status: 401,
      error: "Table session has expired or is no longer active.",
    };
  }

  return {
    ok: true,
    session: {
      sessionId: dbSession.id,
      sessionToken: dbSession.sessionToken,
      tableId: dbSession.tableId,
      tableNumber: dbSession.table.tableNumber,
      restaurantId: dbSession.table.restaurantId,
      livekitRoomName: dbSession.livekitRoomName,
    },
  };
}
