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
  { id: "ki", kind: "npc", map: "desa", x: 0.46, y: 0.5, label: "Ki Jaka", sprite: NPCS.ki.sprite },
  { id: "ratmi", kind: "npc", map: "desa", x: 0.66, y: 0.56, label: "Bu Ratmi", sprite: NPCS.ratmi.sprite },
  { id: "sari", kind: "npc", map: "desa", x: 0.28, y: 0.46, label: "Bu Sari", sprite: NPCS.sari.sprite },
  { id: "bagas", kind: "npc", map: "desa", x: 0.54, y: 0.7, label: "Bagas", sprite: NPCS.bagas.sprite },
  { id: "warsa", kind: "npc", map: "desa", x: 0.24, y: 0.42, label: "Pak Warsa", sprite: NPCS.warsa.sprite },
  { id: "eyang", kind: "npc", map: "desa", x: 0.76, y: 0.46, label: "Eyang Kartala", sprite: NPCS.eyang.sprite },
  { id: "well", kind: "well", map: "desa", x: 0.48, y: 0.58, label: "Sumur desa" },
  { id: "chest", kind: "pickup", map: "desa", x: 0.4, y: 0.7, label: "Peti", sprite: `${ASSET}/prop-chest.webp` },
  { id: "bunga", kind: "pickup", map: "desa", x: 0.66, y: 0.74, label: "Bunga emas", sprite: `${ASSET}/prop-bunga.webp` },
  { id: "to-rimba", kind: "exit", map: "desa", x: 0.84, y: 0.6, label: "Ke Rimba Larung" },
  { id: "to-desa", kind: "exit", map: "rimba", x: 0.08, y: 0.62, label: "Kembali ke desa" },
  { id: "korog-a", kind: "enemy", map: "rimba", x: 0.32, y: 0.58, label: "Korog", sprite: ENEMIES["korog-a"].sprite, enemyId: "korog-a" },
  { id: "korog-b", kind: "enemy", map: "rimba", x: 0.52, y: 0.7, label: "Korog", sprite: ENEMIES["korog-b"].sprite, enemyId: "korog-b" },
  { id: "korog-c", kind: "enemy", map: "rimba", x: 0.68, y: 0.52, label: "Korog", sprite: ENEMIES["korog-c"].sprite, enemyId: "korog-c" },
  { id: "korog-perang", kind: "enemy", map: "rimba", x: 0.78, y: 0.68, label: "Korog Perang", sprite: ENEMIES["korog-perang"].sprite, enemyId: "korog-perang" },
  { id: "raja", kind: "enemy", map: "rimba", x: 0.86, y: 0.42, label: "Raja Korog", sprite: ENEMIES.raja.sprite, enemyId: "raja" },
];

export const MAPS: Record<MapId, { name: string; image: string; spawn: { x: number; y: number } }> = {
  desa: { name: "Desa Suryakerta", image: `${ASSET}/map-desa.webp`, spawn: { x: 0.42, y: 0.78 } },
  rimba: { name: "Rimba Larung", image: `${ASSET}/map-rimba.webp`, spawn: { x: 0.14, y: 0.62 } },
};

export const TITLE_BLURB =
  "Arga, pendekar muda Desa Suryakerta, melangkah menjaga kampung halaman. Jawab tantangan bahasa, kalahkan para Korog, dan dengarkan cerita warga.";

export const SAVE_KEY = "bc.suryakerta-petualangan.v1";
