import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { runEgressLifecycle, assertEgressPlan, assertOwnedQaRoom, assertSdkVersion } from '../egress-lifecycle.mjs';

// Explicit fixture enum; these tests never import the SDK or call a service.
const statuses = { EGRESS_STARTING: 0, EGRESS_ACTIVE: 1, EGRESS_ENDING: 2, EGRESS_COMPLETE: 3, EGRESS_FAILED: 4, EGRESS_ABORTED: 5, EGRESS_LIMIT_REACHED: 6 };
const info = (status, extra = {}) => ({ egressId: 'EG_fixture', status, fileResults: status === statuses.EGRESS_COMPLETE ? [{}] : [], ...extra });

function fixture(overrides = {}) {
  let time = 0;
  const calls = [];
  const options = { statuses, roomName: 'jumpa-qa-fixture-50', fileOutput: { fixture: true }, runId: 'fixture-50', scope: 'fixture', seconds: 1,
    now: () => time, sleep: async ms => { time += ms; }, pollMs: 100, activationTimeoutMs: 500, completionTimeoutMs: 500,
    client: {
      startRoomCompositeEgress: async (...args) => { calls.push(['start', ...args]); return info(statuses.EGRESS_ACTIVE); },
      listEgress: async args => { calls.push(['list', args]); return [info(statuses.EGRESS_ACTIVE)]; },
      stopEgress: async id => { calls.push(['stop', id]); return info(statuses.EGRESS_COMPLETE); },
    },
  };
  Object.assign(options, overrides);
  return { options, calls, advance: ms => { time += ms; }, time: () => time };
}

function noProductPass(report) {
  assert.equal(report.status, 'NOT_RUN');
  for (const key of ['product_recording', 'playback', 'continuity']) assert.equal(report[key], 'NOT_RUN');
}

test('starting -> active -> stop -> complete produces API evidence only', async () => {
  const f = fixture();
  let stopped = false;
  f.options.client.startRoomCompositeEgress = async () => info(statuses.EGRESS_STARTING);
  f.options.client.listEgress = async ({ egressId }) => { assert.equal(egressId, 'EG_fixture'); return [info(stopped ? statuses.EGRESS_COMPLETE : statuses.EGRESS_ACTIVE)]; };
  f.options.client.stopEgress = async id => { f.calls.push(['stop', id]); stopped = true; return info(statuses.EGRESS_ENDING); };
  const report = await runEgressLifecycle(f.options);
  assert.equal(report.technical_status, 'PASS');
  assert.equal(report.reason, 'API_COMPLETION_ONLY');
  assert.equal(f.calls.filter(([name]) => name === 'stop').length, 1);
  assert.deepEqual(report.events.filter(event => event.phase !== 'poll').map(event => event.phase), ['start', 'stop']);
  noProductPass(report);
});

test('immediate ACTIVE and COMPLETE are handled without assuming extra polls', async () => {
  const f = fixture({ pollMs: 1000 });
  const report = await runEgressLifecycle(f.options);
  assert.equal(report.technical_status, 'PASS');
  assert.equal(f.calls.filter(([name]) => name === 'list').length, 0);
  noProductPass(report);
});

test('terminal activation failure always stops the known job', async () => {
  const f = fixture();
  f.options.client.startRoomCompositeEgress = async () => info(statuses.EGRESS_STARTING);
  f.options.client.listEgress = async () => [info(statuses.EGRESS_FAILED)];
  const report = await runEgressLifecycle(f.options);
  assert.equal(report.technical_status, 'FAIL');
  assert.equal(report.reason, 'EGRESS_TERMINAL_FAILURE');
  assert.deepEqual(f.calls.filter(([name]) => name === 'stop'), [['stop', 'EG_fixture']]);
  noProductPass(report);
});

test('activation wait is bounded and cleanup runs for a job that never becomes active', async () => {
  const f = fixture();
  f.options.client.startRoomCompositeEgress = async () => info(statuses.EGRESS_STARTING);
  f.options.client.listEgress = async () => [info(statuses.EGRESS_STARTING)];
  const report = await runEgressLifecycle(f.options);
  assert.equal(report.reason, 'ACTIVATION_TIMEOUT');
  assert.equal(f.time(), 500);
  assert.equal(report.cleanup.attempts, 1);
  assert.equal(report.cleanup.status, 'COMPLETE_OBSERVED');
});

test('missing or foreign Egress ID fails and never stops the foreign job', async () => {
  for (const results of [[], [info(statuses.EGRESS_ACTIVE, { egressId: 'EG_someone_else' })]]) {
    const f = fixture();
    f.options.client.startRoomCompositeEgress = async () => info(statuses.EGRESS_STARTING);
    f.options.client.listEgress = async () => results;
    const report = await runEgressLifecycle(f.options);
    assert.equal(report.technical_status, 'FAIL');
    assert.deepEqual(f.calls.filter(([name]) => name === 'stop'), [['stop', 'EG_fixture']]);
  }
});

test('SIGINT-equivalent cancellation while START is in flight still stops returned ID', async () => {
  const controller = new AbortController();
  const f = fixture({ signal: controller.signal });
  f.options.client.startRoomCompositeEgress = async () => { controller.abort(); return info(statuses.EGRESS_STARTING); };
  const report = await runEgressLifecycle(f.options);
  assert.equal(report.reason, 'CANCELLED');
  assert.equal(report.technical_status, 'FAIL');
  assert.deepEqual(f.calls.filter(([name]) => name === 'stop'), [['stop', 'EG_fixture']]);
  assert.equal(f.calls.filter(([name]) => name === 'list').length, 0);
});

test('cancellation during STARTING polling cleans up without requiring ACTIVE', async () => {
  const controller = new AbortController();
  const f = fixture({ signal: controller.signal });
  f.options.client.startRoomCompositeEgress = async () => info(statuses.EGRESS_STARTING);
  f.options.sleep = async ms => { f.advance(ms); controller.abort(); };
  const report = await runEgressLifecycle(f.options);
  assert.equal(report.reason, 'CANCELLED');
  assert.equal(report.cleanup.attempts, 1);
  assert.deepEqual(f.calls.filter(([name]) => name === 'stop'), [['stop', 'EG_fixture']]);
});

test('already cancelled run makes no start request', async () => {
  const controller = new AbortController();
  controller.abort();
  const f = fixture({ signal: controller.signal });
  const report = await runEgressLifecycle(f.options);
  assert.equal(report.technical_status, 'NOT_RUN');
  assert.equal(report.reason, 'CANCELLED_BEFORE_START');
  assert.deepEqual(f.calls, []);
});

test('cancellation while holding ACTIVE also stops the known job', async () => {
  const controller = new AbortController();
  const f = fixture({ signal: controller.signal });
  f.options.sleep = async ms => { f.advance(ms); controller.abort(); };
  const report = await runEgressLifecycle(f.options);
  assert.equal(report.reason, 'CANCELLED');
  assert.equal(report.cleanup.attempts, 1);
  noProductPass(report);
});

test('normal stop failure gets one bounded cleanup retry and never passes', async () => {
  const f = fixture();
  let count = 0;
  f.options.client.stopEgress = async () => { count += 1; if (count === 1) throw new Error('secret response not for logs'); return info(statuses.EGRESS_ENDING); };
  const report = await runEgressLifecycle(f.options);
  assert.equal(report.reason, 'STOP_FAILED');
  assert.equal(report.technical_status, 'FAIL');
  assert.equal(count, 2);
  assert.equal(report.cleanup.status, 'STOP_REQUEST_ACCEPTED');
  assert.ok(!JSON.stringify(report).includes('secret response'));
});

test('completion wait is bounded and unfinished output is never PASS', async () => {
  const f = fixture({ pollMs: 1000 });
  f.options.client.stopEgress = async id => { f.calls.push(['stop', id]); return info(statuses.EGRESS_ENDING); };
  f.options.client.listEgress = async () => [info(statuses.EGRESS_ENDING)];
  const report = await runEgressLifecycle(f.options);
  assert.equal(report.reason, 'COMPLETION_TIMEOUT');
  assert.equal(f.time(), 1500);
  assert.equal(f.calls.filter(([name]) => name === 'stop').length, 2);
  noProductPass(report);
});

test('COMPLETE without a file result is incomplete technical evidence', async () => {
  const f = fixture();
  f.options.client.stopEgress = async () => info(statuses.EGRESS_COMPLETE, { fileResults: [] });
  const report = await runEgressLifecycle(f.options);
  assert.equal(report.reason, 'COMPLETE_WITHOUT_FILE_RESULT');
  assert.equal(report.technical_status, 'FAIL');
  noProductPass(report);
});

test('start error with no returned ID reports unknown cleanup rather than claiming success', async () => {
  const f = fixture();
  f.options.client.startRoomCompositeEgress = async () => { throw new Error('RPC failure'); };
  const report = await runEgressLifecycle(f.options);
  assert.equal(report.reason, 'START_FAILED');
  assert.equal(report.cleanup.status, 'UNKNOWN_EGRESS_ID');
  assert.equal(f.calls.filter(([name]) => name === 'stop').length, 0);
});

test('unresponsive SDK calls have a bounded wait and still attempt known-ID cleanup', async () => {
  const f = fixture({ callTimeoutMs: 5 });
  f.options.client.startRoomCompositeEgress = async () => info(statuses.EGRESS_STARTING);
  f.options.client.listEgress = () => new Promise(() => {});
  const report = await runEgressLifecycle(f.options);
  assert.equal(report.reason, 'LIST_TIMEOUT');
  assert.equal(report.cleanup.attempts, 1);
  assert.deepEqual(f.calls.filter(([name]) => name === 'stop'), [['stop', 'EG_fixture']]);
});

test('failed cleanup is visible rather than swallowed', async () => {
  const f = fixture();
  f.options.client.startRoomCompositeEgress = async () => info(statuses.EGRESS_STARTING);
  f.options.client.listEgress = async () => [];
  f.options.client.stopEgress = async () => { throw new Error('RPC failure'); };
  const report = await runEgressLifecycle(f.options);
  assert.equal(report.cleanup.status, 'FAILED');
  assert.equal(report.cleanup.reason, 'CLEANUP_STOP_FAILED');
  assert.equal(report.technical_status, 'FAIL');
});

test('plan and room guards require source, environment, room, start, and exact plan hash', () => {
  const plan = { run_id: 'fixture-50', scope: 'staging', start_ms: 1000, end_ms: 1_000_000,
    workload: { room_name: 'jumpa-qa-fixture-50' }, manifest: { source_sha: 'a'.repeat(40), environment_id: 'staging-qa' } };
  const config = { environment: 'staging', environment_id: 'staging-qa' };
  const planHash = 'b'.repeat(64);
  const metadata = { qa_run_id: plan.run_id, qa_environment_id: config.environment_id, qa_start_ms: plan.start_ms, qa_plan_sha256: planHash };
  const rooms = [{ name: plan.workload.room_name, metadata: JSON.stringify(metadata) }];
  assert.doesNotThrow(() => assertEgressPlan(plan, config, { now: 1000, seconds: 1 }));
  assert.doesNotThrow(() => assertOwnedQaRoom(rooms, plan, config, planHash));
  for (const key of Object.keys(metadata)) {
    assert.throws(() => assertOwnedQaRoom([{ ...rooms[0], metadata: JSON.stringify({ ...metadata, [key]: 'wrong' }) }], plan, config, planHash));
  }
  assert.throws(() => assertOwnedQaRoom([{ ...rooms[0], name: 'production-room' }], plan, config, planHash));
  assert.throws(() => assertEgressPlan({ ...plan, manifest: { ...plan.manifest, source_sha: 'main' } }, config, { now: 1000, seconds: 1 }));
  assert.throws(() => assertEgressPlan(plan, { ...config, environment_id: 'different' }, { now: 1000, seconds: 1 }));
  assert.throws(() => assertEgressPlan(plan, config, { now: 999, seconds: 1 }));
  assert.throws(() => assertEgressPlan(plan, config, { now: 999_000, seconds: 1 }));
  assert.throws(() => assertEgressPlan({ ...plan, scope: 'fixture' }, config, { now: 1000, seconds: 1 }));
  assert.doesNotThrow(() => assertSdkVersion({ name: 'livekit-server-sdk', version: '2.19.1' }));
  assert.throws(() => assertSdkVersion({ name: 'livekit-server-sdk', version: '2.20.0' }));
});

test('CLI default is offline before credentials, SDK import, or Egress requests', () => {
  const root = dirname(dirname(fileURLToPath(import.meta.url)));
  const temporary = mkdtempSync(join(tmpdir(), 'jumpa-egress-test-'));
  try {
    const plan = join(temporary, 'plan.json');
    writeFileSync(plan, JSON.stringify({ run_id: 'fixture-50', target: 50, scope: 'staging' }));
    const result = spawnSync(process.execPath, [join(root, 'egress_probe.mjs'), '--config', join(root, 'config/staging.example.json'), '--plan', plan],
      { encoding: 'utf8', timeout: 10000, env: { PATH: process.env.PATH } });
    assert.equal(result.status, 2);
    assert.match(result.stdout, /OFFLINE PREFLIGHT: no Egress request sent/);
    assert.match(result.stdout, /"network_contact": "none"/);
    assert.equal(result.stderr, '');
  } finally { rmSync(temporary, { recursive: true, force: true }); }
});
