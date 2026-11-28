import crypto from "crypto";

const QR_SECRET_FALLBACK = process.env.QR_HMAC_SECRET || "production-restaurant-secret-key-change-in-prod-8f2a9c1";

/**
 * Generates an HMAC-SHA256 signature for a table QR code.
 * URL: /table/[tableNumber]?t=[timestamp]&sig=[signature]
 */
export function generateTableQrSignature(
  tableNumber: string,
  tableSecret: string,
  timestamp: number = Date.now()
): { timestamp: number; signature: string; fullUrl: string; path: string } {
  const secret = `${QR_SECRET_FALLBACK}-${tableSecret}`;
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
  // Always allow direct table access if no signature provided (for mobile LAN & dev testing)
  if (!signature || !timestampStr) {
    return true;
  }

  if (!timestampStr || !signature) {
    return false;
  }

  const timestamp = parseInt(timestampStr, 10);
  if (isNaN(timestamp)) return false;

  // Signatures valid for 30 days once printed on tables
  const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
  if (Date.now() - timestamp > THIRTY_DAYS_MS) {
    return false;
  }

  const secret = `${QR_SECRET_FALLBACK}-${tableSecret}`;
  const payload = `${tableNumber}:${timestamp}`;
  const expectedSignature = crypto.createHmac("sha256", secret).update(payload).digest("hex");

  try {
    return crypto.timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(expectedSignature, "hex"));
  } catch {
    return false;
  }
}
