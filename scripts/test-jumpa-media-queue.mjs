import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { MediaChangeQueue, switchDeviceWithDefaultRollback } from "../components/jumpa/media-change-queue.ts";
import { DEFAULT_MEDIA_PREFS } from "../components/jumpa/media-prefs.ts";

function fixture() {
  const initial = { ...DEFAULT_MEDIA_PREFS, devices: { audioinput: "mic-a", videoinput: "cam-a", audiooutput: "speaker-a" } };
  let prefs = { ...initial };
  let stored = { ...initial };
  const warnings = [];
  const queue = new MediaChangeQueue(initial);
  const leave = queue.activate();
  const io = {
    getPrefs: () => prefs,
    restore: (patch) => { prefs = { ...prefs, ...patch }; },
    persist: (patch) => { stored = { ...stored, ...patch }; },
    warn: (message) => warnings.push(message),
  };
  const select = (kind, id, perform) => {
    prefs = { ...prefs, devices: { ...prefs.devices, [kind]: id } };
    return queue.device(kind, id, perform, io);
  };
  const noise = (value, perform) => {
    prefs = { ...prefs, noiseSuppression: value };
    return queue.noiseSuppression(value, perform, io);
  };
  return { queue, select, noise, leave, io, warnings, prefs: () => prefs, stored: () => stored };
}
const pending = () => {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
};
const tick = () => Promise.resolve();

test("false switch restores previous choice; same device can be retried", async () => {
  const f = fixture();
  await f.select("audioinput", "mic-b", async () => false);
  assert.equal(f.prefs().devices.audioinput, "mic-a");
  assert.equal(f.stored().devices.audioinput, "mic-a");
  assert.equal(f.warnings.length, 1);
  await f.select("audioinput", "mic-b", async () => true);
  assert.equal(f.stored().devices.audioinput, "mic-b");
});

test("rejected switch never persists and queue recovers", async () => {
  const f = fixture();
  await f.select("videoinput", "cam-b", async () => { throw Error("disconnected"); });
  assert.equal(f.prefs().devices.videoinput, "cam-a");
  assert.equal(f.stored().devices.videoinput, "cam-a");
  await f.select("videoinput", "cam-c", async () => true);
  assert.equal(f.stored().devices.videoinput, "cam-c");
});

test("in-flight success is rollback anchor; intermediate stale selection skipped", async () => {
  const f = fixture();
  const a = pending();
  const calls = [];
  const first = f.select("audioinput", "mic-b", async () => { calls.push("b"); return a.promise; });
  await tick();
  const second = f.select("audioinput", "mic-c", async () => { calls.push("c"); return true; });
  const third = f.select("audioinput", "mic-d", async () => { calls.push("d"); return false; });
  assert.equal(f.stored().devices.audioinput, "mic-a");
  a.resolve(true);
  await Promise.all([first, second, third]);
  assert.deepEqual(calls, ["b", "d"]);
  assert.equal(f.prefs().devices.audioinput, "mic-b");
  assert.equal(f.stored().devices.audioinput, "mic-b");
  assert.equal(f.warnings.length, 1);
});

test("stale failure does not roll a newer selection back", async () => {
  const f = fixture();
  const a = pending();
  const first = f.select("audioinput", "mic-b", () => a.promise);
  await tick();
  const second = f.select("audioinput", "mic-c", async () => true);
  a.resolve(false);
  await Promise.all([first, second]);
  assert.equal(f.prefs().devices.audioinput, "mic-c");
  assert.equal(f.stored().devices.audioinput, "mic-c");
  assert.equal(f.warnings.length, 0);
});

test("cross-kind updates preserve independently confirmed inputs", async () => {
  const f = fixture();
  const a = pending();
  const first = f.select("audiooutput", "speaker-b", () => a.promise);
  await tick();
  const second = f.select("videoinput", "cam-b", async () => true);
  f.io.persist({ quality: "hemat" });
  a.resolve(false);
  await Promise.all([first, second]);
  assert.equal(f.prefs().devices.audiooutput, "speaker-a");
  assert.equal(f.stored().devices.videoinput, "cam-b");
  assert.equal(f.stored().quality, "hemat");
  assert.equal(f.stored().devices.audioinput, "mic-a");
});

test("noise waits for successful microphone and quality waits behind both", async () => {
  const f = fixture();
  const a = pending();
  const calls = [];
  const first = f.select("audioinput", "mic-b", () => a.promise);
  await tick();
  const second = f.noise(false, async (mic) => { calls.push(["noise", mic]); });
  const third = f.queue.enqueue(async () => { calls.push(["quality", f.queue.confirmedDevices().audioinput]); });
  assert.deepEqual(calls, []);
  a.resolve(true);
  await Promise.all([first, second, third]);
  assert.deepEqual(calls, [["noise", "mic-b"], ["quality", "mic-b"]]);
  assert.equal(f.stored().noiseSuppression, false);
});

test("noise reads confirmed mic after failed switch and restores on failure", async () => {
  const f = fixture();
  const one = f.select("audioinput", "mic-b", async () => false);
  const two = f.noise(false, async (mic) => { assert.equal(mic, "mic-a"); throw Error("restart"); });
  await Promise.all([one, two]);
  assert.equal(f.prefs().noiseSuppression, true);
  assert.equal(f.stored().noiseSuppression, true);
  await f.noise(false, async () => {});
  assert.equal(f.stored().noiseSuppression, false);
});

test("leaving while switching drops stale persistence and queued work", async () => {
  const f = fixture();
  const a = pending();
  const first = f.select("audioinput", "mic-b", () => a.promise);
  await tick();
  let called = false;
  const second = f.select("videoinput", "cam-b", async () => { called = true; return true; });
  f.leave();
  a.resolve(true);
  await Promise.all([first, second]);
  assert.equal(called, false);
  assert.equal(f.stored().devices.audioinput, "mic-a");
  assert.equal(f.stored().devices.videoinput, "cam-a");
});

test("old epoch cannot persist after reactivation", async () => {
  const f = fixture();
  const a = pending();
  const first = f.select("audioinput", "mic-b", () => a.promise);
  await tick();
  f.leave();
  const leave = f.queue.activate();
  const second = f.select("audioinput", "mic-c", async () => true);
  a.resolve(true);
  await Promise.all([first, second]);
  assert.equal(f.stored().devices.audioinput, "mic-c");
  leave();
});

test("queue continues after independent task throws", async () => {
  const f = fixture();
  await assert.rejects(f.queue.enqueue(async () => { throw Error("quality"); }));
  await f.select("audioinput", "mic-b", async () => true);
  assert.equal(f.stored().devices.audioinput, "mic-b");
});

test("actual room controller delegates device/noise/quality and keeps muted mic off", () => {
  const source = readFileSync("components/jumpa/media-controller.tsx", "utf8");
  assert.ok(source.includes("const { devices, noiseSuppression, ...other } = patch;"));
  assert.ok(source.includes("mediaQueue.device(kind, id, (active) => switchDeviceWithDefaultRollback(room, kind, id, active), io)"));
  assert.ok(source.includes("lp.isMicrophoneEnabled && mic"));
  assert.ok(source.includes("mediaQueue.confirmedDevices()"));
  assert.ok(source.includes("mediaQueue.enqueue"));
  assert.equal(source.includes("writeMediaPrefs(patch)"), false);
  assert.ok(readFileSync("components/jumpa/SettingsPanel.tsx", "utf8").includes("onChange({ devices: { [kind]: id } })"));
});

test("SDK false result restores capture constraint so next unmute cannot use failed id", async () => {
  const room = {
    getActiveDevice() { return undefined; },
    options: { audioCaptureDefaults: { deviceId: "mic-a" }, videoCaptureDefaults: { deviceId: { exact: "cam-a" } }, audioOutput: { deviceId: "speaker-a" } },
    async switchActiveDevice(kind, id) {
      if (kind === "audioinput") this.options.audioCaptureDefaults.deviceId = { exact: id };
      if (kind === "videoinput") this.options.videoCaptureDefaults.deviceId = { exact: id };
      if (kind === "audiooutput") this.options.audioOutput.deviceId = id;
      return false;
    },
  };
  for (const [kind, id] of [["audioinput", "mic-b"], ["videoinput", "cam-b"], ["audiooutput", "speaker-b"]]) {
    assert.equal(await switchDeviceWithDefaultRollback(room, kind, id, () => true), false);
  }
  assert.deepEqual(room.options, { audioCaptureDefaults: { deviceId: "mic-a" }, videoCaptureDefaults: { deviceId: { exact: "cam-a" } }, audioOutput: { deviceId: "speaker-a" } });
});

test("SDK successful constraint remains; late rejected old room does not mutate", async () => {
  const room = {
    getActiveDevice() { return undefined; },
    options: { audioCaptureDefaults: { deviceId: "mic-a" } },
    async switchActiveDevice(_kind, id) { this.options.audioCaptureDefaults.deviceId = { exact: id }; return true; },
  };
  assert.equal(await switchDeviceWithDefaultRollback(room, "audioinput", "mic-b", () => true), true);
  assert.deepEqual(room.options.audioCaptureDefaults.deviceId, { exact: "mic-b" });
  room.switchActiveDevice = async () => { room.options.audioCaptureDefaults.deviceId = "old-in-flight"; throw Error("leave"); };
  await assert.rejects(switchDeviceWithDefaultRollback(room, "audioinput", "mic-c", () => false));
  assert.equal(room.options.audioCaptureDefaults.deviceId, "old-in-flight");
});

test("failure tries known previous active device once and preserves original defaults", async () => {
  const calls = [];
  const room = {
    options: { audioCaptureDefaults: { deviceId: "default" } },
    getActiveDevice() { return "mic-a"; },
    async switchActiveDevice(_kind, id) {
      calls.push(id);
      this.options.audioCaptureDefaults.deviceId = { exact: id };
      return id === "mic-a";
    },
  };
  assert.equal(await switchDeviceWithDefaultRollback(room, "audioinput", "mic-b", () => true), false);
  assert.deepEqual(calls, ["mic-b", "mic-a"]);
  assert.equal(room.options.audioCaptureDefaults.deviceId, "default");
});

test("after leave, switch failure never retries capture", async () => {
  let active = true;
  const calls = [];
  const room = {
    options: { videoCaptureDefaults: { deviceId: "cam-a" } },
    getActiveDevice() { return "cam-a"; },
    async switchActiveDevice(_kind, id) { calls.push(id); active = false; return false; },
  };
  assert.equal(await switchDeviceWithDefaultRollback(room, "videoinput", "cam-b", () => active), false);
  assert.deepEqual(calls, ["cam-b"]);
});
