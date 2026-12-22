import { islands, tide } from "./misi-pulau";
import { Mesh, garden, accents, wings } from "./misi-ruang";
import type { Player, Point, Tile } from "./misi-taman";

// One buffer for the landscape and one for the moving pieces. All text stays
// on the transparent HUD, so glyphs remain readable on low-resolution GPUs.
const vertex = `
attribute vec3 pos, pigment;
uniform vec2 eye,turn,zoom;
uniform float rise,clock;
varying vec3 tint;
void main(){
 vec2 d=pos.xz-eye;
 float depth=dot(d,turn);
 float side=dot(d,vec2(turn.y,-turn.x));
 gl_Position=vec4(side*zoom.x,(pos.y-1.48)*zoom.y-rise*depth,depth*1.002-.12,depth);
 vec2 q=abs(pos.xz);
 vec2 wing=vec2(min(q.x,q.y),max(q.x,q.y));
 float lamp=length(vec3(wing-vec2(1.66,3.52),pos.y-2.49));
 float glow=(.73+.15*sin(clock*2.4+pos.x))/(.24+lamp*lamp);
 float shade=smoothstep(3.35,4.3,wing.y)*(1.-smoothstep(1.5,2.55,wing.x))*(1.-smoothstep(2.9,3.4,pos.y));
 vec3 lit=pigment*(vec3(1.03,1.04,1.09)-shade*vec3(.22,.21,.14))+vec3(.36,.20,.044)*glow;
 tint=mix(lit,vec3(.79,.89,1.),smoothstep(7.,31.,depth)*.8);
}`;
const fragment = `
precision mediump float;
varying vec3 tint;
void main(){gl_FragColor=vec4(tint,1.);}`;
type Pose = Point & { yaw: number; stride: number; step: number };
export function createWorld(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  if (!gl) return null;
  const program = gl.createProgram();
  if (!program) return null;
  function compile(type: number, src: string) {
    const shader = gl!.createShader(type);
    if (!shader) return false;
    gl!.shaderSource(shader, src);
    gl!.compileShader(shader);
    const ok = gl!.getShaderParameter(shader, gl!.COMPILE_STATUS);
    if (ok) gl!.attachShader(program!, shader);
    gl!.deleteShader(shader);
    return !!ok;
  }
  if (
    !compile(gl.VERTEX_SHADER, vertex) ||
    !compile(gl.FRAGMENT_SHADER, fragment)
  ) {
    gl.deleteProgram(program);
    return null;
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  const fixed = gl.createBuffer(),
    dynamic = gl.createBuffer();
  if (!fixed || !dynamic) {
    gl.deleteBuffer(fixed);
    gl.deleteBuffer(dynamic);
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  let stage = 0;
  let terrain = garden();
  gl.bindBuffer(gl.ARRAY_BUFFER, fixed);
  gl.bufferData(gl.ARRAY_BUFFER, terrain, gl.STATIC_DRAW);
  const a = gl.getAttribLocation(program, "pos"),
    b = gl.getAttribLocation(program, "pigment");
  const uniform = (key: string) => gl.getUniformLocation(program, key);
  const view = uniform("eye"),
    turn = uniform("turn"),
    zoom = uniform("zoom"),
    rise = uniform("rise"),
    clock = uniform("clock");
  gl.enable(gl.DEPTH_TEST);
  gl.enableVertexAttribArray(a);
  gl.enableVertexAttribArray(b);
  function draw(buffer: WebGLBuffer, length: number) {
    gl!.bindBuffer(gl!.ARRAY_BUFFER, buffer);
    gl!.vertexAttribPointer(a, 3, gl!.FLOAT, false, 24, 0);
    gl!.vertexAttribPointer(b, 3, gl!.FLOAT, false, 24, 12);
    gl!.drawArrays(gl!.TRIANGLES, 0, length / 6);
  }
  const poses = new Map<number, Pose>();
  const sky = "linear-gradient(#5388e8,#88defb 31%,#fff1cc 59%,#c4ebf9)";
  canvas.style.background = sky;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return {
    dispose() {
      gl.deleteBuffer(fixed);
      gl.deleteBuffer(dynamic);
      gl.deleteProgram(program);
      canvas.style.background = "";
    },
    render(
      hud: HTMLCanvasElement,
      eye: Point,
      yaw: number,
      tilt: number,
      tiles: Tile[],
      players: Player[],
      time: number,
      dt: number,
      round = 0,
      team = false,
    ) {
      if (gl.isContextLost()) return false;
      if (round !== stage) {
        if (Boolean(round) !== Boolean(stage)) {
          terrain = round ? islands() : garden();
          gl.bindBuffer(gl.ARRAY_BUFFER, fixed);
          gl.bufferData(gl.ARRAY_BUFFER, terrain, gl.STATIC_DRAW);
        }
        stage = round;
        poses.clear();
        canvas.style.background =
          round === 2
            ? "linear-gradient(#42358f,#f38596 33%,#ffe1a1 55%,#58aec4)"
            : sky;
      }
      const w = hud.width,
        h = hud.height,
        f = Math.min(w * 0.72, h * 0.66),
        horizon = 0.52 + tilt,
        co = Math.cos(yaw),
        si = Math.sin(yaw),
        seconds = reduce ? 0 : time / 1000;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(view, eye.x, eye.z);
      gl.uniform2f(turn, si, co);
      gl.uniform2f(zoom, (2 * f) / w, (2 * f) / h);
      gl.uniform1f(rise, horizon * 2 - 1);
      gl.uniform1f(clock, seconds);
      draw(fixed, terrain.length);
      const ctx = hud.getContext("2d")!;
      ctx.clearRect(0, 0, w, h);
      const m = new Mesh();
      if (round) tide(m, seconds, team);
      const marks: {
        x: number;
        y: number;
        d: number;
        s: number;
        word: string;
        tile: boolean;
      }[] = [];
      function label(
        x: number,
        y: number,
        z: number,
        word: string,
        tile = false,
      ) {
        const dx = x - eye.x,
          dz = z - eye.z,
          d = si * dx + co * dz;
        if (d < 0.12) return;
        const u = w / 2 + (f * (co * dx - si * dz)) / d,
          v = h * horizon + (f * (1.48 - y)) / d;
        if (Math.abs(u - w / 2) > w * 0.6) return;
        const s = tile
          ? Math.min(w * 0.26, h * 0.23, Math.max(31, (0.81 * f) / d))
          : Math.max(14, Math.min(24, (f * 0.16) / d));
        marks.push({ x: u, y: v, d, s, word, tile });
      }
      for (let i = 0; i < 4; i++) {
        const angle = (i * Math.PI) / 2;
        label(
          Math.sin(angle) * (round ? 6.32 : 3.46),
          round ? 2.89 : 3.03,
          Math.cos(angle) * (round ? 6.32 : 3.46),
          wings[i].toUpperCase(),
        );
      }
      for (const p of players) {
        if (!p.online) continue;
        const pose = poses.get(p.number) ?? {
          x: p.x,
          z: p.z,
          yaw: 0,
          step: 0,
          stride: 0,
        };
        const dx = p.x - pose.x,
          dz = p.z - pose.z,
          r = Math.hypot(dx, dz),
          blend = 1 - Math.exp(-dt * 16);
        if (r > 0.02) pose.yaw = Math.atan2(-dx, -dz);
        pose.x += dx * blend;
        pose.z += dz * blend;
        pose.step += r * blend * 4.4;
        pose.stride += ((r > 0.026 ? 1 : 0) - pose.stride) * blend;
        poses.set(p.number, pose);
        if (Math.hypot(pose.x - eye.x, pose.z - eye.z) < 0.51) continue;
        const hue = accents[p.number - 1],
          walk = reduce ? 0 : Math.sin(pose.step) * pose.stride,
          up = Math.abs(walk) * 0.04;
        m.anchor(pose.x, 0, pose.z, pose.yaw);
        m.prism(0, 0.073, 0, 0.32, 0.21, 0, 0x634c69, 10);
        for (const k of [-1, 1]) {
          const swing = k * walk;
          m.prism(
            0.13 * k,
            0.19,
            -swing * 0.16,
            0.09,
            0.09,
            0.36,
            0x283152,
            6,
            1,
            swing * 0.16,
          );
          m.box(
            0.13 * k,
            0.088 + Math.max(swing, 0) * 0.1,
            -0.04 - swing * 0.16,
            0.195,
            0.16,
            0.27,
            0x64384b,
          );
          m.prism(
            0.32 * k,
            0.69 + up,
            swing * 0.16,
            0.087,
            0.09,
            0.34,
            hue,
            6,
            1,
            -swing * 0.16,
          );
          m.orb(0.32 * k, 0.635 + up, swing * 0.16, 0.087, 0.095, 0xffc899);
        }
        m.prism(0, 0.46 + up, 0, 0.286, 0.22, 0.58, hue, 8, 0.79);
        m.prism(0, 0.92 + up, 0, 0.29, 0.245, 0.115, 0xffc445);
        m.box(0, 0.72 + up, 0.23, 0.36, 0.39, 0.14, 0x993e46);
        m.orb(0, 1.25 + up, 0, 0.315, 0.337, 0xffbf89);
        m.box(0, 1.235 + up, -0.27, 0.45, 0.16, 0.072, 0x242747);
        for (const k of [-1, 1])
          m.box(0.11 * k, 1.253 + up, -0.311, 0.042, 0.075, 0.02, 0xafffff);
        m.prism(0, 1.4 + up, 0, 0.365, 0.36, 0.105, hue);
        m.prism(0, 1.49 + up, 0, 0.302, 0.302, 0.22, hue, 8, 0.5);
        m.orb(0.125, 1.732 + up, 0, 0.07, 0.1, 0xffc542);
        label(pose.x, 1.99 + up, pose.z, "P" + p.number);
      }
      tiles.forEach((t, i) => {
        if (t.by !== null) return;
        m.anchor(t.x, 0, t.z);
        m.prism(0, 0.075, 0, 0.45, 0.45, 0.06, 0xa94630, 12);
        m.prism(0, 0.135, 0, 0.46, 0.46, 0.06, 0xffc44e, 12, 0.93);
        m.prism(0, 0.196, 0, 0.34, 0.34, 0, 0x236b89, 12);
        for (let j = 0; j < 3; j++) {
          const a = seconds * 0.92 + j * 2.095 + i;
          m.orb(
            0.42 * Math.sin(a),
            0.68 + Math.sin(2 * a) * 0.24,
            0.42 * Math.cos(a),
            0.038,
            0.071,
            0xffef84,
          );
        }
        label(
          t.x,
          1.29 + Math.sin(seconds * 2 + i) * 0.06,
          t.z,
          t.letter,
          true,
        );
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, dynamic);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.data), gl.DYNAMIC_DRAW);
      draw(dynamic, m.data.length);
      function pill(
        x: number,
        y: number,
        w: number,
        h: number,
        r: number,
        col: string,
      ) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.roundRect(x - w / 2, y - h / 2, w, h, r);
        ctx.fill();
      }
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const { x, y, s, word, tile } of marks.sort((a, b) => b.d - a.d)) {
        if (tile) {
          pill(x, y + s * 0.073, s, s, 0.21 * s, "#9b4526");
          pill(x, y, s, s, 0.21 * s, "#fff3b8");
          pill(x, y, s * 0.88, s * 0.88, 0.155 * s, "#ffca45");
        } else {
          const width = s * (word.length * 0.74 + 0.88);
          pill(x, y, width + 3, s * 1.61 + 3, s * 0.42, "#ffc267");
          pill(x, y, width, s * 1.61, s * 0.38, "#202342");
        }
        ctx.fillStyle = tile ? "#472334" : "#ffedbc";
        ctx.font = "900 " + s * (tile ? 0.705 : 1) + "px sans-serif";
        ctx.fillText(word, x, y + s * 0.04);
      }
      const r = Math.min(w * 0.104, h * 0.115, 78);
      ctx.save();
      ctx.translate(w - r - 15, r + 15);
      pill(0, 0, 2 * r, 2 * r, r * 0.26, "#112549e6");
      ctx.fillStyle = "#91daf541";
      ctx.fillRect(-r * 0.15, -r * 0.91, r * 0.3, r * 1.82);
      ctx.fillRect(-r * 0.91, -r * 0.15, r * 1.82, r * 0.3);
      for (const p of [...tiles, ...players]) {
        if ("by" in p ? p.by !== null : !p.online) continue;
        ctx.fillStyle = "by" in p ? "#ffda69" : "#77efff";
        ctx.beginPath();
        ctx.arc((p.x * r) / 7, (-p.z * r) / 7, r * 0.082, 0, 6.29);
        ctx.fill();
      }
      ctx.translate((eye.x * r) / 7, (-eye.z * r) / 7);
      ctx.rotate(yaw);
      ctx.scale(r, r);
      ctx.fillStyle = "white";
      ctx.beginPath();
      ctx.moveTo(0, -0.19);
      ctx.lineTo(0.13, 0.11);
      ctx.lineTo(0, 0.06);
      ctx.lineTo(-0.13, 0.11);
      ctx.fill();
      ctx.restore();
      return true;
    },
  };
}
