import type { JumpaDevicePrefs, JumpaMediaPrefs } from "./media-prefs";
import type { Room } from "livekit-client";

export type MediaDeviceKind = keyof JumpaDevicePrefs;
type Current = () => boolean;

interface PreferenceIO {
  getPrefs: () => JumpaMediaPrefs;
  restore: (patch: Partial<JumpaMediaPrefs>) => void;
  persist: (patch: Partial<JumpaMediaPrefs>) => void;
  warn: (message: string) => void;
}

/** Serialize capture-affecting changes; only persist confirmed device/noise preferences. */
export class MediaChangeQueue {
  private tail: Promise<void> = Promise.resolve();
  private epoch = 0;
  private active = false;
  private devices: JumpaDevicePrefs;
  private noise: boolean;

  constructor(initial: JumpaMediaPrefs) {
    this.devices = { ...initial.devices };
    this.noise = initial.noiseSuppression;
  }

  activate(): () => void {
    const epoch = ++this.epoch;
    this.active = true;
    return () => {
      if (this.epoch === epoch) this.active = false;
    };
  }

  confirmedDevices(): JumpaDevicePrefs {
    return { ...this.devices };
  }

  enqueue(task: (current: Current) => Promise<void>): Promise<void> {
    const epoch = this.epoch;
    const current = () => this.active && this.epoch === epoch;
    const run = async () => { if (current()) await task(current); };
    this.tail = this.tail.then(run, run);
    return this.tail;
  }

  device(kind: MediaDeviceKind, id: string, perform: (current: Current) => Promise<boolean>, io: PreferenceIO): Promise<void> {
    return this.enqueue(async (current) => {
      if (io.getPrefs().devices[kind] !== id) return;
      try {
        if (!(await perform(current))) throw new Error("Perangkat belum aktif");
      } catch {
        if (!current() || io.getPrefs().devices[kind] !== id) return;
        io.restore({ devices: { ...io.getPrefs().devices, [kind]: this.devices[kind] } });
        io.warn("Perangkat belum bisa digunakan. Periksa sambungan lalu pilih lagi.");
        return;
      }
      if (!current()) return;
      // A later choice may already be visible. This still is the last known
      // successful switch and is the fallback if the later attempt fails.
      this.devices = { ...this.devices, [kind]: id };
      io.persist({ devices: this.confirmedDevices() });
    });
  }

  noiseSuppression(value: boolean, perform: (confirmedMic: string | undefined, current: Current) => Promise<void>, io: PreferenceIO): Promise<void> {
    return this.enqueue(async (current) => {
      if (io.getPrefs().noiseSuppression !== value) return;
      try {
        await perform(this.devices.audioinput, current);
      } catch {
        if (!current() || io.getPrefs().noiseSuppression !== value) return;
        io.restore({ noiseSuppression: this.noise });
        io.warn("Peredam bising belum berubah. Coba lagi.");
        return;
      }
      if (!current()) return;
      this.noise = value;
      io.persist({ noiseSuppression: value });
    });
  }
}

/** LiveKit 2.23 restores capture defaults on rejection, but not on false. */
export async function switchDeviceWithDefaultRollback(
  room: Pick<Room, "options" | "switchActiveDevice" | "getActiveDevice">,
  kind: MediaDeviceKind,
  id: string,
  current: Current,
): Promise<boolean> {
  const defaults = room.options;
  const previousActive = room.getActiveDevice(kind);
  const audio = defaults.audioCaptureDefaults?.deviceId;
  const video = defaults.videoCaptureDefaults?.deviceId;
  const output = defaults.audioOutput?.deviceId;
  const rollback = () => {
    if (!current()) return;
    if (kind === "audioinput" && defaults.audioCaptureDefaults) defaults.audioCaptureDefaults.deviceId = audio;
    if (kind === "videoinput" && defaults.videoCaptureDefaults) defaults.videoCaptureDefaults.deviceId = video;
    if (kind === "audiooutput" && defaults.audioOutput) defaults.audioOutput.deviceId = output;
  };
  const recover = async () => {
    if (!current()) return;
    // setDeviceId changes track constraints before attempting a restart. If
    // the previous active device is known, try it once (the SDK does not
    // unmute a muted track). A removed device can still be unavailable.
    if (previousActive && previousActive !== id) {
      try { await room.switchActiveDevice(kind, previousActive); } catch { /* report original failure */ }
    }
    rollback();
  };
  try {
    const success = await room.switchActiveDevice(kind, id);
    if (!success) await recover();
    return success;
  } catch (error) {
    await recover();
    throw error;
  }
}
