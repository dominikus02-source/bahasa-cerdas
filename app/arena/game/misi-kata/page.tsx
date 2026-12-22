"use client";
import { useEffect, useRef, useState } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { gameSocket } from "@/lib/game/socket";
import { paint, type Mission, type Player } from "@/lib/game/misi-taman";
import { createWorld } from "@/lib/game/misi-webgl";
import { wings } from "@/lib/game/misi-ruang";
import styles from "./taman.module.css";

function sharedHunt(state: Mission | null) {
  return (
    new Set(state?.tiles.map((t) => t.by).filter((n) => n !== null)).size >= 2
  );
}
function Garden({
  state,
  take,
}: {
  state: Mission | null;
  take: (i: number) => void;
}) {
  const view = useRef<HTMLCanvasElement>(null);
  const world = useRef<ReturnType<typeof createWorld>>(null);
  const [explore, setExplore] = useState({ name: "", count: 0 });
  const visited = useRef(new Set<string>());
  const location = useRef("");
  const current = useRef(state);
  useEffect(() => {
    const surface = view.current!;
    function fallback() {
      world.current?.dispose();
      world.current = null;
      surface.hidden = true;
      if (ref.current) delete ref.current.dataset.ready;
    }
    try {
      world.current = createWorld(surface);
      surface.hidden = !world.current;
    } catch {
      fallback();
    }
    surface.addEventListener("webglcontextlost", fallback);
    return () => {
      surface.removeEventListener("webglcontextlost", fallback);
      world.current?.dispose();
      world.current = null;
    };
  }, []);
  const positionsRef = useRef<Player[]>(state?.players || []);
  const nearestRef = useRef(-1);
  const [target, setTarget] = useState(-1);
  const [syncPlayers] = useState(() => (list: Player[]) => {
    positionsRef.current = list;
    const mission = current.current;
    const me = list.find((p) => p.number === mission?.me);
    if (me && mission?.phase === "hunt") {
      const name =
        wings.find(
          (_, i) =>
            Math.hypot(
              me.x - 5 * Math.sin((i * Math.PI) / 2),
              me.z - 5 * Math.cos((i * Math.PI) / 2),
            ) < 1.48,
        ) || "";
      if (name !== location.current) {
        location.current = name;
        if (name) visited.current.add(name);
        setExplore({ name, count: visited.current.size });
      }
    }
    const idx =
      mission?.phase === "hunt" && me
        ? mission.tiles.findIndex(
            (t) => t.by === null && Math.hypot(t.x - me.x, t.z - me.z) <= 1.6,
          )
        : -1;
    if (nearestRef.current !== idx) {
      nearestRef.current = idx;
      setTarget(idx);
    }
  });
  useEffect(() => {
    if (
      state?.code !== current.current?.code ||
      (state?.round === 0 && current.current?.round === 2)
    ) {
      visited.current.clear();
      location.current = "reset";
    }
    current.current = state;
    syncPlayers(state?.players || []);
  }, [state, syncPlayers]);
  const ref = useRef<HTMLCanvasElement>(null),
    stick = useRef<HTMLDivElement>(null);
  const hunting = state?.phase === "hunt";
  useEffect(() => {
    const canvas = ref.current!;
    const socket = gameSocket.getSocket();
    socket?.on("mk:pos", syncPlayers);
    const keys = new Set<string>();
    let drawn: Player[] | undefined,
      angle = NaN,
      pitch = NaN;
    let yaw = 0,
      tilt = 0,
      frame = 0,
      last = 0,
      sent = 0,
      touchX = 0,
      touchY = 0,
      drag = -1,
      joystick = -1,
      px = 0,
      py = 0,
      moving = false;
    const eye = { x: 0, z: 0 };
    const down = (e: KeyboardEvent) => {
      if (e.repeat) return;
      keys.add(e.code);
      if (e.code === "KeyE" && nearestRef.current >= 0)
        take(nearestRef.current);
    };
    const up = (e: KeyboardEvent) => keys.delete(e.code);
    const clear = () => {
      keys.clear();
      drag = joystick = -1;
      touchX = touchY = 0;
      if (stick.current) stick.current.style.transform = "none";
      socket?.emit("mk:move", 0, 0);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId === drag) {
        yaw += (e.clientX - px) * 0.007;
        tilt = Math.max(-0.2, Math.min(0.2, tilt + (e.clientY - py) * 0.002));
        px = e.clientX;
        py = e.clientY;
      }
      if (e.pointerId === joystick && stick.current) {
        const box = stick.current.parentElement!.getBoundingClientRect(),
          a = e.clientX - box.left - box.width / 2,
          b = e.clientY - box.top - box.height / 2,
          n = Math.max(31, Math.hypot(a, b));
        touchX = a / n;
        touchY = -b / n;
        stick.current.style.transform =
          "translate(" + touchX * 29 + "px," + -touchY * 29 + "px)";
      }
    };
    const press = (e: PointerEvent) => {
      if (!hunting) return;
      const el = e.currentTarget as HTMLElement;
      el.setPointerCapture(e.pointerId);
      if (el === canvas) {
        drag = e.pointerId;
        px = e.clientX;
        py = e.clientY;
      } else {
        joystick = e.pointerId;
        move(e);
      }
    };
    const release = (e: PointerEvent) => {
      if (e.pointerId === drag) drag = -1;
      if (e.pointerId === joystick) {
        joystick = -1;
        touchX = touchY = 0;
        if (stick.current) stick.current.style.transform = "none";
      }
    };
    function render(time: number) {
      frame = requestAnimationFrame(render);
      if (time - last < 30) return;
      const dt = Math.min(0.06, (time - last) / 1000);
      last = time;
      const scale = Math.min(
        1.5,
        window.devicePixelRatio,
        1120 / Math.max(canvas.clientWidth, canvas.clientHeight),
      );
      const w = Math.round(canvas.clientWidth * scale),
        h = Math.round(canvas.clientHeight * scale);
      if (!w || !h) return;
      const resize = canvas.width !== w || canvas.height !== h;
      if (resize) {
        canvas.width = w;
        canvas.height = h;
      }
      if (!hunting && !resize && canvas.dataset.ready) return;
      canvas.dataset.ready = "true";
      const state = current.current;
      const positions = positionsRef.current;
      const me = positions.find((p) => p.number === state?.me);
      if (me) {
        eye.x += (me.x - eye.x) * 0.55;
        eye.z += (me.z - eye.z) * 0.55;
      }
      if (hunting && state && me) {
        const key = (s: string) => Number(keys.has(s));
        yaw += (key("ArrowRight") - key("ArrowLeft")) * dt * 2.6;
        const a = touchX + key("KeyD") - key("KeyA"),
          b =
            touchY +
            key("KeyW") -
            key("KeyS") +
            key("ArrowUp") -
            key("ArrowDown");
        if ((a || b) && time - sent >= 65) {
          socket?.volatile.emit(
            "mk:move",
            a * Math.cos(yaw) + b * Math.sin(yaw),
            b * Math.cos(yaw) - a * Math.sin(yaw),
          );
          sent = time;
          moving = true;
        } else if (!a && !b && moving) {
          socket?.emit("mk:move", 0, 0);
          moving = false;
        }
      }
      if (world.current) {
        const ok = world.current.render(
          canvas,
          eye,
          yaw,
          tilt,
          state?.tiles || [],
          positions.filter((p) => p.number !== state?.me),
          time,
          dt,
          state?.round,
          sharedHunt(state),
        );
        if (ok) return;
      }
      if (
        !resize &&
        positions === drawn &&
        angle === yaw &&
        pitch === tilt &&
        me &&
        Math.hypot(me.x - eye.x, me.z - eye.z) < 0.003
      )
        return;
      drawn = positions;
      angle = yaw;
      pitch = tilt;
      paint(
        canvas,
        eye,
        yaw,
        tilt,
        state?.tiles || [],
        positions.filter((p) => p.number !== state?.me),
        hunting,
        state?.round,
      );
    }
    delete canvas.dataset.ready;
    frame = requestAnimationFrame(render);
    const pad = stick.current?.parentElement;
    if (hunting) {
      canvas.addEventListener("pointerdown", press);
      pad?.addEventListener("pointerdown", press);
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", release);
      window.addEventListener("pointercancel", release);
      window.addEventListener("keydown", down);
      window.addEventListener("keyup", up);
      window.addEventListener("blur", clear);
    }
    return () => {
      cancelAnimationFrame(frame);
      socket?.off("mk:pos", syncPlayers);
      if (hunting) clear();
      canvas.removeEventListener("pointerdown", press);
      pad?.removeEventListener("pointerdown", press);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
    };
  }, [hunting, take, syncPlayers]);
  const tile = state?.tiles[target];
  return (
    <>
      <canvas className={styles.world} ref={view} aria-hidden="true" />
      <canvas
        className={styles.world}
        ref={ref}
        aria-label={
          state?.round
            ? "Kepulauan Aksara. Geser untuk melihat sekeliling."
            : "Taman Pustaka. Geser untuk melihat sekeliling."
        }
      />
      {hunting && (
        <>
          {explore.count > 0 && (
            <div aria-live="polite" className={styles.trail}>
              {explore.name && explore.name + " · "}
              {explore.count === 4
                ? "Jelajah tuntas"
                : explore.count + "/4 lokasi"}
            </div>
          )}
          <div className={styles.pad} aria-label="Tuas gerak">
            <div ref={stick} />
          </div>
          <div className={styles.pick}>
            <Button
              size="lg"
              variant={tile && tile.by === null ? "primary" : "secondary"}
              disabled={!tile || tile.by !== null}
              onClick={() => take(target)}
            >
              {tile && tile.by === null
                ? "Ambil " + tile.letter
                : "Dekati huruf"}
            </Button>
          </div>
        </>
      )}
    </>
  );
}

export default function MisiKata() {
  const [state, setState] = useState<Mission | null>(null),
    [code, setCode] = useState(""),
    [message, show] = useState(""),
    [online, setOnline] = useState(false),
    [busy, setBusy] = useState(false);
  const room = useRef(""),
    rev = useRef(0);
  useEffect(() => {
    const socket = gameSocket.connect();
    const connected = () => {
      setOnline(true);
      show("");
      if (room.current) socket?.emit("mk:join", room.current);
    };
    const disconnected = () => {
      setOnline(false);
      setBusy(false);
      show("Sambungan terputus. Mencoba lagi…");
    };
    const off = gameSocket.onGagalSambung(() =>
      show("Tidak tersambung. Periksa koneksi dan akun sekolahmu."),
    );
    if (socket?.connected) connected();
    socket
      ?.on("connect", connected)
      .on("disconnect", disconnected)
      .on("mk:state", (s: Mission) => {
        room.current = s.code;
        rev.current = s.revision;
        setState(s);
        show("");
        setBusy(false);
      })
      .on("mk:hint", show)
      .on("mk:error", (s: string) => {
        room.current = "";
        setState(null);
        show(s);
        setBusy(false);
      });
    return () => {
      off();
      if (socket?.connected) socket.emit("mk:leave");
      socket
        ?.off("connect", connected)
        .off("disconnect", disconnected)
        .off("mk:state")
        .off("mk:error")
        .off("mk:hint");
      gameSocket.disconnect();
    };
  }, []);
  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => {
      setBusy(false);
      show("Ruang belum merespons. Coba lagi.");
    }, 8000);
    return () => clearTimeout(timer);
  }, [busy]);
  const join = (key: string) => {
    setBusy(true);
    show("");
    gameSocket.getSocket()?.emit("mk:join", key);
  };
  const action = (name: string, i?: number) => {
    if (online) gameSocket.getSocket()?.emit("mk:act", rev.current, name, i);
  };
  const [take] = useState(() => (i: number) => {
    const socket = gameSocket.getSocket();
    if (socket?.connected) socket.emit("mk:act", rev.current, "take", i);
  });
  const count = state?.players.filter((p) => p.online).length || 0;
  const host = state?.me === state?.host;
  const hunt = state?.phase === "hunt";
  const letters = state?.order.map((i) => state.tiles[i].letter).join("") || "";
  return (
    <div className={"game-fullscreen " + styles.scene}>
      <Garden state={state} take={take} />
      <header>
        <a
          href="/arena/game"
          onClick={() => gameSocket.getSocket()?.emit("mk:leave")}
          className={buttonClass({ variant: "secondary", size: "sm" })}
        >
          Keluar
        </a>
        {state && (
          <span>
            {state.code} · P{state.me} · {count}/4
          </span>
        )}
      </header>
      {message && (
        <div role="status" className={styles.status}>
          {message}{" "}
          {!online && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => location.reload()}
            >
              Muat ulang
            </Button>
          )}
        </div>
      )}
      {hunt && state ? (
        <div className={styles.clue}>
          <small>
            {state.round === 0 ? "Misi" : state.round === 1 ? "Pulau" : "Senja"}{" "}
            {state.round + 1}/3 ·{" "}
            {state.tiles.filter((t) => t.by !== null).length}/
            {state.tiles.length} huruf
          </small>
          <strong>{state.clue}</strong>
          {state.round > 0 && (
            <small>
              {sharedHunt(state)
                ? "Tantangan tim tuntas"
                : "Opsional · Ambil huruf bergantian"}
            </small>
          )}
        </div>
      ) : (
        <section className={styles.overlay}>
          <Card variant="surface" className={styles.panel}>
            {!state ? (
              <>
                <small>TAMAN PUSTAKA · 2–4 PEMAIN</small>
                <h1>Misi Kata</h1>
                <p>
                  Jelajahi taman dan pulau, lalu susun kata bersama dalam tiga
                  misi.
                </p>
                <Button
                  variant="primary"
                  disabled={!online || busy}
                  onClick={() => join("")}
                >
                  {online ? "Buat ruang" : "Menyambungkan…"}
                </Button>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (online && !busy && code.length === 6) join(code);
                  }}
                >
                  <Input
                    variant="bc"
                    aria-label="Kode ruang"
                    placeholder="Kode 6 angka"
                    inputMode="numeric"
                    value={code}
                    onChange={(e) =>
                      setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                  />
                  <Button
                    variant="secondary"
                    disabled={!online || busy || code.length !== 6}
                  >
                    Gabung
                  </Button>
                </form>
              </>
            ) : state.phase === "wait" ? (
              <>
                <small>BAGIKAN KODE RUANG</small>
                <h1>{state.code}</h1>
                <strong>{count} dari 4 pemain siap</strong>
                <p>
                  Susun kata pertama untuk membuka portal ke Kepulauan Aksara.
                  Geser layar untuk melihat sekitar. Gerakkan tuas ke titik
                  kuning, lalu ketuk Ambil.
                </p>
                <p>
                  Di komputer, gunakan WASD untuk bergerak, panah kiri dan kanan
                  untuk menoleh, serta E untuk mengambil.
                </p>
                {host ? (
                  <Button
                    variant="primary"
                    disabled={!online || count < 2}
                    onClick={() => action("start")}
                  >
                    {count < 2 ? "Menunggu teman…" : "Mulai misi"}
                  </Button>
                ) : (
                  <p>Menunggu pemandu memulai misi.</p>
                )}
              </>
            ) : state.phase === "spell" ? (
              <>
                <small>MISI {state.round + 1}/3 · PAPAN TIM</small>
                <h2>{state.clue}</h2>
                <p>Ketuk huruf secara berurutan bersama teman.</p>
                <strong aria-live="polite">
                  {letters.padEnd(state.tiles.length, "·").split("").join(" ")}
                </strong>
                <div className={styles.tiles}>
                  {state.tiles.map((t, i) => (
                    <Button
                      key={i}
                      variant="secondary"
                      disabled={!online || state.order.includes(i)}
                      onClick={() => action("spell", i)}
                    >
                      {t.letter}
                    </Button>
                  ))}
                </div>
                {state.notice && <p role="status">{state.notice}</p>}
                <Button
                  variant="ghost"
                  disabled={!online || !state.order.length}
                  onClick={() => action("undo")}
                >
                  Batalkan huruf terakhir
                </Button>
              </>
            ) : (
              <>
                <small>
                  {state.round === 2 ? "TIGA MISI TUNTAS" : "JAWABAN TEPAT"}
                </small>
                <h1>{letters}</h1>
                <p>{state.fact}</p>
                {state.round === 0 ? (
                  <p>
                    Portal ke Kepulauan Aksara terbuka! Coba ambil huruf
                    bergantian dengan teman.
                  </p>
                ) : sharedHunt(state) ? (
                  <p>
                    Tantangan tim tuntas. Kalian berbagi tugas mengumpulkan
                    huruf.
                  </p>
                ) : null}
                {host ? (
                  <Button
                    variant="primary"
                    disabled={!online || count < 2}
                    onClick={() => action("next")}
                  >
                    {count < 2
                      ? "Menunggu teman…"
                      : state.round === 2
                        ? "Main lagi"
                        : state.round === 0
                          ? "Masuk portal"
                          : "Jelajah senja"}
                  </Button>
                ) : (
                  <p>Menunggu pemandu melanjutkan.</p>
                )}
              </>
            )}
          </Card>
        </section>
      )}
    </div>
  );
}
