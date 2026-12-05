"use client";

import { useEffect } from "react";
import { useRoomContext } from "@livekit/components-react";
import {
  attachLiveKitProbe,
  isQaStagingOptIn,
  type LiveKitProbe,
  type MediaKind,
} from "../../scripts/jumpa-staging/browser/livekit-probe.mjs";

declare global {
  interface Window {
    __JUMPA_QA__?: LiveKitProbe;
  }
}

/** No UI or upload endpoint. Only an explicitly opted-in staging test can collect. */
export default function JumpaQaProbe({ identity, serverUrl }: { identity: string; serverUrl: string }) {
  const room = useRoomContext();

  useEffect(() => {
    if (!isQaStagingOptIn({
      enabled: process.env.NEXT_PUBLIC_JUMPA_QA_ENABLED,
      environment: process.env.NEXT_PUBLIC_JUMPA_QA_ENVIRONMENT,
      hostname: window.location.hostname,
      allowedHostname: process.env.NEXT_PUBLIC_JUMPA_QA_HOSTNAME,
      serverUrl,
      allowedMediaHostname: process.env.NEXT_PUBLIC_JUMPA_QA_LIVEKIT_HOSTNAME,
      protocol: window.location.protocol,
    })) return;

    let probe: LiveKitProbe;
    try {
      const raw: unknown = JSON.parse(window.sessionStorage.getItem("jumpa.qa") ?? "null");
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
      const config = raw as Record<string, unknown>;
      if (typeof config.runId !== "string" || config.identity !== identity || config.scope !== "staging") return;
      const intervalMs = config.intervalMs ?? 5000;
      if (typeof intervalMs !== "number" || !Number.isInteger(intervalMs) || intervalMs < 1000 || intervalMs > 30000) return;
      const requiredMediaKinds = config.requiredMediaKinds ?? ["audio", "video"];
      if (!Array.isArray(requiredMediaKinds) || requiredMediaKinds.length < 1 || requiredMediaKinds.length > 2
        || !requiredMediaKinds.every((kind: unknown) => kind === "audio" || kind === "video")
        || new Set(requiredMediaKinds).size !== requiredMediaKinds.length) return;
      const requiredPublishKinds = config.requiredPublishKinds ?? [];
      if (!Array.isArray(requiredPublishKinds) || requiredPublishKinds.length > 2
        || !requiredPublishKinds.every((kind: unknown) => kind === "audio" || kind === "video")
        || new Set(requiredPublishKinds).size !== requiredPublishKinds.length) return;
      probe = attachLiveKitProbe(room, {
        runId: config.runId,
        identity,
        scope: "staging",
        intervalMs,
        requiredMediaKinds: requiredMediaKinds as MediaKind[],
        requiredPublishKinds: requiredPublishKinds as MediaKind[],
        evidencePath: `browser/${identity.replace(/[^A-Za-z0-9._-]/g, "_")}.json`,
      });
      probe.start();
    } catch {
      // Invalid opt-in must never interfere with a meeting or expose credentials.
      return;
    }

    window.__JUMPA_QA__ = probe;
    const finish = () => probe.stop();
    window.addEventListener("pagehide", finish);
    return () => {
      window.removeEventListener("pagehide", finish);
      probe.stop();
      if (window.__JUMPA_QA__ === probe) delete window.__JUMPA_QA__;
    };
  }, [room, identity, serverUrl]);

  return null;
}
