// World units and the eight pickup points follow game-server/src/misi-kata.ts.
// Keep the playable square (-6..6) free of solid obstacles below head height.
export const wings = ["Pustaka", "Cerita", "Sajak", "Bahasa"];
export const accents = [0x149eaf, 0xea5847, 0x8754ce, 0x279762];
const gold = 0xffbf52,
  ivory = 0xffedc5,
  ink = 0x273361,
  wood = 0x924753;
const tau = Math.PI * 2;
type V = [number, number, number];
export class Mesh {
  data: number[] = [];
  angle = 0;
  origin: V = [0, 0, 0];
  anchor(x: number, y: number, z: number, a = 0) {
    this.origin = [x, y, z];
    this.angle = a;
  }
  point(x: number, y: number, z: number): V {
    const [u, v, w] = this.origin,
      c = Math.cos(this.angle),
      s = Math.sin(this.angle);
    return [u + c * x + s * z, v + y, w + c * z - s * x];
  }
  tri(a: V, b: V, c: V, color: number, light = 1) {
    const r = ((color >> 16) * light) / 255,
      g = (((color >> 8) & 255) * light) / 255,
      h = ((color & 255) * light) / 255;
    for (const p of [a, b, c]) this.data.push(...p, r, g, h);
  }
  quad(a: V, b: V, c: V, d: V, color: number, l = 1) {
    this.tri(a, b, c, color, l);
    this.tri(a, c, d, color, l);
  }
  // Tapered prisms also form domes, lamps, pitched roofs, and the island cliffs.
  prism(
    x: number,
    y: number,
    z: number,
    rx: number,
    rz: number,
    height: number,
    color: number,
    n = 8,
    taper = 1,
    offset = 0,
  ) {
    const ring = (i: number, top: boolean) => {
      const a = (tau * (i + 0.5)) / n,
        s = (top ? taper : 1) / Math.cos(Math.PI / n);
      return this.point(
        x + Math.sin(a) * rx * s,
        y + (top ? height : 0),
        z + Math.cos(a) * rz * s + (top ? offset : 0),
      );
    };
    const center = this.point(x, y + height, z + offset),
      bottom = this.point(x, y, z);
    for (let i = 0; i < n; i++) {
      const a = ring(i, false),
        b = ring(i + 1, false),
        c = ring(i + 1, true),
        d = ring(i, true);
      const sun =
        0.82 - 0.16 * Math.sin((tau * (i + 1)) / n + this.angle + 0.6);
      if (height) {
        this.quad(a, b, c, d, color, sun);
        this.tri(bottom, b, a, color, 0.6);
      }
      if (taper) this.tri(center, d, c, color, 1.06);
    }
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
  ) {
    this.prism(x, y, z, w / 2, d / 2, h, color, 4);
  }
  // Icosahedron-like crowns with staggered upper and lower facets.
  orb(x: number, y: number, z: number, r: number, h: number, color: number) {
    const ring = (i: number, t: number) =>
      this.point(
        x + Math.sin(((i + t * 0.5) * tau) / 7) * r,
        y + (t - 0.5) * h * 0.9,
        z + Math.cos(((i + t * 0.5) * tau) / 7) * r,
      );
    const high = this.point(x, y + h, z),
      low = this.point(x, y - h, z);
    for (let i = 0; i < 7; i++) {
      const a = ring(i, 0),
        b = ring(i + 1, 0),
        c = ring(i, 1),
        d = ring(i + 1, 1),
        k = 0.1 * Math.cos(i + this.angle);
      this.tri(low, b, a, color, 0.65 + k);
      this.tri(a, b, c, color, 0.82 + k);
      this.tri(c, d, b, color, 0.95 + k);
      this.tri(high, c, d, color, 1.08 + k);
    }
  }
}
export function garden() {
  const m = new Mesh();
  let seed = 37;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tower = (x: number, z: number, y: number, s: number, hue: number) => {
    m.prism(x, y, z, s, s, 4 * s, ivory);
    for (const j of [1, 2.6, 3.85])
      m.prism(x, y + j * s, z, s * 1.13, s * 1.13, 0.17 * s, gold);
    m.prism(x, y + 4 * s, z, 1.38 * s, 1.38 * s, 1.21 * s, hue, 8, 0.48);
    m.prism(x, y + 5.15 * s, z, 0.75 * s, 0.75 * s, 1.5 * s, hue, 8, 0.05);
    m.orb(x, y + 6.7 * s, z, 0.16 * s, 0.23 * s, gold);
    m.tri(
      m.point(x, y + 6.5 * s, z),
      m.point(x, y + 7.5 * s, z),
      m.point(x + 1.1 * s, y + 7 * s, z),
      0xff5956,
    );
  };
  for (let x = -6.5; x < 7; x++)
    for (let z = -6.5; z < 7; z++) m.box(x, -0.12, z, 1, 0.1, 1, 0x79c883);
  for (let i = 0; i < 20; i++) {
    m.anchor(0, 0, 0, (i * tau) / 20);
    const z = 23 + rand() * 9;
    m.orb(0, 2 + rand() * 7, z, 5, 1.7, 0xfffcf1);
    m.orb(2, 4 + rand() * 6, z, 3, 2, 0xfffcf1);
    if (i % 2) continue;
    const y = 5 + rand() * 6;
    m.prism(0, y - 5, z - 6, 0.1, 0.1, 5, 0x645b90, 7, 24);
    m.prism(0, y, z - 6, 2.6, 2.6, 0.45, 0x64c987);
    tower(0.4, z - 6, y + 0.4, 0.68, accents[i % 3]);
    tower(-1, z - 6, y + 0.4, 0.4, accents[i % 3]);
  }
  for (let i = 0; i < 4; i++) {
    m.anchor(0, 0, 0, (i * Math.PI) / 2);
    const hue = accents[i],
      flower = [0xff87a8, 0xffac42, 0xc797ff, 0x7bdf76][i];
    for (let j = 0; j < 7; j++) {
      for (const k of [-1, 1]) {
        m.box(
          0.51 * k,
          0,
          j + 0.5,
          0.988,
          0.02,
          0.97,
          j % 2 ? 0xf4c99b : 0xffdfad,
        );
        m.box(1.07 * k, 0.005, j + 0.5, 0.093, 0.025, 0.976, 0xffedbc);
        m.box(1.17 * k, 0.005, j + 0.5, 0.05, 0.022, 1, 0x2c978a);
      }
    }
    // Corner lawns and little stepping stones.
    for (let j = 0; j < 5; j++)
      m.prism(1.48 + j, 0.018, 1.48 + j, 0.53, 0.53, 0, 0xe3d6ac, 8);
    for (let j = 0; j < 48; j++) {
      const x = 1.3 + rand() * 4.8,
        z = 1.3 + rand() * 4.8;
      if (Math.abs(x - z) < 0.75) continue;
      m.prism(x, 0.002, z, 0.24, 0.15, 0, j % 2 ? 0x63b77e : 0x99d769, 6);
      m.prism(x, 0.01, z, 0.045, 0.03, 0.1 + rand() * 0.14, 0x41996b, 4, 0);
      if (j % 3 === 0) m.orb(x, 0.16, z, 0.085, 0.063, j % 2 ? flower : ivory);
    }
    tower(6.9, 7, 0, 1.12, hue);
    m.box(0, 0, 6.79, 13.6, 0.54, 0.31, wood);
    m.box(0, 0.54, 6.79, 13.6, 0.11, 0.44, gold);
    for (const k of [-1, 1]) {
      const x = 4.28 * k;
      m.prism(x, 0, 6.85, 0.32, 0.32, 3, wood, 7, 0.6);
      for (let j = 0; j < 10; j++) {
        const a = j * 2.4;
        m.orb(
          x + Math.sin(a) * 1.23,
          2.65 + rand() * 1.4,
          6.9 + Math.cos(a) * 0.94,
          1.12,
          1.02,
          flower,
        );
      }
      m.orb(x, 4.17, 6.9, 1.39, 1.28, flower);
      for (let j = 0; j < 9; j++) {
        const u = k * (2.24 + j * 0.44);
        m.orb(u, 0.48, 6.48, 0.4, 0.45, j % 2 ? 0x33936d : 0x58af61);
        m.orb(u, 0.85, 6.33, 0.13, 0.12, j % 3 ? flower : ivory);
      }
      // Back pillars sit beyond the server clamp. The entrance is a cantilever.
      m.prism(1.84 * k, 0, 6.4, 0.21, 0.21, 3.2, wood);
      for (const y of [0.15, 2.5, 2.95])
        m.prism(1.84 * k, y, 6.4, 0.29, 0.29, 0.19, gold);
      m.box(k * 1.94, 2.94, 5, 0.21, 0.25, 3.23, wood);
      m.box(k * 1.66, 2.69, 3.52, 0.045, 0.54, 0.045, gold);
      m.prism(k * 1.66, 2.28, 3.52, 0.18, 0.18, 0.42, 0xffed88, 6, 0.82);
      for (const y of [2.24, 2.68])
        m.prism(k * 1.66, y, 3.52, 0.19, 0.19, 0.07, wood);
    }
    // Shelves, color-coded spines and an illuminated window.
    m.box(0, 0, 6.72, 3.76, 3.45, 0.24, ink);
    for (let j = 0; j < 6; j++) {
      const y = 0.15 + j * 0.47;
      m.box(0, y, 6.49, 3.54, 0.066, 0.35, 0xbd6c47);
      for (let k = 0; k < 22; k++) {
        const x = (k - 10.5) * 0.158;
        if (j < 5 && Math.abs(x) < 0.55) continue;
        const h = 0.2 + rand() * 0.205;
        m.box(
          x,
          y + 0.066,
          6.45,
          0.14,
          h,
          0.22,
          [gold, 0xff6978, 0x45d0cc, ivory, hue][Math.floor(rand() * 5)],
        );
        if (k % 3 === 0) m.box(x, y + 0.12, 6.33, 0.139, 0.028, 0.013, gold);
      }
    }
    m.box(0, 0.1, 6.31, 1.15, 2.44, 0.08, gold);
    m.box(0, 0.16, 6.25, 1.01, 2.33, 0.08, hue);
    for (let j = 0; j < 4; j++)
      m.prism(0, 0.21 + j * 0.51, 6.19, 0.085, 0.035, 0.38, 0xfff2a1, 4, 0);
    m.box(0, 2.88, 3.53, 4.44, 0.34, 0.32, wood);
    m.box(0, 2.85, 3.51, 4.52, 0.075, 0.39, gold);
    for (let j = 0; j < 3; j++) {
      const r = 2.45 - j * 0.55,
        y = 3.2 + j * 0.58;
      m.prism(0, y, 5, r, r * 0.84, 0.1, gold, 4);
      m.prism(
        0,
        y + 0.099,
        5,
        r,
        r * 0.84,
        0.62,
        hue,
        4,
        j === 2 ? 0.06 : 0.55,
      );
    }
    m.prism(0, 5.12, 5, 0.15, 0.15, 0.68, gold, 6, 0);
    m.orb(0, 5.82, 5, 0.15, 0.24, 0xffed81);
    // Soft shade under the overhang and tree canopy.
    for (const k of [-1, 1])
      m.prism(4.8 * k, 0.023, 5.44, 1.7, 1.14, 0, 0x5eaa81, 11);
    m.box(0, 0.021, 5.28, 2, 0.006, 2.86, 0xd4ad94);
    for (const j of [0, 1, 2])
      m.box(
        0,
        0.028,
        4.2 + j * 0.87,
        1.83,
        0.01,
        0.83,
        j === 1 ? 0xeac3a1 : 0xf6d8ad,
      );
  }
  m.anchor(0, 0, 0);
  for (const [i, col] of [gold, ink, 0x1aa49b, gold, ink].entries())
    m.prism(
      0,
      0.04 + i * 0.003,
      0,
      1.78 - i * 0.095,
      1.78 - i * 0.095,
      0,
      col,
      32,
    );
  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16,
      tip = i % 2 ? 1 : 1.37;
    const v = (k: number, r: number) =>
      m.point(Math.sin(a + k) * r, 0.06, Math.cos(a + k) * r);
    m.tri(v(-0.196, 0.38), v(0, tip), v(0, 0.3), gold);
    m.tri(v(0.196, 0.38), v(0, tip), v(0, 0.3), ivory);
  }
  return new Float32Array(m.data);
}
