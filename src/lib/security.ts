import crypto from "crypto";
import type { NextRequest, NextResponse } from "next/server";

const DEV_QR_SECRET_FALLBACK = "production-restaurant-secret-key-change-in-prod-8f2a9c1";

function getQrSecret(): string {
  const envSecret = (process.env.QR_HMAC_SECRET || "").trim();
  if (!envSecret) {
    if (process.env.NODE_ENV === "production") {
      console.warn("[Security] QR_HMAC_SECRET is not set in production. Configure a strong secret.");
    }
    return DEV_QR_SECRET_FALLBACK;
  }
  return envSecret;
}

export const SESSION_COOKIE_NAME = "bolkya_session";

export interface SessionCookiePayload {
  sessionId: string;
  sessionToken: string;
  tableNumber: string;
  issuedAt: number;
}

/**
 * Determines whether unsigned table URLs are permitted (local dev/LAN testing only).
 * In production (NODE_ENV === "production"), unsigned QR access is disabled by default.
 */
export function isUnsignedQrAllowed(): boolean {
  if (process.env.NODE_ENV === "production") {
    return process.env.ALLOW_UNSIGNED_QR_DEV === "true";
  }
  return process.env.ALLOW_UNSIGNED_QR_DEV !== "false";
}

/**
 * Generates an HMAC-SHA256 signature for a table QR code.
 * URL: /table/[tableNumber]?t=[timestamp]&sig=[signature]
 */
export function generateTableQrSignature(
  tableNumber: string,
  tableSecret: string,
  timestamp: number = Date.now()
): { timestamp: number; signature: string; fullUrl: string; path: string } {
  const secret = `${getQrSecret()}-${tableSecret}`;
  const payload = `${tableNumber}:${timestamp}`;
  const signature = crypto.createHmac("sha256", secret).update(payload).digest("hex");

  const path = `/table/${encodeURIComponent(tableNumber)}?t=${timestamp}&sig=${signature}`;
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "";
  const fullUrl = baseUrl ? `${baseUrl}${path}` : path;

  return { timestamp, signature, fullUrl, path };
}

/**
 * Validates the HMAC-SHA256 signature of a table QR code.
 */
export function verifyTableQrSignature(
  tableNumber: string,
  tableSecret: string,
  timestampStr: string | null,
  signature: string | null
): boolean {
  if (!signature || !timestampStr) {
    return isUnsignedQrAllowed();
  }

  const timestamp = parseInt(timestampStr, 10);
  if (isNaN(timestamp)) return false;

  // Signatures valid for 30 days once printed on tables
  const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
  if (Date.now() - timestamp > THIRTY_DAYS_MS) {
    return false;
  }

  const secret = `${getQrSecret()}-${tableSecret}`;
  const payload = `${tableNumber}:${timestamp}`;
  const expectedSignature = crypto.createHmac("sha256", secret).update(payload).digest("hex");

  try {
    const providedBuf = Buffer.from(signature, "hex");
    const expectedBuf = Buffer.from(expectedSignature, "hex");
    if (providedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(providedBuf, expectedBuf);
  } catch {
    return false;
  }
}

export function generateOpaqueSessionToken(): string {
  return `sess_${crypto.randomBytes(24).toString("hex")}`;
}

export function signSessionCookie(payload: SessionCookiePayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", `${getQrSecret()}-session`)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionCookie(tokenValue: string | undefined | null): SessionCookiePayload | null {
  if (!tokenValue || !tokenValue.includes(".")) return null;
  const [encoded, providedSig] = tokenValue.split(".", 2);
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac("sha256", `${getQrSecret()}-session`)
    .update(encoded)
    .digest("base64url");

  try {
    const a = Buffer.from(providedSig, "utf8");
    const b = Buffer.from(expectedSig, "utf8");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!parsed?.sessionId || !parsed?.sessionToken || !parsed?.tableNumber) {
      return null;
    }
    return parsed as SessionCookiePayload;
  } catch {
    return null;
  }
}

export function attachSessionCookie(
  res: NextResponse,
  req: NextRequest,
  payload: SessionCookiePayload
): void {
  const isHttps =
    req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";

  res.cookies.set(SESSION_COOKIE_NAME, signSessionCookie(payload), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: isHttps,
    maxAge: 60 * 60 * 12, // 12 hours max dining session cookie
  });
}

export function verifyStaffPin(candidatePin: string | null | undefined): boolean {
  const expectedPin = (process.env.STAFF_PIN || "1234").trim();
  const provided = (candidatePin || "").trim();
  if (!provided) return false;

  const expectedHash = crypto.createHash("sha256").update(expectedPin).digest();
  const providedHash = crypto.createHash("sha256").update(provided).digest();
  return crypto.timingSafeEqual(expectedHash, providedHash);
}
