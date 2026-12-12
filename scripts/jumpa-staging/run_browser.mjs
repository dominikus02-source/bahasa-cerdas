#!/usr/bin/env node
/** Distributed staging media harness. Default: offline preflight, no SDK/network. */
import { parseArgs } from 'node:util';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

const here = dirname(fileURLToPath(import.meta.url));
const { values: args } = parseArgs({ options: {
  config: { type: 'string' }, plan: { type: 'string' }, output: { type: 'string' },
  previous: { type: 'string' }, 'shard-index': { type: 'string', default: '0' },
  'execute-staging': { type: 'boolean', default: false },
} });
if (!args.config || !args.plan) throw new Error('--config and --plan are required');
const configPath = resolve(args.config), planPath = resolve(args.plan);
const config = JSON.parse(readFileSync(configPath));
const planBytes = readFileSync(planPath);
const plan = JSON.parse(planBytes);
const planHash = createHash('sha256').update(planBytes).digest('hex');
const preflightArgs = [join(here, 'preflight.py'), '--config', configPath, '--manifest', planPath];
if (args.previous) preflightArgs.push('--previous', resolve(args.previous));
if (args['execute-staging']) preflightArgs.push('--execute');
const gate = spawnSync('python3', preflightArgs, { encoding: 'utf8', timeout: 30_000 });
if (gate.error || gate.status !== 0 || !args['execute-staging']) {
  process.stdout.write(gate.stdout || JSON.stringify({ status: 'BLOCKED', reason: 'preflight could not complete' }));
  if (!args['execute-staging']) console.log('OFFLINE PREFLIGHT ONLY: no load, credentials, browser or SFU connection.');
  process.exit(gate.status === 0 ? 0 : 2);
}
if (process.env.JUMPA_QA_STAGING_ACK !== plan.run_id) throw new Error('Explicit JUMPA_QA_STAGING_ACK must equal this run_id');
const apiKey = process.env.JUMPA_QA_LIVEKIT_API_KEY;
const apiSecret = process.env.JUMPA_QA_LIVEKIT_API_SECRET;
if (!apiKey || !apiSecret) throw new Error('Dedicated JUMPA_QA_LIVEKIT_API_KEY/SECRET are required');
const shard = Number(args['shard-index']);
const shards = plan.workload?.shards;
if (!Number.isInteger(shard) || !Number.isInteger(shards) || shard < 0 || shard >= shards || shards > plan.target) throw new Error('Invalid shard configuration');
if (!args.output) throw new Error('--output is required; use one new directory per shard');
const out = resolve(args.output);
if (existsSync(out)) throw new Error('Output exists; do not overwrite evidence');
if (!Number.isFinite(plan.start_ms) || plan.start_ms < Date.now() - 5000 || plan.start_ms > Date.now() + 600_000) throw new Error('Use a fresh, shared start time within the next ten minutes');
if (plan.workload.room_name !== `jumpa-qa-${plan.run_id}` || !/^[A-Za-z0-9_-]{3,80}$/.test(plan.run_id)) throw new Error('Unexpected room namespace');
if (plan.workload.camera !== plan.target / 5 || plan.workload.audio_including_camera !== plan.target * 4 / 5 || plan.workload.subscribe_only !== plan.target / 5) throw new Error('Workload must preserve the PR306 media mix');
if (!plan.expected_identities.every(x => typeof x === 'string' && /^[A-Za-z0-9_-]{3,80}$/.test(x))) throw new Error('Use safe filenames for planned identities');
if (plan.workload.join_per_second !== 5 || plan.workload.max_video_subscriptions !== 9 || plan.workload.sdk_reconnect_timeout_ms !== 60_000) throw new Error('Review changes to fixed workload timings before execution');
if (plan.manifest.interval_ms < 1000 || plan.manifest.interval_ms > 30_000 || plan.end_ms - plan.start_ms > 3_600_000 || plan.end_ms - plan.manifest.steady_end_ms < (Math.ceil(plan.target / shards) + 1) * 60_000) throw new Error('Invalid or insufficient run budget');

// All imports capable of real media/network activity occur after the explicit gates.
const require = createRequire(import.meta.url);
const { chromium } = await import('playwright');
const { AccessToken, RoomServiceClient } = await import('livekit-server-sdk');
const clientEntry = require.resolve('livekit-client');
const sdkRoot = dirname(clientEntry);
const sdkFile = join(sdkRoot, 'livekit-client.umd.js');
const sdkVersion = JSON.parse(readFileSync(join(sdkRoot, '..', 'package.json'))).version;
if (sdkVersion !== '2.23.0') throw new Error('Review the testing hook before changing livekit-client 2.23.0');
if (!existsSync(process.env.CHROME_PATH || chromium.executablePath())) throw new Error('Chromium unavailable; install it on the isolated generator before execution');
const service = new RoomServiceClient(config.endpoints.livekit_api, apiKey, apiSecret, { requestTimeout: 15, failover: false });
let browser;
const pages = [];
const roster = [];
const errors = [];
let stopRoster = false;
let rosterTask;
let stopping = false;
let roomCreated = false;
mkdirSync(join(out, 'clients'), { recursive: true });
writeFileSync(join(out, 'plan.json'), JSON.stringify(plan, null, 2));
const server = createServer((req, res) => {
  const routes = { '/': ['text/html', '<!doctype html><html lang="id"><meta charset="utf-8"><title>JUMPA QA</title><script src="/sdk.js"></script><body>Pengujian media staging</body></html>'], '/sdk.js': ['text/javascript', readFileSync(sdkFile)], '/probe.mjs': ['text/javascript', readFileSync(join(here, 'browser/livekit-probe.mjs'))] };
  const route = routes[req.url];
  if (!route || req.method !== 'GET') { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': route[0], 'Cache-Control': 'no-store' });
  res.end(route[1]);
});
await new Promise((ok, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', ok); });
const localOrigin = `http://127.0.0.1:${server.address().port}`;

async function waitUntil(timestamp) {
  while (!stopping && Date.now() < timestamp) await delay(Math.min(1000, timestamp - Date.now()));
  if (stopping) throw new Error('interrupted');
}
async function bounded(promise, maxMs = 60_000, enforceRunWindow = true) {
  let timer, cancellation;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('bounded step timeout')), enforceRunWindow ? Math.max(1, Math.min(maxMs, plan.end_ms - Date.now())) : maxMs);
      timer.unref();
      if (enforceRunWindow) cancellation = setInterval(() => { if (stopping) reject(new Error('interrupted')); }, 250);
    })]);
  } finally { clearTimeout(timer); clearInterval(cancellation); }
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { stopping = true; });

try {
  await waitUntil(plan.start_ms);
  if (shard === 0) {
    const existing = await service.listRooms([plan.workload.room_name]);
    if (existing.length) throw new Error('Room already exists; use a fresh run_id');
    await service.createRoom({ name: plan.workload.room_name, maxParticipants: plan.target + 2, emptyTimeout: 120, departureTimeout: 30, metadata: JSON.stringify({ qa_run_id: plan.run_id, qa_environment_id: config.environment_id, qa_start_ms: plan.start_ms, qa_plan_sha256: planHash }) });
    roomCreated = true;
    rosterTask = (async () => {
      while (!stopRoster) {
        try {
          const participants = await service.listParticipants(plan.workload.room_name);
          roster.push({ run_id: plan.run_id, timestamp_ms: Date.now(), identities: participants.map(p => p.identity).sort() });
        } catch { errors.push({ type: 'roster-read-failed', timestamp_ms: Date.now() }); }
        await delay(plan.manifest.interval_ms);
      }
    })();
  } else {
    // The coordinator creates the room. Tokens cannot create any other room.
    const deadline = Date.now() + 30_000;
    let ready = false;
    while (Date.now() < deadline && !ready) {
      const rooms = await service.listRooms([plan.workload.room_name]);
      if (rooms.length === 1) {
        const meta = JSON.parse(rooms[0].metadata || '{}');
        if (meta.qa_run_id !== plan.run_id || meta.qa_environment_id !== config.environment_id || meta.qa_start_ms !== plan.start_ms || meta.qa_plan_sha256 !== planHash) throw new Error('Room metadata does not match this exact shared plan');
        ready = true;
      }
      if (!ready) await delay(500);
    }
    if (!ready) throw new Error('Coordinator room is unavailable');
  }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const identities = plan.expected_identities.filter((_, i) => i % shards === shard);
  for (const identity of identities) {
    if (stopping || Date.now() >= plan.manifest.steady_start_ms) throw new Error('Ramp window missed; preserve incomplete evidence');
    const index = plan.expected_identities.indexOf(identity);
    const context = await browser.newContext({ permissions: ['camera', 'microphone'] });
    const allowed = new Set([localOrigin, config.endpoints.livekit_api]);
    await context.route('**/*', route => allowed.has(new URL(route.request().url()).origin) ? route.continue() : route.abort('blockedbyclient'));
    await context.routeWebSocket('**/*', socket => {
      if (new URL(socket.url()).origin === new URL(config.endpoints.livekit).origin) socket.connectToServer();
      else socket.close();
    });
    const page = await context.newPage();
    pages.push({ identity, page, context });
    await page.goto(localOrigin);
    const token = new AccessToken(apiKey, apiSecret, { identity, ttl: Math.ceil((plan.end_ms - Date.now()) / 1000) + 120 });
    token.addGrant({ room: plan.workload.room_name, roomJoin: true, canPublish: index < plan.workload.audio_including_camera, canSubscribe: true, canPublishData: false, canUpdateOwnMetadata: false });
    await bounded(page.evaluate(async cfg => {
      const { attachLiveKitProbe } = await import('/probe.mjs');
      const LK = window.LivekitClient;
      const room = new LK.Room({ adaptiveStream: false, dynacast: false, publishDefaults: { videoCodec: 'vp8', simulcast: false, videoEncoding: { maxBitrate: 500_000, maxFramerate: 15 } } });
      const probe = attachLiveKitProbe(room, { runId: cfg.runId, identity: cfg.identity, scope: 'staging', intervalMs: cfg.intervalMs, evidencePath: `clients/${cfg.identity}.json`, joinTimeoutMs: cfg.joinTimeoutMs, requiredMediaKinds: ['audio', 'video'], requiredPublishKinds: cfg.camera ? ['audio', 'video'] : cfg.audio ? ['audio'] : [] });
      window.qaHarness = { room, probe };
      probe.start();
      await probe.sample();
      const subscribedVideoSids = new Set();
      const subscribe = publication => {
        const video = publication.kind === LK.Track.Kind.Video;
        if (!video || subscribedVideoSids.has(publication.trackSid) || subscribedVideoSids.size < 9) {
          if (video) subscribedVideoSids.add(publication.trackSid);
          publication.setSubscribed(true);
        }
      };
      room.on(LK.RoomEvent.TrackPublished, subscribe);
      room.on(LK.RoomEvent.TrackUnpublished, publication => subscribedVideoSids.delete(publication.trackSid));
      room.on(LK.RoomEvent.Reconnected, () => {
        subscribedVideoSids.clear();
        for (const participant of room.remoteParticipants.values()) for (const pub of participant.trackPublications.values()) subscribe(pub);
      });
      room.on(LK.RoomEvent.TrackSubscribed, track => {
        const element = track.attach(); element.muted = true; document.body.append(element);
      });
      room.on(LK.RoomEvent.TrackUnsubscribed, track => track.detach().forEach(el => el.remove()));
      try {
        await room.connect(cfg.url, cfg.token, { autoSubscribe: false });
        for (const participant of room.remoteParticipants.values()) for (const pub of participant.trackPublications.values()) subscribe(pub);
        if (cfg.audio) {
          const tracks = await LK.createLocalTracks({ audio: true, video: cfg.camera ? { resolution: { width: 640, height: 360, frameRate: 15 } } : false });
          for (const track of tracks) await room.localParticipant.publishTrack(track);
        }
      } catch {
        window.qaHarness.connectionFailed = true;
      }
    }, { runId: plan.run_id, identity, intervalMs: plan.manifest.interval_ms, url: config.endpoints.livekit, token: await token.toJwt(), audio: index < plan.workload.audio_including_camera, camera: index < plan.workload.camera, joinTimeoutMs: Math.max(1000, plan.manifest.steady_start_ms - Date.now()) }));
    await delay(Math.ceil(1000 * shards / plan.workload.join_per_second));
  }
  await waitUntil(plan.manifest.steady_end_ms);
  // Only one participant per generator reconnects at once; other publishers remain available.
  for (const { page, identity } of pages) {
    if (stopping) break;
    await bounded(page.evaluate(async ({ identity, timeout }) => {
      const { room, probe } = window.qaHarness;
      try {
        probe.beginReconnect({ attemptId: `sdk-${identity}-1`, kind: 'sdk-full-reconnect' });
        const completion = probe.finishReconnect(timeout);
        if (typeof room.simulateScenario !== 'function') throw new Error('testing hook unavailable');
        // SDK 2.23.0 testing hook, never represented as an Internet outage.
        await room.simulateScenario('full-reconnect');
        await completion;
      } catch { window.qaHarness.reconnectFailed = true; }
    }, { identity, timeout: plan.workload.sdk_reconnect_timeout_ms }), 65_000);
  }
  // Shared time barrier: preserve publishers for slower shards and their reconnects.
  await waitUntil(plan.end_ms);
} catch {
  errors.push({ type: 'runner-incomplete', timestamp_ms: Date.now() });
  process.exitCode = 1;
} finally {
  stopRoster = true;
  if (rosterTask) await rosterTask;
  for (const { identity, page, context } of pages) {
    try {
      const doc = await bounded(page.evaluate(() => { const probe = window.qaHarness?.probe; probe?.stop(); return probe?.exportEvidence(); }), 5000, false);
      if (doc) writeFileSync(join(out, 'clients', `${identity}.json`), JSON.stringify(doc, null, 2));
    } catch { errors.push({ type: 'client-export-failed', identity, timestamp_ms: Date.now() }); }
    await bounded(context.close(), 5000, false).catch(() => errors.push({ type: 'context-cleanup-failed', identity }));
  }
  if (browser) await bounded(browser.close(), 5000, false).catch(() => errors.push({ type: 'browser-cleanup-failed' }));
  if (roomCreated && Date.now() >= plan.end_ms) await service.deleteRoom(plan.workload.room_name).catch(() => errors.push({ type: 'room-cleanup-failed' }));
  else if (roomCreated) errors.push({ type: 'room-retained-after-early-abort', action: 'inspect this exact QA room after other shards stop; emptyTimeout removes it when empty' });
  server.closeAllConnections();
  await bounded(new Promise(ok => server.close(ok)), 5000, false).catch(() => errors.push({ type: 'local-server-cleanup-failed' }));
  writeFileSync(join(out, 'roster.json'), JSON.stringify(roster, null, 2));
  writeFileSync(join(out, 'runner.json'), JSON.stringify({ run_id: plan.run_id, scope: 'staging', target: plan.target, shard, shards, sdk_version: sdkVersion, errors, status: 'EVIDENCE_ONLY_NOT_CERTIFIED', network_fault_test: 'NOT_RUN' }, null, 2));
  console.log(JSON.stringify({ status: 'EVIDENCE_ONLY_NOT_CERTIFIED', shard, output: out, errors: errors.length }));
  if (errors.length) process.exitCode = 1;
}
