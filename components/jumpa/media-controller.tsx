"use client";

/**
 * JUMPA Fase 3 — pengendali media di dalam <LiveKitRoom>:
 *  - menerapkan Pengaturan (perangkat, kualitas, audio saja, peredam bising)
 *    ke ruang yang sedang berjalan;
 *  - membatasi kualitas langganan video peserta lain (Hemat Data / koneksi
 *    lemah) dan berhenti berlangganan video kamera di mode audio saja;
 *  - memantau kualitas koneksi sendiri: Buruk ≥ 6 dtk di mode Otomatis →
 *    turunkan kualitas terima & jumlah video; pulih setelah Baik ≥ 30 dtk.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useConnectionQualityIndicator, useRoomContext } from "@livekit/components-react";
import {
  AudioPresets,
  ConnectionQuality,
  RoomEvent,
  Track,
  VideoPreset,
  VideoQuality,
  type RemoteTrack,
  type RemoteTrackPublication,
  type Room,
  type RoomOptions,
  type TrackPublishDefaults,
  type VideoCaptureOptions,
} from "livekit-client";
import type { JumpaTierView } from "@/lib/jumpa/tiers";
import { publishPolicy, receivePolicy, type DeviceClass, type PublishPolicy, type ReceivePolicy } from "./media-policy";
import { writeMediaPrefs, type JumpaMediaPrefs } from "./media-prefs";
import { VisibleTracks, shouldReceiveTrack, observeVisibleTrack as observeTile } from "./visible-subscriptions";
import { useJumpa } from "./room-controller";

export function captureOptions(pub: PublishPolicy, prefs: JumpaMediaPrefs): VideoCaptureOptions {
  return {
    resolution: { width: pub.capture.width, height: pub.capture.height, frameRate: pub.capture.fps },
    deviceId: prefs.devices.videoinput,
    facingMode: "user",
  };
}

export function publishDefaults(pub: PublishPolicy): TrackPublishDefaults {
  return {
    simulcast: true,
    videoCodec: pub.codec,
    videoEncoding: { maxBitrate: pub.capture.maxBitrate, maxFramerate: pub.capture.fps },
    videoSimulcastLayers: pub.layers.map((l) => new VideoPreset(l.width, l.height, l.maxBitrate, l.fps)),
    screenShareEncoding: { maxBitrate: pub.screen.maxBitrate, maxFramerate: pub.screen.fps },
    audioPreset: pub.audio === "speech" ? AudioPresets.speech : AudioPresets.music,
    dtx: true,
    red: true,
    stopMicTrackOnMute: true,
  };
}

/** Opsi ruang awal dari pilihan pengguna + perangkat + paket ruang. */
export function buildRoomOptions(prefs: JumpaMediaPrefs, device: DeviceClass, tier: JumpaTierView): RoomOptions {
  const pub = publishPolicy(prefs.quality, device, tier.maxCameraHeight, tier.maxScreenHeight);
  const recv = receivePolicy(prefs.quality, device);
  return {
    adaptiveStream: { pixelDensity: recv.pixelDensity },
    dynacast: true,
    disconnectOnPageLeave: true,
    videoCaptureDefaults: captureOptions(pub, prefs),
    audioCaptureDefaults: {
      deviceId: prefs.devices.audioinput,
      echoCancellation: true,
      noiseSuppression: prefs.noiseSuppression,
      autoGainControl: true,
    },
    audioOutput: prefs.devices.audiooutput ? { deviceId: prefs.devices.audiooutput } : undefined,
    publishDefaults: publishDefaults(pub),
  };
}

interface MediaCtl {
  prefs: JumpaMediaPrefs;
  update: (patch: Partial<JumpaMediaPrefs>) => void;
  device: DeviceClass;
  recv: ReceivePolicy;
  degraded: boolean;
  quality: ConnectionQuality;
  tier: JumpaTierView;
  observeVisibleTrack: (sid: string, element: HTMLElement) => () => void;
}

const MediaCtx = createContext<MediaCtl | null>(null);

export function useMedia(): MediaCtl {
  const v = useContext(MediaCtx);
  if (!v) throw new Error("useMedia di luar MediaProvider");
  return v;
}

/** Seperti useMedia, tetapi null di luar MediaProvider (mis. tile pratinjau). */
export function useMediaOptional(): MediaCtl | null {
  return useContext(MediaCtx);
}

const REMOTE_Q = { low: VideoQuality.LOW, medium: VideoQuality.MEDIUM } as const;


async function adjustCameraQuality(room: Room, prefs: JumpaMediaPrefs, pub: PublishPolicy) {
  // Opsi ruang dipakai bersama LocalParticipant (objek yang sama).
  Object.assign(room.options.publishDefaults ?? {}, publishDefaults(pub));
  Object.assign(room.options.videoCaptureDefaults ?? {}, captureOptions(pub, prefs));
  const lp = room.localParticipant;
  const cam = lp.getTrackPublication(Track.Source.Camera);
  // Keep the publication and its mute state: quality changes must never
  // republish a camera that the participant has just switched off.
  if (lp.isCameraEnabled && cam?.track && "restartTrack" in cam.track) {
    await cam.track.restartTrack(captureOptions(pub, prefs));
  }
}

export function MediaProvider({ initial, device, tier, children }: { initial: JumpaMediaPrefs; device: DeviceClass; tier: JumpaTierView; children: ReactNode }) {
  const room = useRoomContext();
  const { toast } = useJumpa();
  const [prefs, setPrefs] = useState(initial);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const { quality } = useConnectionQualityIndicator({ participant: room.localParticipant });
  const [degraded, setDegraded] = useState(false);
  const refreshSubscriptions = useRef<() => void>(() => undefined);
  const [visibleTracks] = useState(() => new VisibleTracks(() => refreshSubscriptions.current()));
  const observeVisibleTrack = useCallback((sid: string, element: HTMLElement) => observeTile(visibleTracks, sid, element), [visibleTracks]);

  // Perubahan Poor ↔ Lost atau Good ↔ Excellent tidak mereset timer.
  const weakSignal = quality === ConnectionQuality.Poor || quality === ConnectionQuality.Lost;
  const stableSignal = quality === ConnectionQuality.Good || quality === ConnectionQuality.Excellent;
  // Koneksi lemah di mode Otomatis → turunkan kualitas terima sementara.
  useEffect(() => {
    if (prefs.quality !== "auto") {
      setDegraded(false);
      return;
    }
    if (weakSignal && !degraded) {
      const t = setTimeout(() => {
        setDegraded(true);
        toast("Koneksi lemah, kualitas video diturunkan.", "warn");
      }, 6000);
      return () => clearTimeout(t);
    }
    if (stableSignal && degraded) {
      const t = setTimeout(() => {
        setDegraded(false);
        toast("Koneksi pulih, kualitas video normal.", "ok");
      }, 30000);
      return () => clearTimeout(t);
    }
  }, [weakSignal, stableSignal, degraded, prefs.quality, toast]);

  const recv = useMemo(() => receivePolicy(prefs.quality, device, degraded), [prefs.quality, device, degraded]);

  // LiveKit menyesuaikan kiriman pada jaringan lemah. Jangan restart kamera
  // otomatis ketika koneksi naik-turun: pergantian perangkat capture bisa
  // memotong video yang sedang dikirim. Perubahan kualitas manual tetap berlaku.

  // Jangan menerima semua kamera lalu menyembunyikannya. Mulai tanpa
  // autoSubscribe; hanya tile yang terlihat berlangganan video. Suara tetap aktif.
  useEffect(() => {
    const run = () => {
      const pageVisible = document.visibilityState !== "hidden";
      for (const participant of room.remoteParticipants.values()) {
        const screenVisible = [...participant.videoTrackPublications.values()].some((pub) => pub.source === Track.Source.ScreenShare && visibleTracks.has(pub.trackSid));
        for (const pub of participant.trackPublications.values()) {
          const wanted = shouldReceiveTrack({ kind: pub.kind, source: pub.source, visible: visibleTracks.has(pub.trackSid), screenVisible, audioOnly: prefs.audioOnly, pageVisible });
          // isDesired juga mencakup permintaan yang masih dalam perjalanan.
          if (pub.isDesired !== wanted) pub.setSubscribed(wanted);
          // Hemat kamera saja. Adaptive Stream tetap menyesuaikan layar
          // dengan ukuran panggung agar teks presentasi tidak dipaksa buram.
          if (wanted && pub.kind === Track.Kind.Video && pub.source === Track.Source.Camera) {
            pub.setVideoQuality(recv.remoteQuality ? REMOTE_Q[recv.remoteQuality] : VideoQuality.HIGH);
          }
        }
      }
    };
    // Perpindahan halaman menyalakan/mematikan beberapa tile dalam satu
    // giliran. Gabungkan notifikasi tersebut agar tidak memindai semua track
    // dan mengirim perubahan langganan untuk setiap tile secara terpisah.
    let queued: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      if (queued !== undefined) return;
      queued = setTimeout(() => {
        queued = undefined;
        run();
      }, 0);
    };
    refreshSubscriptions.current = schedule;
    run();
    const onPublished = (_pub: RemoteTrackPublication) => schedule();
    const onSubscribed = (_track: RemoteTrack, _pub: RemoteTrackPublication) => schedule();
    room.on(RoomEvent.TrackPublished, onPublished);
    room.on(RoomEvent.TrackSubscribed, onSubscribed);
    room.on(RoomEvent.Connected, schedule);
    room.on(RoomEvent.Reconnected, schedule);
    document.addEventListener("visibilitychange", schedule);
    return () => {
      if (queued !== undefined) clearTimeout(queued);
      refreshSubscriptions.current = () => undefined;
      room.off(RoomEvent.TrackPublished, onPublished);
      room.off(RoomEvent.TrackSubscribed, onSubscribed);
      room.off(RoomEvent.Connected, schedule);
      room.off(RoomEvent.Reconnected, schedule);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [room, prefs.audioOnly, recv.remoteQuality, visibleTracks]);

  const update = useCallback(
    (patch: Partial<JumpaMediaPrefs>) => {
      const prev = prefsRef.current;
      const next = { ...prev, ...patch, devices: { ...prev.devices, ...(patch.devices ?? {}) } };
      prefsRef.current = next;
      setPrefs(next);
      writeMediaPrefs(patch);
      const lp = room.localParticipant;
      void (async () => {
        try {
          for (const kind of ["videoinput", "audioinput", "audiooutput"] as const) {
            const id = next.devices[kind];
            if (id && id !== prev.devices[kind]) await room.switchActiveDevice(kind, id);
          }
          if (patch.noiseSuppression !== undefined && patch.noiseSuppression !== prev.noiseSuppression) {
            const mic = lp.getTrackPublication(Track.Source.Microphone)?.track;
            if (mic && "restartTrack" in mic) {
              await mic.restartTrack({ deviceId: next.devices.audioinput, echoCancellation: true, autoGainControl: true, noiseSuppression: next.noiseSuppression });
            }
          }
          if (patch.audioOnly !== undefined && patch.audioOnly !== prev.audioOnly) {
            if (next.audioOnly) {
              if (lp.isCameraEnabled) await lp.setCameraEnabled(false);
              toast("Mode audio saja aktif.", "ok");
            }
          }
          if (patch.quality !== undefined && patch.quality !== prev.quality) {
            await adjustCameraQuality(room, next, publishPolicy(next.quality, device, tier.maxCameraHeight, tier.maxScreenHeight));
          }
        } catch {
          toast("Gagal menerapkan pengaturan. Coba lagi.", "warn");
        }
      })();
    },
    [room, device, tier.maxCameraHeight, tier.maxScreenHeight, toast],
  );

  const value = useMemo<MediaCtl>(() => ({ prefs, update, device, recv, degraded, quality, tier, observeVisibleTrack }), [prefs, update, device, recv, degraded, quality, tier, observeVisibleTrack]);
  return <MediaCtx.Provider value={value}>{children}</MediaCtx.Provider>;
}
