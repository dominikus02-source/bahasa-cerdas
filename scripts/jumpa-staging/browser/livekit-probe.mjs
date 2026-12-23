/** Read-only LiveKit instrumentation. It neither joins rooms nor creates network faults. */
const idPattern = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const finite = (value) => typeof value === 'number' && Number.isFinite(value);
const nonnegative = (value) => finite(value) && value >= 0;
const clone = (value) => JSON.parse(JSON.stringify(value));
const maxOrNull = (values) => values.length ? Math.max(...values) : null;

/** A browser opt-in is an additional guard; runtime endpoint/DNS isolation is checked by preflight. */
export function isQaStagingOptIn({ enabled, environment, hostname, allowedHostname, serverUrl, allowedMediaHostname, protocol = 'https:' }) {
  if (enabled !== 'true' || environment !== 'staging' || protocol !== 'https:') return false;
  const validHost = (host) => typeof host === 'string' && /^[a-z0-9.-]+$/.test(host)
    && /(^|[.-])staging([.-]|$)/.test(host) && !host.startsWith('.') && !host.endsWith('.')
    && !host.includes('..') && !/^\d+(\.\d+){3}$/.test(host);
  if (!validHost(hostname) || !validHost(allowedHostname) || hostname !== allowedHostname) return false;
  try {
    const media = new URL(serverUrl);
    return ['wss:', 'https:'].includes(media.protocol) && !media.username && !media.password
      && validHost(allowedMediaHostname) && media.hostname === allowedMediaHostname;
  } catch { return false; }
}

/** Uses only public Room events, participant publications and Track.getRTCStatsReport(). */
export function attachLiveKitProbe(room, options) {
  const { runId, identity, scope, intervalMs = 5000, joinTimeoutMs = 30000,
    requiredMediaKinds = ['audio'],
    requiredPublishKinds = [],
    evidencePath = `browser/${String(identity).replace(/[^A-Za-z0-9._-]/g, '_')}.json`, maxSamples = 20000,
    now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout } = options;
  if (!idPattern.test(runId ?? '') || !idPattern.test(identity ?? '')) throw new Error('Invalid run or participant identity');
  if (!['staging', 'local', 'fixture'].includes(scope)) throw new Error('Invalid evidence scope');
  if (!Array.isArray(requiredMediaKinds) || requiredMediaKinds.length < 1 || requiredMediaKinds.length > 2
    || requiredMediaKinds.some((kind) => !['audio', 'video'].includes(kind))
    || new Set(requiredMediaKinds).size !== requiredMediaKinds.length) throw new Error('Invalid required media kinds');
  const requiredKinds = [...requiredMediaKinds];
  if (!Array.isArray(requiredPublishKinds) || requiredPublishKinds.length > 2
    || requiredPublishKinds.some((kind) => !['audio', 'video'].includes(kind))
    || new Set(requiredPublishKinds).size !== requiredPublishKinds.length) throw new Error('Invalid required publish kinds');
  const publishKinds = [...requiredPublishKinds];
  if (!finite(intervalMs) || intervalMs <= 0 || !finite(joinTimeoutMs) || joinTimeoutMs <= 0
    || !Number.isInteger(maxSamples) || maxSamples < 1) throw new Error('Invalid sampling configuration');
  if (typeof evidencePath !== 'string' || !/^[A-Za-z0-9_./:-]+$/.test(evidencePath)
    || evidencePath.startsWith('/') || evidencePath.includes(':') || evidencePath.split('/').includes('..')) {
    throw new Error('Evidence path must be a relative artifact path');
  }
  const evidence = { scope, run_id: runId, identity, required_media_kinds: requiredKinds,
    required_publish_kinds: publishKinds, metrics: [], raw: [], join: [], reconnect: [], events: [] };
  const stamp = () => ({ run_id: runId, identity, timestamp_ms: now() });
  const event = (type, details = {}) => evidence.events.push({ ...stamp(), type, ...details });
  const attempts = new Set();
  let running = false, stopped = false, tickTimer = null, joinTimer = null, reconnectTimer = null;
  let previous = new Map(), previousPairs = new Map(), previousSent = new Map(), inFlight = null, epoch = 0, sampleNumber = 0, joinStarted = null, current = null;
  let connected = room.state === 'connected';
  const listeners = [];

  function joinResult(success, reason, mediaKinds = [], publishedKinds = []) {
    if (evidence.join.length || joinStarted === null) return;
    evidence.join.push({ ...stamp(), attempt_id: `join-${identity}-1`, success, media_received: success,
      required_media_kinds: requiredKinds, received_media_kinds: mediaKinds,
      required_publish_kinds: publishKinds, confirmed_publish_kinds: publishedKinds,
      media_published: publishKinds.length ? success : null,
      duration_ms: now() - joinStarted, elapsed_ms: now() - joinStarted, reason, evidence: [evidencePath] });
    if (joinTimer !== null) clearTimer(joinTimer);
    joinTimer = null;
  }

  function completeReconnect(success, reason, mediaKinds = [], publishedKinds = []) {
    if (!current || current.result) return current?.result;
    const result = { ...stamp(), attempt_id: current.attemptId, kind: current.kind, success,
      required_media_kinds: requiredKinds, received_media_kinds: mediaKinds,
      required_publish_kinds: publishKinds, confirmed_publish_kinds: publishedKinds,
      media_published: publishKinds.length ? success : null,
      media_received: success, fault_observed: current.faultObserved, reconnected: current.reconnectedAt !== null,
      duration_ms: now() - current.startedAt, elapsed_ms: now() - current.startedAt, reason, evidence: [evidencePath] };
    current.result = result;
    evidence.reconnect.push(result);
    if (reconnectTimer !== null) clearTimer(reconnectTimer);
    reconnectTimer = null;
    current.resolve?.(clone(result));
    return result;
  }

  function on(type, handler) { room.on(type, handler); listeners.push([type, handler]); }
  function faultEvent(type) {
    connected = false;
    epoch += 1;
    previous.clear();
    previousPairs.clear();
    previousSent.clear();
    event(type);
    if (current && !current.result && current.kind === 'sdk-full-reconnect') markFaultObserved({ source: type });
  }
  function markFaultObserved(details = {}) {
    if (!current || current.result) throw new Error('No pending reconnect attempt');
    if (current.reconnectedAt !== null) { event('fault_observation_out_of_order'); return false; }
    current.faultObserved = true;
    event('fault_observed', { attempt_id: current.attemptId, kind: current.kind,
      source: typeof details.source === 'string' ? details.source.slice(0,80) : 'external-observer' });
    return true;
  }

  async function collect() {
    const sampleEpoch = epoch;
    const timestamp = now();
    const reports = [];
    const inactive = [];
    let errors = 0, pausedTracks = 0, unsubscribedTracks = 0;
    for (const participant of room.remoteParticipants.values()) {
      for (const publication of participant.trackPublications.values()) {
        if (publication.isSubscribed === false) {
          unsubscribedTracks += 1;
          inactive.push({ publisher_identity: participant.identity, report_id: null, reason: 'unsubscribed' });
          continue;
        }
        const track = publication.track;
        if (!track) continue;
        if (track.streamState === 'paused' || track.isMuted === true) {
          pausedTracks += 1;
          inactive.push({ publisher_identity: participant.identity, report_id: null, reason: track.isMuted ? 'muted' : 'paused' });
          continue;
        }
        reports.push(Promise.resolve().then(() => track.getRTCStatsReport())
          .then((report) => ({ publisher: participant.identity, kind: track.kind, direction: 'receive', report }))
          .catch(() => ({ publisher: participant.identity, kind: track.kind, direction: 'receive', report: undefined })));
      }
    }
    if (publishKinds.length) {
      for (const publication of room.localParticipant?.trackPublications?.values() ?? []) {
        const track = publication.track;
        if (!track) continue;
        if (track.isMuted === true || track.isUpstreamPaused === true) {
          inactive.push({ publisher_identity: identity, report_id: null, direction: 'publish',
            reason: track.isMuted ? 'muted' : 'paused' });
          continue;
        }
        reports.push(Promise.resolve().then(() => track.getRTCStatsReport())
          .then((report) => ({ publisher: identity, kind: track.kind, direction: 'publish', report }))
          .catch(() => ({ publisher: identity, kind: track.kind, direction: 'publish', report: undefined })));
      }
    }
    const sampled = await Promise.all(reports);
    if (!running || sampleEpoch !== epoch) return null;
    if (room.localParticipant?.identity && room.localParticipant.identity !== identity) {
      event('identity_mismatch'); joinResult(false, 'identity_mismatch'); stop(); return null;
    }
    const next = new Map(), nextPairs = new Map(), nextSent = new Map(), raw = [...inactive], jitters = [], rtts = [], seenRtp = new Set(), seenPairs = new Set(), seenSent = new Set();
    const freshKinds = new Set(), freshPublishedKinds = new Set();
    let lost = 0, received = 0, invalid = 0, inbound = 0, missingJitter = 0;
    for (const { publisher, kind, direction, report } of sampled) {
      if (!report || typeof report.values !== 'function') { errors += 1; continue; }
      for (const stat of report.values()) {
        if (direction === 'receive' && stat.type === 'inbound-rtp' && !stat.isRemote) {
          const key = `${publisher}:${stat.id}:${stat.ssrc ?? ''}`;
          if (seenRtp.has(key)) continue;
          seenRtp.add(key); inbound += 1;
          const old = previous.get(key);
          const value = { packetsReceived: stat.packetsReceived, packetsLost: stat.packetsLost,
            bytesReceived: stat.bytesReceived, timestamp: stat.timestamp };
          next.set(key, value);
          let reason = null;
          const deltaReceived = old ? stat.packetsReceived - old.packetsReceived : null;
          const deltaLost = old ? stat.packetsLost - old.packetsLost : null;
          if (!old) reason = 'baseline';
          else if (![stat.packetsReceived, stat.packetsLost, old.packetsReceived, old.packetsLost].every(finite)) reason = 'missing_counter';
          else if (stat.packetsReceived < 0 || stat.packetsLost < 0 || old.packetsReceived < 0 || old.packetsLost < 0) reason = 'negative_counter';
          else if (deltaReceived < 0 || deltaLost < 0) reason = 'counter_reset_or_late_packets';
          else if (!finite(stat.timestamp) || !finite(old.timestamp) || stat.timestamp <= old.timestamp) reason = 'stale_report';
          if (reason) invalid += 1;
          else { lost += deltaLost; received += deltaReceived; }
          // Receipt is proven by new media after a previous snapshot, even if loss is unavailable.
          const validClock = old && finite(stat.timestamp) && finite(old.timestamp) && stat.timestamp > old.timestamp;
          const mediaKind = stat.kind ?? stat.mediaType ?? kind ?? null;
          if (validClock && ((nonnegative(stat.bytesReceived) && nonnegative(old.bytesReceived)
            && stat.bytesReceived > old.bytesReceived) || (nonnegative(deltaReceived) && deltaReceived > 0))) freshKinds.add(mediaKind);
          const freshStat = finite(stat.timestamp) && (!old || stat.timestamp > old.timestamp);
          if (nonnegative(stat.jitter) && freshStat) jitters.push(stat.jitter * 1000); else missingJitter += 1;
          raw.push({ publisher_identity: publisher, report_id: stat.id, direction, kind: mediaKind,
            packets_received: finite(stat.packetsReceived) ? stat.packetsReceived : null,
            packets_lost: finite(stat.packetsLost) ? stat.packetsLost : null,
            bytes_received: finite(stat.bytesReceived) ? stat.bytesReceived : null,
            delta_received: finite(deltaReceived) ? deltaReceived : null,
            delta_lost: finite(deltaLost) ? deltaLost : null,
            jitter_ms: nonnegative(stat.jitter) && freshStat ? stat.jitter * 1000 : null, reason });
        }
        if (direction === 'publish' && stat.type === 'outbound-rtp' && !stat.isRemote) {
          const key = `${stat.id}:${stat.ssrc ?? ''}`;
          if (seenSent.has(key)) continue;
          seenSent.add(key);
          const old = previousSent.get(key);
          nextSent.set(key, { packetsSent: stat.packetsSent, bytesSent: stat.bytesSent, timestamp: stat.timestamp });
          const mediaKind = stat.kind ?? stat.mediaType ?? kind ?? null;
          const packetDelta = old && nonnegative(stat.packetsSent) && nonnegative(old.packetsSent) ? stat.packetsSent - old.packetsSent : null;
          const byteDelta = old && nonnegative(stat.bytesSent) && nonnegative(old.bytesSent) ? stat.bytesSent - old.bytesSent : null;
          let reason = null;
          if (!old) reason = 'baseline';
          else if (!finite(stat.timestamp) || !finite(old.timestamp) || stat.timestamp <= old.timestamp) reason = 'stale_report';
          else if ((finite(packetDelta) && packetDelta < 0) || (finite(byteDelta) && byteDelta < 0)) reason = 'counter_reset';
          else if (!finite(packetDelta) && !finite(byteDelta)) reason = 'missing_counter';
          else if (!(packetDelta > 0 || byteDelta > 0)) reason = 'no_new_media';
          if (!reason) freshPublishedKinds.add(mediaKind);
          raw.push({ publisher_identity: identity, report_id: stat.id, direction, kind: mediaKind,
            packets_sent: finite(stat.packetsSent) ? stat.packetsSent : null,
            bytes_sent: finite(stat.bytesSent) ? stat.bytesSent : null,
            delta_sent: finite(packetDelta) ? packetDelta : null,
            delta_bytes_sent: finite(byteDelta) ? byteDelta : null, reason });
        }
        if (stat.type === 'transport' && stat.selectedCandidatePairId) {
          const pair = report.get(stat.selectedCandidatePairId);
          const key = `${direction}:${stat.id}:${stat.selectedCandidatePairId}`;
          if (seenPairs.has(key)) continue;
          seenPairs.add(key);
          const pairTimestamp = pair?.timestamp ?? stat.timestamp;
          const previousTimestamp = previousPairs.get(key);
          nextPairs.set(key, pairTimestamp);
          if (pair && finite(pairTimestamp) && (!finite(previousTimestamp) || pairTimestamp > previousTimestamp)
            && nonnegative(pair.currentRoundTripTime) && (!pair.state || pair.state === 'succeeded')) {
            rtts.push(pair.currentRoundTripTime * 1000);
          }
        }
      }
    }
    previous = next;
    previousPairs = nextPairs;
    previousSent = nextSent;
    sampleNumber += 1;
    const freshMedia = requiredKinds.every((kind) => freshKinds.has(kind));
    const freshPublished = publishKinds.every((kind) => freshPublishedKinds.has(kind));
    const receivedKinds = [...freshKinds].filter((kind) => ['audio', 'video'].includes(kind)).sort();
    const publishedKinds = [...freshPublishedKinds].filter((kind) => ['audio', 'video'].includes(kind)).sort();
    const row = { ...stamp(), timestamp_ms: timestamp, sample_number: sampleNumber,
      loss_pct: invalid === 0 && errors === 0 && lost + received > 0 ? 100 * lost / (lost + received) : null,
      jitter_ms: maxOrNull(jitters), rtt_ms: maxOrNull(rtts),
      inbound_tracks: inbound, paused_tracks: pausedTracks, unsubscribed_tracks: unsubscribedTracks,
      invalid_intervals: invalid, missing_jitter_tracks: missingJitter,
      selected_pairs: seenPairs.size, stats_errors: errors, media_received: Boolean(connected && freshMedia) };
    row.required_media_kinds = requiredKinds;
    row.fresh_media_kinds = receivedKinds;
    row.required_publish_kinds = publishKinds;
    row.fresh_publish_kinds = publishedKinds;
    row.media_published = publishKinds.length ? Boolean(connected && freshPublished) : null;
    evidence.metrics.push(row);
    evidence.raw.push({ ...stamp(), timestamp_ms: timestamp, tracks: raw });
    if (connected && freshMedia && freshPublished) {
      joinResult(true, 'fresh_required_media', receivedKinds, publishedKinds);
      if (current && !current.result && current.faultObserved && current.reconnectedAt !== null) {
        completeReconnect(true, 'reconnected_with_fresh_required_media', receivedKinds, publishedKinds);
      }
    }
    if (evidence.metrics.length >= maxSamples) { event('sample_limit_reached'); stop(); }
    return clone(row);
  }

  function sample() {
    if (!running) return Promise.reject(new Error('Probe is not running'));
    if (!inFlight) inFlight = collect().finally(() => { inFlight = null; });
    return inFlight;
  }
  function schedule() {
    tickTimer = setTimer(async () => {
      tickTimer = null;
      try { await sample(); } catch { if (running) event('sampling_error'); }
      if (running) schedule();
    }, intervalMs);
  }
  function start() {
    if (stopped) throw new Error('Stopped probes cannot be restarted');
    if (running) return;
    if (room.localParticipant?.identity && room.localParticipant.identity !== identity) throw new Error('Participant identity mismatch');
    running = true;
    joinStarted = now();
    event('probe_started', { scope, interval_ms: intervalMs, join_timeout_ms: joinTimeoutMs,
      required_media_kinds: requiredKinds, required_publish_kinds: publishKinds });
    on('connected', () => { connected = true; event('connected'); });
    on('reconnecting', () => faultEvent('reconnecting'));
    on('signalReconnecting', () => faultEvent('signalReconnecting'));
    on('reconnected', () => {
      connected = true; epoch += 1; previous.clear(); previousPairs.clear(); previousSent.clear(); event('reconnected');
      if (current && !current.result) current.reconnectedAt = now();
    });
    on('disconnected', () => { connected = false; epoch += 1; previous.clear(); previousPairs.clear(); previousSent.clear(); event('disconnected'); });
    joinTimer = setTimer(() => { joinTimer = null; joinResult(false, 'join_timeout'); }, joinTimeoutMs);
    schedule();
  }
  function stop() {
    if (stopped) return;
    if (running) event('probe_stopped');
    running = false; stopped = true; epoch += 1;
    if (tickTimer !== null) clearTimer(tickTimer);
    if (joinTimer !== null) clearTimer(joinTimer);
    tickTimer = null; joinTimer = null;
    for (const [type, handler] of listeners) room.off(type, handler);
    listeners.length = 0;
    joinResult(false, 'probe_stopped_before_media');
    completeReconnect(false, 'probe_stopped');
    previous.clear();
    previousPairs.clear();
    previousSent.clear();
  }
  function beginReconnect({ attemptId, kind }) {
    if (!running || evidence.join[0]?.success !== true) throw new Error('A successful media join is required first');
    if (!idPattern.test(attemptId ?? '') || !idPattern.test(kind ?? '') || attempts.has(attemptId)) throw new Error('Invalid or duplicate reconnect attempt');
    if (current && !current.result) throw new Error('Reconnect attempt already pending');
    attempts.add(attemptId);
    current = { attemptId, kind, startedAt: now(), faultObserved: false, reconnectedAt: null, result: null, promise: null, resolve: null };
    event('reconnect_attempt_started', { attempt_id: attemptId, kind });
  }
  function finishReconnect(timeoutMs = 30000) {
    if (!current) return Promise.reject(new Error('No reconnect attempt'));
    if (!finite(timeoutMs) || timeoutMs <= 0) return Promise.reject(new Error('Invalid reconnect timeout'));
    if (current.result) return Promise.resolve(clone(current.result));
    if (current.promise) return current.promise;
    current.promise = new Promise((resolve) => { current.resolve = resolve; });
    reconnectTimer = setTimer(() => completeReconnect(false, 'reconnect_timeout'), Math.max(0, current.startedAt + timeoutMs - now()));
    return current.promise;
  }
  return { start, stop, sample, beginReconnect, markFaultObserved, finishReconnect,
    exportEvidence: () => clone(evidence) };
}
