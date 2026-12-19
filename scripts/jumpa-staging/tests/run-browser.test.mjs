import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const example = JSON.parse(readFileSync(join(here, 'config/staging.example.json')));

function runCase({ target = 50, trustedPlanningAssertions = false, execute = false,
  mutate = () => {} } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'jumpa-runner-test-'));
  try {
    const config = structuredClone(example);
    const plan = {
      schema_version: 1, run_id: `fixture-plan-${target}`, scope: 'staging', target,
      scenario: 'baseline-and-sdk-full-reconnect', start_ms: null, end_ms: null,
      expected_identities: Array.from({ length: target }, (_, i) => `qa-${String(i + 1).padStart(3, '0')}`),
      manifest: { interval_ms: 5000, steady_start_ms: null, steady_end_ms: null,
        source_sha: 'a'.repeat(40), environment_id: config.environment_id,
        expected_host_ids: ['sfu-staging-01'] },
      workload: { shards: 5, room_name: `jumpa-qa-fixture-plan-${target}` },
    };
    if (trustedPlanningAssertions) {
      for (const key of Object.keys(config.isolation)) {
        if (typeof config.isolation[key] === 'boolean') config.isolation[key] = true;
      }
      config.isolation.reviewer = 'fixture reviewer (no staging assertion)';
      config.isolation.evidence = join(root, 'isolation.txt');
      writeFileSync(config.isolation.evidence, 'Synthetic test of guard behavior only.\n');
    }
    mutate(config, plan);
    const configPath = join(root, 'config.json'), planPath = join(root, 'plan.json');
    writeFileSync(configPath, JSON.stringify(config));
    writeFileSync(planPath, JSON.stringify(plan));
    const out = join(root, 'should-not-exist');
    const args = [join(here, 'run_browser.mjs'), '--config', configPath, '--plan', planPath, '--output', out];
    if (execute) args.push('--execute-staging');
    const child = spawnSync(process.execPath, args, {
      timeout: 15000, encoding: 'utf8', cwd: here,
      env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1',
        JUMPA_QA_STAGING_ACK: plan.run_id,
        JUMPA_QA_LIVEKIT_API_KEY: 'MUST_NOT_LEAK_TEST_KEY',
        JUMPA_QA_LIVEKIT_API_SECRET: 'MUST_NOT_LEAK_TEST_SECRET' },
    });
    assert.ifError(child.error);
    assert.equal(existsSync(out), false, 'guarded runs must not create an evidence output directory');
    assert.doesNotMatch(child.stdout + child.stderr, /MUST_NOT_LEAK_TEST_(KEY|SECRET)/);
    assert.doesNotMatch(child.stderr, /Cannot find package '(playwright|livekit-server-sdk)'/,
      'guarded runs must not import SDK/browser dependencies');
    return child;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('default invocation is offline and template isolation remains blocked', () => {
  const result = runCase();
  assert.equal(result.status, 2);
  assert.match(result.stdout, /BLOCKED/);
  assert.match(result.stdout, /OFFLINE PREFLIGHT ONLY/);
  assert.match(result.stdout, /"network_contact": "none"/);
});

test('valid planning assertions do not import SDK or start traffic', () => {
  const result = runCase({ trustedPlanningAssertions: true });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /PLAN_VALID/);
  assert.match(result.stdout, /OFFLINE PREFLIGHT ONLY/);
});

test('execute flag cannot turn placeholder endpoints into a load test', () => {
  const result = runCase({ trustedPlanningAssertions: true, execute: true });
  assert.equal(result.status, 2);
  assert.match(result.stdout, /BLOCKED/);
  assert.match(result.stdout, /placeholder is not executable/);
});

test('100-participant stage is blocked without previous verified report', () => {
  const result = runCase({ target: 100, trustedPlanningAssertions: true });
  assert.equal(result.status, 2);
  assert.match(result.stdout, /previous stage has not passed/);
});

test('known production hostname is refused even when explicitly allowlisted', () => {
  const result = runCase({ trustedPlanningAssertions: true, mutate(config) {
    config.endpoints.livekit = 'wss://jumpa.bahasacerdas.com';
    config.endpoints.livekit_api = 'https://jumpa.bahasacerdas.com';
    config.allowed_hosts.push('jumpa.bahasacerdas.com');
  } });
  assert.equal(result.status, 2);
  assert.match(result.stdout, /target not allowed or is production/);
  assert.match(result.stdout, /"network_contact": "none"/);
});

test('fixture scope cannot execute as staging (placeholder hosts avoid all DNS)', () => {
  const result = runCase({ trustedPlanningAssertions: true, execute: true,
    mutate(_config, plan) { plan.scope = 'fixture'; } });
  assert.equal(result.status, 2);
  assert.match(result.stdout, /scope or environment_id mismatch/);
});
