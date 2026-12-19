import type { Room } from 'livekit-client';

export type EvidenceScope = 'local' | 'staging' | 'fixture';
export type MediaKind = 'audio' | 'video';
export interface ProbeOptions {
  runId: string;
  identity: string;
  scope: EvidenceScope;
  intervalMs?: number;
  joinTimeoutMs?: number;
  requiredMediaKinds?: MediaKind[];
  requiredPublishKinds?: MediaKind[];
  evidencePath?: string;
  maxSamples?: number;
  now?: () => number;
  setTimer?: (callback: () => void, timeoutMs: number) => ReturnType<typeof setTimeout>;
  clearTimer?: (timer: ReturnType<typeof setTimeout>) => void;
}
export interface ProbeMetric {
  run_id: string;
  identity: string;
  timestamp_ms: number;
  sample_number: number;
  loss_pct: number | null;
  jitter_ms: number | null;
  rtt_ms: number | null;
  inbound_tracks: number;
  paused_tracks: number;
  unsubscribed_tracks: number;
  invalid_intervals: number;
  missing_jitter_tracks: number;
  selected_pairs: number;
  stats_errors: number;
  media_received: boolean;
  required_media_kinds: MediaKind[];
  fresh_media_kinds: MediaKind[];
  required_publish_kinds: MediaKind[];
  fresh_publish_kinds: MediaKind[];
  media_published: boolean | null;
}
export interface ProbeAttempt {
  run_id: string;
  identity: string;
  attempt_id: string;
  timestamp_ms: number;
  success: boolean;
  media_received: boolean;
  required_media_kinds: MediaKind[];
  received_media_kinds: MediaKind[];
  required_publish_kinds: MediaKind[];
  confirmed_publish_kinds: MediaKind[];
  media_published: boolean | null;
  duration_ms: number;
  elapsed_ms: number;
  reason: string;
  evidence: string[];
  kind?: string;
  fault_observed?: boolean;
  reconnected?: boolean;
}
export interface ProbeEvidence {
  scope: EvidenceScope;
  run_id: string;
  identity: string;
  required_media_kinds: MediaKind[];
  required_publish_kinds: MediaKind[];
  metrics: ProbeMetric[];
  raw: Array<{ run_id: string; identity: string; timestamp_ms: number; tracks: Array<Record<string, unknown>> }>;
  join: ProbeAttempt[];
  reconnect: ProbeAttempt[];
  events: Array<{ run_id: string; identity: string; timestamp_ms: number; type: string; [key: string]: unknown }>;
}
export interface LiveKitProbe {
  start(): void;
  stop(): void;
  sample(): Promise<ProbeMetric | null>;
  beginReconnect(attempt: { attemptId: string; kind: string }): void;
  markFaultObserved(details?: { source?: string }): boolean;
  finishReconnect(timeoutMs?: number): Promise<ProbeAttempt>;
  exportEvidence(): ProbeEvidence;
}
export function attachLiveKitProbe(room: Room, options: ProbeOptions): LiveKitProbe;
export function isQaStagingOptIn(options: {
  enabled?: string;
  environment?: string;
  hostname: string;
  allowedHostname?: string;
  serverUrl: string;
  allowedMediaHostname?: string;
  protocol?: string;
}): boolean;
