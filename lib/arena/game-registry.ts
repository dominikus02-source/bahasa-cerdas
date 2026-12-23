/**
 * Game Registry Arena — sumber tunggal data gim untuk Game Hub (/arena/game).
 *
 * Semua gim yang punya route nyata di app/arena/game/ didaftarkan di sini.
 * Halaman hub, murid, dan guru memakai daftar ini sebagai acuan (jangan buat
 * daftar gim kedua di JSX). Icon/gradient/xp/players/time diambil dari data
 * hub & dasbor yang sudah ada — tidak ada angka baru yang mengarang.
 */

import {
  Swords, Mountain, Clock, ThumbsUp, TreePine, BookOpen, Type, Grid3x3, Puzzle, Zap, Users, Gauge, Shield,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type GameCategory = "Kata" | "Literasi" | "Tantangan" | "Cepat" | "Kompetitif";

export const GAME_CATEGORIES: GameCategory[] = ["Kata", "Literasi", "Tantangan", "Cepat", "Kompetitif"];

export interface GameDefinition {
  id: string;
  title: string;
  description: string;
  categories: GameCategory[];
  icon: LucideIcon;
  /** Kelas gradient Tailwind untuk ikon/latarbelakang kartu. */
  gradient: string;
  accentColor: string;
  href: string;
  xp: string;
  players: string;
  time: string;
  /** Gim yang butuh server pertandingan (Socket.io). Saat server mati tanpa
   *  mode solo, gim ditandai "Segera Hadir" dan ditenggelamkan di bawah. */
  multiplayer?: boolean;
  /** Duel bergiliran tetap tersedia tanpa server waktu nyata. */
  asynchronousDuel?: boolean;
  /** Gim multiplayer yang punya mode solo saat server mati. */
  soloSaatOffline?: { players: string; desc: string };
  badge?: { text: string; type: "hot" | "new" };
  /** Gim unggulan (hero). Dipakai untuk game terbaru / yang sedang dipromosikan. */
  featured?: boolean;
  /**
   * Publikasi gim — BATAS AKSES KANONIK.
   *
   * - `true` (UNPUBLISHED): gim TIDAK muncul di katalog/unggulan/baru/
   *   populer/terakhir-dimainkan mana pun, dan route langsungnya dialihkan
   *   (lihat app/arena/game/<id>/page.tsx). Berlaku untuk SEMUA user
   *   selama belum diluncurkan.
   * - tidak diisi/`false` (PUBLISHED): discovery normal.
   *
   * Status saat ini: Pendekar Suryakerta (`rpg`) = PUBLISHED + `premiumOnly`
   * (lihat field di bawah). Publikasi = VISIBEL; playable-nya dijaga
   * entitlement server-side, bukan flag ini.
    */
  unpublished?: boolean;
  /**
   * P2.8 — game khusus Premium (Early Access).
   *
   * - `true`: kartu menampilkan lencana Premium; route + API dijaga
   *   server-side via entitlement Premium (lib/premium-economy).
   *   Non-Premium melihat halaman terkunci, bukan gameplay.
   * - tidak diisi/`false`: terbuka untuk semua user arena.
   *
   * Ini BUKAN sistem langganan paralel — resolusi plan memakai
   * `resolvePlan` kanonik (MURID_PREMIUM / PRO / FOUNDER = boleh main).
   */
  premiumOnly?: boolean;
  /** Aset artwork gambar yang sudah ada (public/...). Optional — fallback ke gradient+ikon. */
  artwork?: string;
}

export const GAME_REGISTRY: GameDefinition[] = [
  {
    id: "rpg",
    title: "Pendekar Suryakerta",
    description: "Jelajahi dunia Nusantara! Gerakkan karakter, temukan harta, dan mulai petualangan epik.",
    categories: ["Tantangan"],
    icon: Shield,
    gradient: "from-amber-600 via-orange-600 to-amber-800",
    accentColor: "#D97706",
    href: "/arena/game/rpg",
    xp: "+100 XP",
    players: "Sendiri",
    time: "~10 menit",
    badge: { text: "Baru", type: "new" },
    featured: true,
    // P2.8 LAUNCH — PUBLISHED + KHUSUS PREMIUM (Early Access).
    // Terlihat di discovery; gameplay dijaga server-side via entitlement
    // Premium (route + API). Non-Premium melihat halaman terkunci.
    premiumOnly: true,
    // P2.10-FREEZE: Pendekar Suryakerta paused until next week.
    // Hidden from all discovery. Founder/admin bypass in RPG page.
    unpublished: true,
  },
  {
    id: "kuis-tempur",
    title: "Kuis Tempur",
    description: "Jawab kuis untuk menyerang. Lawan bot atau ajak teman bertanding.",
    categories: ["Kompetitif", "Tantangan"],
    icon: Swords,
    gradient: "from-red-500 via-rose-600 to-red-800",
    accentColor: "#EF4444",
    href: "/arena/game/kuis-tempur",
    xp: "+80 XP",
    players: "2–8 pemain",
    time: "~5 menit",
    multiplayer: true,
    soloSaatOffline: {
      players: "Sendiri melawan bot",
      desc: "Bertahan di arena! Jawab benar untuk menyerang, salah kamu yang terluka.",
    },
    badge: { text: "Terpopuler", type: "hot" },
  },
  {
    id: "menara",
    title: "Menara Cerdas",
    description: "Panjat menara dengan menjawab soal dari pelajaranmu — makin tinggi makin seru!",
    categories: ["Tantangan"],
    icon: Mountain,
    gradient: "from-violet-500 via-purple-600 to-fuchsia-700",
    accentColor: "#8B5CF6",
    href: "/arena/game/menara",
    xp: "+60 XP",
    players: "Sendiri",
    time: "~3 menit",
    badge: { text: "Baru", type: "new" },
  },
  {
    id: "irama-kata",
    title: "Irama Kata",
    description: "Kata jatuh di 4 jalur mengikuti irama — ketuk hanya kata yang sesuai aturan!",
    categories: ["Kata", "Cepat"],
    icon: Clock,
    gradient: "from-orange-500 via-rose-500 to-red-600",
    accentColor: "#F97316",
    href: "/arena/game/irama-kata",
    xp: "+60 XP",
    players: "Sendiri",
    time: "~1 menit",
  },
  {
    id: "benar-salah",
    title: "Benar atau Salah",
    description: "Nilai jawaban yang muncul, lalu pelajari soal yang keliru.",
    categories: ["Cepat", "Tantangan"],
    icon: ThumbsUp,
    gradient: "from-emerald-400 via-teal-500 to-cyan-600",
    accentColor: "#14B8A6",
    href: "/arena/game/benar-salah",
    xp: "+50 XP",
    players: "Sendiri",
    time: "~1 menit",
  },
  {
    id: "petualangan-kata",
    title: "Petualangan Kata",
    description: "Bantu Si Cerdik Zelby menangkap kata yang benar di hutan ajaib!",
    categories: ["Kata"],
    icon: TreePine,
    gradient: "from-emerald-500 via-green-600 to-emerald-700",
    accentColor: "#10B981",
    href: "/arena/game/petualangan-kata",
    xp: "+90 XP",
    players: "Sendiri",
    time: "~1,5 menit",
    badge: { text: "Baru", type: "new" },
  },
  {
    id: "bermain-kata",
    title: "BERMAIN KATA",
    description: "Susun huruf, lengkapi kalimat, dan pelajari arti kata bersama Zelby. Untuk TK–SD.",
    categories: ["Kata", "Literasi"],
    icon: BookOpen,
    gradient: "from-sky-500 via-cyan-500 to-blue-600",
    accentColor: "#0EA5E9",
    href: "/arena/game/bermain-kata",
    xp: "Stiker",
    players: "Sendiri",
    time: "~3 menit",
    badge: { text: "Baru", type: "new" },
    featured: true,
    // Kanonik: artwork ORIGINAL "Bermain Kata.png" (1536x1024) — SINGLE SOURCE.
    artwork: "/images/bermain-kata/bermain-kata.webp",
  },
  {
    id: "tebak-kata",
    title: "Tebak Kata",
    description: "Deskripsi muncul, tebak namanya! Semakin cepat, semakin tinggi skor.",
    categories: ["Kata", "Literasi"],
    icon: Type,
    gradient: "from-cyan-500 to-cyan-600",
    accentColor: "#06B6D4",
    href: "/arena/game/tebak-kata",
    xp: "+60 XP",
    players: "Sendiri",
    time: "~3 menit",
  },
  {
    id: "teka-teki-silang",
    title: "Teka-Teki Silang",
    description: "Pecahkan kata. Asah literasi. 12 level, soal baru tiap main!",
    categories: ["Literasi", "Kata"],
    icon: Grid3x3,
    gradient: "from-sky-500 via-cyan-600 to-sky-800",
    accentColor: "#38BDF8",
    href: "/arena/game/teka-teki-silang",
    xp: "+75 XP",
    players: "Sendiri",
    time: "~5 menit",
    badge: { text: "Baru", type: "new" },
  },
  {
    id: "susun-kata",
    title: "Susun Kata",
    description: "Huruf-huruf acak! Susun menjadi kata yang benar dalam waktu terbatas.",
    categories: ["Kata"],
    icon: Puzzle,
    gradient: "from-emerald-500 via-emerald-600 to-teal-700",
    accentColor: "#10B981",
    href: "/arena/game/susun-kata",
    xp: "+50 XP",
    players: "Sendiri",
    time: "~3 menit",
  },
  {
    id: "lari-kata",
    title: "Lari Kata",
    description: "60 detik, 20 soal. Jawab secepat kilat dan raih rentetan tinggi!",
    categories: ["Cepat", "Kata"],
    icon: Zap,
    gradient: "from-amber-500 via-amber-600 to-orange-700",
    accentColor: "#F59E0B",
    href: "/arena/game/lari-kata",
    xp: "+70 XP",
    players: "Sendiri",
    time: "~1 menit",
    badge: { text: "Baru", type: "new" },
  },
  {
    id: "tantang",
    asynchronousDuel: true,
    title: "Tantang Teman",
    description: "Tantang teman sekelas menjawab 10 soal. Kalian bisa bermain bergiliran.",
    categories: ["Kompetitif"],
    icon: Users,
    gradient: "from-fuchsia-500 via-pink-600 to-rose-600",
    accentColor: "#D946EF",
    href: "/arena/game/tantang",
    xp: "+60 XP",
    players: "2 pemain",
    time: "~3 menit",
  },
  {
    id: "misi-kata",
    artwork: "/images/arena/misi-kata.webp",
    title: "Misi Kata",
    description: "Cari huruf bersama teman. Susun kata untuk membuka portal ke Kepulauan Aksara.",
    categories: ["Kata", "Tantangan"],
    icon: TreePine,
    gradient: "from-bc-accent via-bc-info to-bc-violet",
    accentColor: "var(--clr-accent)",
    href: "/arena/game/misi-kata",
    xp: "Latihan",
    players: "2–4 pemain",
    time: "3 misi",
    multiplayer: true,
    badge: { text: "Uji coba", type: "new" },
  },
  {
    id: "adu-cepat",
    title: "Adu Cepat",
    description: "Duel langsung dengan satu lawan. Baca soal dengan teliti, lalu jawab secepatmu.",
    categories: ["Kompetitif", "Cepat"],
    icon: Gauge,
    gradient: "from-blue-500 via-indigo-600 to-violet-800",
    accentColor: "#3B82F6",
    href: "/arena/game/adu-cepat",
    xp: "Sesuai skor",
    players: "2 pemain",
    time: "~5 menit",
    multiplayer: true,
  },
];

export type ArenaMode = "Semua" | "Sendiri" | "Bersama";

export function arenaGame(game: GameDefinition, multiplayerEnabled: boolean) {
  const offline = Boolean(game.multiplayer && !multiplayerEnabled);
  const solo = (!game.multiplayer && !game.asynchronousDuel) || Boolean(game.soloSaatOffline);
  const group = !offline && Boolean(game.multiplayer || game.asynchronousDuel);
  return {
    ...game,
    status: offline && !solo ? "SOON" as const : "LIVE" as const,
    solo, group,
    players: game.soloSaatOffline ? (offline ? game.soloSaatOffline.players : "Solo atau " + game.players) : game.players,
    description: offline && game.soloSaatOffline ? game.soloSaatOffline.desc : game.description,
  };
}

export function matchesGame(game: ReturnType<typeof arenaGame>, mode: ArenaMode, category: GameCategory | "Semua", query: string) {
  if (mode === "Sendiri" && !game.solo) return false;
  if (mode === "Bersama" && !game.group) return false;
  if (category !== "Semua" && !game.categories.includes(category)) return false;
  const clean = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const searchable = clean([game.title, game.description, ...game.categories].join(" "));
  return clean(query).split(" ").every(word => searchable.includes(word));
}

export function gameById(id: string): GameDefinition | undefined {
  return GAME_REGISTRY.find((g) => g.id === id);
}

export function featuredGame(): GameDefinition {
  const published = GAME_REGISTRY.filter((g) => !g.unpublished);
  return (
    published.find((g) => g.featured) ??
    published[0] ??
    GAME_REGISTRY[0]
  );
}

/**
 * GAME CARD ARTWORK — peta aset visual kartu gim (public/images/GIM Card).
 *
 * Khusus untuk kartu gim di Game Hub (/arena/game) — TIDAK menyentuh banner
 * hero (featuredGame().artwork tetap dipakai di sana). Setiap game dipetakan
 * ke artwork yang paling menggambarkan gameplay-nya (game identity first).
 *
 * Semua 11 game aktif punya artwork (11/11). Catatan rasio: 8 aset lama
 * 1448x1086 (4:3), 3 aset baru (bermain-kata/menara/susun-kata/tantang)
 * 1536x1024 (3:2) — area kartu memakai aspect-[4/3] + object-cover, jadi aset
 * 3:2 dipotong ~11% vertikal (terpusat) agar konsisten dengan kartu lain.
 *
 * BERMAIN KATA memakai artwork ORIGINAL "Bermain Kata.png" (canonical PNG
 * 1536x1024) sebagai satu-satunya sumber visual — tidak ada turunan JPG/WEBP.
 */
export const GAME_CARD_ARTWORK: Record<string, string> = {
  "rpg": "/images/GIM%20Card/RPG-card.png",
  "kuis-tempur": "/images/GIM%20Card/Kuis%20Tempur-card.webp",
  "teka-teki-silang": "/images/GIM%20Card/TTS-card.webp",
  "tebak-kata": "/images/GIM%20Card/tebak%20kata-card2.webp",
  "lari-kata": "/images/GIM%20Card/lari%20kata-card2.webp",
  "irama-kata": "/images/GIM%20Card/Irama%20Kata-card.webp",
  "benar-salah": "/images/GIM%20Card/benar-salah-card.webp",
  "petualangan-kata": "/images/GIM%20Card/petualangan%20kata-card.webp",
  "bermain-kata": "/images/bermain-kata/bermain-kata.webp",
  "menara": "/images/GIM%20Card/menara%20kata-card.webp",
  "susun-kata": "/images/GIM%20Card/Susun%20kata-card.webp",
  "misi-kata": "/images/arena/misi-kata.webp",
  "adu-cepat": "/images/arena/adu-cepat.webp",
  "tantang": "/images/GIM%20Card/Tantang%20teman%20card.webp",
};
