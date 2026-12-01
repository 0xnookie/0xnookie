// Generates the 0xnookie profile banners (desktop + mobile).
// Usage (from repo root): node assets/build-banners.mjs assets
// Needs network access: fonts are fetched from Google Fonts (OFL) and embedded.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const outDir = process.argv[2] ?? '.';
mkdirSync(outDir, { recursive: true });

// ---------------------------------------------------------------- copy ----
const BRAND = '0xnookie';
const BRAND_SUB = 'CYBERSEC';
const NAV = ['RECON', 'EXPLOIT', 'PRIVESC'];
const BUTTON = 'ROOT';
const HEADLINE = ['THINK OUTSIDE', 'THE BOX.'];
const SUBTITLE = ['Breaking systems, capturing flags and learning offensive', 'security, one root shell at a time.'];
const SUBTITLE_MOBILE = ['Breaking systems, capturing flags,', 'one root shell at a time.'];
const CHIP = 'CYBERSECURITY ENTHUSIAST';
const STATS = [['24/7', 'LEARNING'], ['1337', 'MINDSET'], ['0', 'DAYS OFF']];
const DENIED = '[ ACCESS DENIED ]';
const GRANTED = '[ ACCESS GRANTED ]';

// -------------------------------------------------------------- palette ---
const C = {
  bg: '#090C0A', ink: '#E4E8E1', sub: '#A3AAA1', muted: '#7B8379',
  accent: '#EBFB54', // sampled from the GitHub avatar
  orange: '#FF4D1A', dark: '#0A0D0B',
  lock: '#EEF2EC', red: '#FF3B5C', cyan: '#2BD9FF',
  frame: '#1D231E', blocks: ['#1A1F1B', '#232823', '#2B312C', '#333A34'],
};

// ---------------------------------------------------------------- fonts ---
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');

async function fetchFonts() {
  const url = 'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500'
    + '&family=JetBrains+Mono:wght@500;700&text=' + encodeURIComponent(ASCII);
  const css = await (await fetch(url, { headers: { 'User-Agent': UA } })).text();
  const pick = (family) => {
    const m = css.match(new RegExp(`font-family: '${family}';[\\s\\S]*?src: url\\(([^)]+)\\)`));
    if (!m) throw new Error(`font not found: ${family}`);
    return m[1];
  };
  const b64 = async (u) => Buffer.from(await (await fetch(u, { headers: { 'User-Agent': UA } })).arrayBuffer()).toString('base64');
  return { grotesk: await b64(pick('Space Grotesk')), mono: await b64(pick('JetBrains Mono')) };
}

// ------------------------------------------------- dithered 3D padlock ---
// Ray-marched signed distance field, shaded, then drawn as a halftone grid of
// squares. The shackle is rendered once per animation frame; cells that look
// the same in every frame go into one static layer, the rest into per-frame
// layers that CSS switches on and off.
const len2 = (x, y) => Math.hypot(x, y);
const len3 = (x, y, z) => Math.hypot(x, y, z);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (v) => { const l = len3(...v) || 1; return v.map((x) => x / l); };
const rotY = ([x, y, z], a) => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
const rotX = ([x, y, z], a) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];

function sdRoundBox([x, y, z], [bx, by, bz], r) {
  const qx = Math.abs(x) - bx + r, qy = Math.abs(y) - by + r, qz = Math.abs(z) - bz + r;
  return len3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
}
function sdBox2([x, y], [bx, by]) {
  const qx = Math.abs(x) - bx, qy = Math.abs(y) - by;
  return len2(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0);
}
function sdVCapsule([x, y, z], cx, y0, y1, r) {
  const cy = Math.min(Math.max(y, y1), y0);
  return len3(x - cx, y - cy, z) - r;
}

const YAW = -0.62, PITCH = 0.3;
const R = 66, TUBE = 13, ARC_Y = 72, LEG_L = 95, LEG_R = 55;

// Shackle poses: lift it out of the body, then swing it open.
const POSES = [
  { lift: 0, open: 0 }, { lift: 11, open: 0 }, { lift: 24, open: 0 }, { lift: 36, open: 0 },
  { lift: 45, open: 0 }, { lift: 45, open: 0.14 }, { lift: 45, open: 0.29 }, { lift: 45, open: 0.43 },
  { lift: 45, open: 0.55 },
];

function scene(pw, pose) {
  const p = rotX(rotY(pw, YAW), PITCH);
  // body with a keyhole cut into its front face
  const body = sdRoundBox([p[0], p[1] + 40, p[2]], [105, 78, 36], 22);
  const hx = p[0], hy = p[1] + 26;
  const hole2d = Math.min(len2(hx, hy) - 17, sdBox2([hx, hy + 30], [8, 28]));
  const lockBody = Math.max(body, -Math.max(hole2d, p[2] + 20));
  // shackle: half torus + two legs, pivoting around the long left leg
  let s = [p[0] + R, p[1] - ARC_Y - pose.lift, p[2]];
  s = rotY(s, pose.open);
  s = [s[0] - R, s[1], s[2]];
  const arc = s[1] >= 0 ? len2(len2(s[0], s[1]) - R, s[2]) - TUBE : Infinity;
  const legL = sdVCapsule(s, -R, 0, -LEG_L, TUBE);
  const legR = sdVCapsule(s, R, 0, -LEG_R, TUBE);
  return Math.min(lockBody, arc, legL, legR);
}

function normal(p, pose) {
  const e = 0.4;
  return norm([
    scene([p[0] + e, p[1], p[2]], pose) - scene([p[0] - e, p[1], p[2]], pose),
    scene([p[0], p[1] + e, p[2]], pose) - scene([p[0], p[1] - e, p[2]], pose),
    scene([p[0], p[1], p[2] + e], pose) - scene([p[0], p[1], p[2] - e], pose),
  ]);
}

// Deterministic per-cell noise so every frame dithers a cell the same way.
function cellNoise(ix, iy) {
  let h = Math.imul(ix ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(iy + 0x632be5ab, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

const S = 1.38; // screen px per world unit
const CELL = 6;
const OPAC = [0.42, 0.62, 0.82, 1];
const LIGHT = [-220, 300, -420]; // key light: upper left, in front
const VIEW = [0, 0, -1];

function shadeCell(sx, sy, ix, iy, pose) {
  const x = (sx + CELL / 2) / S, y = -(sy + CELL / 2) / S;
  let t = 0, p = null;
  for (let i = 0; i < 160 && t < 1400; i++) {
    const q = [x, y, -700 + t];
    const d = scene(q, pose);
    if (d < 0.25) { p = q; break; }
    t += d;
  }
  if (!p) return null;
  const n = normal(p, pose);
  const toL = LIGHT.map((v, i) => v - p[i]);
  const L = norm(toL);
  const H = norm(L.map((v, i) => v + VIEW[i]));
  const atten = Math.min(1.3, Math.pow(560 / len3(...toL), 1.6));
  const diff = Math.max(0, dot(n, L)) * atten;
  const spec = Math.pow(Math.max(0, dot(n, H)), 40) * atten;
  const rim = Math.pow(1 - Math.abs(dot(n, VIEW)), 3.2);
  let b = 0.05 + 0.9 * diff + 0.6 * spec + 0.6 * rim;
  b = Math.min(1, Math.pow(Math.min(1, b), 1.15) + (cellNoise(ix, iy) - 0.5) * 0.16);
  if (b < 0.08) return null;
  const size = Math.min(CELL - 0.8, Math.round(CELL * (0.18 + 0.78 * b) * 2) / 2);
  const off = (CELL - size) / 2;
  return { lvl: Math.min(3, Math.floor(b * 4)), d: `M${+(sx + off).toFixed(1)} ${+(sy + off).toFixed(1)}h${size}v${size}h-${size}z` };
}

function renderLock() {
  const staticPaths = OPAC.map(() => []);
  const framePaths = POSES.map(() => OPAC.map(() => []));
  for (let sy = -350, iy = 0; sy <= 240; sy += CELL, iy++) {
    for (let sx = -280, ix = 0; sx <= 280; sx += CELL, ix++) {
      const cells = POSES.map((pose) => shadeCell(sx, sy, ix, iy, pose));
      const key = (c) => (c ? c.lvl + c.d : '');
      if (cells.every((c) => key(c) === key(cells[0]))) {
        if (cells[0]) staticPaths[cells[0].lvl].push(cells[0].d);
      } else {
        cells.forEach((c, f) => { if (c) framePaths[f][c.lvl].push(c.d); });
      }
    }
  }
  const paths = (levels) => levels.map((d, i) => (d.length ? `<path fill-opacity="${OPAC[i]}" d="${d.join('')}"/>` : '')).join('');
  return `${paths(staticPaths)}
${framePaths.map((levels, f) => `<g class="fr fr${f}">${paths(levels)}</g>`).join('\n')}`;
}

// ------------------------------------------------------------ timeline ----
// One loop of PERIOD seconds: locked -> glitch -> unlock -> hold -> glitch -> lock.
const PERIOD = 8;
const LAST = POSES.length - 1;
const OPEN_AT = 41, OPEN_STEP = 1.2;   // % of the loop
const CLOSE_AT = 87.5, CLOSE_STEP = 0.8;
const TIMELINE = [[0, 0]];
for (let f = 1; f <= LAST; f++) TIMELINE.push([OPEN_AT + (f - 1) * OPEN_STEP, f]);
for (let f = LAST - 1; f >= 0; f--) TIMELINE.push([+(CLOSE_AT + (LAST - 1 - f) * CLOSE_STEP).toFixed(2), f]);
const OPENED = OPEN_AT + (LAST - 1) * OPEN_STEP; // fully open from here
const CLOSED = TIMELINE[TIMELINE.length - 1][0]; // fully locked again from here

function frameCss() {
  return POSES.map((_, k) => {
    const kf = TIMELINE.map(([t, f]) => `${t}%{opacity:${f === k ? 1 : 0}}`).join('');
    return `.fr${k}{animation:fr${k} ${PERIOD}s steps(1,end) infinite}@keyframes fr${k}{${kf}100%{opacity:${k === 0 ? 1 : 0}}}`;
  }).join('\n');
}

// glitch bursts right before the lock opens and right before it closes
const G1 = OPEN_AT - 2, G2 = CLOSE_AT - 1.5;
const burst = (a, b) => `${G1}%{transform:translate(${a}px,${b}px)}${G1 + 0.8}%{transform:translate(${-a / 2}px,${-b}px)}${G1 + 1.6}%{transform:translate(${a > 0 ? 3 : -3}px,0)}`
  + `${G2}%{transform:translate(${a}px,${b}px)}${G2 + 0.8}%{transform:translate(${-a / 2}px,${-b}px)}${G2 + 1.6}%{transform:translate(${a > 0 ? 3 : -3}px,0)}`;

// ----------------------------------------------------------------- svg ----
const style = (fonts) => `<style>
@font-face{font-family:'SG';src:url(data:font/woff2;base64,${fonts.grotesk}) format('woff2');font-weight:300 700}
@font-face{font-family:'JBM';src:url(data:font/woff2;base64,${fonts.mono}) format('woff2');font-weight:100 800}
.g{font-family:'SG','Space Grotesk',system-ui,sans-serif}
.m{font-family:'JBM','JetBrains Mono',ui-monospace,monospace}
.fr{opacity:0}.fr${LAST}{opacity:1}
${frameCss()}
.car{transform:translate(-3px,0);animation:car ${PERIOD}s steps(1,end) infinite}
@keyframes car{0%{transform:translate(-3px,0)}${burst(-16, 2)}}
.cab{transform:translate(3px,0);animation:cab ${PERIOD}s steps(1,end) infinite}
@keyframes cab{0%{transform:translate(3px,0)}${burst(14, -2)}}
.sl{opacity:0;animation:sl ${PERIOD}s steps(1,end) infinite}
@keyframes sl{0%{opacity:0;transform:none}${G1}%{opacity:1;transform:translate(26px,0)}${G1 + 0.8}%{transform:translate(-18px,0)}${G1 + 1.6}%{opacity:0;transform:none}${G2}%{opacity:1;transform:translate(-24px,0)}${G2 + 0.8}%{transform:translate(16px,0)}${G2 + 1.6}%{opacity:0;transform:none}}
.float{animation:float 4s ease-in-out infinite alternate}
@keyframes float{from{transform:translateY(5px)}to{transform:translateY(-7px)}}
.glowp{opacity:.55;animation:glowp ${PERIOD}s ease-in-out infinite}
@keyframes glowp{0%,${OPEN_AT}%{opacity:.55}${OPENED + 2}%,${CLOSE_AT}%{opacity:1}${CLOSED + 1}%,100%{opacity:.55}}
.denied{animation:denied ${PERIOD}s steps(1,end) infinite}
@keyframes denied{0%{opacity:1}${OPEN_AT}%{opacity:0}${CLOSED}%{opacity:1}}
.granted{opacity:0;animation:granted ${PERIOD}s steps(1,end) infinite}
@keyframes granted{0%{opacity:0}${OPENED}%{opacity:1}${CLOSE_AT}%{opacity:0}}
.flow{animation:flow 1.6s linear infinite}
@keyframes flow{to{stroke-dashoffset:-25}}
.blink{animation:blink 1.2s steps(1,end) infinite}
@keyframes blink{50%{opacity:0}}
.flick{animation:flick 4s steps(1,end) infinite}
@keyframes flick{30%{opacity:.35}34%{opacity:1}70%{opacity:.6}72%{opacity:1}}
@media (prefers-reduced-motion:reduce){
.fr,.car,.cab,.sl,.float,.glowp,.denied,.granted,.flow,.blink,.flick{animation:none}
.fr,.sl,.denied{opacity:0}.fr${LAST},.granted,.glowp{opacity:1}}
</style>`;

function defs(fonts, lock, W, H, glow) {
  return `<defs>
${style(fonts)}
<pattern id="px" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="1" height="1" fill="#fff" fill-opacity=".035"/></pattern>
<radialGradient id="glow" cx="${glow[0]}" cy="${glow[1]}" r="${glow[2]}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#E8F0E4" stop-opacity=".14"/><stop offset=".55" stop-color="#E8F0E4" stop-opacity=".04"/><stop offset="1" stop-color="#E8F0E4" stop-opacity="0"/></radialGradient>
<radialGradient id="vig" cx="${W / 2}" cy="${H / 2}" r="${Math.max(W, H) * 0.75}" gradientUnits="userSpaceOnUse"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".6"/></radialGradient>
<clipPath id="frame"><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="14"/></clipPath>
<clipPath id="slice1"><rect x="-400" y="-150" width="800" height="22"/></clipPath>
<clipPath id="slice2"><rect x="-400" y="40" width="800" height="16"/></clipPath>
<g id="lock">
${lock}
</g>
</defs>`;
}

const head = (W, H) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="title desc">
<title id="title">0xnookie — Cybersecurity Enthusiast</title>
<desc id="desc">Profile banner for 0xnookie, a cybersecurity enthusiast: "Think outside the box." next to a glitching, dithered padlock that unlocks.</desc>`;

const background = (W, H) => `<rect width="${W}" height="${H}" fill="${C.bg}"/>
<rect width="${W}" height="${H}" fill="url(#px)"/>
<rect class="glowp" width="${W}" height="${H}" fill="url(#glow)"/>`;

// Pixel skull logo, 7x7. X = body, o = glowing eye.
const SKULL = ['.XXXXX.', 'XXXXXXX', 'XooXooX', 'XXXXXXX', '.XX.XX.', '.XXXXX.', '.X.X.X.'];
function skull(x, y, px) {
  const body = [], eyes = [];
  SKULL.forEach((row, r) => [...row].forEach((c, i) => {
    const sq = `M${x + i * px} ${y + r * px}h${px}v${px}h-${px}z`;
    if (c === 'X') body.push(sq); else if (c === 'o') eyes.push(sq);
  }));
  return `<path d="${body.join('')}" fill="${C.ink}"/><path class="blink" d="${eyes.join('')}" fill="${C.accent}"/>`;
}

function brand(x, y, px) {
  const h = 7 * px;
  return `${skull(x, y, px)}
<text x="${x + h + 14}" y="${y + h * 0.52}" class="g" font-size="${Math.round(h * 0.72)}" font-weight="500" fill="${C.ink}" letter-spacing="-.5">${BRAND}</text>
<text x="${x + h + 15}" y="${y + h}" class="m" font-size="${Math.round(h * 0.36)}" font-weight="700" fill="${C.accent}" letter-spacing="2.5">${BRAND_SUB}</text>`;
}

function lockLayers(tx, ty, k) {
  const tf = `translate(${tx} ${ty})${k !== 1 ? ` scale(${k})` : ''}`;
  return `<g transform="${tf}"><g class="float">
<use href="#lock" class="car" fill="${C.red}" opacity=".85"/>
<use href="#lock" class="cab" fill="${C.cyan}" opacity=".85"/>
<use href="#lock" fill="${C.lock}"/>
<g clip-path="url(#slice1)"><use href="#lock" class="sl" fill="${C.lock}"/></g>
<g clip-path="url(#slice2)"><use href="#lock" class="sl" fill="${C.accent}" style="animation-delay:-.06s"/></g>
</g></g>`;
}

function accessReadout(x, y, anchor = 'end') {
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" class="m denied" font-size="13" font-weight="700" fill="${C.orange}" letter-spacing="2">${DENIED}</text>
<text x="${x}" y="${y}" text-anchor="${anchor}" class="m granted" font-size="13" font-weight="700" fill="${C.accent}" letter-spacing="2">${GRANTED}</text>`;
}

const blocks = (list) => list.map(([x, y, w, h, c, f]) =>
  `<rect${f ? ' class="flick"' : ''} x="${x}" y="${y}" width="${w}" height="${h}" fill="${C.blocks[c]}"/>`).join('\n');

const streaks = (list) => list.map(([y, x1, x2, op, dur]) =>
  `<path class="flow" d="M${x1} ${y}H${x2}" stroke="${C.accent}" stroke-width="2" stroke-dasharray="2 3" opacity="${op}" style="animation-duration:${dur}s"/>`).join('\n');

const accentPixels = (list) => list.map(([x, y, s, blink]) =>
  `<rect${blink !== undefined ? ' class="blink"' : ''} x="${x}" y="${y}" width="${s}" height="${s}" fill="${C.accent}"${blink ? ` style="animation-delay:${blink}s"` : ''}/>`).join('\n');

function chip(x, y) {
  const w = 328, h = 48;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${C.accent}"/>
<rect x="${x + w}" y="${y}" width="10" height="${h - 10}" fill="${C.accent}"/>
${accentPixels([[x + w + 16, y + h - 20, 8], [x + w + 30, y + h - 34, 6, -0.4], [x + w + 24, y + h - 6, 6]])}
<path d="M${x + 24} ${y + 13}l-7 13h6l-2 10l9-14h-6l3-9z" fill="${C.dark}"/>
<text x="${x + 46}" y="${y + 30}" class="m" font-size="15" font-weight="700" fill="${C.dark}" letter-spacing="2">${CHIP}</text>`;
}

// Corner brackets around a word: a "selection box" for "BOX".
function brackets(x, y, w, h, arm = 14) {
  const f = (v) => +v.toFixed(1);
  const [l, t, r, b] = [f(x), f(y), f(x + w), f(y + h)];
  return `<path d="M${l} ${f(t + arm)}V${t}H${f(l + arm)}M${f(r - arm)} ${t}H${r}V${f(t + arm)}M${r} ${f(b - arm)}V${b}H${f(r - arm)}M${f(l + arm)} ${b}H${l}V${f(b - arm)}" fill="none" stroke="${C.accent}" stroke-width="3"/>`;
}

function frame(W, H) {
  return `<rect width="${W}" height="${H}" fill="url(#vig)"/>
</g>
<rect x=".75" y=".75" width="${W - 1.5}" height="${H - 1.5}" rx="14" fill="none" stroke="${C.frame}" stroke-width="1.5"/>
</svg>
`;
}

// Headline widths of "THE " and "BOX" in Space Grotesk 500, per 1px of font
// size with the letter-spacing used below (measured in Chrome).
const W_THE = 1.963, W_BOX = 1.881, LS = -2 / 84;

// The period of "THE BOX." is nudged right so it sits outside the brackets.
function headline(x, y1, y2, fs) {
  const ls = +(LS * fs).toFixed(2);
  const pad = 0.07 * fs;
  const bx = x + W_THE * fs - pad, bw = W_BOX * fs + 2 * pad;
  const line2 = HEADLINE[1].replace(/\.$/, `<tspan dx="${Math.round(0.15 * fs)}">.</tspan>`);
  return `<text class="g" font-size="${fs}" font-weight="500" fill="${C.ink}" letter-spacing="${ls}"><tspan x="${x}" y="${y1}">${HEADLINE[0]}</tspan><tspan x="${x}" y="${y2}">${line2}</tspan></text>
${brackets(bx, y2 - 0.86 * fs, bw, 1.04 * fs, Math.round(fs * 0.17))}`;
}

function desktop(fonts, lock) {
  const W = 1280, H = 600;
  const navX = [640, 740, 860];
  return `${head(W, H)}
${defs(fonts, lock, W, H, [1010, 300, 360])}
<g clip-path="url(#frame)">
${background(W, H)}
${blocks([
  [430, 0, 26, 22, 1], [456, 0, 16, 12, 0], [492, 28, 22, 22, 2, 1], [514, 50, 12, 12, 1],
  [588, 0, 40, 26, 1], [628, 0, 18, 16, 3], [956, 0, 24, 16, 0], [1006, 0, 30, 24, 2],
  [1036, 24, 14, 14, 1, 1], [1240, 0, 40, 30, 1], [1224, 30, 16, 16, 2], [1262, 30, 18, 46, 0],
  [96, 140, 10, 10, 2, 1],
])}
${lockLayers(1010, 395, 1)}
${streaks([[458, 0, 380, 0.22, 1.8], [462, 800, 1280, 0.4, 1.4], [512, 452, 760, 0.3, 2.2], [518, 870, 1280, 0.22, 1.6], [548, 0, 250, 0.14, 2.6], [552, 960, 1280, 0.35, 1.9]])}
${accentPixels([[34, 300, 8, -0.2], [1236, 178, 6], [800, 220, 6, -0.7], [1252, 120, 8]])}
${accessReadout(1236, 584)}

${brand(64, 44, 5)}
${NAV.map((t, i) => `<text x="${navX[i]}" y="70" class="m" font-size="14" font-weight="500" fill="${C.ink}" letter-spacing="2">${t}</text>`).join('\n')}
<rect x="1100" y="48" width="116" height="36" rx="3" fill="${C.orange}"/>
<text x="1158" y="71" text-anchor="middle" class="m" font-size="14" font-weight="700" fill="#fff" letter-spacing="2">${BUTTON}</text>

${headline(60, 270, 352, 84)}
<text class="g" font-size="21" font-weight="400" fill="${C.sub}"><tspan x="64" y="408">${SUBTITLE[0]}</tspan><tspan x="64" y="438">${SUBTITLE[1]}</tspan></text>
${chip(64, 476)}
${STATS.map(([n, l], i) => {
  const x = [64, 254, 432][i];
  const lx = x + [64, 64, 22][i];
  return `<text x="${x}" y="576" class="g" font-size="24" font-weight="500" fill="${C.ink}">${n}</text><text x="${lx}" y="575" class="m" font-size="13" font-weight="500" fill="${C.muted}" letter-spacing="2">${l}</text>`;
}).join('\n')}
${frame(W, H)}`;
}

function mobile(fonts, lock) {
  const W = 720, H = 760;
  return `${head(W, H)}
${defs(fonts, lock, W, H, [520, 250, 280])}
<g clip-path="url(#frame)">
${background(W, H)}
${blocks([
  [250, 0, 26, 22, 1], [276, 0, 14, 12, 0], [304, 26, 18, 18, 2, 1], [470, 0, 30, 20, 2],
  [500, 20, 12, 12, 1, 1], [690, 90, 30, 40, 0], [676, 130, 14, 14, 2],
])}
${lockLayers(520, 290, 0.62)}
${streaks([[404, 0, 260, 0.2, 1.8], [404, 420, 720, 0.38, 1.4], [728, 0, 220, 0.14, 2.6], [724, 430, 720, 0.3, 1.9]])}
${accentPixels([[30, 250, 8, -0.2], [690, 300, 6], [420, 140, 6, -0.7]])}
${accessReadout(684, 432)}

${brand(36, 40, 5)}
<rect x="590" y="42" width="94" height="34" rx="3" fill="${C.orange}"/>
<text x="637" y="64" text-anchor="middle" class="m" font-size="14" font-weight="700" fill="#fff" letter-spacing="2">${BUTTON}</text>

${headline(33, 486, 556, 64)}
<text class="g" font-size="22" font-weight="400" fill="${C.sub}"><tspan x="36" y="610">${SUBTITLE_MOBILE[0]}</tspan><tspan x="36" y="640">${SUBTITLE_MOBILE[1]}</tspan></text>
${chip(36, 672)}
${frame(W, H)}`;
}

const fonts = await fetchFonts();
const lock = renderLock();
writeFileSync(join(outDir, 'banner.svg'), desktop(fonts, lock));
writeFileSync(join(outDir, 'banner-mobile.svg'), mobile(fonts, lock));
console.log('wrote banner.svg and banner-mobile.svg to', outDir);
