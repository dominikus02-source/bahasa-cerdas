const WIB = 7 * 60 * 60 * 1000;
const DAY = 86400000;

/** Calendar date in Jakarta, independent of system TZ. */
export function wibDate(date: Date): string {
  return new Date(date.getTime() + WIB).toISOString().slice(0, 10);
}

/** UTC instant corresponding to Monday 00.00 WIB. */
export function startOfWibWeek(date: Date): Date {
  const shifted = new Date(date.getTime() + WIB);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - ((shifted.getUTCDay() + 6) % 7) * DAY - WIB);
}

export interface RetentionRate {
  eligible: number;
  returned: number;
  rate: number | null;
}

export function retentionRate(eligible: number, returned: number): RetentionRate {
  return { eligible, returned, rate: eligible > 0 ? Math.round(1000 * returned / eligible) / 10 : null };
}
