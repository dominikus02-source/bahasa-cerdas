/** 00.00 WIB = hari yang sama pukul 17.00 UTC hari sebelumnya. */
export function wib(year: number, month: number, day: number, hour = 0, minute = 0): Date {
  return new Date(Date.UTC(year, month - 1, day, hour, minute) - 7 * 60 * 60 * 1000);
}

export type WindowState = "BEFORE_OPEN" | "OPEN" | "CLOSED";

/** Batas tutup inklusif: tepat pukul tutup masih boleh bayar. */
export function windowState(now: Date, opens: Date, closes: Date): WindowState {
  if (now.getTime() < opens.getTime()) return "BEFORE_OPEN";
  if (now.getTime() > closes.getTime()) return "CLOSED";
  return "OPEN";
}

export function parseEnvDate(raw: string | undefined): Date | null {
  if (!raw?.trim()) return null;
  const d = new Date(raw.trim());
  return Number.isNaN(d.getTime()) ? null : d;
}

export function resolveWindow(
  spec: { registrationOpensAt: Date; registrationClosesAt: Date },
  now: Date,
  env: Record<string, string | undefined> = process.env
): { state: WindowState; opens: Date; closes: Date } {
  const opens = parseEnvDate(env.WEBINAR_REGISTRATION_OPENS_AT) ?? spec.registrationOpensAt;
  const closes = parseEnvDate(env.WEBINAR_REGISTRATION_CLOSES_AT) ?? spec.registrationClosesAt;
  return { state: windowState(now, opens, closes), opens, closes };
}

export function formatWib(date: Date): string {
  const datePart = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
  const time = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
  return `${datePart} pukul ${time} WIB`;
}

export function formatWibClock(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}
