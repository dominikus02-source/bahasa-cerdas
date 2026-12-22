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
) {
  const c = canvas.getContext("2d")!;
  const w = canvas.width,
    h = canvas.height,
    f = Math.min(w * 0.83, h * 0.93),
    mid = h * (0.46 + tilt),
    co = Math.cos(yaw),
    si = Math.sin(yaw);
  const local = (x: number, z: number) => [
    (x - eye.x) * co - (z - eye.z) * si,
    (x - eye.x) * si + (z - eye.z) * co,
  ];
  const sky = c.createLinearGradient(0, 0, 0, h);
  ["#539de0", "#a1e4ec", "#fff0c4", "#7ad6ac", "#368b78"].forEach((v, i) =>
    sky.addColorStop([0, 0.25, 0.47, 0.5, 1][i], v),
  );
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
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12,
      x = Math.sin(a) * 32,
      z = Math.cos(a) * 32;
    polygon(i % 2 ? "#74bfc2" : "#85cdcc", [
      [x - 10, -2, z + 7],
      [x, 4 + (i % 5), z],
      [x + 10, -2, z - 7],
    ]);
  }
  polygon("#75cda2", [
    [-12, 0, -12],
    [12, 0, -12],
    [12, 0, 12],
    [-12, 0, 12],
  ]);
  for (let x = -7; x < 7; x++)
    for (let z = -7; z < 7; z++) {
      const path = Math.abs(x + 0.5) < 1 || Math.abs(z + 0.5) < 1;
      const color = path
        ? (x + z) % 2
          ? "#f9d79b"
          : "#ffe5b2"
        : (x + z) % 2
          ? "#6cca93"
          : "#75d39b";
      polygon(color, [
        [x, 0, z],
        [x + 0.987, 0, z],
        [x + 0.987, 0, z + 0.987],
        [x, 0, z + 0.987],
      ]);
    }
  const items: { d: number; draw: () => void }[] = [];
  function sprite(x: number, z: number, draw: (scale: number) => void) {
    const [u, d] = local(x, z);
    if (d <= 0.1 || Math.abs(u) > (d * w) / (2 * f) + 2) return;
    items.push({
      d,
      draw: () => {
        c.save();
        c.translate(w / 2 + (u * f) / d, mid + (1.52 * f) / d);
        draw(f / d);
        c.restore();
      },
    });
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
  for (let i = 0; i < 4; i++) {
    const side = (x: number, y: number, z: number) =>
      [
        [x, y, z],
        [z, y, -x],
        [-x, y, -z],
        [-z, y, x],
      ][i];
    for (let j = -7; j < 7; j++) {
      polygon(j % 2 ? "#bd7250" : "#cb8657", [
        side(j, 0, 6.7),
        side(j + 1, 0, 6.7),
        side(j + 1, 0.59, 6.7),
        side(j, 0.59, 6.7),
      ]);
      polygon("#ffce80", [
        side(j, 0.52, 6.7),
        side(j + 1, 0.52, 6.7),
        side(j + 1, 0.65, 6.7),
        side(j, 0.65, 6.7),
      ]);
    }
    for (let j = -6; j <= 6; j += 3) {
      const [x, , z] = side(j, 0, 7.5);
      sprite(x, z, (s) => {
        c.scale(s, s);
        if (j === 0) {
          rect(-1.65, -3.3, 3.3, 3.1, "#713953", 0.12);
          for (let k = 0; k < 3; k++) {
            for (let n = 0; n < 12; n++) {
              const height = 0.46 + ((k + n) % 4) * 0.07;
              rect(
                -1.47 + n * 0.246,
                -1 - k * 0.78 - height,
                0.21,
                height,
                ["#ffb451", "#f56a62", "#83dada", "#bd98e9", "#fff5cc"][
                  (k * 3 + n) % 5
                ],
                0.02,
              );
              rect(-1.47 + n * 0.246, -1.18 - k * 0.78, 0.21, 0.047, "#fff1b8");
            }
            rect(-1.6, -1 - k * 0.78, 3.2, 0.12, "#e59956");
          }
          rect(-1.85, -3.46, 3.7, 0.28, "#ef9660", 0.09);
          rect(-1.38, -3.98, 2.76, 0.66, "#244561", 0.12);
          label(
            ["PUSTAKA", "CERITA", "SAJAK", "BAHASA"][i],
            -3.62,
            0.36,
            "#ffdf8b",
          );
        } else {
          rect(-0.21, -2, 0.42, 2, "#88524a");
          for (let k = 0; k < 3; k++) {
            const y = -1.25 - k * 0.82,
              a = 1.54 - k * 0.21;
            c.beginPath();
            c.moveTo(-a, y);
            c.lineTo(0, y - 2.2);
            c.lineTo(a, y);
            c.closePath();
            c.fillStyle = ["#187d73", "#2aab81", "#61cf88"][k];
            c.fill();
            c.beginPath();
            c.moveTo(0, y);
            c.lineTo(0, y - 2.2);
            c.lineTo(a, y);
            c.fillStyle = "#17526444";
            c.fill();
          }
        }
      });
    }
  }
  for (const p of others)
    if (p.online)
      sprite(p.x, p.z, (s) => {
        c.scale(Math.min(s, h * 0.42), Math.min(s, h * 0.42));
        const color = ["", "#2a75cd", "#af4eb3", "#d65d43", "#208d7e"][
          p.number
        ];
        oval(0, 0, 0.44, 0.11, "#18474444");
        for (const k of [-1, 1])
          rect(k * 0.15 - 0.09, -0.49, 0.18, 0.48, "#20334b", 0.07);
        rect(-0.32, -1.08, 0.64, 0.79, color, 0.2);
        rect(-0.33, -1.57, 0.66, 0.62, "#f6bc8b", 0.22);
        rect(-0.38, -1.67, 0.76, 0.28, color, 0.12);
        rect(-0.3, -1.39, 0.6, 0.24, "#253754", 0.11);
        for (const k of [-1, 1]) oval(k * 0.12, -1.29, 0.036, 0.05, "white");
        rect(-0.27, -2.21, 0.54, 0.46, "#172747", 0.16);
        label("P" + p.number, -1.96, 0.26, "white");
      });
  for (const t of tiles)
    if (t.by === null)
      sprite(t.x, t.z, (s) => {
        const a = Math.min(s, h * 0.31, w * 0.32);
        c.translate(0, -1.34 * s);
        c.scale(a, a);
        rect(-0.48, -0.45, 0.96, 1, "#ae5731", 0.17);
        rect(-0.48, -0.53, 0.96, 0.98, "#fff3aa", 0.17);
        rect(-0.42, -0.47, 0.84, 0.86, "#ffc54c", 0.13);
        label(t.letter, 0, 0.66, "#49283a");
      });
  items.sort((a, b) => b.d - a.d).forEach((it) => it.draw());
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
