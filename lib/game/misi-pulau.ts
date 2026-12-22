import { Mesh, accents } from "./misi-ruang";

const sun = 0xffcf67,
  rock = 0x3d516e,
  jade = 0x39bb78,
  ivory = 0xfff4cf;
export function islands() {
  const m = new Mesh();
  // The server allows free movement. Water inside the square is ankle deep.
  for (let x = -7; x < 7; x++)
    for (let z = -7; z < 7; z++) {
      m.box(
        x + 0.5,
        -0.25,
        z + 0.5,
        1,
        0.2,
        1,
        (x + z) % 2 ? 0x229eb6 : 0x26abbd,
      );
      m.box(x + 0.35, -0.044, z + 0.37, 0.22, 0.005, 0.032, 0x84ede3);
    }
  m.prism(0, -0.18, 0, 1.8, 1.8, 0.19, rock, 16);
  m.prism(0, 0.01, 0, 1.75, 1.75, 0.03, 0xf7c181, 16);
  m.prism(0, 0.04, 0, 1.58, 1.58, 0.01, 0x275479, 16);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2,
      color = accents[i];
    m.anchor(0, 0, 0, a);
    for (const j of [0, 0.46]) {
      const tip = m.point(0, 0.065, 1.43 - j);
      for (const k of [-1, 1])
        m.tri(
          tip,
          m.point(0.38 * k, 0.065, 1 - j),
          m.point(0, 0.065, 1.16 - j),
          k === 1 ? sun : ivory,
        );
    }
    for (const [x, z, r] of [
      [0, 5, 1.85],
      [4, 4, 1.48],
    ]) {
      m.prism(x, -0.32, z, r, r, 0.29, 0xe0a063, 10, 0.93);
      m.prism(x, -0.03, z, r * 0.92, r * 0.92, 0.058, jade, 10, 0.96);
    }
    // Four bridges leading to the guardians, and stone paths on the diagonals.
    for (let j = 0; j < 10; j++) {
      const z = 1.48 + j * 0.232;
      m.box(0, -0.04, z, 1.46, 0.102, 0.213, j % 2 ? 0xb86038 : 0xe28b4d);
      for (const s of [-1, 1]) {
        m.box(s * 0.615, 0.063, z, 0.045, 0.006, 0.044, sun);
        if (j % 3 === 0) {
          m.prism(s * 0.775, -0.2, z, 0.073, 0.075, 0.43, rock, 6);
          m.prism(s * 0.775, 0.23, z, 0.08, 0.08, 0.049, sun, 6);
        }
      }
    }
    for (let j = 0; j < 4; j++)
      m.prism(
        1.38 + j * 0.49,
        -0.19,
        1.38 + j * 0.49,
        0.317,
        0.317,
        0.228,
        ivory,
        7,
      );
    for (let j = 0; j < 12; j++) {
      const t = j * 2.4,
        x = 3.94 + Math.cos(t) * 1.035,
        z = 4 + Math.sin(t);
      m.orb(x, 0.057, z, 0.11, 0.099, j % 2 ? 0xff8380 : ivory);
    }
    // Basalt terraces, hanging falls and the gate all stand outside the movement limit.
    for (let j = -4; j <= 4; j++) {
      const x = j * 1.57,
        y = j === 0 ? 2.7 : 1.88 + Math.sin(j * 7 + i) * 0.96;
      m.prism(x, -3, 8.7, 0.99, 1.27, 3 + y, rock, 7, 0.87);
      m.prism(x, y, 8.7, 0.94, 1.15, 0.26, jade, 7);
      for (let k = 0; k < 3; k++)
        m.orb(
          x - 0.58 + k * 0.47,
          y + 0.34,
          8.05,
          0.44,
          0.38,
          k === 2 ? 0x87cd50 : 0x208774,
        );
      if (Math.abs(j) === 2) {
        for (let k = 0; k < 6; k++)
          m.box(
            x - 0.57 + k * 0.222,
            -0.28,
            7.23 - 0.04 * (k % 2),
            0.227,
            y + 0.55,
            0.32,
            k % 2 ? 0x70e1ed : 0x31bacc,
          );
        for (let k = 0; k < 6; k++)
          m.orb(x - 0.72 + k * 0.28, 0.03, 6.97, 0.35, 0.21, 0xe4ffff);
      }
      if (Math.abs(j) === 3) {
        m.prism(x, y, 8, 0.14, 0.14, 1.83, 0x96584a, 7, 0.7);
        for (let k = 0; k < 9; k++) {
          const t = k * 0.698;
          m.tri(
            m.point(x, y + 2, 8),
            m.point(
              x + 0.51 * Math.sin(t - 0.45),
              y + 2.21,
              8 + 0.51 * Math.cos(t - 0.45),
            ),
            m.point(x + 1.51 * Math.sin(t), y + 1.53, 8 + 1.51 * Math.cos(t)),
            k % 2 ? 0x26ab69 : 0x68ce57,
          );
        }
      }
    }
    for (let j = 0; j < 25; j++) {
      let t = j * 0.8 + i;
      m.orb(10 * Math.cos(t), 3.3 + (j % 7), 18 + (j % 4), 2.4, 1.13, 0xfffaff);
    }
    for (const s of [-1, 1]) {
      m.prism(s * 1.6, -0.24, 6.68, 0.35, 0.35, 3.31, rock);
      for (const y of [0.16, 2.58, 3])
        m.prism(s * 1.6, y, 6.68, 0.417, 0.417, 0.127, sun);
      m.prism(s * 1.6, 3.11, 6.68, 0.443, 0.443, 1.16, color, 6, 0.06);
    }
    m.box(0, 2.63, 6.7, 3.58, 0.54, 0.61, 0x263058);
    m.box(0, 3.17, 6.7, 3.79, 0.091, 0.72, sun);
    for (let j = 0; j < 32; j++) {
      const t = (j * Math.PI) / 16;
      m.orb(
        1.16 * Math.sin(t),
        1.27 + 1.26 * Math.cos(t),
        6.53,
        0.163,
        0.164,
        j % 4 ? sun : ivory,
      );
    }
  }
  return new Float32Array(m.data);
}

export function tide(m: Mesh, time: number, team: boolean) {
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    m.anchor(0, 0, 0, a);
    for (const s of [-1, 1])
      for (let j = 0; j < 5; j++) {
        const y = 1 - ((time * 0.68 + j * 0.19) % 1);
        m.box(
          3.14 * s - 0.45 + j * 0.225,
          y * (2.08 + Math.sin(14 * s + i) * 0.96) - 0.12,
          7,
          0.053,
          0.28,
          0.035,
          0xcfffff,
        );
      }
    // A lantern owl guards each portal.
    // Rotate the owl's position with its island.
    m.anchor(
      1.24 * Math.cos(a) + 6.29 * Math.sin(a),
      1.17 + 0.08 * Math.sin(time * 2 + i),
      6.29 * Math.cos(a) - 1.24 * Math.sin(a),
      a,
    );
    m.orb(0, 0, 0, 0.336, 0.437, accents[i]);
    m.orb(0, -0.045, -0.147, 0.246, 0.31, ivory);
    for (const s of [-1, 1]) {
      m.prism(s * 0.19, 0.23, 0, 0.145, 0.12, 0.27, sun, 5, 0.01);
      m.orb(s * 0.137, 0.104, -0.27, 0.139, 0.155, sun);
      m.orb(s * 0.137, 0.104, -0.342, 0.091, 0.111, 0x162956);
      m.orb(s * 0.136, 0.14, -0.407, 0.026, 0.029, ivory);
      m.orb(s * 0.311, 0.045 * Math.sin(time * 4), 0, 0.096, 0.225, 0x233965);
    }
    m.orb(0, -0.006, -0.374, 0.052, 0.081, 0xf18535);
    m.anchor(0, 0, 0, a);
    for (let j = 0; j < 20; j++) {
      const t = time * 0.84 + j * 0.31416,
        r = 0.935 + 0.073 * Math.sin(3 * t + time);
      m.tri(
        m.point(0, 1.27, 6.66),
        m.point(1.09 * Math.sin(t), 1.27 + 1.19 * Math.cos(t), 6.62),
        m.point(
          1.09 * Math.sin(t + 0.315),
          1.27 + 1.19 * Math.cos(t + 0.315),
          6.62,
        ),
        team ? (j % 2 ? 0x12c8ae : 0x37e2ce) : j % 2 ? 0x6546bd : 0x4942a0,
      );
      if (j % 2 === 0)
        m.orb(
          r * Math.sin(t),
          1.27 + r * Math.cos(t),
          6.49,
          0.056,
          0.063,
          team ? sun : ivory,
        );
    }
  }
}
