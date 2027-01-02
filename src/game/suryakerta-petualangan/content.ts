/**
 * Konten bab pertama Pendekar Suryakerta: Petualangan.
 * Data saja. Tidak menyentuh RPG lama dan tidak menulis ke basis data.
 */

export const ASSET = "/game/suryakerta-petualangan";

export type MapId = "desa" | "rimba";
export type Facing = "down" | "up" | "left" | "right";

export interface Challenge {
  id: string;
  prompt: string;
  options: [string, string, string];
  answer: 0 | 1 | 2;
  hint: string;
}

export interface DialogueLine {
  speaker: string;
  portrait: string;
  text: string;
}

export const CHALLENGES: Challenge[] = [
  {
    id: "c1",
    prompt: "Lawan kata dari \"rajin\" adalah...",
    options: ["Malas", "Cepat", "Ramai"],
    answer: 0,
    hint: "Rajin berarti suka bekerja. Lawannya adalah tidak mau berusaha.",
  },
  {
    id: "c2",
    prompt: "Sinonim dari \"gembira\" adalah...",
    options: ["Sedih", "Senang", "Marah"],
    answer: 1,
    hint: "Gembira dan senang sama-sama berarti hati yang riang.",
  },
  {
    id: "c3",
    prompt: "Manakah penulisan yang baku?",
    options: ["Apotik", "Apotek", "Apoteek"],
    answer: 1,
    hint: "Menurut KBBI, tempat membeli obat ditulis apotek.",
  },
  {
    id: "c4",
    prompt: "Imbuhan me- pada kata \"baca\" menjadi...",
    options: ["Membaca", "Membaca kan", "Dibaca"],
    answer: 0,
    hint: "me- bertemu b menjadi mem: membaca.",
  },
  {
    id: "c5",
    prompt: "Kalimat yang efektif adalah...",
    options: [
      "Para warga desa sedang berkumpul.",
      "Para warga-warga desa sedang berkumpul.",
      "Warga para desa sedang berkumpul.",
    ],
    answer: 0,
    hint: "\"Para\" sudah jamak, jadi kata bendanya tidak perlu diulang.",
  },
  {
    id: "c6",
    prompt: "Tanda baca yang tepat untuk kalimat tanya adalah...",
    options: ["Titik", "Tanda seru", "Tanda tanya"],
    answer: 2,
    hint: "Kalimat tanya diakhiri tanda tanya.",
  },
  {
    id: "c7",
    prompt: "Arti kata \"rimba\" yang paling dekat adalah...",
    options: ["Hutan lebat", "Pasar ramai", "Sungai kecil"],
    answer: 0,
    hint: "Rimba adalah hutan yang lebat.",
  },
  {
    id: "c8",
    prompt: "Kata depan yang tepat: Arga berjalan ... jembatan.",
    options: ["di", "ke", "dari"],
    answer: 1,
    hint: "\"Ke\" menunjukkan arah tujuan.",
  },
  {
    id: "c9",
    prompt: "Manakah yang merupakan kata ulang?",
    options: ["Berlari", "Berlari-lari", "Pelari"],
    answer: 1,
    hint: "Kata ulang mengulang bentuk dasar, seperti berlari-lari.",
  },
  {
    id: "c10",
    prompt: "Ungkapan \"buah tangan\" berarti...",
    options: ["Oleh-oleh", "Buah di pohon", "Tangan yang sakit"],
    answer: 0,
    hint: "Buah tangan adalah oleh-oleh atau hasil karya.",
  },
  {
    id: "c11",
    prompt: "Huruf kapital dipakai pada...",
    options: ["nama orang", "kata kerja biasa", "kata depan"],
    answer: 0,
    hint: "Nama orang, seperti Arga, diawali huruf kapital.",
  },
  {
    id: "c12",
    prompt: "Antonim dari \"gelap\" adalah...",
    options: ["Kelam", "Terang", "Sunyi"],
    answer: 1,
    hint: "Gelap berlawanan dengan terang.",
  },
];

export const NPCS = {
  ki: { name: "Ki Jaka", sprite: `${ASSET}/npc-ki-jaka.webp` },
  ratmi: { name: "Bu Ratmi", sprite: `${ASSET}/npc-bu-ratmi.webp` },
  sari: { name: "Bu Sari", sprite: `${ASSET}/npc-bu-sari.webp` },
  bagas: { name: "Bagas", sprite: `${ASSET}/npc-bagas.webp` },
  warsa: { name: "Pak Warsa", sprite: `${ASSET}/npc-pak-warsa.webp` },
  eyang: { name: "Eyang Kartala", sprite: `${ASSET}/npc-eyang.webp` },
  arga: { name: "Arga", sprite: `${ASSET}/arga-front.webp` },
} as const;

export type NpcId = keyof typeof NPCS;

export interface WorldActor {
  id: string;
  kind: "npc" | "enemy" | "pickup" | "exit" | "well";
  map: MapId;
  x: number;
  y: number;
  label: string;
  sprite?: string;
  enemyId?: EnemyId;
}

export type EnemyId = "korog-a" | "korog-b" | "korog-c" | "korog-perang" | "raja";

export interface EnemyDef {
  id: EnemyId;
  name: string;
  sprite: string;
  hp: number;
  attack: number;
  boss?: boolean;
  reward: number;
}

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  "korog-a": { id: "korog-a", name: "Korog", sprite: `${ASSET}/enemy-korog.webp`, hp: 28, attack: 7, reward: 12 },
  "korog-b": { id: "korog-b", name: "Korog", sprite: `${ASSET}/enemy-korog.webp`, hp: 28, attack: 7, reward: 12 },
  "korog-c": { id: "korog-c", name: "Korog", sprite: `${ASSET}/enemy-korog.webp`, hp: 30, attack: 8, reward: 12 },
  "korog-perang": { id: "korog-perang", name: "Korog Perang", sprite: `${ASSET}/enemy-korog-perang.webp`, hp: 46, attack: 11, reward: 24 },
  raja: { id: "raja", name: "Raja Korog", sprite: `${ASSET}/boss-raja-korog.webp`, hp: 90, attack: 13, boss: true, reward: 80 },
};

export const ACTORS: WorldActor[] = [
  { id: "ki", kind: "npc", map: "desa", x: 0.4, y: 0.56, label: "Ki Jaka", sprite: NPCS.ki.sprite },
  { id: "ratmi", kind: "npc", map: "desa", x: 0.66, y: 0.62, label: "Bu Ratmi", sprite: NPCS.ratmi.sprite },
  { id: "sari", kind: "npc", map: "desa", x: 0.3, y: 0.5, label: "Bu Sari", sprite: NPCS.sari.sprite },
  { id: "bagas", kind: "npc", map: "desa", x: 0.54, y: 0.7, label: "Bagas", sprite: NPCS.bagas.sprite },
  { id: "warsa", kind: "npc", map: "desa", x: 0.2, y: 0.54, label: "Pak Warsa", sprite: NPCS.warsa.sprite },
  { id: "eyang", kind: "npc", map: "desa", x: 0.78, y: 0.56, label: "Eyang Kartala", sprite: NPCS.eyang.sprite },
  { id: "well", kind: "well", map: "desa", x: 0.48, y: 0.58, label: "Sumur desa" },
  { id: "chest", kind: "pickup", map: "desa", x: 0.4, y: 0.7, label: "Peti", sprite: `${ASSET}/prop-chest.webp` },
  { id: "bunga", kind: "pickup", map: "desa", x: 0.66, y: 0.74, label: "Bunga emas", sprite: `${ASSET}/prop-bunga.webp` },
  { id: "to-rimba", kind: "exit", map: "desa", x: 0.8, y: 0.66, label: "Ke Rimba Larung" },
  { id: "to-desa", kind: "exit", map: "rimba", x: 0.13, y: 0.62, label: "Kembali ke desa" },
  { id: "korog-a", kind: "enemy", map: "rimba", x: 0.32, y: 0.58, label: "Korog", sprite: ENEMIES["korog-a"].sprite, enemyId: "korog-a" },
  { id: "korog-b", kind: "enemy", map: "rimba", x: 0.52, y: 0.7, label: "Korog", sprite: ENEMIES["korog-b"].sprite, enemyId: "korog-b" },
  { id: "korog-c", kind: "enemy", map: "rimba", x: 0.68, y: 0.52, label: "Korog", sprite: ENEMIES["korog-c"].sprite, enemyId: "korog-c" },
  { id: "korog-perang", kind: "enemy", map: "rimba", x: 0.78, y: 0.68, label: "Korog Perang", sprite: ENEMIES["korog-perang"].sprite, enemyId: "korog-perang" },
  { id: "raja", kind: "enemy", map: "rimba", x: 0.86, y: 0.42, label: "Raja Korog", sprite: ENEMIES.raja.sprite, enemyId: "raja" },
];

export const MAPS: Record<MapId, { name: string; image: string; spawn: { x: number; y: number } }> = {
  desa: { name: "Desa Suryakerta", image: `${ASSET}/map-desa.webp`, spawn: { x: 0.5, y: 0.72 } },
  rimba: { name: "Rimba Larung", image: `${ASSET}/map-rimba.webp`, spawn: { x: 0.14, y: 0.62 } },
};

export interface Area {
  map: MapId;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Occluder {
  id: string;
  map: MapId;
  x: number;
  y: number;
  w: number;
  h: number;
  base: number;
  sprite?: string;
  sway?: boolean;
}

/** Rumah, sumur, batu, dan batang pohon. Koordinat pecahan peta. */
export const SOLIDS: Area[] = [
  { map: "desa", x: 0.12, y: 0.26, w: 0.13, h: 0.24 },
  { map: "desa", x: 0.29, y: 0.16, w: 0.18, h: 0.3 },
  { map: "desa", x: 0.49, y: 0.18, w: 0.1, h: 0.18 },
  { map: "desa", x: 0.56, y: 0.2, w: 0.14, h: 0.28 },
  { map: "desa", x: 0.72, y: 0.24, w: 0.14, h: 0.28 },
  { map: "desa", x: 0.84, y: 0.48, w: 0.12, h: 0.18 },
  { map: "desa", x: 0.59, y: 0.44, w: 0.14, h: 0.14 },
  { map: "desa", x: 0.45, y: 0.4, w: 0.08, h: 0.12 },
  { map: "desa", x: 0.12, y: 0.34, w: 0.06, h: 0.08 },
  { map: "desa", x: 0.88, y: 0.3, w: 0.06, h: 0.08 },
  { map: "desa", x: 0.18, y: 0.56, w: 0.05, h: 0.04 },
  { map: "rimba", x: 0.0, y: 0.32, w: 0.1, h: 0.42 },
  { map: "rimba", x: 0.84, y: 0.24, w: 0.16, h: 0.16 },
  { map: "rimba", x: 0.9, y: 0.5, w: 0.1, h: 0.16 },
  { map: "rimba", x: 0.18, y: 0.46, w: 0.05, h: 0.06 },
  { map: "rimba", x: 0.7, y: 0.54, w: 0.05, h: 0.06 },
  { map: "rimba", x: 0.36, y: 0.72, w: 0.05, h: 0.04 },
];

export const WATERS: Area[] = [
  { map: "desa", x: 0.0, y: 0.4, w: 0.13, h: 0.2 },
  { map: "desa", x: 0.02, y: 0.56, w: 0.15, h: 0.16 },
  { map: "desa", x: 0.08, y: 0.7, w: 0.16, h: 0.16 },
  { map: "desa", x: 0.2, y: 0.8, w: 0.18, h: 0.12 },
];

export const BRIDGES: Area[] = [
  { map: "desa", x: 0.26, y: 0.66, w: 0.16, h: 0.1 },
];

export const OCCLUDERS: Occluder[] = [
  { id: "rumah-kiri", map: "desa", x: 0.1, y: 0.18, w: 0.22, h: 0.29, base: 0.47 },
  { id: "rumah-tengah", map: "desa", x: 0.27, y: 0.1, w: 0.24, h: 0.31, base: 0.41 },
  { id: "rumah-belakang", map: "desa", x: 0.48, y: 0.14, w: 0.13, h: 0.18, base: 0.32 },
  { id: "rumah-kanan", map: "desa", x: 0.54, y: 0.14, w: 0.18, h: 0.29, base: 0.43 },
  { id: "rumah-timur", map: "desa", x: 0.7, y: 0.2, w: 0.18, h: 0.27, base: 0.47 },
  { id: "warung", map: "desa", x: 0.57, y: 0.4, w: 0.18, h: 0.17, base: 0.57 },
  { id: "rumah-ujung", map: "desa", x: 0.8, y: 0.42, w: 0.18, h: 0.22, base: 0.64 },
  { id: "sumur-lukis", map: "desa", x: 0.42, y: 0.36, w: 0.13, h: 0.17, base: 0.53 },
  { id: "jembatan-lukis", map: "desa", x: 0.22, y: 0.6, w: 0.24, h: 0.18, base: 0.77 },
  { id: "daun-depan-kiri", map: "desa", x: 0.0, y: 0.74, w: 0.2, h: 0.26, base: 0.99 },
  { id: "daun-depan-kanan", map: "desa", x: 0.8, y: 0.8, w: 0.2, h: 0.2, base: 0.99 },
  { id: "pohon-desa-kiri", map: "desa", x: 0.1, y: 0.22, w: 0.12, h: 0.2, base: 0.42, sprite: `${ASSET}/prop-pohon.webp`, sway: true },
  { id: "semak-desa", map: "desa", x: 0.33, y: 0.58, w: 0.08, h: 0.08, base: 0.66, sprite: `${ASSET}/prop-semak.webp`, sway: true },
  { id: "batu-desa", map: "desa", x: 0.17, y: 0.54, w: 0.06, h: 0.05, base: 0.59, sprite: `${ASSET}/prop-batu.webp` },
  { id: "pohon-desa-kanan", map: "desa", x: 0.86, y: 0.18, w: 0.12, h: 0.2, base: 0.38, sprite: `${ASSET}/prop-pohon.webp`, sway: true },
  { id: "semak-timur", map: "desa", x: 0.7, y: 0.72, w: 0.08, h: 0.08, base: 0.8, sprite: `${ASSET}/prop-semak.webp`, sway: true },
  { id: "kanopi-kiri", map: "rimba", x: 0.0, y: 0.0, w: 0.28, h: 0.62, base: 0.58 },
  { id: "batu-gua", map: "rimba", x: 0.68, y: 0.18, w: 0.32, h: 0.28, base: 0.4 },
  { id: "jamur-depan", map: "rimba", x: 0.0, y: 0.7, w: 0.22, h: 0.3, base: 0.98 },
  { id: "pohon-rimba", map: "rimba", x: 0.16, y: 0.34, w: 0.12, h: 0.2, base: 0.54, sprite: `${ASSET}/prop-pohon.webp`, sway: true },
  { id: "batu-rimba", map: "rimba", x: 0.34, y: 0.7, w: 0.06, h: 0.05, base: 0.75, sprite: `${ASSET}/prop-batu.webp` },
  { id: "semak-rimba", map: "rimba", x: 0.58, y: 0.72, w: 0.08, h: 0.08, base: 0.8, sprite: `${ASSET}/prop-semak.webp`, sway: true },
  { id: "pohon-gua", map: "rimba", x: 0.66, y: 0.4, w: 0.1, h: 0.18, base: 0.58, sprite: `${ASSET}/prop-pohon.webp`, sway: true },
];

export const WALK_FRAMES: Record<Facing, string[]> = {
  down: [
    `${ASSET}/arga-walk-down-1.webp`,
    `${ASSET}/arga-walk-down-3.webp`,
    `${ASSET}/arga-walk-down-2.webp`,
    `${ASSET}/arga-walk-down-3.webp`,
  ],
  up: [
    `${ASSET}/arga-walk-up-1.webp`,
    `${ASSET}/arga-walk-up-3.webp`,
    `${ASSET}/arga-walk-up-2.webp`,
    `${ASSET}/arga-walk-up-3.webp`,
  ],
  left: [
    `${ASSET}/arga-walk-side-1.webp`,
    `${ASSET}/arga-walk-side-3.webp`,
    `${ASSET}/arga-walk-side-2.webp`,
    `${ASSET}/arga-walk-side-3.webp`,
  ],
  right: [
    `${ASSET}/arga-walk-side-1.webp`,
    `${ASSET}/arga-walk-side-3.webp`,
    `${ASSET}/arga-walk-side-2.webp`,
    `${ASSET}/arga-walk-side-3.webp`,
  ],
};

export const IDLE_FRAMES: Record<Facing, string> = {
  down: `${ASSET}/arga-idle-down.webp`,
  up: `${ASSET}/arga-idle-up.webp`,
  left: `${ASSET}/arga-idle-side.webp`,
  right: `${ASSET}/arga-idle-side.webp`,
};

export const TITLE_BLURB =
  "Arga, pendekar muda Desa Suryakerta, melangkah menjaga kampung halaman. Jawab tantangan bahasa, kalahkan para Korog, dan dengarkan cerita warga.";

export const SAVE_KEY = "bc.suryakerta-petualangan.v1";
