/**
 * Uji bab pertama Pendekar Suryakerta: Petualangan.
 * Tidak menyentuh RPG lama, katalog, atau basis data.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CHALLENGES, ENEMIES } from "../src/game/suryakerta-petualangan/content";
import { ACTORS, MAPS } from "../src/game/suryakerta-petualangan/content";
import {
  applyDialogueResult,
  blocked,
  collectPickup,
  createInitialState,
  dialogueFor,
  korogWins,
  questText,
  resolveAnswer,
  startBattle,
  tryMove,
  visibleActors,
} from "../src/game/suryakerta-petualangan/engine";

const root = join(__dirname, "..");
let failed = 0;

function check(name: string, ok: boolean) {
  if (ok) console.log(`ok  ${name}`);
  else {
    failed += 1;
    console.error(`FAIL  ${name}`);
  }
}

const registry = readFileSync(join(root, "lib/arena/game-registry.ts"), "utf8");
check("katalog tidak memuat gim baru", !registry.includes("suryakerta-petualangan"));
check("RPG lama tetap unpublished", /id: "rpg"[\s\S]*unpublished: true/.test(registry));
check("RPG lama tetap premiumOnly", /id: "rpg"[\s\S]*premiumOnly: true/.test(registry));

const page = readFileSync(join(root, "app/arena/game/suryakerta-petualangan/page.tsx"), "utf8");
check("rute baru tidak memanggil API RPG", !page.includes("/api/rpg"));
check("rute baru memakai komponen terpisah", page.includes("suryakerta-petualangan/SuryakertaGame"));

const assets = [
  "title-portrait.webp",
  "title-wide.webp",
  "map-desa.webp",
  "map-rimba.webp",
  "battle-bg.webp",
  "arga-front.webp",
  "arga-idle-down.webp",
  "arga-walk-down-1.webp",
  "arga-walk-up-1.webp",
  "arga-walk-side-1.webp",
  "prop-pohon.webp",
  "prop-rumah.webp",
  "arga-battle.webp",
  "enemy-korog.webp",
  "boss-raja-korog.webp",
  "npc-ki-jaka.webp",
];
for (const file of assets) {
  check(`aset ${file}`, existsSync(join(root, "public/game/suryakerta-petualangan", file)));
}

const copy = [
  readFileSync(join(root, "src/game/suryakerta-petualangan/content.ts"), "utf8"),
  readFileSync(join(root, "src/game/suryakerta-petualangan/engine.ts"), "utf8"),
  readFileSync(join(root, "src/game/suryakerta-petualangan/SuryakertaGame.tsx"), "utf8"),
].join("\n");
check("naskah tanpa em dash", !copy.includes("\u2014") && !copy.includes("—"));

check("setiap tantangan punya jawaban sah", CHALLENGES.every((c) => c.answer >= 0 && c.answer <= 2 && c.options[c.answer]));
check("Raja Korog adalah bos", ENEMIES.raja.boss === true);

let state = createInitialState();
check("misi awal menunjuk Ki Jaka", questText(state).includes("Ki Jaka"));
check("Raja belum muncul sebelum misi kedua", !visibleActors({ ...state, map: "rimba" }).some((a) => a.id === "raja"));

const intro = dialogueFor(state, "ki");
check("dialog Ki Jaka pembuka", intro[0]?.speaker === "Ki Jaka");
state = applyDialogueResult(state, "ki");
check("misi berburu Korog dimulai", state.quest === 1 && state.keping >= 30);

state = { ...state, map: "rimba" };
let battle = startBattle(state, "korog-a", 0);
const wrong = resolveAnswer(battle, state, battle.challenge.answer === 0 ? 1 : 0, false);
check("jawaban salah mengurangi tenaga", wrong.battle.playerHp < battle.playerHp);

battle = startBattle(state, "korog-a", 0);
let guard = 0;
while (!battle.over && guard < 12) {
  const step = resolveAnswer(battle, state, battle.challenge.answer, false);
  battle = step.battle;
  state = step.state;
  guard += 1;
}
check("Korog bisa dikalahkan dengan jawaban benar", state.defeated.includes("korog-a"));

state = applyDialogueResult(state, "sari");
check("Bu Sari memberi misi bunga", state.sariQuest === 1);
state = collectPickup(state, "bunga");
check("bunga emas bisa diambil", state.bunga === 1);

state = { ...state, defeated: ["korog-a", "korog-b", "korog-c"], quest: 1 };
check("tiga Korog terhitung", korogWins(state) === 3);
state = applyDialogueResult(state, "ki");
check("misi Raja Korog terbuka", state.quest === 2);
check("Raja muncul setelah misi kedua", visibleActors({ ...state, map: "rimba" }).some((a) => a.id === "raja"));

check("titik awal desa bisa diinjak", !blocked("desa", MAPS.desa.spawn.x, MAPS.desa.spawn.y));
check("titik awal rimba bisa diinjak", !blocked("rimba", MAPS.rimba.spawn.x, MAPS.rimba.spawn.y));
check("rumah desa menahan langkah", blocked("desa", 0.38, 0.28));
check("depan rumah tetap bisa diinjak", !blocked("desa", 0.38, 0.46));
check("sungai desa tidak bisa diseberangi", blocked("desa", 0.08, 0.62));
check("jembatan desa bisa dilewati", !blocked("desa", 0.32, 0.7));
const stuck = tryMove("desa", 0.38, 0.44, 0.38, 0.32);
check("langkah ke rumah ditolak", stuck.y >= 0.4);
for (const actor of ACTORS) {
  check(`pijakan ${actor.id} tidak di dalam rintangan`, !blocked(actor.map, actor.x, actor.y));
}

if (failed) {
  console.error(`\n${failed} gagal`);
  process.exit(1);
}
console.log("\nSemua uji lulus");
