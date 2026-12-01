import crypto from "crypto";

export interface MidtransConfig {
  serverKey: string;
  clientKey: string;
  isProduction: boolean;
  apiBaseUrl: string;
  snapScriptUrl: string;
}

export interface SnapTransactionResult {
  token: string;
  redirectUrl: string;
}

export type MidtransErrorCode =
  | "MIDTRANS_CONFIG_MISSING"
  | "MIDTRANS_MODE_MISMATCH"
  | "MIDTRANS_UNAUTHORIZED"
  | "MIDTRANS_CREATE_FAILED";

export class MidtransError extends Error {
  code: MidtransErrorCode;
  httpStatus: number;
  apiResponse?: any;

  constructor(code: MidtransErrorCode, message: string, httpStatus: number, apiResponse?: any) {
    super(message);
    this.name = "MidtransError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.apiResponse = apiResponse;
  }

  toJSON() {
    return {
      error: this.code,
      message: this.message,
      httpStatus: this.httpStatus,
    };
  }
}

function getIsProduction(): boolean {
  if (typeof process !== "undefined" && process.env.MIDTRANS_IS_PRODUCTION != null) {
    return process.env.MIDTRANS_IS_PRODUCTION === "true";
  }
  if (typeof process !== "undefined" && process.env.NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION != null) {
    return process.env.NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION === "true";
  }
  return true;
}

export function getMidtransConfig(): MidtransConfig {
  const serverKey = (process.env.MIDTRANS_SERVER_KEY || "").trim();
  const clientKey = (process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY || "").trim();

  const isProduction = getIsProduction();

  return {
    serverKey,
    clientKey,
    isProduction,
    apiBaseUrl: isProduction
      ? "https://app.midtrans.com"
      : "https://app.sandbox.midtrans.com",
    snapScriptUrl: isProduction
      ? "https://app.midtrans.com/snap/snap.js"
      : "https://app.sandbox.midtrans.com/snap/snap.js",
  };
}

/**
 * Canonical public origin for Midtrans callbacks.
 *
 * The apex domain (bahasacerdas.com) answers with a 301 redirect to www.
 * Midtrans refuses to follow 301/302/303 for HTTP notifications, so every
 * callback URL MUST use the canonical www host. Explicit env overrides are
 * honoured but still normalised away from the apex.
 */
const CANONICAL_PUBLIC_ORIGIN = "https://www.bahasacerdas.com";

export function getMidtransPublicOrigin(): string {
  const raw = (
    process.env.MIDTRANS_PUBLIC_BASE_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    CANONICAL_PUBLIC_ORIGIN
  ).trim();
  try {
    const url = new URL(raw);
    if (url.hostname === "bahasacerdas.com") url.hostname = "www.bahasacerdas.com";
    // Midtrans only delivers to public HTTPS endpoints.
    if (url.protocol !== "https:" || url.hostname === "localhost" || url.hostname === "0.0.0.0") {
      return CANONICAL_PUBLIC_ORIGIN;
    }
    return url.origin;
  } catch {
    return CANONICAL_PUBLIC_ORIGIN;
  }
}

export const MIDTRANS_WEBHOOK_PATH = "/api/payment/webhook";
export const MIDTRANS_FINISH_PATH = "/payment/finish";

export function getMidtransNotificationUrl(): string {
  const explicit = (process.env.MIDTRANS_NOTIFICATION_URL || "").trim();
  if (explicit) {
    try {
      const url = new URL(explicit);
      if (url.hostname === "bahasacerdas.com") url.hostname = "www.bahasacerdas.com";
      if (url.protocol === "https:") return url.toString();
    } catch {}
  }
  return `${getMidtransPublicOrigin()}${MIDTRANS_WEBHOOK_PATH}`;
}

export function getMidtransFinishUrl(): string {
  return `${getMidtransPublicOrigin()}${MIDTRANS_FINISH_PATH}`;
}

/**
 * Official Midtrans signature: SHA512(order_id + status_code + gross_amount + ServerKey).
 * Constant-time comparison. Never logs or returns key material.
 */
export function computeMidtransSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  serverKey: string
): string {
  return crypto
    .createHash("sha512")
    .update(orderId + statusCode + grossAmount + serverKey)
    .digest("hex");
}

export function verifyMidtransSignature(
  orderId: unknown,
  statusCode: unknown,
  grossAmount: unknown,
  signatureKey: unknown,
  serverKey: string = getMidtransConfig().serverKey
): boolean {
  if (
    !serverKey ||
    typeof orderId !== "string" ||
    typeof statusCode !== "string" ||
    typeof grossAmount !== "string" ||
    typeof signatureKey !== "string" ||
    !orderId ||
    !/^[0-9a-f]{128}$/i.test(signatureKey)
  ) {
    return false;
  }
  const expected = Buffer.from(computeMidtransSignature(orderId, statusCode, grossAmount, serverKey), "hex");
  const given = Buffer.from(signatureKey, "hex");
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

/** Midtrans sends gross_amount as "1000.00"; Transaksi.amount is integer rupiah. */
export function parseMidtransAmount(grossAmount: unknown): number {
  const n = Number(typeof grossAmount === "string" ? grossAmount.trim() : grossAmount);
  return Number.isFinite(n) ? Math.round(n) : NaN;
}

export function getMidtransCoreApiBaseUrl(): string {
  return getMidtransConfig().isProduction ? "https://api.midtrans.com" : "https://api.sandbox.midtrans.com";
}

/**
 * Server-side status lookup (GET /v2/{order_id}/status). The response is
 * authoritative because it is fetched with the server key over TLS; it also
 * carries a signature_key that we verify before trusting it.
 */
export async function fetchMidtransTransactionStatus(
  orderId: string
): Promise<Record<string, any> | null> {
  const config = getMidtransConfig();
  if (!config.serverKey) throw new MidtransError("MIDTRANS_CONFIG_MISSING", "MIDTRANS_SERVER_KEY tidak dikonfigurasi", 500);
  const auth = Buffer.from(`${config.serverKey}:`).toString("base64");
  const res = await fetch(`${getMidtransCoreApiBaseUrl()}/v2/${encodeURIComponent(orderId)}/status`, {
    method: "GET",
    headers: { Accept: "application/json", Authorization: `Basic ${auth}` },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const json = await res.json().catch(() => null);
  if (!json || typeof json !== "object") return null;
  // Midtrans returns HTTP 200 with status_code "404" for unknown orders.
  if (String(json.status_code) === "404") return null;
  return json;
}

export function validateMidtransConfig(): void {
  const config = getMidtransConfig();
  if (!config.serverKey) {
    throw new MidtransError(
      "MIDTRANS_CONFIG_MISSING",
      "MIDTRANS_SERVER_KEY tidak dikonfigurasi",
      500
    );
  }
  if (!config.clientKey) {
    throw new MidtransError(
      "MIDTRANS_CONFIG_MISSING",
      "NEXT_PUBLIC_MIDTRANS_CLIENT_KEY tidak dikonfigurasi",
      500
    );
  }

  const serverIsProduction = (process.env.MIDTRANS_IS_PRODUCTION || "").trim() === "true";
  const clientIsProduction = (process.env.NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION || "").trim() === "true";

  // Prevent sandbox keys from being sent to production and vice versa.
  // Compare prefixes only: never log or return secret key material.
  const serverKeyIsSandbox = config.serverKey.startsWith("SB-");
  const clientKeyIsSandbox = config.clientKey.startsWith("SB-");
  if (
    serverIsProduction !== clientIsProduction ||
    serverKeyIsSandbox !== !config.isProduction ||
    clientKeyIsSandbox !== !config.isProduction
  ) {
    throw new MidtransError(
      "MIDTRANS_MODE_MISMATCH",
      "Mode production/sandbox tidak konsisten antara server dan client env",
      500
    );
  }
}

export async function createMidtransSnapTransaction(params: {
  orderId: string;
  amount: number;
  fullName: string;
  email: string;
  phone?: string;
  /** URL https tujuan setelah Snap. Kosong = halaman hasil pembayaran umum. */
  finishUrl?: string;
  items?: Array<{ id: string; name: string; price: number; quantity: number; category?: string }>;
}): Promise<SnapTransactionResult> {
  validateMidtransConfig();

  const config = getMidtransConfig();
  const auth = Buffer.from(`${config.serverKey}:`).toString("base64");

  const body: Record<string, any> = {
    transaction_details: {
      order_id: params.orderId,
      gross_amount: params.amount,
    },
    customer_details: {
      first_name: params.fullName,
      email: params.email,
    },
  };

  if (params.items && params.items.length > 0) {
    body.item_details = params.items.map((item) => ({
      id: item.id,
      name: item.name,
      price: item.price,
      quantity: item.quantity,
      category: item.category,
    }));
  }

  if (params.phone) {
    body.customer_details.phone = params.phone;
  }

  // Return the buyer to a page that verifies the payment server-side
  // (redirect flow). The Snap popup flow calls /api/billing/reconcile itself.
  const finish = params.finishUrl?.startsWith("https://") ? params.finishUrl : getMidtransFinishUrl();
  body.callbacks = { finish };

  const res = await fetch(`${config.apiBaseUrl}/snap/v1/transactions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Basic ${auth}`,
      Accept: "application/json",
      // Force the HTTP notification URL per transaction so activation does not
      // depend on the dashboard setting (which pointed at the 301-redirecting
      // apex domain and was rejected by Midtrans).
      "X-Override-Notification": getMidtransNotificationUrl(),
    },
    body: JSON.stringify(body),
  });

  const json = await res.json();

  if (!res.ok) {
    const errMsg = Array.isArray(json?.error_messages)
      ? json.error_messages.join(", ")
      : json?.error_messages || `HTTP ${res.status}`;

    if (res.status === 401) {
      throw new MidtransError(
        "MIDTRANS_UNAUTHORIZED",
        "Kredensial pembayaran belum sesuai. Silakan hubungi admin.",
        401,
        json
      );
    }

    throw new MidtransError(
      "MIDTRANS_CREATE_FAILED",
      errMsg,
      res.status,
      json
    );
  }

  return { token: json.token, redirectUrl: json.redirect_url };
}

export function mapMidtransError(error: unknown): { error: string; message: string; httpStatus: number } {
  if (error instanceof MidtransError) {
    return { error: error.code, message: error.message, httpStatus: error.httpStatus };
  }
  return {
    error: "CHECKOUT_UNKNOWN_ERROR",
    message: "Terjadi kesalahan sistem. Silakan coba lagi atau hubungi admin.",
    httpStatus: 500,
  };
}
