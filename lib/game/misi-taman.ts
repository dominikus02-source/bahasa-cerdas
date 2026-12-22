import { art } from "./misi-seni";
export type Point = { x: number; z: number };
export type Player = Point & { number: number; online: boolean };
export type Tile = Point & { letter: string; by: number | null };
export type Mission = {
  code: string;
  me: number;
  host: number;
  phase: "wait" | "hunt" | "spell" | "solved";
  players: Player[];
  tiles: Tile[];
  round: number;
  clue: string;
  fact: string;
  revision: number;
  order: number[];
  notice: string;
};

// Perspective projection. Clip ground and wall polygons against the near plane before division.
export function paint(
  canvas: HTMLCanvasElement,
  eye: Point,
  yaw: number,
  tilt: number,
  tiles: Tile[],
  others: Player[],
  radar: boolean,
  round = 0,
) {
  const c = canvas.getContext("2d")!;
  const w = canvas.width,
    h = canvas.height,
    f = Math.min(w * 0.83, h * 0.93),
    mid = h * (0.52 + tilt),
    co = Math.cos(yaw),
    si = Math.sin(yaw);
  const local = (x: number, z: number) => [
    (x - eye.x) * co - (z - eye.z) * si,
    (x - eye.x) * si + (z - eye.z) * co,
  ];
  const sky = c.createLinearGradient(0, 0, 0, h);
  (round === 2
    ? ["#42358f", "#f38596", "#ffe1a1", "#fae4ca", "#58aec4"]
    : ["#557ae2", "#7acdf9", "#fff1cd", "#fae4ca", "#7dcce4"]
  ).forEach((v, i) => sky.addColorStop([0, 0.25, 0.47, 0.5, 1][i], v));
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  function polygon(color: string, vertices: number[][]) {
    const points = vertices.map(([x, y, z]) => {
      const [u, d] = local(x, z);
      return [u, 1.52 - y, d];
    });
    c.beginPath();
    for (let i = 0; i < points.length; i++) {
      const [x, y, d] = points[i],
        [a, b, t] = points[(i + 1) % points.length];
      if (d >= 0.08) c.lineTo(w / 2 + (f * x) / d, mid + (f * y) / d);
      if (d >= 0.08 !== t >= 0.08) {
        const k = (0.08 - d) / (t - d);
        c.lineTo(
          w / 2 + (f * (x + k * (a - x))) / 0.08,
          mid + (f * (y + k * (b - y))) / 0.08,
        );
      }
    }
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  const rect = (
    x: number,
    y: number,
    a: number,
    b: number,
    color: string,
    r = 0,
  ) => {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, a, b, r);
    c.fill();
  };
  const oval = (x: number, y: number, a: number, b: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, a, b, 0, 0, 7);
    c.fill();
  };
  const label = (s: string, y: number, size: number, color: string) => {
    c.font = "900 " + size + "px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = color;
    c.fillText(s, 0, y);
  };
  const items: { d: number; draw: () => void }[] = [];
  function sprite(
    x: number,
    z: number,
    width: number,
    draw: (scale: number) => void,
  ) {
    const [u, d] = local(x, z);
    if (d < 0.12 || Math.abs(u) > (d * w) / (2 * f) + width / 2) return;
    items.push({
      d,
      draw: () => {
        c.save();
        c.translate(w / 2 + (f * u) / d, mid + (1.52 * f) / d);
        draw(f / d);
        c.restore();
      },
    });
  }
  function scene(
    x: number,
    z: number,
    key: string,
    width: number,
    y = 0,
    opacity = 1,
  ) {
    sprite(x, z, width, (s) => {
      c.globalAlpha = opacity;
      c.drawImage(
        art(key),
        (-s * width) / 2,
        -s * (width + y),
        s * width,
        s * width,
      );
    });
  }
  function flush() {
    items.sort((a, b) => b.d - a.d).forEach((it) => it.draw());
    items.length = 0;
  }
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16,
      r = 45 + (i % 5);
    scene(
      Math.sin(a) * r,
      Math.cos(a) * r,
      "cloud",
      14 + (i % 8),
      5 + (i % 3) * 6,
      0.8,
    );
    if (i % 4 === 2)
      scene(
        Math.sin(a) * 24,
        Math.cos(a) * 24,
        "island",
        6 + (i % 5),
        9 + (i % 3) * 2,
        0.85,
      );
  }
  flush();
  polygon(round ? "#24afbd" : "#63bf87", [
    [-7, 0, -7],
    [7, 0, -7],
    [7, 0, 7],
    [-7, 0, 7],
  ]);
  function disc(
    x: number,
    z: number,
    r: number,
    color: string,
    b = r,
    count = 24,
  ) {
    polygon(
      color,
      Array.from({ length: count }, (_, i) => [
        x + r * Math.cos((6.283 * i) / count),
        0.01,
        z + b * Math.sin((6.283 * i) / count),
      ]),
    );
  }
  if (round)
    for (const k of [-1, 1]) {
      for (const [x, z] of [
        [0, 5 * k],
        [5 * k, 0],
        [4, 4 * k],
        [-4, 4 * k],
      ]) {
        disc(x, z, 1.56, "#f6d697");
        disc(x, z, 1.41, "#55bf7a");
      }
    }
  for (let x = -7; x < 7; x++)
    for (let z = -7; z < 7; z++) {
      const m = (x + 9) * 137 + (z + 8) * 31;
      if (Math.abs(x + 0.5) < 1 || Math.abs(z + 0.5) < 1) {
        const stone = ["#ffddaa", "#ffdfb8", "#ffecbe", "#f2c494"][m % 4];
        polygon(round ? (m % 2 ? "#d87840" : "#e69754") : stone, [
          [x + 0.06, 0, z + 0.02],
          [x + 0.95, 0, z + 0.02],
          [x + 0.99, 0, z + 0.08],
          [x + 0.99, 0, z + 0.91],
          [x + 0.92, 0, z + 0.985],
          [x + 0.06, 0, z + 0.985],
          [x + 0.01, 0, z + 0.94],
          [x + 0.01, 0, z + 0.08],
        ]);
        disc(x + 0.5, z + 0.5, 0.075, "#dc9862", 0.075, 4);
      } else {
        if (round) {
          disc(x + 0.37, z + 0.6, 0.13, "#74dce0", 0.024, 6);
          continue;
        }
        disc(x + 0.43, z + 0.38, 0.44, m % 2 ? "#70c983" : "#56b780", 0.23, 7);
        for (let j = 0; j < 3; j++) {
          const u = x + ((m + j * 19) % 37) / 37,
            v = z + ((m + j * 13) % 29) / 29;
          polygon(j % 2 ? "#379774" : "#a8df72", [
            [u, 0, v],
            [u + 0.065, 0, v + 0.12],
            [u + 0.08, 0, v + 0.04],
            [u + 0.16, 0, v + 0.1],
            [u + 0.12, 0, v],
          ]);
        }
      }
    }
  for (const [i, color] of [
    "#be805d",
    "#ffe4a6",
    "#25948b",
    "#143b62",
    "#ffe8a8",
    "#2d9c9c",
  ].entries())
    disc(0, 0, [2.22, 2.16, 2.1, 1.9, 1.69, 1.62][i], color, undefined, 48);
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8,
      tip = i % 2 ? 1.1 : 1.58;
    const at = (k: number, r: number) => [
      Math.sin(a + k) * r,
      0.02,
      Math.cos(a + k) * r,
    ];
    polygon("#ffdb74", [at(-0.196, 0.57), at(0, tip), at(0.196, 0.57)]);
    polygon("#fff7cb", [at(-0.196, 0.57), at(0, tip), at(0, 0.58)]);
  }
  disc(0, 0, 0.65, "#f7cb6f");
  disc(0, 0, 0.56, "#214376");
  disc(0, 0, 0.4, "#f9e7a6", 0.4, 4);
  for (let i = 0; i < 4; i++) {
    const side = (x: number, y: number, z: number) =>
      [
        [x, y, z],
        [z, y, -x],
        [-x, y, -z],
        [-z, y, x],
      ][i];
    function place(x: number, z: number, key: string, size: number) {
      const [a, , b] = side(x, 0, z);
      scene(a, b, key, size);
    }
    for (const [lo, hi, col] of [
      [0, 0.34, "#836384"],
      [0.34, 0.46, "#ffc27c"],
      [0.46, 0.52, "#fff2c8"],
    ] as const)
      polygon(col, [
        side(-6.8, lo, 6.8),
        side(6.8, lo, 6.8),
        side(6.8, hi, 6.8),
        side(-6.8, hi, 6.8),
      ]);
    place(0, 8.1, "gate" + i, 6.1);
    for (const k of [-1, 1]) {
      place(4.4 * k, 7.25, "tree" + i, 4.6);
      place(2.7 * k, 6.7, "lamp", 1.95);
      for (let j = 0; j < 4; j++)
        place((2.1 + j * 1.32) * k, 6.46, "flower", 1.65);
      const [x, , z] = side(4.6 * k, 0, 6.3);
      disc(x, z, 1.96, "#174a6a33", 1.1);
    }
    place(6.7, 6.7, "tree" + ((i + 1) % 4), 5.7);
  }
  for (const p of others)
    if (p.online) {
      disc(p.x, p.z, 0.38, "#19264b55", 0.26);
      sprite(p.x, p.z, 1.6, (s) => {
        const a = Math.min(s, h * 0.39);
        c.drawImage(
          art("hero" + (p.number - 1)),
          -0.87 * a,
          -1.74 * a,
          1.74 * a,
          1.74 * a,
        );
        c.scale(a, a);
        rect(-0.26, -2.08, 0.52, 0.32, "#152045ed", 0.16);
        label("P" + p.number, -1.91, 0.2, "white");
      });
    }
  for (const t of tiles)
    if (t.by === null) {
      disc(t.x, t.z, 0.52, "#49395955", 0.37);
      disc(t.x, t.z, 0.39, "#ffed93", 0.28);
      disc(t.x, t.z, 0.33, "#e69c41", 0.23);
      sprite(t.x, t.z, 1.5, (s) => {
        const a = Math.min(s, h * 0.32, w * 0.31);
        c.translate(0, -1.21 * s);
        c.scale(a, a);
        const halo = c.createRadialGradient(0, 0, 0.24, 0, 0, 0.96);
        halo.addColorStop(0, "#fff8a5cb");
        halo.addColorStop(1, "#ffe57c00");
        c.fillStyle = halo;
        c.fillRect(-1, -1, 2, 2);
        rect(-0.44, -0.46, 0.88, 0.97, "#903e27", 0.18);
        rect(-0.44, -0.51, 0.88, 0.95, "#ffac26", 0.18);
        rect(-0.425, -0.505, 0.85, 0.903, "#ffffdb", 0.17);
        rect(-0.378, -0.449, 0.756, 0.792, "#ffc148", 0.14);
        rect(-0.35, -0.423, 0.7, 0.724, "#ffdb64", 0.12);
        label(t.letter, -0.025, 0.61, "#412843");
        for (const [x, y, r] of [
          [-0.51, -0.39, 0.12],
          [0.52, 0.26, 0.09],
          [0.35, -0.58, 0.066],
        ]) {
          c.fillStyle = "#fffcdc";
          c.beginPath();
          c.moveTo(x, y - r);
          c.lineTo(x + r * 0.22, y - r * 0.22);
          c.lineTo(x + r, y);
          c.lineTo(x + r * 0.22, y + r * 0.22);
          c.lineTo(x, y + r);
          c.lineTo(x - r * 0.22, y + r * 0.22);
          c.lineTo(x - r, y);
          c.lineTo(x - r * 0.22, y - r * 0.22);
          c.fill();
        }
      });
    }
  flush();
  if (!radar) return;
  const r = Math.min(w * 0.105, h * 0.115, 75);
  c.save();
  c.translate(w - r - 16, r + 16);
  rect(-r, -r, 2 * r, 2 * r, "#123354dc", r * 0.24);
  for (const t of tiles)
    if (t.by === null)
      oval((t.x * r) / 7, (-t.z * r) / 7, 0.09 * r, 0.09 * r, "#ffdd6c");
  for (const p of others)
    if (p.online)
      oval((p.x * r) / 7, (-p.z * r) / 7, 0.075 * r, 0.075 * r, "#65e5f6");
  c.translate((eye.x * r) / 7, (-eye.z * r) / 7);
  c.rotate(yaw);
  c.scale(r, r);
  c.beginPath();
  c.moveTo(0, -0.2);
  c.lineTo(0.13, 0.11);
  c.lineTo(0, 0.06);
  c.lineTo(-0.13, 0.11);
  c.fillStyle = "white";
  c.fill();
  c.restore();
}
