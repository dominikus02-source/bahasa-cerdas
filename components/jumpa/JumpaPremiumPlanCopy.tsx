"use client";

import { useEffect, useState } from "react";
import { JUMPA_PREMIUM_INCLUDED } from "@/lib/jumpa/plan-copy";

export function JumpaPremiumPlanCopy() {
  const [limit, setLimit] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const res = await fetch("/api/jumpa/paket", { cache: "no-store", signal: controller.signal });
        if (!res.ok) return;
        const data = await res.json();
        const n = data?.premiumMaxParticipants;
        if (!controller.signal.aborted && typeof n === "number" && Number.isInteger(n) && n >= 2 && n <= 500) setLimit(n);
      } catch {
        // Keep the included benefit visible without claiming an unverified capacity.
      }
    })();
    return () => controller.abort();
  }, []);

  return (
    <p className="bp-small">
      {JUMPA_PREMIUM_INCLUDED}
      {limit !== null && <small className="block">Maksimal {limit} orang per ruang baru, termasuk host.</small>}
    </p>
  );
}
