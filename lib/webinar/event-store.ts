import { db } from "@/lib/db";
import type { WebinarSpec } from "@/lib/webinar/catalog";
import { resolveCapacity } from "@/lib/webinar/capacity";
import { resolveWindow, type WindowState } from "@/lib/webinar/window";

export interface LiveEvent {
  id: string;
  spec: WebinarSpec;
  state: WindowState;
  opens: Date;
  closes: Date;
  capacity: number | null;
  eventLink: string | null;
  attendanceCode: string | null;
}

export async function ensureWebinarEvent(spec: WebinarSpec) {
  const existing = await db.webinarEvent.findUnique({ where: { slug: spec.slug } });
  if (existing) return existing;
  return db.webinarEvent.create({
    data: {
      slug: spec.slug,
      title: spec.title,
      feeAmount: spec.feeAmount,
      startsAt: spec.startsAt,
      endsAt: spec.endsAt,
      registrationOpensAt: spec.registrationOpensAt,
      registrationClosesAt: spec.registrationClosesAt,
      capacity: spec.capacity,
      premiumDays: spec.premiumDays,
    },
  });
}

export async function loadLiveEvent(spec: WebinarSpec, now = new Date()): Promise<LiveEvent> {
  const row = await ensureWebinarEvent(spec);
  const window = resolveWindow(
    { registrationOpensAt: row.registrationOpensAt, registrationClosesAt: row.registrationClosesAt },
    now
  );
  return {
    id: row.id,
    spec,
    state: window.state,
    opens: window.opens,
    closes: window.closes,
    capacity: resolveCapacity(row.capacity, process.env.WEBINAR_CAPACITY),
    eventLink: row.eventLink,
    attendanceCode: row.attendanceCode,
  };
}
