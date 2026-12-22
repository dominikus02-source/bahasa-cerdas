import { randomInt } from "node:crypto";
import type { Socket } from "socket.io";

const bank = [
  [
    "Buku untuk mencari arti kata",
    "KAMUS",
    "Kamus memuat kata dan penjelasan maknanya.",
  ],
  [
    "Cerita rekaan dengan tokoh binatang yang berperilaku seperti manusia",
    "FABEL",
    "Tokoh binatang dalam fabel dapat berbicara dan memberi teladan.",
  ],
  [
    "Persamaan bunyi pada akhir larik puisi",
    "RIMA",
    "Contohnya, bunyi akhir pada kata malam dan salam.",
  ],
  [
    "Percakapan antara dua tokoh atau lebih",
    "DIALOG",
    "Dalam naskah drama, dialog memperlihatkan percakapan para tokoh.",
  ],
  [
    "Tanda baca berupa titik dengan ekor yang memisahkan unsur perincian",
    "KOMA",
    "Contoh pemakaian koma dalam perincian adalah apel, jeruk, dan mangga.",
  ],
  [
    "Gagasan pokok sebuah cerita",
    "TEMA",
    "Persahabatan dapat menjadi tema cerita.",
  ],
  [
    "Rangkaian peristiwa dalam cerita",
    "ALUR",
    "Alur menghubungkan peristiwa dari awal hingga akhir cerita.",
  ],
  ["Pelaku dalam cerita", "TOKOH", "Tokoh utama menjadi pusat cerita."],
  [
    "Pesan yang ingin disampaikan pengarang",
    "AMANAT",
    "Amanat dapat tersirat dalam tindakan tokoh.",
  ],
  [
    "Puisi lama empat larik dengan sampiran dan isi",
    "PANTUN",
    "Dua larik pertama merupakan sampiran dan dua berikutnya merupakan isi.",
  ],
];
function shuffle<T>(a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
type Position = { x: number; z: number };
type Tile = Position & { letter: string; by: number | null };
type Player = Position & {
  socket: Socket | null;
  number: number;
  dx: number;
  dz: number;
  last: number;
  drop?: ReturnType<typeof setTimeout>;
};
type Room = {
  code: string;
  players: Map<string, Player>;
  questions: string[][];
  round: number;
  tiles: Tile[];
  order: number[];
  phase: "wait" | "hunt" | "spell" | "solved";
  revision: number;
  notice: string;
  expires: number;
  moving?: boolean;
};
const rooms = new Map<string, Room>();
const memberships = new Map<string, Room>();
const positions = [
  [-4, 4],
  [0, 5],
  [4, 4],
  [5, 0],
  [4, -4],
  [0, -5],
  [-4, -4],
  [-5, 0],
];
function prepare(r: Room) {
  const spots = shuffle(positions.slice());
  r.tiles = shuffle([...r.questions[r.round][1]]).map((letter, i) => ({
    letter,
    x: spots[i][0],
    z: spots[i][1],
    by: null,
  }));
  r.order = [];
  r.notice = "";
  r.phase = "hunt";
  for (const p of r.players.values()) {
    p.x = (p.number - 2.5) * 0.75;
    p.z = 0;
    p.dx = p.dz = 0;
  }
}
function coords(r: Room) {
  return Array.from(r.players.values(), (p) => ({
    number: p.number,
    x: p.x,
    z: p.z,
    online: !!p.socket,
  }));
}
function update(r: Room) {
  r.revision++;
  const players = coords(r),
    host = players.find((p) => p.online)?.number;
  const [clue, , fact] = r.questions[r.round];
  for (const p of r.players.values())
    p.socket?.emit("mk:state", {
      code: r.code,
      me: p.number,
      host,
      players,
      clue,
      round: r.round,
      tiles: r.tiles,
      phase: r.phase,
      revision: r.revision,
      order: r.order,
      notice: r.notice,
      fact: r.phase === "solved" ? fact : "",
    });
}
function remove(r: Room, id: string) {
  const p = r.players.get(id);
  if (!p) return;
  clearTimeout(p.drop);
  r.players.delete(id);
  memberships.delete(id);
  if (!r.players.size) rooms.delete(r.code);
  else update(r);
}
const limit = (n: number) => Math.max(-6, Math.min(6, n));
function tick() {
  const now = Date.now();
  for (const r of rooms.values()) {
    if (now > r.expires) {
      for (const [id, p] of r.players) {
        p.socket?.emit("mk:error", "Ruang berakhir. Buat ruang baru.");
        remove(r, id);
      }
      continue;
    }
    if (r.phase !== "hunt") continue;
    let moving = false;
    for (const p of r.players.values()) {
      if (!p.socket || now - p.last > 350 || (!p.dx && !p.dz)) continue;
      p.x = limit(p.x + p.dx * 0.2);
      p.z = limit(p.z + p.dz * 0.2);
      moving = true;
    }
    if (moving || r.moving) {
      const list = coords(r);
      for (const p of r.players.values())
        if (moving) p.socket?.volatile.emit("mk:pos", list);
        else p.socket?.emit("mk:pos", list);
      r.moving = moving;
    }
  }
}
setInterval(tick, 50).unref();

// Registered after the existing socket token middleware. Never accept a player ID from the browser.
export function attachMisi(socket: Socket) {
  const id: string = socket.data.identity.sub;
  let lastJoin = 0,
    lastInput = 0,
    lastAction = 0;
  const error = (s: string) => socket.emit("mk:error", s);
  socket.on("mk:join", (code: unknown) => {
    const now = Date.now();
    if (now - lastJoin < 500) return error("Coba lagi sebentar.");
    lastJoin = now;
    if (typeof code !== "string" || (code !== "" && !/^[0-9]{6}$/.test(code)))
      return error("Masukkan enam angka.");
    let r = memberships.get(id);
    if (r && r.players.get(id)?.socket && r.players.get(id)?.socket !== socket)
      return error("Kamu masih bermain di layar lain.");
    if (r && code && r.code !== code) remove(r, id);
    r = memberships.get(id);
    if (!r && code) r = rooms.get(code);
    if (!r && code) return error("Ruang tidak ditemukan. Periksa kodenya.");
    if (!r) {
      if (rooms.size >= 300) return error("Semua ruang sedang dipakai.");
      let key = String(randomInt(100000, 1000000));
      while (rooms.has(key)) key = String(randomInt(100000, 1000000));
      r = {
        code: key,
        players: new Map(),
        questions: shuffle(bank.slice()).slice(0, 3),
        round: 0,
        tiles: [],
        order: [],
        phase: "wait",
        revision: 0,
        notice: "",
        expires: now + 30 * 60000,
      };
      rooms.set(key, r);
    }
    let p = r.players.get(id);
    if (!p) {
      if (r.players.size >= 4) return error("Ruang sudah penuh.");
      const number = [1, 2, 3, 4].find(
        (n) => ![...r.players.values()].some((q) => q.number === n),
      )!;
      p = { number, x: 0, z: 0, socket, dx: 0, dz: 0, last: 0 };
      r.players.set(id, p);
      memberships.set(id, r);
    }
    clearTimeout(p.drop);
    p.socket = socket;
    update(r);
  });
  socket.on("mk:move", (x: unknown, z: unknown) => {
    const r = memberships.get(id),
      p = r?.players.get(id);
    if (
      !p ||
      p.socket !== socket ||
      r?.phase !== "hunt" ||
      typeof x !== "number" ||
      typeof z !== "number" ||
      !Number.isFinite(x) ||
      !Number.isFinite(z)
    )
      return;
    const n = Math.max(1, Math.hypot(x, z));
    if (Date.now() - lastInput < 25 && (x || z)) return;
    lastInput = p.last = Date.now();
    p.dx = x / n;
    p.dz = z / n;
  });
  socket.on("mk:act", (revision: unknown, action: unknown, index: unknown) => {
    const r = memberships.get(id),
      p = r?.players.get(id);
    if (!r || !p || p.socket !== socket || Date.now() - lastAction < 50) return;
    lastAction = Date.now();
    if (revision !== r.revision)
      return socket.emit("mk:hint", "Papan berubah. Coba lagi.");
    const active = [...r.players.values()].filter((q) => q.socket);
    if (
      action === "start" &&
      r.phase === "wait" &&
      active[0] === p &&
      active.length >= 2
    )
      prepare(r);
    else if (
      action === "next" &&
      r.phase === "solved" &&
      active[0] === p &&
      active.length >= 2
    ) {
      if (++r.round === 3) {
        r.round = 0;
        r.questions = shuffle(bank.slice()).slice(0, 3);
      }
      prepare(r);
    } else if (
      action === "take" &&
      r.phase === "hunt" &&
      typeof index === "number" &&
      Number.isInteger(index)
    ) {
      const t = r.tiles[index];
      if (!t || t.by !== null || Math.hypot(t.x - p.x, t.z - p.z) > 1.65)
        return socket.emit("mk:hint", "Dekati huruf lebih dulu.");
      t.by = p.number;
      if (r.tiles.every((t) => t.by !== null)) r.phase = "spell";
    } else if (r.phase === "spell") {
      if (action === "undo" && r.order.length) r.order.pop();
      else if (
        action === "spell" &&
        typeof index === "number" &&
        Number.isInteger(index) &&
        r.tiles[index] &&
        !r.order.includes(index)
      )
        r.order.push(index);
      else return;
      r.notice = "";
      if (r.order.length === r.tiles.length) {
        if (
          r.order.map((i) => r.tiles[i].letter).join("") ===
          r.questions[r.round][1]
        )
          r.phase = "solved";
        else {
          r.notice = "Belum tepat. Coba susun lagi.";
          r.order = [];
        }
      }
    } else return;
    update(r);
  });
  socket.on("mk:leave", () => {
    const r = memberships.get(id);
    if (r?.players.get(id)?.socket === socket) remove(r, id);
  });
  socket.on("disconnect", () => {
    const r = memberships.get(id),
      p = r?.players.get(id);
    if (!r || !p || p.socket !== socket) return;
    p.socket = null;
    p.dx = p.dz = 0;
    p.drop = setTimeout(() => remove(r, id), 45000);
    p.drop.unref();
    update(r);
  });
}
