// Run with node --import tsx scripts/test-misi-kata.ts. No DB, tokens or real accounts.
import assert from "node:assert/strict";
import { once } from "node:events";
import { setTimeout as pause } from "node:timers/promises";
import { Server } from "socket.io";
import { io, type Socket } from "socket.io-client";
import { attachMisi } from "../game-server/src/misi-kata";
import type { Mission, Player } from "../lib/game/misi-taman";

async function test() {
  const service = new Server();
  const clients: Socket[] = [];
  service.use((socket, next) => {
    socket.data.identity = { sub: socket.handshake.auth.id };
    next();
  });
  service.on("connection", attachMisi);
  const http = (await import("node:http")).createServer();
  service.attach(http);
  http.listen(0, "127.0.0.1");
  await once(http, "listening");
  const addr = http.address();
  assert(addr && typeof addr !== "string");
  const port = addr.port;
  async function connect(id: string) {
    const socket = io("http://127.0.0.1:" + port, {
      transports: ["websocket"],
      auth: { id },
      forceNew: true,
    });
    clients.push(socket);
    await once(socket, "connect");
    return socket;
  }
  function next<T>(s: Socket, event = "mk:state"): Promise<T> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("Timeout " + event)),
        3500,
      );
      s.once(event, (result: T) => {
        clearTimeout(timer);
        resolve(result);
      });
    });
  }
  try {
    const a = await connect("a"),
      b = await connect("b"),
      c = await connect("c"),
      d = await connect("d"),
      e = await connect("e");
    a.emit("mk:join", "");
    let state = await next<Mission>(a);
    const code = state.code;
    for (const s of [b, c, d]) {
      s.emit("mk:join", code);
      state = await next<Mission>(a);
    }
    assert.equal(state.players.length, 4);
    e.emit("mk:join", code);
    assert.match(await next<string>(e, "mk:error"), /penuh/);
    b.emit("mk:act", state.revision, "start");
    await pause(100);
    a.emit("mk:act", state.revision, "start");
    state = await next<Mission>(a);
    assert.equal(state.phase, "hunt");
    await pause(80);
    a.emit("mk:act", state.revision, "take", 0);
    assert.match(await next<string>(a, "mk:hint"), /Dekati/);
    const t = state.tiles[0];
    let players = state.players;
    a.on("mk:pos", (list: Player[]) => {
      players = list;
    });
    for (let n = 0; n < 40; n++) {
      let done = true;
      for (const [i, s] of [a, b].entries()) {
        const p = players[i],
          dx = t.x - p.x,
          dz = t.z - p.z;
        if (Math.hypot(dx, dz) > 1) {
          s.emit("mk:move", dx, dz);
          done = false;
        } else s.emit("mk:move", 0, 0);
      }
      if (done) break;
      await pause(90);
    }
    assert(
      players.slice(0, 2).every((p) => Math.hypot(p.x - t.x, p.z - t.z) < 1.6),
    );
    const revision = state.revision;
    const other = next<Mission>(b);
    a.emit("mk:act", revision, "take", 0);
    b.emit("mk:act", revision, "take", 0);
    state = await next<Mission>(a);
    assert.equal(state.revision, revision + 1);
    assert([1, 2].includes(state.tiles[0].by!));
    assert.equal((await other).revision, state.revision);
    a.disconnect();
    state = await next<Mission>(b);
    assert.equal(state.host, 2);
    const again = await connect("a");
    again.emit("mk:join", code);
    const saved = await next<Mission>(again);
    assert.equal(saved.me, 1);
    assert.equal(saved.players.length, 4);
    assert.deepEqual(saved.tiles, state.tiles);
    assert.equal(saved.revision, revision + 3);
    console.log(
      "PASS: capacity, host, distance, simultaneous pickup, reconnect",
    );
  } finally {
    clients.forEach((s) => s.disconnect());
    await service.close();
  }
}
test()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
