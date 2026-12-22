// Small reusable scenery textures, painted once at a fixed resolution.
const atlas = new Map<string, HTMLCanvasElement>();
export function art(key: string) {
  const existing = atlas.get(key);
  if (existing) return existing;
  const sheet = document.createElement("canvas");
  const size = key.startsWith("gate")
    ? 768
    : key.startsWith("tree")
      ? 512
      : 320;
  sheet.width = sheet.height = size;
  const c = sheet.getContext("2d")!;
  c.scale(size / 400, size / 400);
  let seed = 173;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  type Ink = string | CanvasGradient;
  function grad(
    x: number,
    y: number,
    u: number,
    v: number,
    ...colors: string[]
  ) {
    const g = c.createLinearGradient(x, y, u, v);
    colors.forEach((a, i) => g.addColorStop(i / (colors.length - 1), a));
    return g;
  }
  function box(x: number, y: number, w: number, h: number, ink: Ink, r = 0) {
    c.fillStyle = ink;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  function circle(
    x: number,
    y: number,
    w: number,
    h: number,
    ink: Ink,
    angle = 0,
  ) {
    c.fillStyle = ink;
    c.beginPath();
    c.ellipse(x, y, w, h, angle, 0, Math.PI * 2);
    c.fill();
  }
  function path(ink: Ink, d: string) {
    c.fillStyle = ink;
    c.fill(new Path2D(d));
  }
  const n = Number(key.slice(-1)) || 0;
  const gold = grad(
    0,
    0,
    400,
    0,
    "#d1843e",
    "#ffeda0",
    "#f4b44d",
    "#ffeea3",
    "#b06236",
  );
  const cream = grad(0, 155, 0, 384, "#ffedc8", "#fff6da", "#cca58d");
  const navy = "#232752";
  const hues = [
    ["#2de7de", "#18689f", "#273873"],
    ["#ffb672", "#ca4a50", "#602b56"],
    ["#c18dff", "#6751c5", "#393484"],
    ["#98eb93", "#299480", "#165567"],
  ][n % 4];
  const roof = grad(80, 110, 310, 150, ...hues);
  function star(x: number, y: number, r: number, color: Ink) {
    c.save();
    c.translate(x, y);
    c.scale(r, r);
    path(
      color,
      "M0 -1 Q.12 -.13 1 0 Q.12 .13 0 1 Q-.12 .13 -1 0 Q-.12 -.13 0 -1",
    );
    c.restore();
  }
  function turret(x: number, y: number, s: number) {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    box(
      -33,
      -164,
      66,
      164,
      grad(-33, 0, 33, 0, "#cb9079", "#ffebbd", "#fff8d2", "#b98781"),
    );
    for (let j = 0; j < 3; j++) {
      const v = -145 + j * 52;
      box(-36, v - 8, 72, 7, gold, 3);
      for (const i of [-1, 0, 1]) {
        box(i * 20 - 6, v, 12, 32, navy, 6);
        box(
          i * 20 - 4,
          v + 4,
          8,
          24,
          grad(0, v, 0, v + 26, hues[1], "#ffdf7b"),
          4,
        );
      }
    }
    path(roof, "M-50 -160 Q-19 -190 0 -272 Q12 -210 50 -160Z");
    path("#ffffff44", "M0 -270 L-6 -161 L-34 -161Z");
    box(-50, -164, 100, 7, gold, 3);
    box(-3, -299, 6, 35, "#f7ba53");
    circle(0, -270, 6, 6, "#ffdc66");
    path(
      hues[1],
      "M2 -298 Q24 -308 46 -291 L27 -288 L39 -280 Q19 -288 2 -279Z",
    );
    c.restore();
  }
  if (key.startsWith("gate")) {
    turret(58, 384, 0.92);
    turret(342, 384, 0.92);
    box(67, 184, 266, 198, cream);
    for (const x of [82, 268]) {
      box(x - 4, 212, 58, 163, navy, 22);
      for (let row = 0; row < 5; row++) {
        for (let i = 0; i < 7; i++) {
          const y = 252 + row * 27,
            h = 10 + random() * 13;
          box(
            x + i * 7,
            y - h,
            6,
            h,
            ["#efa258", "#ff6461", "#56cbcb", "#9283f5", "#e7dbb1"][
              Math.floor(random() * 5)
            ],
            1,
          );
          box(x + i * 7, y - 5, 6, 1.5, "#ffdf9e");
        }
        box(x - 2, 252 + row * 27, 54, 4, "#b26444");
      }
    }
    path(roof, "M42 192 Q122 175 200 61 Q290 175 358 192Z");
    path("#ffffff29", "M198 65 L155 188 L74 187Z");
    path("#16145255", "M202 65 L246 187 L339 188Z");
    path(
      gold,
      "M40 187 Q125 173 200 54 Q268 163 360 187 L356 194 Q278 182 200 69 Q118 183 44 195Z",
    );
    box(43, 189, 314, 9, gold, 4);
    box(132, 179, 136, 211, cream);
    box(129, 237, 142, 154, "#d28b58", 67);
    box(139, 245, 122, 147, navy, 59);
    box(
      148,
      253,
      104,
      134,
      grad(0, 250, 0, 380, navy, hues[1], hues[0], "#fff6b1"),
      52,
    );
    for (let j = 0; j < 28; j++)
      star(
        158 + random() * 84,
        289 + random() * 88,
        1 + random() * 4,
        "#fff8bf",
      );
    for (const x of [127, 273]) {
      box(x - 7, 211, 14, 170, cream);
      box(x - 11, 363, 22, 21, gold);
      box(x - 12, 236, 24, 9, gold);
    }
    for (let j = 0; j < 3; j++)
      box(
        132 - j * 10,
        378 + j * 7,
        136 + 20 * j,
        7,
        j % 2 ? "#edb584" : "#ffedc3",
        2,
      );
    circle(200, 159, 48, 48, gold);
    circle(200, 159, 42, 42, navy);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      circle(200 + 35 * Math.sin(a), 159 + 35 * Math.cos(a), 2, 2, "#ffe8a3");
    }
    if (n === 0) {
      path("#fff2c2", "M173 142 L198 157 L215 134 L203 160 L199 164Z");
      circle(200, 159, 5, 5, gold);
    }
    if (n === 1) star(200, 159, 32, "#ffdc78");
    if (n === 2) {
      circle(200, 159, 26, 26, "#ffe39b");
      circle(212, 149, 23, 23, navy);
    }
    if (n === 3)
      path("#81ffbd", "M176 181 Q161 143 224 134 Q239 190 176 181 L212 149Z");
    box(102, 205, 196, 36, gold, 9);
    box(106, 208, 188, 30, navy, 7);
    c.fillStyle = "#fff2c2";
    c.textAlign = "center";
    c.font = "900 19px sans-serif";
    c.fillText(["PUSTAKA", "CERITA", "SAJAK", "BAHASA"][n], 200, 230);
    box(198, 25, 4, 42, "#ffd160");
    star(200, 28, 21, "#fff9a6");
  } else if (key.startsWith("tree")) {
    const shades = [
      ["#953b61", "#d85e86", "#ff95a0", "#ffd2ba"],
      ["#134e61", "#138775", "#43bf80", "#aae675"],
      ["#b15135", "#e98b2f", "#ffbc3d", "#fff198"],
      ["#444399", "#8173da", "#c492fb", "#f4c3ff"],
    ][n];
    path(
      "#63394a",
      "M120 399 Q210 370 174 244 L93 186 L182 218 L209 109 L222 251 L322 170 Q291 245 226 281 Q217 370 281 399Z",
    );
    path("#a65a47", "M144 393 Q205 368 200 268 Q206 366 223 389Z");
    for (const [x, y, r] of [
      [118, 195, 100],
      [275, 183, 103],
      [186, 127, 113],
      [297, 115, 60],
      [104, 116, 67],
      [219, 75, 70],
    ]) {
      circle(x, y, r, r * 0.77, shades[0]);
      for (let i = 0; i < 70; i++) {
        const a = random() * 6.28,
          d = Math.sqrt(random()) * 0.89,
          dx = Math.cos(a) * d,
          dy = Math.sin(a) * d;
        circle(
          x + dx * r,
          y + dy * r * 0.75,
          r * 0.22,
          r * 0.18,
          shades[
            Math.min(
              3,
              Math.max(
                0,
                Math.floor(1.7 - dy * 1.75 - dx * 0.68 + random() * 0.65),
              ),
            )
          ],
        );
      }
    }
    for (let i = 0; i < 100; i++)
      circle(
        65 + random() * 255,
        71 + random() * 149,
        random() * 5,
        2,
        shades[3],
        random() * 4,
      );
    for (let i = 0; i < 33; i++)
      circle(
        34 + random() * 320,
        369 + random() * 35,
        19,
        21,
        ["#206c69", "#3aa271", "#91cc57"][i % 3],
      );
  } else if (key === "cloud") {
    for (let i = 0; i < 14; i++) {
      const x = 36 + random() * 324;
      circle(
        x,
        207 + random() * 26,
        52,
        22 + Math.sin(x / 130) * 46,
        grad(0, 151, 0, 275, "#ffffffed", "#fff5efbb", "#ffffff00"),
      );
    }
  } else if (key === "island") {
    path(
      grad(107, 260, 263, 375, "#634687", "#373a74", "#8283b6"),
      "M59 245 L93 309 L140 310 L178 383 L221 319 L260 347 L337 248Z",
    );
    circle(200, 245, 147, 38, "#62bc8f");
    turret(150, 240, 0.52);
    turret(221, 241, 0.75);
    turret(274, 240, 0.45);
    for (let j = 0; j < 15; j++)
      circle(
        83 + j * 16,
        247 + random() * 16,
        19,
        21,
        j % 2 ? "#27938a" : "#96db76",
      );
    box(117, 257, 18, 139, grad(0, 266, 0, 390, "#a9f9ff", "#bcfaff00"));
  } else if (key === "lamp") {
    box(180, 103, 40, 286, navy, 8);
    box(161, 370, 78, 28, gold, 8);
    box(133, 63, 134, 147, navy, 22);
    box(145, 74, 110, 118, grad(0, 74, 0, 194, "#fa8d39", "#fffcd3"), 17);
    path(navy, "M100 70 L200 7 L300 70Z");
    box(105, 66, 190, 12, gold);
    star(200, 130, 55, "#fffadc");
  } else if (key === "flower") {
    for (let i = 0; i < 48; i++) {
      const x = 45 + random() * 310,
        y = 389 - random() * 83;
      circle(x, y, 14, 39, i % 2 ? "#2a956c" : "#84cc56", random() * 2 - 1);
      if (i % 3 === 0) {
        for (let k = 0; k < 5; k++)
          circle(
            x + Math.cos(k * 1.257) * 14,
            y - 37 + Math.sin(k * 1.257) * 14,
            10,
            10,
            i % 2 ? "#fff4ca" : "#ff95ad",
          );
        circle(x, y - 37, 9, 9, "#ffae31");
      }
    }
  } else if (key.startsWith("hero")) {
    const color = grad(116, 0, 274, 0, ...hues);
    for (const x of [154, 246]) {
      box(x - 26, 304, 52, 80, navy, 20);
      box(x - 34, 355, 68, 42, "#663948", 15);
      box(x - 34, 384, 68, 11, gold, 5);
    }
    path(color, "M125 193 L275 193 L304 327 Q200 365 96 327Z");
    for (const x of [102, 298]) {
      box(x - 21, 225, 42, 74, color, 19);
      circle(x, 299, 21, 23, "#f4aa76");
    }
    box(120, 211, 160, 39, gold, 16);
    star(200, 285, 30, "#fff2ac");
    box(95, 58, 210, 161, grad(0, 85, 0, 223, "#bf6850", "#ffce94"), 66);
    box(119, 130, 162, 65, navy, 30);
    for (const x of [159, 241]) circle(x, 161, 8, 15, "#aaf7ff");
    box(75, 38, 250, 101, color, 51);
    box(62, 101, 276, 33, color, 14);
    circle(200, 90, 28, 28, gold);
    star(200, 90, 22, navy);
    path("#fff4b9", "M241 57 Q251 11 317 6 Q303 50 241 57");
  }
  atlas.set(key, sheet);
  return sheet;
}
