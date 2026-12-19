#!/usr/bin/env node
/** Independent Egress QA only. Does not implement JUMPA product recording. */
import { parseArgs } from 'node:util';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { createHash, randomUUID } from 'node:crypto';
import { assertEgressPlan, assertOwnedQaRoom, assertSdkVersion, runEgressLifecycle } from './egress-lifecycle.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const { values: a } = parseArgs({ options: { config: { type: 'string' }, plan: { type: 'string' }, previous: { type: 'string' }, output: { type: 'string' }, seconds: { type: 'string', default: '60' }, 'execute-staging': { type: 'boolean', default: false } } });
if (!a.config || !a.plan) throw new Error('--config and --plan required');
const cfg = JSON.parse(readFileSync(a.config));
const planBytes = readFileSync(a.plan);
const plan = JSON.parse(planBytes);
const planHash = createHash('sha256').update(planBytes).digest('hex');
const seconds = Number(a.seconds);
if (!Number.isInteger(seconds) || seconds < 1 || seconds > 1800) throw new Error('--seconds must be 1..1800');
const gateArgs = [join(here, 'preflight.py'), '--config', resolve(a.config), '--manifest', resolve(a.plan)];
if (a.previous) gateArgs.push('--previous', resolve(a.previous));
if (a['execute-staging']) gateArgs.push('--execute');
const gate = spawnSync('python3', gateArgs, { encoding: 'utf8', timeout: 30_000 });
if (gate.error || gate.status !== 0 || !a['execute-staging']) {
  process.stdout.write(gate.stdout || '{"status":"BLOCKED"}');
  if (!a['execute-staging']) console.log('OFFLINE PREFLIGHT: no Egress request sent.');
  process.exit(gate.status === 0 ? 0 : 2);
}
if (process.env.JUMPA_QA_STAGING_ACK !== plan.run_id || !/^[A-Za-z0-9_-]{3,80}$/.test(plan.run_id)) throw new Error('Run acknowledgement required');
if (!a.output || existsSync(a.output)) throw new Error('Use a fresh --output evidence directory');
assertEgressPlan(plan, cfg, { now: Date.now(), seconds });
const key = process.env.JUMPA_QA_LIVEKIT_API_KEY, secret = process.env.JUMPA_QA_LIVEKIT_API_SECRET;
if (!key || !secret) throw new Error('Dedicated QA credentials required');
const sdkEntry = import.meta.resolve('livekit-server-sdk');
assertSdkVersion(JSON.parse(readFileSync(new URL('../package.json', sdkEntry), 'utf8')));
const { EgressClient, RoomServiceClient, EncodedFileOutput, EncodedFileType, EgressStatus } = await import('livekit-server-sdk');
const rooms = new RoomServiceClient(cfg.endpoints.livekit_api, key, secret, { requestTimeout: 15, failover: false });
const found = await rooms.listRooms([plan.workload.room_name]);
assertOwnedQaRoom(found, plan, cfg, planHash);
const client = new EgressClient(cfg.endpoints.livekit_api, key, secret, { requestTimeout: 15, failover: false });
mkdirSync(dirname(resolve(a.output)), { recursive: true });
mkdirSync(a.output); // Exclusive directory creation; never overwrite prior evidence.
const outputPath = `/out/${plan.workload.room_name}-${Date.now()}-${randomUUID().slice(0, 8)}.mp4`;
const cancellation = new AbortController();
const onSignal = () => cancellation.abort();
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, onSignal);
try {
  const result = await runEgressLifecycle({ client, statuses: EgressStatus, roomName: plan.workload.room_name,
    fileOutput: new EncodedFileOutput({ fileType: EncodedFileType.MP4, filepath: outputPath, disableManifest: true }),
    runId: plan.run_id, scope: 'staging', seconds, signal: cancellation.signal, sleep: delay });
  writeFileSync(join(a.output, 'egress.json'), JSON.stringify({ ...result, sdk_version: '2.19.1', plan_sha256: planHash, output_on_egress_host: outputPath }, null, 2), { flag: 'wx' });
  process.exitCode = result.technical_status === 'PASS' ? 0 : 1;
  console.log(JSON.stringify({ status: 'NOT_RUN', technical_status: result.technical_status, reason: result.reason, cleanup: result.cleanup }));
} finally {
  for (const signal of ['SIGINT', 'SIGTERM']) process.removeListener(signal, onSignal);
}
