import { randomBytes } from "crypto";

/** order_id Midtrans: huruf/angka, maks. 40, unik per percobaan bayar. */
export function newWebinarOrderId(now = Date.now()): string {
  return `wb${now.toString(36)}${randomBytes(4).toString("hex")}`.slice(0, 40);
}

export function isWebinarOrderId(value: string): boolean {
  return /^wb[a-z0-9]{8,38}$/.test(value);
}
