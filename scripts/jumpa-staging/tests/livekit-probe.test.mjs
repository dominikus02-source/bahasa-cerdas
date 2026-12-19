import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { attachLiveKitProbe, isQaStagingOptIn } from '../browser/livekit-probe.mjs';

function harness(options = {}) {
  let timestamp = 1000, timerId = 0;
  const timers = new Map();
  const room = new EventEmitter();
  const published = new Map();
  room.state = 'connected'; room.localParticipant = { identity: 'client1', trackPublications: published };
  const publications = new Map();
  room.remoteParticipants = new Map([['publisher', { identity: 'publisher', trackPublications: publications }]]);
  const probe = attachLiveKitProbe(room, { runId: 'run1', identity: 'client1', scope: 'fixture', intervalMs: 5000,
    now: () => timestamp, setTimer: (callback, ms) => { const id = ++timerId; timers.set(id, { callback, at: timestamp + ms }); return id; },
    clearTimer: (id) => timers.delete(id), ...options });
  function report(id, received, lost = 0, { jitter = .01, rtt = .1, bytes = received * 10, at = timestamp, kind = 'audio' } = {}) {
    const stats = new Map([[id, { id, type: 'inbound-rtp', ssrc: id, timestamp: at,
      packetsReceived: received, packetsLost: lost, bytesReceived: bytes, jitter, kind }]]);
    if (rtt !== undefined && rtt !== null) {
      stats.set(`transport-${id}`, { id: `transport-${id}`, timestamp: at, type: 'transport', selectedCandidatePairId: `pair-${id}` });
      stats.set(`pair-${id}`, { id: `pair-${id}`, timestamp: at, type: 'candidate-pair', currentRoundTripTime: rtt, state: 'succeeded' });
    }
    publications.set(id, { isSubscribed: true, track: { getRTCStatsReport: async () => stats } });
    return stats;
  }
  async function mediaJoin() {
    report('audio', 10); await probe.sample(); timestamp += 100;
    report('audio', 20); await probe.sample();
    assert.equal(probe.exportEvidence().join[0]?.success, true);
  }
  function publish(id, sent, { kind = 'audio', bytes = sent * 10, at = timestamp } = {}) {
    const stats = new Map([[id, { id, type: 'outbound-rtp', ssrc: id, timestamp: at,
      packetsSent: sent, bytesSent: bytes, kind }]]);
    published.set(id, { track: { kind, getRTCStatsReport: async () => stats } });
  }
  return { room, probe, publications, report, publish, published, mediaJoin, timers,
    advance: (ms = 100) => { timestamp += ms; },
    expire: async (ms) => {
      timestamp += ms;
      for (const [id, timer] of [...timers]) if (timer.at <= timestamp && timers.has(id)) {
        timers.delete(id); await timer.callback();
      }
    },
  };
}

test('aggregates weighted packet loss, maximum jitter and selected-pair RTT', async () => {
  const h = harness(); h.probe.start();
  h.report('a', 100, 0); h.report('b', 100, 0);
  assert.equal((await h.probe.sample()).loss_pct, null);
  h.advance(); h.report('a', 190, 10, { jitter: .02, rtt: .1 });
  h.report('b', 1000, 0, { jitter: .03, rtt: .15 });
  const sample = await h.probe.sample();
  assert.equal(sample.loss_pct, 1); assert.equal(sample.jitter_ms, 30); assert.equal(sample.rtt_ms, 150);
  assert.equal(sample.run_id, 'run1'); assert.equal(sample.identity, 'client1'); h.probe.stop();
});

test('late packet loss correction is invalid, never silently clamped to zero', async () => {
  const h = harness(); h.probe.start(); h.report('a', 100, 10); await h.probe.sample();
  h.advance(); h.report('a', 200, 9);
  assert.equal((await h.probe.sample()).loss_pct, null);
  assert.equal(h.probe.exportEvidence().raw[1].tracks[0].reason, 'counter_reset_or_late_packets');
  h.advance(); h.report('a', 300, 9); assert.equal((await h.probe.sample()).loss_pct, 0); h.probe.stop();
});

test('counter reset starts a new baseline and cannot manufacture a passing sample', async () => {
  const h = harness(); h.probe.start(); h.report('a', 100, 2); await h.probe.sample();
  h.advance(); h.report('a', 5, 0);
  const row = await h.probe.sample(); assert.equal(row.loss_pct, null); assert.equal(row.media_received, false);
  h.advance(); h.report('a', 15, 0); assert.equal((await h.probe.sample()).loss_pct, 0); h.probe.stop();
});

test('negative counters, absent jitter/RTT and missing stats stay visible as missing data', async () => {
  const h = harness(); h.probe.start(); h.report('a', 10, -2, { jitter: null, rtt: null }); await h.probe.sample();
  h.advance(); h.report('a', 20, -1, { jitter: null, rtt: null });
  const row = await h.probe.sample();
  assert.equal(row.loss_pct, null); assert.equal(row.jitter_ms, null); assert.equal(row.rtt_ms, null);
  assert.equal(row.missing_jitter_tracks, 1); h.probe.stop();
});

test('duplicate RTP reports from publications are counted once', async () => {
  const h = harness(); h.probe.start(); let stats = h.report('a', 100);
  h.publications.set('duplicate', { track: { getRTCStatsReport: async () => stats } });
  await h.probe.sample(); h.advance(); stats = h.report('a', 200);
  assert.equal((await h.probe.sample()).inbound_tracks, 1); h.probe.stop();
});

test('connection event and first counters do not constitute a successful join', async () => {
  const h = harness(); h.probe.start(); h.room.emit('connected'); h.report('a', 100); await h.probe.sample();
  assert.equal(h.probe.exportEvidence().join.length, 0);
  h.advance(); h.report('a', 101); await h.probe.sample();
  const joined = h.probe.exportEvidence().join[0];
  assert.equal(joined.success, true); assert.equal(joined.media_received, true);
  assert.equal(joined.attempt_id, 'join-client1-1');
  assert.deepEqual(joined.evidence, ['browser/client1.json']); h.probe.stop();
});

test('SDK reconnect requires an observed fault, reconnected event, and fresh media afterward', async () => {
  const h = harness(); h.probe.start(); await h.mediaJoin();
  h.probe.beginReconnect({ attemptId: 'reconnect1', kind: 'sdk-full-reconnect' });
  h.room.emit('reconnecting'); h.room.emit('reconnected');
  const result = h.probe.finishReconnect(1000);
  h.advance(); h.report('audio', 30); await h.probe.sample();
  assert.equal(h.probe.exportEvidence().reconnect.length, 0);
  h.advance(); h.report('audio', 40); await h.probe.sample();
  const recovered = await result;
  assert.equal(recovered.success, true); assert.equal(recovered.fault_observed, true);
  assert.equal(recovered.duration_ms, 200);
  assert.equal(recovered.reconnected, true); assert.equal(recovered.kind, 'sdk-full-reconnect'); h.probe.stop();
});

test('signalling recovery without fresh media times out as a failed reconnect', async () => {
  const h = harness(); h.probe.start(); await h.mediaJoin();
  h.probe.beginReconnect({ attemptId: 'reconnect1', kind: 'sdk-full-reconnect' });
  h.room.emit('signalReconnecting'); h.room.emit('reconnected');
  await h.probe.sample(); h.advance(); await h.probe.sample();
  const result = h.probe.finishReconnect(1000); await h.expire(1100);
  assert.equal((await result).success, false); assert.equal((await result).media_received, false); h.probe.stop();
});

test('growing media with reconnected but no observed fault cannot pass', async () => {
  const h = harness(); h.probe.start(); await h.mediaJoin();
  h.probe.beginReconnect({ attemptId: 'reconnect1', kind: 'network-outage' }); h.room.emit('reconnected');
  assert.equal(h.probe.markFaultObserved(), false);
  h.advance(); h.report('audio', 30); await h.probe.sample();
  h.advance(); h.report('audio', 40); await h.probe.sample();
  const result = h.probe.finishReconnect(1000); await h.expire(1100);
  assert.equal((await result).success, false); assert.equal((await result).fault_observed, false); h.probe.stop();
});

test('stop clears listeners/timers and finalizes a pending reconnect as failed', async () => {
  const h = harness(); h.probe.start(); await h.mediaJoin();
  h.probe.beginReconnect({ attemptId: 'reconnect1', kind: 'sdk-full-reconnect' });
  const result = h.probe.finishReconnect(); h.probe.stop(); h.probe.stop();
  assert.equal(h.room.eventNames().length, 0); assert.equal(h.timers.size, 0);
  assert.equal((await result).reason, 'probe_stopped'); assert.equal(h.probe.exportEvidence().reconnect.length, 1);
});

test('in-flight stats from before reconnect are discarded, not counted as recovered media', async () => {
  const h = harness(); h.probe.start(); await h.mediaJoin();
  h.probe.beginReconnect({ attemptId: 'reconnect1', kind: 'sdk-full-reconnect' });
  let resolve;
  h.publications.set('audio', { track: { getRTCStatsReport: () => new Promise((r) => { resolve = r; }) } });
  const sampling = h.probe.sample(); await Promise.resolve();
  h.room.emit('reconnecting'); h.room.emit('reconnected'); resolve(new Map());
  assert.equal(await sampling, null); assert.equal(h.probe.exportEvidence().reconnect.length, 0); h.probe.stop();
});

test('stale counters and failed getStats do not become zero-loss media', async () => {
  const h = harness(); h.probe.start(); h.report('a', 10, 0, { at: 100 }); await h.probe.sample();
  h.advance(); h.report('a', 20, 0, { at: 100 });
  const stale = await h.probe.sample(); assert.equal(stale.loss_pct, null); assert.equal(stale.media_received, false);
  assert.equal(stale.jitter_ms, null); assert.equal(stale.rtt_ms, null);
  h.publications.set('a', { track: { getRTCStatsReport: async () => { throw new Error('unavailable'); } } });
  const failed = await h.probe.sample(); assert.equal(failed.loss_pct, null); assert.equal(failed.stats_errors, 1); h.probe.stop();
});

test('opt-in denies production, mismatched endpoints, insecure URLs and implicit enablement', () => {
  const good = { enabled: 'true', environment: 'staging', hostname: 'staging.example.test',
    allowedHostname: 'staging.example.test', serverUrl: 'wss://media-staging.example.test',
    allowedMediaHostname: 'media-staging.example.test', protocol: 'https:' };
  assert.equal(isQaStagingOptIn(good), true);
  for (const patch of [{ enabled: undefined }, { environment: 'production' }, { hostname: 'bahasacerdas.com', allowedHostname: 'bahasacerdas.com' },
    { hostname: '103.129.222.182', allowedHostname: '103.129.222.182' }, { serverUrl: 'wss://jumpa.bahasacerdas.com', allowedMediaHostname: 'jumpa.bahasacerdas.com' },
    { serverUrl: 'ws://media-staging.example.test' }, { allowedHostname: 'other-staging.example.test' }, { serverUrl: 'wss://user@media-staging.example.test' }]) {
    assert.equal(isQaStagingOptIn({ ...good, ...patch }), false, JSON.stringify(patch));
  }
});

test('identity mismatch, unsafe artifact paths, and duplicate attempts are rejected', async () => {
  assert.throws(() => harness({ evidencePath: '../token.txt' }));
  const h = harness({ identity: 'someone-else' }); assert.throws(() => h.probe.start());
  const safe = harness(); safe.probe.start(); await safe.mediaJoin();
  safe.probe.beginReconnect({ attemptId: 'r1', kind: 'sdk-full-reconnect' });
  assert.throws(() => safe.probe.beginReconnect({ attemptId: 'r1', kind: 'sdk-full-reconnect' })); safe.probe.stop();
});

test('successful media receipt with missing jitter/RTT cannot fabricate metric zeroes', async () => {
  const h = harness(); h.probe.start(); h.report('a', 10, 0, { jitter: null, rtt: null }); await h.probe.sample();
  h.advance(); h.report('a', 20, 0, { jitter: null, rtt: null });
  const row = await h.probe.sample(); assert.equal(row.loss_pct, 0); assert.equal(row.media_received, true);
  assert.equal(row.jitter_ms, null); assert.equal(row.rtt_ms, null); h.probe.stop();
});

test('RTT on an unselected candidate pair is not a sample of the active path', async () => {
  const h = harness(); h.probe.start(); const report = h.report('a', 10);
  report.delete('transport-a'); assert.equal((await h.probe.sample()).rtt_ms, null); h.probe.stop();
});

for (const pause of ['paused', 'muted', 'unsubscribed']) {
  test(`${pause} track is explicit and resume requires a fresh packet baseline`, async () => {
    const h = harness(); h.probe.start(); await h.mediaJoin();
    const pub = h.publications.get('audio');
    if (pause === 'unsubscribed') pub.isSubscribed = false;
    else if (pause === 'muted') pub.track.isMuted = true;
    else pub.track.streamState = 'paused';
    h.advance(); const paused = await h.probe.sample();
    assert.equal(paused.loss_pct, null); assert.equal(paused.jitter_ms, null); assert.equal(paused.rtt_ms, null);
    assert.equal(paused.media_received, false);
    assert.equal(paused[ pause === 'unsubscribed' ? 'unsubscribed_tracks' : 'paused_tracks'], 1);
    h.advance(); h.report('audio', 1000);
    const resume = await h.probe.sample(); assert.equal(resume.loss_pct, null); assert.equal(resume.media_received, false);
    h.advance(); h.report('audio', 1010); assert.equal((await h.probe.sample()).media_received, true); h.probe.stop();
  });
}

test('camera profile cannot pass join with fresh audio and missing video', async () => {
  const h = harness({ requiredMediaKinds: ['audio', 'video'] }); h.probe.start();
  h.report('a', 10); await h.probe.sample(); h.advance(); h.report('a', 20);
  const audioOnly = await h.probe.sample();
  assert.equal(audioOnly.media_received, false); assert.deepEqual(audioOnly.fresh_media_kinds, ['audio']);
  assert.equal(h.probe.exportEvidence().join.length, 0);
  h.advance(); h.report('a', 30); h.report('v', 10, 0, { kind: 'video' }); await h.probe.sample();
  h.advance(); h.report('a', 40); h.report('v', 20, 0, { kind: 'video' });
  assert.equal((await h.probe.sample()).media_received, true);
  assert.deepEqual(h.probe.exportEvidence().join[0].received_media_kinds, ['audio', 'video']); h.probe.stop();
});

test('reconnect cannot pass when audio returns but required video remains dead', async () => {
  const h = harness({ requiredMediaKinds: ['audio', 'video'] }); h.probe.start();
  h.report('a', 10); h.report('v', 10, 0, { kind: 'video' }); await h.probe.sample();
  h.advance(); h.report('a', 20); h.report('v', 20, 0, { kind: 'video' }); await h.probe.sample();
  h.probe.beginReconnect({ attemptId: 'r1', kind: 'sdk-full-reconnect' }); h.room.emit('reconnecting'); h.room.emit('reconnected');
  const result = h.probe.finishReconnect(1000);
  h.advance(); h.report('a', 30); h.report('v', 20, 0, { kind: 'video' }); await h.probe.sample();
  h.advance(); h.report('a', 40); h.report('v', 20, 0, { kind: 'video' });
  assert.equal((await h.probe.sample()).media_received, false); assert.equal(h.probe.exportEvidence().reconnect.length, 0);
  h.advance(); h.report('a', 50); h.report('v', 30, 0, { kind: 'video' }); await h.probe.sample();
  assert.equal((await result).success, true); assert.deepEqual((await result).received_media_kinds, ['audio', 'video']); h.probe.stop();
});

test('required media kinds must be explicit valid nonempty distinct types', () => {
  for (const value of [[], ['data'], ['audio', 'audio'], 'audio', [null]]) {
    assert.throws(() => harness({ requiredMediaKinds: value }));
  }
});

test('known publisher cannot pass recovery while sender is frozen despite healthy receiving', async () => {
  const h = harness({ requiredPublishKinds: ['audio'] }); h.probe.start();
  h.report('a', 10); h.publish('send-a', 10); await h.probe.sample();
  h.advance(); h.report('a', 20); h.publish('send-a', 20); await h.probe.sample();
  assert.equal(h.probe.exportEvidence().join[0]?.success, true);
  h.probe.beginReconnect({ attemptId: 'r1', kind: 'sdk-full-reconnect' }); h.room.emit('reconnecting'); h.room.emit('reconnected');
  const result = h.probe.finishReconnect(1000);
  h.advance(); h.report('a', 30); h.publish('send-a', 20); await h.probe.sample();
  h.advance(); h.report('a', 40); h.publish('send-a', 20);
  const stalled = await h.probe.sample(); assert.equal(stalled.media_received, true); assert.equal(stalled.media_published, false);
  assert.equal(h.probe.exportEvidence().reconnect.length, 0);
  h.advance(); h.report('a', 50); h.publish('send-a', 30); await h.probe.sample();
  assert.equal((await result).success, true); assert.equal((await result).media_published, true);
  assert.deepEqual((await result).confirmed_publish_kinds, ['audio']); h.probe.stop();
});

test('sender counter reset and missing required camera never manufacture a successful join', async () => {
  const h = harness({ requiredPublishKinds: ['audio', 'video'] }); h.probe.start();
  h.report('a', 10); h.publish('send-a', 100); await h.probe.sample();
  h.advance(); h.report('a', 20); h.publish('send-a', 10);
  assert.equal((await h.probe.sample()).media_published, false); assert.equal(h.probe.exportEvidence().join.length, 0);
  h.advance(); h.report('a', 30); h.publish('send-a', 20); h.publish('send-v', 10, { kind: 'video' });
  await h.probe.sample(); assert.equal(h.probe.exportEvidence().join.length, 0);
  h.advance(); h.report('a', 40); h.publish('send-a', 30); h.publish('send-v', 20, { kind: 'video' });
  await h.probe.sample(); assert.equal(h.probe.exportEvidence().join[0].success, true); h.probe.stop();
});

test('subscribe-only evidence does not claim to publish media', async () => {
  const h = harness(); h.probe.start(); await h.mediaJoin();
  assert.equal(h.probe.exportEvidence().join[0].media_published, null);
  assert.deepEqual(h.probe.exportEvidence().required_publish_kinds, []); h.probe.stop();
});
