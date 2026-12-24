/**
 * Mesin bab pertama. Murni, tanpa DOM, tanpa jaringan.
 */

import {
  ACTORS,
  BRIDGES,
  CHALLENGES,
  ENEMIES,
  MAPS,
  NPCS,
  SAVE_KEY,
  SOLIDS,
  WATERS,
  type Area,
  type Challenge,
  type DialogueLine,
  type EnemyId,
  type Facing,
  type MapId,
  type NpcId,
} from "./content";

export interface GameState {
  map: MapId;
  x: number;
  y: number;
  facing: Facing;
  hp: number;
  maxHp: number;
  keping: number;
  ramuan: number;
  bunga: number;
  chestTaken: boolean;
  bungaTaken: boolean;
  warsaGift: boolean;
  quest: 0 | 1 | 2 | 3 | 4;
  sariQuest: 0 | 1 | 2 | 3;
  defeated: EnemyId[];
  mahapukul: boolean;
  wins: number;
}

export function createInitialState(): GameState {
  const spawn = MAPS.desa.spawn;
  return {
    map: "desa",
    x: spawn.x,
    y: spawn.y,
    facing: "up",
    hp: 60,
    maxHp: 60,
    keping: 8,
    ramuan: 1,
    bunga: 0,
    chestTaken: false,
    bungaTaken: false,
    warsaGift: false,
    quest: 0,
    sariQuest: 0,
    defeated: [],
    mahapukul: false,
    wins: 0,
  };
}

export function korogWins(state: GameState): number {
  return state.defeated.filter((id) => id.startsWith("korog-") && id !== "korog-perang").length;
}

export function visibleActors(state: GameState) {
  return ACTORS.filter((actor) => {
    if (actor.map !== state.map) return false;
    if (actor.kind === "enemy" && actor.enemyId && state.defeated.includes(actor.enemyId)) return false;
    if (actor.id === "raja" && state.quest < 2) return false;
    if (actor.id === "chest" && state.chestTaken) return false;
    if (actor.id === "bunga" && (state.bungaTaken || state.sariQuest < 1)) return false;
    return true;
  });
}

export function nearestActor(state: GameState, radius = 0.11) {
  let best: ReturnType<typeof visibleActors>[number] | null = null;
  let bestDist = radius;
  for (const actor of visibleActors(state)) {
    const dist = Math.hypot(actor.x - state.x, actor.y - state.y);
    if (dist <= bestDist) {
      best = actor;
      bestDist = dist;
    }
  }
  return best;
}

function inside(area: Area, x: number, y: number): boolean {
  return x >= area.x && x <= area.x + area.w && y >= area.y && y <= area.y + area.h;
}

export function blocked(map: MapId, x: number, y: number): boolean {
  if (x < 0.07 || x > 0.93 || y < 0.3 || y > 0.9) return true;
  if (SOLIDS.some((solid) => solid.map === map && inside(solid, x, y))) return true;
  const onBridge = BRIDGES.some((bridge) => bridge.map === map && inside(bridge, x, y));
  if (!onBridge && WATERS.some((water) => water.map === map && inside(water, x, y))) return true;
  return false;
}

export function clampMove(x: number, y: number): { x: number; y: number } {
  return {
    x: Math.min(0.94, Math.max(0.06, x)),
    y: Math.min(0.9, Math.max(0.28, y)),
  };
}

export function tryMove(map: MapId, x: number, y: number, nx: number, ny: number): { x: number; y: number } {
  const next = clampMove(nx, ny);
  if (!blocked(map, next.x, next.y)) return next;
  const slideX = clampMove(next.x, y);
  if (!blocked(map, slideX.x, slideX.y)) return slideX;
  const slideY = clampMove(x, next.y);
  if (!blocked(map, slideY.x, slideY.y)) return slideY;
  return { x, y };
}

export function questText(state: GameState): string {
  if (state.quest === 0) return "Temui Ki Jaka di dekat sumur desa.";
  if (state.quest === 1) return `Kalahkan 3 Korog di Rimba Larung. Sudah ${korogWins(state)} dari 3.`;
  if (state.quest === 2) return "Kembali ke Ki Jaka, lalu hadapi Raja Korog di mulut gua.";
  if (state.quest === 3) return "Raja Korog sudah kalah. Kabari Ki Jaka.";
  return "Bab pertama selesai. Gunung Karang masih menunggu.";
}

function line(speaker: string, portrait: string, text: string): DialogueLine {
  return { speaker, portrait, text };
}

export function dialogueFor(state: GameState, npcId: NpcId): DialogueLine[] {
  const npc = NPCS[npcId];
  if (npcId === "ki") {
    if (state.quest === 0) {
      return [
        line(npc.name, npc.sprite, "Nak, kamu sudah datang. Syukurlah."),
        line(npc.name, npc.sprite, "Para Korog keluar dari Rimba Larung. Ladang rusak, warga ketakutan."),
        line(npc.name, npc.sprite, "Kalahkan 3 Korog di hutan seberang sungai. Ini bekal 30 keping dariku."),
        line(npc.name, npc.sprite, "Bu Ratmi menjual ramuan. Hati-hati, Nak."),
      ];
    }
    if (state.quest === 1 && korogWins(state) < 3) {
      return [
        line(npc.name, npc.sprite, `Bagaimana hutan? Kamu baru mengalahkan ${korogWins(state)} dari 3 Korog.`),
        line(npc.name, npc.sprite, "Tetap waspada, Nak."),
      ];
    }
    if (state.quest === 1 && korogWins(state) >= 3) {
      return [
        line(npc.name, npc.sprite, "Hebat, Nak. Tetapi ada yang lebih besar: Raja Korog."),
        line(npc.name, npc.sprite, "Sarangnya di mulut gua, ujung timur rimba."),
        line(npc.name, npc.sprite, "Temui Eyang Kartala dulu. Beliau bisa mengajarimu jurus. Ini 40 keping untuk bekal."),
      ];
    }
    if (state.quest === 2) {
      return [
        line(npc.name, npc.sprite, "Raja Korog menunggumu di mulut gua."),
        line(npc.name, npc.sprite, "Kalau tenagamu habis, minumlah dari sumur desa."),
      ];
    }
    if (state.quest === 3) {
      return [
        line(npc.name, npc.sprite, "Sungguh luar biasa, Nak. Terimalah 80 keping dari seisi desa."),
        line(npc.name, npc.sprite, "Bab ini selesai. Nanti, Gunung Karang dan Menara Angin masih menanti."),
      ];
    }
    return [line(npc.name, npc.sprite, "Istirahatlah, Nak. Namamu akan dikenang desa ini.")];
  }

  if (npcId === "sari") {
    if (state.sariQuest === 0) {
      return [
        line(npc.name, npc.sprite, "Aku takut keluar rumah. Ada suara aneh dari arah hutan."),
        line(npc.name, npc.sprite, "Bawalah ramuan ini. Lalu carikan satu bunga emas di taman desa, ya."),
      ];
    }
    if (state.sariQuest === 1 && state.bunga < 1) {
      return [line(npc.name, npc.sprite, "Bunga emasnya ada di taman dekat rumah panggung sebelah kanan.")];
    }
    if (state.sariQuest === 1 && state.bunga >= 1) {
      return [
        line(npc.name, npc.sprite, "Bunga emasnya sudah kau bawa. Terima kasih, Nak."),
        line(npc.name, npc.sprite, "Ini jimat kecil. Semoga langkahmu ringan dalam pertarungan."),
      ];
    }
    return [line(npc.name, npc.sprite, "Jimatnya cocok di badanmu. Terlihat dari sinarmu.")];
  }

  if (npcId === "ratmi") {
    return [
      line(npc.name, npc.sprite, "Selamat datang di warungku. Ramuan penyembuh harganya 12 keping."),
      line(npc.name, npc.sprite, "Tekan Beli jika kepingmu cukup. Jaga dirimu di rimba, Nak."),
    ];
  }

  if (npcId === "bagas") {
    return [
      line(npc.name, npc.sprite, "Kak Pendekar. Kata orang, Korog paling segan pada orang berikat kepala merah."),
      line(npc.name, npc.sprite, "Kalau kakak kalahkan Raja Korog, aku tunjukkan tempat sembunyi paling apik. Di belakangku. Hihi."),
    ];
  }

  if (npcId === "warsa") {
    if (!state.warsaGift) {
      return [
        line(npc.name, npc.sprite, "Ladangku rusak digerus para Korog. Terima kasih mau melawan mereka, Nak."),
        line(npc.name, npc.sprite, "Ambillah 15 keping dan satu ramuan. Semoga berkah."),
      ];
    }
    return [line(npc.name, npc.sprite, "Sungai di barat desa masih jernih. Jaga desa kita, Nak.")];
  }

  if (state.quest >= 2 && !state.mahapukul) {
    return [
      line(npc.name, npc.sprite, "Aura pendekar muda terasa darimu."),
      line(npc.name, npc.sprite, "Baiklah. Aku ajarkan jurus turun-temurun: Mahapukul."),
      line(npc.name, npc.sprite, "Dalam pertarungan, jurus ini terbuka setelah jawaban bahasamu benar."),
    ];
  }
  if (state.mahapukul) {
    return [line(npc.name, npc.sprite, "Jurusmu sudah menyala. Pakai saat Raja Korog lengah.")];
  }
  return [
    line(npc.name, npc.sprite, "Menara menguji kesabaran, bukan hanya kekuatan."),
    line(npc.name, npc.sprite, "Sekarang bantu desa dulu. Sumur di tengah kampung memulihkan tenagamu."),
  ];
}

export function applyDialogueResult(state: GameState, npcId: NpcId): GameState {
  const next = { ...state, defeated: [...state.defeated] };
  if (npcId === "ki" && next.quest === 0) {
    next.quest = 1;
    next.keping += 30;
  } else if (npcId === "ki" && next.quest === 1 && korogWins(next) >= 3) {
    next.quest = 2;
    next.keping += 40;
  } else if (npcId === "ki" && next.quest === 3) {
    next.quest = 4;
    next.keping += 80;
  } else if (npcId === "sari" && next.sariQuest === 0) {
    next.sariQuest = 1;
    next.ramuan += 1;
  } else if (npcId === "sari" && next.sariQuest === 1 && next.bunga >= 1) {
    next.sariQuest = 3;
    next.maxHp += 8;
    next.hp = next.maxHp;
  } else if (npcId === "warsa" && !next.warsaGift) {
    next.warsaGift = true;
    next.keping += 15;
    next.ramuan += 1;
  } else if (npcId === "eyang" && next.quest >= 2 && !next.mahapukul) {
    next.mahapukul = true;
  }
  return next;
}

export function collectPickup(state: GameState, id: string): GameState {
  const next = { ...state };
  if (id === "chest" && !next.chestTaken) {
    next.chestTaken = true;
    next.keping += 20;
  }
  if (id === "bunga" && !next.bungaTaken && next.sariQuest >= 1) {
    next.bungaTaken = true;
    next.bunga = 1;
  }
  return next;
}

export function drinkWell(state: GameState): GameState {
  return { ...state, hp: state.maxHp };
}

export function buyRamuan(state: GameState): GameState | null {
  if (state.keping < 12) return null;
  return { ...state, keping: state.keping - 12, ramuan: state.ramuan + 1 };
}

export function drinkRamuan(state: GameState): GameState | null {
  if (state.ramuan < 1 || state.hp >= state.maxHp) return null;
  return { ...state, ramuan: state.ramuan - 1, hp: Math.min(state.maxHp, state.hp + 28) };
}

export function travel(state: GameState, exitId: string): GameState {
  if (exitId === "to-rimba") {
    const spawn = MAPS.rimba.spawn;
    return { ...state, map: "rimba", x: spawn.x, y: spawn.y, facing: "right" };
  }
  const spawn = MAPS.desa.spawn;
  return { ...state, map: "desa", x: 0.8, y: 0.66, facing: "left" };
}

export interface BattleState {
  enemyId: EnemyId;
  enemyHp: number;
  enemyMax: number;
  playerHp: number;
  challenge: Challenge;
  awaitingAnswer: boolean;
  log: string;
  over: "win" | "lose" | null;
  usedMahapukul: boolean;
}

export function startBattle(state: GameState, enemyId: EnemyId, challengeIndex: number): BattleState {
  const enemy = ENEMIES[enemyId];
  const challenge = CHALLENGES[challengeIndex % CHALLENGES.length];
  return {
    enemyId,
    enemyHp: enemy.hp,
    enemyMax: enemy.hp,
    playerHp: state.hp,
    challenge,
    awaitingAnswer: true,
    log: `${enemy.name} menghadang. Jawab tantangan bahasa untuk menyerang.`,
    over: null,
    usedMahapukul: false,
  };
}

export function resolveAnswer(
  battle: BattleState,
  state: GameState,
  choice: number,
  useMahapukul: boolean,
): { battle: BattleState; state: GameState } {
  const enemy = ENEMIES[battle.enemyId];
  const nextBattle = { ...battle };
  const nextState = { ...state, defeated: [...state.defeated] };
  const correct = choice === battle.challenge.answer;

  if (!correct) {
    const hurt = enemy.attack;
    nextBattle.playerHp = Math.max(0, nextBattle.playerHp - hurt);
    nextState.hp = nextBattle.playerHp;
    nextBattle.log = `Jawaban belum tepat. ${battle.challenge.hint} ${enemy.name} membalas, tenagamu berkurang ${hurt}.`;
    if (nextBattle.playerHp <= 0) {
      nextBattle.over = "lose";
      nextBattle.log = "Tenagamu habis. Sumur desa akan menolongmu bangkit lagi.";
    } else {
      nextBattle.challenge = CHALLENGES[(CHALLENGES.findIndex((c) => c.id === battle.challenge.id) + 1) % CHALLENGES.length];
    }
    return { battle: nextBattle, state: nextState };
  }

  let damage = 12 + (useMahapukul && state.mahapukul && !battle.usedMahapukul ? 16 : 0);
  if (useMahapukul && state.mahapukul) nextBattle.usedMahapukul = true;
  nextBattle.enemyHp = Math.max(0, nextBattle.enemyHp - damage);
  nextBattle.log = useMahapukul && state.mahapukul
    ? `Mahapukul tepat sasaran. ${enemy.name} terdorong ${damage} langkah tenaga.`
    : `Jawabanmu benar. Tebasanmu mengenai ${enemy.name}.`;

  if (nextBattle.enemyHp <= 0) {
    nextBattle.over = "win";
    nextBattle.log = `${enemy.name} kalah. Kamu mendapat ${enemy.reward} keping.`;
    if (!nextState.defeated.includes(enemy.id)) nextState.defeated.push(enemy.id);
    nextState.keping += enemy.reward;
    nextState.wins += 1;
    nextState.hp = nextBattle.playerHp;
    if (enemy.boss && nextState.quest === 2) nextState.quest = 3;
    return { battle: nextBattle, state: nextState };
  }

  const hurt = Math.max(3, enemy.attack - 3);
  nextBattle.playerHp = Math.max(0, nextBattle.playerHp - hurt);
  nextState.hp = nextBattle.playerHp;
  nextBattle.log += ` ${enemy.name} sempat membalas.`;
  if (nextBattle.playerHp <= 0) {
    nextBattle.over = "lose";
    nextBattle.log = "Tenagamu habis. Sumur desa akan menolongmu bangkit lagi.";
  } else {
    const idx = CHALLENGES.findIndex((c) => c.id === battle.challenge.id);
    nextBattle.challenge = CHALLENGES[(idx + 1) % CHALLENGES.length];
  }
  return { battle: nextBattle, state: nextState };
}

export function recoverFromLoss(state: GameState): GameState {
  const spawn = MAPS.desa.spawn;
  return { ...state, map: "desa", x: spawn.x, y: spawn.y, hp: Math.max(20, Math.floor(state.maxHp / 2)), facing: "up" };
}

export function loadState(): GameState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    if (!parsed || typeof parsed.hp !== "number" || !Array.isArray(parsed.defeated)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveState(state: GameState): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SAVE_KEY, JSON.stringify(state));
}

export function clearSave(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(SAVE_KEY);
}
