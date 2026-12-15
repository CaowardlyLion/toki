import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const publicDir = resolve(__dirname, '..', 'public');
mkdirSync(publicDir, { recursive: true });

const PIGMENTS = {
  rose: '#facac7',
  ochre: '#eed3a7',
  sage: '#c4e1c4',
  lilac: '#dbd1f5',
} as const;

const FREQS = [2, 3, 4, 5, 7, 9, 13] as const;
const CORNER_SCALE = 1.26;
const CHAT_SCALE = 1.15;

const GAP = 12;
const EDGE = 10;
const CHAT_HEAD_KEEP: readonly [number, number, number, number] = [40, 31, 400, 100];

interface DryFilterOpts {
  warp?: number;
  rough?: number;
  pool?: readonly [number, number];
  grain?: number;
  flow?: number;
  flowFreq?: number;
}

interface WetFilterOpts {
  warp?: number;
  soft?: number;
  grain?: number;
}

const BLOOM: DryFilterOpts = {
  warp: 26,
  rough: 3,
  pool: [1.6, 0.08],
  grain: 0.3,
  flow: 0.4,
};

const DROP: DryFilterOpts = {
  warp: 4,
  rough: 1.2,
  pool: [1.1, 0.45],
  grain: 0.2,
  flow: 0.2,
};

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

function rng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >> 17;
    s >>>= 0;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

function blob(
  cx: number,
  cy: number,
  radius: number,
  wobble: number,
  seed: number,
  stretch: readonly [number, number] = [1, 1],
  tilt = 0,
): string {
  const rand = rng(seed);
  const harmonics = FREQS.map((freq, i) => ({
    freq,
    amp: (wobble * (rand() * 0.8 + 0.4)) / Math.pow(i + 1, 0.85),
    phase: rand() * Math.PI * 2,
  }));

  const count = 72;
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  const pts: Array<readonly [number, number]> = [];

  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    let delta = 0;
    for (const h of harmonics) {
      delta += h.amp * Math.sin(h.freq * a + h.phase);
    }
    const rad = radius * (1 + delta);
    const lx = Math.cos(a) * rad * stretch[0];
    const ly = Math.sin(a) * rad * stretch[1];
    const x = cx + lx * cosT - ly * sinT;
    const y = cy + lx * sinT + ly * cosT;
    pts.push([x, y]);
  }

  const segs: string[] = [`M${r2(pts[0][0])} ${r2(pts[0][1])}`];
  for (let i = 0; i < count; i++) {
    const p0 = pts[(i - 1 + count) % count];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % count];
    const p3 = pts[(i + 2) % count];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    segs.push(
      `C${r2(c1x)} ${r2(c1y)} ${r2(c2x)} ${r2(c2y)} ${r2(p2[0])} ${r2(p2[1])}`,
    );
  }
  return `${segs.join('')}Z`;
}

function drops(
  cx: number,
  cy: number,
  r0: number,
  a0: number,
  a1: number,
  count: number,
  seed: number,
  maxR: number,
): string {
  const rand = rng(seed);
  const parts: string[] = [];
  for (let i = 0; i < count; i++) {
    const angle = a0 + rand() * (a1 - a0);
    const dist = r0 * (1.05 + Math.pow(rand(), 1.6) * 1.5);
    const falloff = Math.max(0, 1 - (dist - r0) / (r0 * 1.6));
    const r = Math.max(0.7, maxR * Math.pow(falloff, 1.3) * (0.35 + rand() * 0.65));
    const radialStretch = rand() < 0.3 ? 1.6 + rand() * 1.4 : 1 + rand() * 0.25;
    const dx = cx + Math.cos(angle) * dist;
    const dy = cy + Math.sin(angle) * dist;
    parts.push(blob(dx, dy, r, 0.12, seed * 31 + i, [radialStretch, 1], angle));
  }
  return parts.join('');
}

function dryFilter(id: string, seed: number, opts: DryFilterOpts = {}): string {
  const warp = opts.warp ?? 18;
  const rough = opts.rough ?? 2.5;
  const pool = opts.pool ?? [2.6, 0.5];
  const grain = opts.grain ?? 0.5;
  const flow = opts.flow ?? 0.6;
  const flowFreq = opts.flowFreq ?? 0.008;

  const k3 = r2(-(1 - pool[1]));
  const flowSlope = r2(flow * 2.4);
  const flowOffset = r2(1 - flow * 1.1);
  const grainSlope = r2(-grain * 1.8);
  const grainOffset = r2(1 + grain * 0.45);

  return (
    `<filter id="${id}" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB">` +
    `<feTurbulence type="fractalNoise" baseFrequency="0.016" numOctaves="3" seed="${seed}" result="n1"/>` +
    `<feDisplacementMap in="SourceGraphic" in2="n1" scale="${warp}" xChannelSelector="R" yChannelSelector="B" result="d1"/>` +
    `<feTurbulence type="fractalNoise" baseFrequency="0.14" numOctaves="2" seed="${seed + 1}" result="n2"/>` +
    `<feDisplacementMap in="d1" in2="n2" scale="${rough}" xChannelSelector="G" yChannelSelector="R" result="shape"/>` +
    `<feGaussianBlur in="shape" stdDeviation="${pool[0]}" result="blur"/>` +
    `<feComposite in="shape" in2="blur" operator="arithmetic" k1="0" k2="1" k3="${k3}" k4="0" result="pooled"/>` +
    `<feTurbulence type="fractalNoise" baseFrequency="${flowFreq}" numOctaves="3" seed="${seed + 2}" result="n3"/>` +
    `<feColorMatrix in="n3" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${flowSlope} ${flowOffset}" result="flow"/>` +
    `<feComposite in="pooled" in2="flow" operator="in" result="flowed"/>` +
    `<feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="${seed + 3}" result="n4"/>` +
    `<feColorMatrix in="n4" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${grainSlope} ${grainOffset}" result="grain"/>` +
    `<feComposite in="flowed" in2="grain" operator="in" result="paint"/>` +
    `</filter>`
  );
}

function wetFilter(id: string, seed: number, opts: WetFilterOpts = {}): string {
  const warp = opts.warp ?? 30;
  const soft = opts.soft ?? 9;
  const grain = opts.grain ?? 0.5;
  const grainSlope = r2(-grain * 1.8);
  const grainOffset = r2(1 + grain * 0.45);

  return (
    `<filter id="${id}" x="-40%" y="-40%" width="180%" height="180%" color-interpolation-filters="sRGB">` +
    `<feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="3" seed="${seed}" result="n1"/>` +
    `<feDisplacementMap in="SourceGraphic" in2="n1" scale="${warp}" xChannelSelector="R" yChannelSelector="B" result="d1"/>` +
    `<feGaussianBlur in="d1" stdDeviation="${soft}" result="soft"/>` +
    `<feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="${seed + 1}" result="n2"/>` +
    `<feColorMatrix in="n2" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${grainSlope} ${grainOffset}" result="grain"/>` +
    `<feComposite in="soft" in2="grain" operator="in"/>` +
    `</filter>`
  );
}

function richFilter(id: string): string {
  return (
    `<filter id="${id}" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB">` +
    `<feComponentTransfer>` +
    `<feFuncR type="gamma" amplitude="1" exponent="1.7" offset="0"/>` +
    `<feFuncG type="gamma" amplitude="1" exponent="1.7" offset="0"/>` +
    `<feFuncB type="gamma" amplitude="1" exponent="1.7" offset="0"/>` +
    `<feFuncA type="linear" slope="1.25" intercept="0"/>` +
    `</feComponentTransfer>` +
    `</filter>`
  );
}

function holes(
  maskId: string,
  filterId: string,
  width: number,
  height: number,
  rects: readonly (readonly [number, number, number, number])[],
): { filter: string; mask: string } {
  const pad = GAP + EDGE;
  const mx = -100;
  const my = -100;
  const mw = width + 200;
  const mh = height + 200;

  const filter =
    `<filter id="${filterId}" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">` +
    `<feGaussianBlur stdDeviation="5"/>` +
    `<feComponentTransfer>` +
    `<feFuncR type="linear" slope="1.09" intercept="-0.09"/>` +
    `<feFuncG type="linear" slope="1.09" intercept="-0.09"/>` +
    `<feFuncB type="linear" slope="1.09" intercept="-0.09"/>` +
    `</feComponentTransfer>` +
    `</filter>`;

  const cutouts = rects
    .map(([x, y, w, h]) => {
      const rx = r2(x - pad);
      const ry = r2(y - pad);
      const rw = r2(w + pad * 2);
      const rh = r2(h + pad * 2);
      return `<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" fill="#000" filter="url(#${filterId})"/>`;
    })
    .join('');

  const mask =
    `<mask id="${maskId}" maskUnits="userSpaceOnUse" x="${mx}" y="${my}" width="${mw}" height="${mh}">` +
    `<rect x="${mx}" y="${my}" width="${mw}" height="${mh}" fill="#fff"/>` +
    cutouts +
    `</mask>`;

  return { filter, mask };
}

function buildBottomRight(): string {
  const w = 555;
  const h = 680;
  const defs =
    richFilter('brrich') +
    dryFilter('brw1', 51) +
    dryFilter('brw2', 63) +
    dryFilter('brbl', 69, BLOOM) +
    dryFilter('brdt', 77, DROP) +
    wetFilter('brww', 71, { warp: 30, soft: 9, grain: 0.5 });

  const layers = [
    `<path d="${blob(426, 376, 140, 0.14, 13, [1.25, 0.82], -0.3)}" fill="${PIGMENTS.sage}" fill-opacity="0.52" filter="url(#brw1)"/>`,
    `<path d="${blob(412, 222, 44, 0.2, 19, [0.9, 1.15], -0.4)}" fill="${PIGMENTS.ochre}" fill-opacity="0.48" filter="url(#brw2)"/>`,
    `<path d="${blob(262, 368, 46, 0.2, 17, [1.3, 0.75], 0.1)}" fill="${PIGMENTS.ochre}" fill-opacity="0.44" filter="url(#brw2)"/>`,
    `<path d="${blob(440, 388, 80, 0.2, 69, [1.35, 0.85], -0.3)}" fill="${PIGMENTS.sage}" fill-opacity="0.42" filter="url(#brww)"/>`,
    `<path d="${blob(352, 360, 26, 0.3, 75, [1.3, 0.9], 0.2)}" fill="${PIGMENTS.ochre}" fill-opacity="0.3" filter="url(#brww)"/>`,
    `<path d="${blob(372, 330, 44, 0.24, 67, [1.3, 0.85], -0.3)}" fill="${PIGMENTS.sage}" fill-opacity="0.5" filter="url(#brbl)"/>`,
    `<path d="${drops(420, 370, 150, 1.08 * Math.PI, 1.42 * Math.PI, 10, 81, 3.8)}" fill="${PIGMENTS.sage}" fill-opacity="0.6" filter="url(#brdt)"/>`,
    `<path d="${drops(262, 368, 52, 1.05 * Math.PI, 1.45 * Math.PI, 5, 83, 2.8)}" fill="${PIGMENTS.ochre}" fill-opacity="0.5" filter="url(#brdt)"/>`,
  ].join('');

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">` +
    `<defs>${defs}</defs>` +
    `<g filter="url(#brrich)"><g transform="scale(${CORNER_SCALE})">${layers}</g></g>` +
    `</svg>`
  );
}

function buildChatLeft(): string {
  const w = 368;
  const h = 345;
  const defs =
    richFilter('clrich') +
    dryFilter('clw1', 91) +
    dryFilter('clw2', 103) +
    dryFilter('clbl', 109, BLOOM) +
    dryFilter('cldt', 117, DROP) +
    wetFilter('clww', 111, { warp: 26, soft: 8, grain: 0.5 });

  const layers = [
    `<path d="${blob(-14, 146, 84, 0.15, 21, [1, 1.22], 0.15)}" fill="${PIGMENTS.rose}" fill-opacity="0.52" filter="url(#clw1)"/>`,
    `<path d="${blob(-10, 150, 52, 0.2, 73, [1, 1.3], 0.1)}" fill="${PIGMENTS.rose}" fill-opacity="0.4" filter="url(#clww)"/>`,
    `<path d="${blob(30, 132, 30, 0.24, 77, [0.9, 1.3], 0.2)}" fill="${PIGMENTS.rose}" fill-opacity="0.5" filter="url(#clbl)"/>`,
    `<path d="${blob(22, 50, 28, 0.2, 27, [1.4, 0.72], -0.1)}" fill="${PIGMENTS.ochre}" fill-opacity="0.46" filter="url(#clw2)"/>`,
    `<path d="${blob(58, 240, 40, 0.2, 29, [1.3, 0.78], 0.25)}" fill="${PIGMENTS.lilac}" fill-opacity="0.5" filter="url(#clw2)"/>`,
    `<path d="${blob(40, 248, 24, 0.25, 79, [1.3, 0.9], 0)}" fill="${PIGMENTS.lilac}" fill-opacity="0.32" filter="url(#clww)"/>`,
    `<path d="${drops(-14, 146, 88, -0.35 * Math.PI, 0.38 * Math.PI, 9, 121, 3.4)}" fill="${PIGMENTS.rose}" fill-opacity="0.58" filter="url(#cldt)"/>`,
    `<path d="${drops(58, 240, 44, -0.25 * Math.PI, 0.4 * Math.PI, 4, 123, 2.8)}" fill="${PIGMENTS.lilac}" fill-opacity="0.54" filter="url(#cldt)"/>`,
    `<path d="${drops(22, 50, 32, -0.22 * Math.PI, 0.35 * Math.PI, 3, 125, 2.5)}" fill="${PIGMENTS.ochre}" fill-opacity="0.52" filter="url(#cldt)"/>`,
  ].join('');

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">` +
    `<defs>${defs}</defs>` +
    `<g filter="url(#clrich)"><g transform="scale(${CHAT_SCALE})">${layers}</g></g>` +
    `</svg>`
  );
}

function buildChatHead(): string {
  const w = 320;
  const h = 96;
  const keep = holes('mheadkeep', 'mheadkeepf', w, h, [CHAT_HEAD_KEEP]);
  const defs =
    richFilter('mheadrich') +
    dryFilter('mheadw1', 131) +
    dryFilter('mheadw2', 143) +
    dryFilter('mheaddt', 157, DROP) +
    wetFilter('mheadww', 151) +
    keep.filter +
    keep.mask;

  const layers = [
    `<path d="${blob(60, -14, 60, 0.15, 33, [2.2, 0.55], 0.03)}" fill="${PIGMENTS.rose}" fill-opacity="0.55" filter="url(#mheadw1)"/>`,
    `<path d="${blob(10, -8, 36, 0.2, 83, [1.8, 0.8], 0)}" fill="${PIGMENTS.rose}" fill-opacity="0.4" filter="url(#mheadww)"/>`,
    `<path d="${blob(-8, 44, 30, 0.2, 37, [0.7, 1.25], 0.05)}" fill="${PIGMENTS.ochre}" fill-opacity="0.5" filter="url(#mheadw2)"/>`,
    `<path d="${blob(-6, 36, 18, 0.2, 85, [0.8, 1.4], 0)}" fill="${PIGMENTS.ochre}" fill-opacity="0.32" filter="url(#mheadww)"/>`,
    `<path d="${drops(60, -14, 64, 0.06 * Math.PI, 0.34 * Math.PI, 3, 141, 2.6)}" fill="${PIGMENTS.rose}" fill-opacity="0.55" filter="url(#mheaddt)"/>`,
  ].join('');

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">` +
    `<defs>${defs}</defs>` +
    `<g mask="url(#mheadkeep)"><g filter="url(#mheadrich)">${layers}</g></g>` +
    `</svg>`
  );
}

function buildOptionWash(): string {
  const rand = rng(131);
  const filter =
    `<filter id="ow" x="-5%" y="-15%" width="110%" height="130%" color-interpolation-filters="sRGB">` +
    `<feTurbulence type="fractalNoise" baseFrequency="0.02 0.07" numOctaves="3" seed="131" result="n1"/>` +
    `<feDisplacementMap in="SourceGraphic" in2="n1" scale="12" xChannelSelector="R" yChannelSelector="B" result="d1"/>` +
    `<feTurbulence type="fractalNoise" baseFrequency="0.01 0.45" numOctaves="2" seed="132" result="n2"/>` +
    `<feColorMatrix in="n2" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -0.7 1.2" result="g"/>` +
    `<feComposite in="d1" in2="g" operator="in"/>` +
    `</filter>`;

  const topPts: string[] = [];
  const botPts: string[] = [];
  for (let x = -10; x <= 250; x += 10) {
    const ty = r2(6 + (rand() - 0.5) * 6 + Math.sin(x * 0.03) * 2.5);
    const by = r2(94 + (rand() - 0.5) * 6 + Math.cos(x * 0.025) * 2.5);
    topPts.push(`${x === -10 ? 'M' : 'L'}${x} ${ty}`);
    botPts.unshift(`L${x} ${by}`);
  }
  const bodyPath = `${topPts.join(' ')} L262 50 ${botPts.join(' ')} Z`;

  const streaks: string[] = [];
  for (let i = 0; i < 11; i++) {
    const y0 = r2(10 + (i / 10) * 80 + (rand() - 0.5) * 5);
    const len = r2(95 + rand() * 145);
    const h = r2(2.8 + rand() * 4.2);
    const bend = r2((rand() - 0.5) * 8);
    const op = r2(0.32 + rand() * 0.4);
    const x1 = r2(230 + len);
    const xm = r2(230 + len * 0.55);
    const d = `M230 ${r2(y0 - h)} Q${xm} ${r2(y0 - h * 0.4 + bend)} ${x1} ${r2(y0 + bend)} Q${xm} ${r2(y0 + h * 0.4 + bend)} 230 ${r2(y0 + h)} Z`;
    streaks.push(`<path d="${d}" fill="#d4c9f4" opacity="${op}"/>`);
  }

  const dabs: string[] = [];
  for (let i = 0; i < 18; i++) {
    const cx = r2(330 + rand() * 135);
    const cy = r2(12 + rand() * 76);
    const rx = r2(5 + rand() * 16);
    const ry = r2(1.4 + rand() * 3.4);
    const op = r2(0.18 + rand() * 0.34);
    dabs.push(`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#d4c9f4" opacity="${op}"/>`);
  }

  const highlights = [
    `<path d="M-10 24 Q120 14 250 28 Q310 34 360 32 Q290 42 230 40 Q110 32 -10 42 Z" fill="#ebe5fb" opacity="0.55"/>`,
    `<path d="M-10 64 Q130 56 245 68 Q305 74 348 70 Q285 82 220 78 Q110 72 -10 80 Z" fill="#ebe5fb" opacity="0.55"/>`,
  ].join('');

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 100" preserveAspectRatio="none">` +
    `<defs>${filter}</defs>` +
    `<g filter="url(#ow)">` +
    `<path d="${bodyPath}" fill="#d4c9f4" opacity="0.8"/>` +
    streaks.join('') +
    dabs.join('') +
    highlights +
    `</g>` +
    `</svg>`
  );
}

function buildOptionMask(): string {
  const filter =
    `<filter id="om" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">` +
    `<feTurbulence type="fractalNoise" baseFrequency="0.03 0.07" numOctaves="2" seed="133" result="n"/>` +
    `<feDisplacementMap in="SourceGraphic" in2="n" scale="22" xChannelSelector="R" yChannelSelector="G"/>` +
    `</filter>`;

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 100" preserveAspectRatio="none">` +
    `<defs>${filter}</defs>` +
    `<path d="M-60 -30 H 505 C 530 5, 512 30, 532 50 S 515 82, 540 130 H -60 Z" fill="#000" filter="url(#om)"/>` +
    `</svg>`
  );
}

writeFileSync(resolve(publicDir, 'watercolor-bottom-right.svg'), buildBottomRight());
writeFileSync(resolve(publicDir, 'watercolor-chat-left.svg'), buildChatLeft());
writeFileSync(resolve(publicDir, 'watercolor-chat-head.svg'), buildChatHead());
writeFileSync(resolve(publicDir, 'watercolor-option.svg'), buildOptionWash());
writeFileSync(resolve(publicDir, 'watercolor-option-mask.svg'), buildOptionMask());

console.log('Generated deterministic watercolor SVGs in public/');
