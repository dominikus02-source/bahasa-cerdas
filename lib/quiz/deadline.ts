// Date-time inputs are wall-clock values, not UTC instants. Indonesia uses
// fixed whole-hour offsets today. Always make the selected zone explicit.
export const DEADLINE_ZONES = { WIB: "+07:00", WITA: "+08:00", WIT: "+09:00" } as const;
export type DeadlineZone = keyof typeof DEADLINE_ZONES;

// Accept explicit ISO instants only; reject offsets outside ISO bounds,
// impossible calendar dates, overflow and ambiguous local values.
export function parseDeadlineInstant(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute, second = "00", fraction = "0", zone] = match;
  if (+year < 1000 || +month < 1 || +month > 12 || +day < 1 || +hour > 23 || +minute > 59 || +second > 59) return null;
  const lastDay = new Date(Date.UTC(+year, +month, 0)).getUTCDate();
  if (+day > lastDay) return null;
  if (zone !== "Z") {
    const hours = +zone.slice(1, 3), minutes = +zone.slice(4, 6);
    if (hours > 14 || minutes > 59 || (hours === 14 && minutes !== 0)) return null;
  }
  const instant = new Date(value);
  return Number.isFinite(instant.getTime()) ? instant : null;
}

export function deadlineFromWallTime(value: string, zone: DeadlineZone): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) || !Object.hasOwn(DEADLINE_ZONES, zone)) return null;
  return parseDeadlineInstant(value + DEADLINE_ZONES[zone])?.toISOString() ?? null;
}

export function deadlineWibLabel(instant: Date): string {
  return instant.toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) + " WIB";
}
