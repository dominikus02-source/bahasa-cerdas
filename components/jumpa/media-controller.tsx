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
  LocalVideoTrack,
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
import { changeCamera } from "./media-errors";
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


/**
 * Perubahan default publikasi tidak mengubah batas pengirim WebRTC yang sudah
 * berjalan. Ubah hanya bitrate dan fps kamera, tanpa mengaktifkan lapisan
 * simulcast yang dijeda oleh Dynacast.
 */
async function applyLiveCameraLimits(sender: RTCRtpSender, pub: PublishPolicy) {
  const params = sender.getParameters();
  if (!params.encodings?.length) return;
  const layers = [...pub.layers, pub.capture];
  let needsUpdate = false;
  params.encodings.forEach((encoding, index) => {
    const layerIndex = Math.max(0, layers.length - params.encodings.length + index);
    const layer = layers[layerIndex];
    // Firefox dapat memakai cap sentinel untuk layer simulcast yang dijeda.
    if (encoding.active === false && (encoding.maxBitrate ?? Infinity) <= 10) return;
    if (encoding.maxBitrate === layer.maxBitrate && encoding.maxFramerate === layer.fps) return;
    needsUpdate = true;
    encoding.maxBitrate = layer.maxBitrate;
    encoding.maxFramerate = layer.fps;
  });
  if (needsUpdate) await sender.setParameters(params);
}

async function adjustCameraQuality(room: Room, prefs: JumpaMediaPrefs, pub: PublishPolicy) {
  Object.assign(room.options.publishDefaults ?? {}, publishDefaults(pub));
  const capture = captureOptions(pub, prefs);
  Object.assign(room.options.videoCaptureDefaults ?? {}, capture);
  const lp = room.localParticipant;
  const camera = lp.getTrackPublication(Track.Source.Camera)?.track;
  if (!lp.isCameraEnabled || !(camera instanceof LocalVideoTrack)) return;
  const { width, height } = camera.mediaStreamTrack.getSettings();
  // Auto ↔ Hemat pada HP sama-sama 360p. Jangan membuka ulang kamera
  // bila cukup menurunkan batas fps dan bitrate pada pengirim aktif.
  if (width !== pub.capture.width || height !== pub.capture.height) {
    await camera.restartTrack(capture);
  }
  await syncCurrentCameraSender(room, pub);
}

async function syncCurrentCameraSender(room: Room, pub: PublishPolicy) {
  const lp = room.localParticipant;
  const camera = lp.getTrackPublication(Track.Source.Camera)?.track;
  if (!lp.isCameraEnabled || !(camera instanceof LocalVideoTrack)) return;
  const activeSender = () => lp.isCameraEnabled && lp.getTrackPublication(Track.Source.Camera)?.track === camera
    ? camera.sender
    : undefined;
  const sender = activeSender();
  if (!sender) return;
  try {
    await applyLiveCameraLimits(sender, pub);
  } catch (error) {
    // Negosiasi atau pembaruan Dynacast dapat membuat parameter sebelumnya
    // kedaluwarsa; coba dengan snapshot baru hanya jika kamera masih sama.
    if (!(error instanceof DOMException) || !["InvalidStateError", "InvalidModificationError"].includes(error.name) || activeSender() !== sender) throw error;
    await applyLiveCameraLimits(sender, pub);
  }
}

export function MediaProvider({ initial, device, tier, children }: { initial: JumpaMediaPrefs; device: DeviceClass; tier: JumpaTierView; children: ReactNode }) {
  const room = useRoomContext();
  const { toast } = useJumpa();
  const [prefs, setPrefs] = useState(initial);
  const confirmed = useRef(initial.devices);
  const confirmedNoise = useRef(initial.noiseSuppression);
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const deviceQueue = useRef<Promise<void>>(Promise.resolve());
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const { quality } = useConnectionQualityIndicator({ participant: room.localParticipant });
  const [degraded, setDegraded] = useState(false);
  const cameraQualityQueue = useRef<Promise<void>>(Promise.resolve());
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

  // A full LiveKit reconnect can republish with the previous publication's
  // saved encodings. Apply the current preference to the resulting sender,
  // without reopening capture, touching a muted camera or touching screens.
  useEffect(() => {
    let disposed = false;
    const onReconnected = () => {
      cameraQualityQueue.current = cameraQualityQueue.current.catch(() => undefined).then(() => {
        if (disposed) return;
        const current = prefsRef.current;
        return syncCurrentCameraSender(room, publishPolicy(current.quality, device, tier.maxCameraHeight, tier.maxScreenHeight));
      });
      void cameraQualityQueue.current.catch(() => {
        if (!disposed && room.localParticipant.isCameraEnabled) {
          toast("Kualitas kamera belum dipulihkan. Pilih lagi di Pengaturan.", "warn");
        }
      });
    };
    room.on(RoomEvent.Reconnected, onReconnected);
    return () => {
      disposed = true;
      room.off(RoomEvent.Reconnected, onReconnected);
    };
  }, [room, device, tier.maxCameraHeight, tier.maxScreenHeight, toast]);

  const applyPrefs = useCallback(
    (patch: Partial<JumpaMediaPrefs>) => {
      const prev = prefsRef.current;
      const next = { ...prev, ...patch, devices: { ...prev.devices, ...(patch.devices ?? {}) } };
      prefsRef.current = next;
      setPrefs(next);
      // Keep the selector responsive, but only persist a confirmed device.
      const { devices, noiseSuppression, ...other } = patch;
      if (Object.keys(other).length) writeMediaPrefs(other);
      if (devices) {
        for (const kind of ["videoinput", "audioinput", "audiooutput"] as const) {
          const id = devices[kind];
          if (!id || id === prev.devices[kind]) continue;
          const task = async () => {
            if (!active.current || prefsRef.current.devices[kind] !== id) return;
            try {
              if (!(await room.switchActiveDevice(kind, id))) throw new Error("Perangkat belum aktif");
              if (!active.current) return;
              confirmed.current = { ...confirmed.current, [kind]: id };
              writeMediaPrefs({ devices: confirmed.current });
            } catch {
              const latest = prefsRef.current;
              if (!active.current || latest.devices[kind] !== id) return;
              const restored = { ...latest, devices: { ...latest.devices, [kind]: confirmed.current[kind] } };
              prefsRef.current = restored;
              setPrefs(restored);
              toast("Perangkat belum bisa digunakan. Periksa sambungan lalu pilih lagi.", "warn");
            }
          };
          deviceQueue.current = deviceQueue.current.then(task, task);
        }
      }
      const lp = room.localParticipant;
      // Resolve the active microphone inside the same queue as device changes.
      if (noiseSuppression !== undefined && noiseSuppression !== prev.noiseSuppression) {
        const applyNoise = async () => {
          if (!active.current || prefsRef.current.noiseSuppression !== noiseSuppression) return;
          try {
            const mic = lp.getTrackPublication(Track.Source.Microphone)?.track;
            if (lp.isMicrophoneEnabled && mic && "restartTrack" in mic) {
              await mic.restartTrack({ deviceId: confirmed.current.audioinput, echoCancellation: true, autoGainControl: true, noiseSuppression });
            }
            if (!active.current) return;
            room.options.audioCaptureDefaults = { ...room.options.audioCaptureDefaults, noiseSuppression };
            confirmedNoise.current = noiseSuppression;
            writeMediaPrefs({ noiseSuppression });
          } catch {
            const latest = prefsRef.current;
            if (!active.current || latest.noiseSuppression !== noiseSuppression) return;
            const restored = { ...latest, noiseSuppression: confirmedNoise.current };
            prefsRef.current = restored;
            setPrefs(restored);
            toast("Peredam bising belum berubah. Coba lagi.", "warn");
          }
        };
        deviceQueue.current = deviceQueue.current.then(applyNoise, applyNoise);
      }
      void (async () => {
        try {
          if (patch.quality !== undefined) {
            cameraQualityQueue.current = cameraQualityQueue.current.catch(() => undefined).then(() => {
              const current = prefsRef.current;
              return adjustCameraQuality(room, current, publishPolicy(current.quality, device, tier.maxCameraHeight, tier.maxScreenHeight));
            });
            await cameraQualityQueue.current;
          }
        } catch {
          toast(patch.quality ? "Kualitas kamera belum berubah. Coba pilih lagi." : "Gagal menerapkan pengaturan. Coba lagi.", "warn");
        }
      })();
    },
    [room, device, tier.maxCameraHeight, tier.maxScreenHeight, toast],
  );

  const update = useCallback(
    (patch: Partial<JumpaMediaPrefs>) => {
      if (patch.audioOnly === true && !prefsRef.current.audioOnly) {
        // Apply unrelated changes independently. Never remember an active camera
        // when leaving audio-only mode or reloading the room.
        const rest = { ...patch };
        delete rest.audioOnly;
        delete rest.camera;
        if (Object.keys(rest).length) applyPrefs(rest);
        void changeCamera(room.localParticipant, false).then((done) => {
          if (!active.current) return;
          if (!done) {
            toast("Tunggu sampai kamera selesai beralih.", "warn");
            return;
          }
          applyPrefs({ audioOnly: true, camera: false });
          toast("Audio saja aktif. Presentasi tetap terlihat.", "ok");
        }).catch(() => active.current && toast("Kamera belum mati. Periksa kamera sebelum melanjutkan.", "warn"));
        return;
      }
      applyPrefs(patch);
    },
    [applyPrefs, room, toast],
  );

  const value = useMemo<MediaCtl>(() => ({ prefs, update, device, recv, degraded, quality, tier, observeVisibleTrack }), [prefs, update, device, recv, degraded, quality, tier, observeVisibleTrack]);
  return <MediaCtx.Provider value={value}>{children}</MediaCtx.Provider>;
}
