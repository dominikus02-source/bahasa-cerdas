/** Egress state machine with injected dependencies; no SDK import or network here. */
const requiredStatuses = ['EGRESS_STARTING', 'EGRESS_ACTIVE', 'EGRESS_ENDING', 'EGRESS_COMPLETE', 'EGRESS_FAILED', 'EGRESS_ABORTED', 'EGRESS_LIMIT_REACHED'];
const positive = value => typeof value === 'number' && Number.isFinite(value) && value > 0;
const safeRunId = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{2,79}$/.test(value);

export function assertSdkVersion(metadata) {
  if (metadata?.name !== 'livekit-server-sdk' || metadata.version !== '2.19.1') {
    throw new Error('This probe requires the inspected livekit-server-sdk 2.19.1');
  }
}

export function assertEgressPlan(plan, config, { now, seconds }) {
  if (!safeRunId(plan?.run_id) || plan?.scope !== 'staging' || config?.environment !== 'staging') throw new Error('Staging QA plan required');
  if (plan?.workload?.room_name !== `jumpa-qa-${plan.run_id}`) throw new Error('QA room namespace required');
  if (typeof plan?.manifest?.source_sha !== 'string' || !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(plan.manifest.source_sha)) throw new Error('Full source SHA required');
  if (!config.environment_id || plan.manifest.environment_id !== config.environment_id) throw new Error('Plan environment mismatch');
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 1800 || !positive(now)
      || !positive(plan.start_ms) || !positive(plan.end_ms) || plan.end_ms <= plan.start_ms
      || now < plan.start_ms || now + (seconds + 180) * 1000 > plan.end_ms) {
    throw new Error('Recording must fit in the active test window');
  }
}

export function assertOwnedQaRoom(rooms, plan, config, planHash) {
  if (!Array.isArray(rooms) || rooms.length !== 1 || rooms[0]?.name !== plan?.workload?.room_name
      || !/^[0-9a-f]{64}$/.test(planHash ?? '')) throw new Error('Existing room is not owned by this exact QA plan');
  let metadata;
  try { metadata = JSON.parse(rooms[0].metadata); } catch { throw new Error('QA room metadata is invalid'); }
  if (metadata?.qa_run_id !== plan.run_id || metadata?.qa_environment_id !== config.environment_id
      || metadata?.qa_start_ms !== plan.start_ms || metadata?.qa_plan_sha256 !== planHash) {
    throw new Error('Existing room is not owned by this exact QA plan');
  }
}

class LifecycleError extends Error {
  constructor(code) { super(code); this.code = code; }
}

/**
 * Perform a bounded start -> active -> hold -> stop -> complete probe.
 * SDK methods are injected and must be scoped by the caller's staging preflight.
 * An API success never certifies product controls, playback, or continuity.
 */
export async function runEgressLifecycle({ client, statuses, roomName, fileOutput, runId, scope = 'staging', seconds,
  signal, now = Date.now, sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
  setTimer = setTimeout, clearTimer = clearTimeout, pollMs = 1000,
  activationTimeoutMs = 60000, completionTimeoutMs = 90000, callTimeoutMs = 15000 }) {
  if (!safeRunId(runId) || roomName !== `jumpa-qa-${runId}` || !['staging', 'local', 'fixture'].includes(scope)) throw new Error('Invalid QA run or room');
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 1800) throw new Error('Invalid recording duration');
  if (![pollMs, activationTimeoutMs, completionTimeoutMs, callTimeoutMs].every(positive) || callTimeoutMs > 30000) throw new Error('Invalid lifecycle timeouts');
  if (requiredStatuses.some(key => !Number.isInteger(statuses?.[key]))
      || new Set(requiredStatuses.map(key => statuses[key])).size !== requiredStatuses.length) throw new Error('Explicit SDK status enum required');
  if (['startRoomCompositeEgress', 'listEgress', 'stopEgress'].some(method => typeof client?.[method] !== 'function')) throw new Error('SDK client methods required');
  const report = { run_id: runId, scope, status: 'NOT_RUN', technical_status: 'NOT_RUN', product_recording: 'NOT_RUN', playback: 'NOT_RUN', continuity: 'NOT_RUN',
    reason: null, events: [], cleanup: { status: 'NOT_NEEDED', attempts: 0 }, limitations: ['Egress API completion requires separate file decode, human playback, continuity, and JUMPA product verification.'] };
  const startedAt = now();
  let id = null, startAttempted = false, complete = false;
  const terminalFailure = new Set([statuses.EGRESS_FAILED, statuses.EGRESS_ABORTED, statuses.EGRESS_LIMIT_REACHED]);
  const knownStatuses = new Set(requiredStatuses.map(key => statuses[key]));
  const cancelled = () => { if (signal?.aborted) throw new LifecycleError('CANCELLED'); };

  async function call(method, invoke, timeoutMs = callTimeoutMs) {
    let timer;
    try {
      return await Promise.race([
        Promise.resolve().then(invoke),
        new Promise((_, reject) => { timer = setTimer(() => reject(new LifecycleError(`${method}_TIMEOUT`)), Math.max(1, Math.min(callTimeoutMs, timeoutMs))); }),
      ]);
    } catch (error) {
      if (error instanceof LifecycleError) throw error;
      // Never persist SDK request messages, URLs, credentials, or response bodies.
      throw new LifecycleError(`${method}_FAILED`);
    } finally { if (timer !== undefined) clearTimer(timer); }
  }

  function record(info, phase) {
    if (!info || info.egressId !== id || !knownStatuses.has(info.status)) throw new LifecycleError('UNEXPECTED_EGRESS_RESULT');
    report.events.push({ timestamp_ms: now(), phase, egress_id: id, status: info.status,
      error_code: Number.isInteger(info.errorCode) ? info.errorCode : null,
      file_count: Array.isArray(info.fileResults) ? info.fileResults.length : 0 });
    return info;
  }

  function rejectFailed(info) {
    if (terminalFailure.has(info.status)) throw new LifecycleError('EGRESS_TERMINAL_FAILURE');
  }

  async function poll(deadline) {
    const results = await call('LIST', () => client.listEgress({ egressId: id }), deadline - now());
    if (!Array.isArray(results) || results.length !== 1) throw new LifecycleError('EGRESS_NOT_UNIQUE_OR_MISSING');
    return record(results[0], 'poll');
  }

  function verifyComplete(info) {
    rejectFailed(info);
    if (info.status !== statuses.EGRESS_COMPLETE) return false;
    if (!Array.isArray(info.fileResults) || info.fileResults.length < 1) throw new LifecycleError('COMPLETE_WITHOUT_FILE_RESULT');
    return true;
  }

  if (signal?.aborted) { report.reason = 'CANCELLED_BEFORE_START'; return report; }
  try {
    const activationDeadline = startedAt + activationTimeoutMs;
    startAttempted = true;
    const started = await call('START', () => client.startRoomCompositeEgress(roomName, fileOutput, { layout: 'grid' }), activationDeadline - now());
    if (typeof started?.egressId !== 'string' || !/^[A-Za-z0-9_-]{3,128}$/.test(started.egressId)) throw new LifecycleError('START_WITHOUT_EGRESS_ID');
    id = started.egressId;
    report.egress_id = id;
    let info = record(started, 'start');
    // A signal received while START was in flight still leaves a known job ID
    // that must be stopped by finally, even if it has never become ACTIVE.
    cancelled();
    rejectFailed(info);
    while (info.status !== statuses.EGRESS_ACTIVE) {
      if (info.status !== statuses.EGRESS_STARTING) throw new LifecycleError('EGRESS_ENDED_BEFORE_ACTIVE');
      if (now() >= activationDeadline) throw new LifecycleError('ACTIVATION_TIMEOUT');
      await sleep(Math.min(pollMs, activationDeadline - now()));
      cancelled();
      if (now() >= activationDeadline) throw new LifecycleError('ACTIVATION_TIMEOUT');
      info = await poll(activationDeadline);
      rejectFailed(info);
    }
    const holdDeadline = now() + seconds * 1000;
    while (now() < holdDeadline) {
      cancelled();
      await sleep(Math.min(pollMs, holdDeadline - now()));
      cancelled();
      if (now() < holdDeadline) {
        info = await poll(holdDeadline);
        rejectFailed(info);
        if (info.status !== statuses.EGRESS_ACTIVE) throw new LifecycleError('EGRESS_ENDED_BEFORE_PLANNED_DURATION');
      }
    }
    const completionDeadline = now() + completionTimeoutMs;
    info = record(await call('STOP', () => client.stopEgress(id), completionDeadline - now()), 'stop');
    cancelled();
    while (!verifyComplete(info)) {
      if (now() >= completionDeadline) throw new LifecycleError('COMPLETION_TIMEOUT');
      await sleep(Math.min(pollMs, completionDeadline - now()));
      cancelled();
      if (now() >= completionDeadline) throw new LifecycleError('COMPLETION_TIMEOUT');
      info = await poll(completionDeadline);
    }
    complete = true;
    report.technical_status = 'PASS';
    report.reason = 'API_COMPLETION_ONLY';
  } catch (error) {
    report.technical_status = 'FAIL';
    report.reason = error instanceof LifecycleError ? error.code : 'LIFECYCLE_FAILED';
  } finally {
    if (id && !complete) {
      report.cleanup.attempts += 1;
      try {
        // Cleanup ignores cancellation and has its own bounded RPC timeout.
        const stopped = record(await call('CLEANUP_STOP', () => client.stopEgress(id)), 'cleanup_stop');
        report.cleanup.status = stopped.status === statuses.EGRESS_COMPLETE ? 'COMPLETE_OBSERVED' : 'STOP_REQUEST_ACCEPTED';
      } catch (error) {
        report.cleanup.status = 'FAILED';
        report.cleanup.reason = error instanceof LifecycleError ? error.code : 'CLEANUP_FAILED';
      }
    } else if (startAttempted && !id) {
      report.cleanup.status = 'UNKNOWN_EGRESS_ID';
      report.cleanup.reason = 'Start did not return an ID; inspect the isolated Egress host before retrying.';
    }
    report.started_at_ms = startedAt;
    report.finished_at_ms = now();
  }
  return report;
}
