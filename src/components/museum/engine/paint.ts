import * as THREE from "three";

/** Deterministic random numbers, so a room looks the same on every visit. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function painted(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, rnd: () => number) => void, seed = 7) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!, seeded(seed));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const GLASS = ["#1d3fa8", "#2458c9", "#a3141f", "#c9242c", "#d99a1c", "#1c7a4a", "#6a2a92", "#e8d9a0"];

/** Leaded stained glass: medallions on a jewelled ground. */
export const stainedGlass = (seed: number) => () =>
  painted(256, 640, (ctx, rnd) => {
    ctx.fillStyle = "#0a0a10";
    ctx.fillRect(0, 0, 256, 640);
    const s = 32;
    for (let y = 0; y < 640; y += s)
      for (let x = 0; x < 256; x += s) {
        ctx.fillStyle = GLASS[Math.floor(rnd() * 3 + (rnd() > 0.72 ? 3 : 0)) % GLASS.length];
        ctx.globalAlpha = 0.75 + rnd() * 0.25;
        ctx.beginPath();
        ctx.moveTo(x + s / 2, y + 1.5);
        ctx.lineTo(x + s - 1.5, y + s / 2);
        ctx.lineTo(x + s / 2, y + s - 1.5);
        ctx.lineTo(x + 1.5, y + s / 2);
        ctx.fill();
        ctx.fillStyle = GLASS[Math.floor(rnd() * GLASS.length)];
        ctx.globalAlpha = 0.7;
        ctx.fillRect(x - 4, y - 4, 8, 8);
      }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 4; i++) {
      const cy = 90 + i * 155;
      for (const [r, n] of [[84, 16], [58, 12], [30, 8]] as const)
        for (let j = 0; j < n; j++) {
          ctx.fillStyle = GLASS[Math.floor(rnd() * GLASS.length)];
          ctx.beginPath();
          ctx.moveTo(128, cy);
          ctx.arc(128, cy, r, (j / n) * Math.PI * 2, ((j + 1) / n) * Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#08080c";
          ctx.lineWidth = 3;
          ctx.stroke();
        }
    }
    ctx.fillStyle = "#08080c";
    ctx.fillRect(125, 0, 6, 640);
    for (let y = 12; y < 640; y += 155) ctx.fillRect(0, y - 3, 256, 5);
  }, seed);

/** Soft coloured light that stained glass throws on the floor. */
export const glassPool = () =>
  painted(128, 256, (ctx, rnd) => {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, 128, 256);
    ctx.filter = "blur(7px)";
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = GLASS[Math.floor(rnd() * GLASS.length)];
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.arc(34 + rnd() * 60, 34 + rnd() * 188, 7 + rnd() * 12, 0, 7);
      ctx.fill();
    }
  });

export const orientalRug = () =>
  painted(1024, 640, (ctx, rnd) => {
    ctx.fillStyle = "#4e1414";
    ctx.fillRect(0, 0, 1024, 640);
    const border = (i: number, c: string, w: number) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      ctx.strokeRect(i, i, 1024 - i * 2, 640 - i * 2);
    };
    border(14, "#1c2438", 28);
    border(32, "#a5824a", 4);
    border(58, "#5c1c1a", 42);
    border(84, "#a5824a", 4);
    border(96, "#1f3040", 14);
    const flower = (x: number, y: number, r: number, a: string, b: string) => {
      for (let i = 0; i < 8; i++) {
        const t = (i / 8) * Math.PI * 2;
        ctx.fillStyle = a;
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(t) * r * 0.6, y + Math.sin(t) * r * 0.6, r * 0.42, r * 0.2, t, 0, 7);
        ctx.fill();
      }
      ctx.fillStyle = b;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.3, 0, 7);
      ctx.fill();
    };
    for (let x = 58; x < 1000; x += 45.4) for (const y of [58, 582]) flower(x, y, 15, "#b08d52", "#22344a");
    for (let y = 103; y < 560; y += 45.4) for (const x of [58, 966]) flower(x, y, 15, "#b08d52", "#22344a");
    for (let i = 0; i < 9; i++)
      for (let j = 0; j < 5; j++) flower(160 + i * 88, 144 + j * 88, 22, (i + j) % 2 ? "#8f6d3c" : "#2c3f52", "#c0a066");
    ctx.save();
    ctx.translate(512, 320);
    for (const [r, c] of [[190, "#1c2438"], [172, "#a5824a"], [164, "#5f1d1b"], [104, "#1f3040"], [92, "#a5824a"], [84, "#38100f"]] as const) {
      ctx.fillStyle = c;
      ctx.beginPath();
      for (let i = 0; i <= 64; i++) {
        const t = (i / 64) * Math.PI * 2;
        const rr = r * (0.9 + 0.1 * Math.cos(t * 16));
        ctx.lineTo(Math.cos(t) * rr * 1.35, Math.sin(t) * rr * 0.85);
      }
      ctx.fill();
    }
    flower(0, 0, 62, "#b08d52", "#22344a");
    ctx.restore();
    // pile and wear
    for (let i = 0; i < 26000; i++) {
      ctx.fillStyle = rnd() > 0.5 ? "rgba(255,235,200,0.05)" : "rgba(0,0,0,0.12)";
      ctx.fillRect(rnd() * 1024, rnd() * 640, 1, 3);
    }
  });

/** Drips and flicks, transparent elsewhere. */
export const paintSplatter = () =>
  painted(1024, 1024, (ctx, rnd) => {
    const colours = ["#101010", "#f2efe6", "#b3221d", "#e0b020", "#28509c", "#101010", "#d8d4c8"];
    for (let i = 0; i < 46; i++) {
      ctx.strokeStyle = ctx.fillStyle = colours[Math.floor(rnd() * colours.length)];
      ctx.lineWidth = 1 + rnd() * 5;
      ctx.lineCap = "round";
      let x = rnd() * 1024, y = rnd() * 1024, a = rnd() * 7;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let j = 0; j < 12; j++) {
        a += (rnd() - 0.5) * 1.6;
        x += Math.cos(a) * 26;
        y += Math.sin(a) * 26;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
      for (let j = 0; j < 26; j++) {
        ctx.beginPath();
        ctx.arc(x + (rnd() - 0.5) * 240, y + (rnd() - 0.5) * 240, rnd() ** 3 * 13 + 0.8, 0, 7);
        ctx.fill();
      }
    }
  }, 21);

/** Ben-Day dots, fading from solid to nothing. */
export const halftone = (dot: string, ground: string) => () =>
  painted(1024, 512, (ctx) => {
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, 1024, 512);
    ctx.fillStyle = dot;
    const s = 26;
    for (let j = 0; j * s * 0.86 < 540; j++)
      for (let i = -1; i * s < 1050; i++) {
        const x = i * s + (j % 2 ? s / 2 : 0);
        const y = j * s * 0.86;
        ctx.beginPath();
        ctx.arc(x, y, s * 0.6 * (y / 512), 0, 7);
        ctx.fill();
      }
  });

/** Painted geometric frieze in the spirit of southern African mural painting. */
export const muralBand = () => {
  const t = painted(1024, 256, (ctx) => {
    ctx.fillStyle = "#efe3cc";
    ctx.fillRect(0, 0, 1024, 256);
    const poly = (c: string, pts: number[][]) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      pts.forEach(([x, y]) => ctx.lineTo(x, y));
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#17120e";
      ctx.lineWidth = 7;
      ctx.lineJoin = "miter";
      ctx.stroke();
    };
    for (let i = 0; i < 4; i++) {
      const x = i * 256;
      poly("#b5452a", [[x + 128, 22], [x + 244, 128], [x + 128, 234], [x + 12, 128]]);
      poly("#e3a72f", [[x + 128, 62], [x + 200, 128], [x + 128, 194], [x + 56, 128]]);
      poly("#1f5c6b", [[x + 128, 98], [x + 162, 128], [x + 128, 158], [x + 94, 128]]);
      for (const [a, b] of [[22, 88], [234, 168]])
        for (const c of [x, x + 256]) poly("#2a5f3c", [[c - 70, a], [c + 70, a], [c, b]]);
    }
    ctx.fillStyle = "#17120e";
    ctx.fillRect(0, 0, 1024, 14);
    ctx.fillRect(0, 242, 1024, 14);
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
};
