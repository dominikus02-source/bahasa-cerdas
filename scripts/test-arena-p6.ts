import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { arenaGame, GAME_REGISTRY, matchesGame } from "../lib/arena/game-registry";
import { isUmumGameId } from "../lib/auth/roles";

const published = GAME_REGISTRY.filter(g => !g.unpublished);
for (const online of [true, false]) {
  const catalog = published.map(g => arenaGame(g, online));
  const get = (id: string) => {
    const game = catalog.find(g => g.id === id);
    assert.ok(game, id);
    return game;
  };
  for (const game of catalog) {
    assert.ok(existsSync("app" + game.href + "/page.tsx"), game.href);
    assert.equal(game.status === "LIVE", game.solo || game.group, game.id);
    if (isUmumGameId(game.id)) assert.ok(game.solo, game.id);
  }
  assert.equal(get("adu-cepat").status, online ? "LIVE" : "SOON");
  assert.equal(get("kuis-tempur").group, online);
  assert.ok(get("kuis-tempur").solo);
  assert.ok(get("tantang").group && !get("tantang").solo);
  assert.ok(matchesGame(get("teka-teki-silang"), "Sendiri", "Kata", "TEKA teki"));
  assert.ok(!matchesGame(get("teka-teki-silang"), "Bersama", "Semua", ""));
  assert.ok(!matchesGame(get("teka-teki-silang"), "Semua", "Cepat", ""));
  assert.ok(!catalog.some(g => matchesGame(g, "Semua", "Semua", "zzzzzz")));
}
console.log("Katalog, rute, kategori, akses umum, dan mode daring/luring lulus.");
