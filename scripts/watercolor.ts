import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const publicDir = resolve(__dirname, '..', 'public');
mkdirSync(publicDir, { recursive: true });

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Four pigments from spec — crisp wet-on-dry watercolor washes with RGB gamma 1.7 / alpha slope 1.25
const PIGMENTS = {
  rose: '#facac7',
  ochre: '#eed3a7',
  sage: '#c4e1c4',
  lilac: '#dbd1f5',
} as const;

type PigmentKey = keyof typeof PIGMENTS;

interface SplashSpec {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  pigment: PigmentKey;
  opacity: number;
  rot: number;
  lobes?: number;
  rough?: number;
}

/**
 * Generates an organic multi-harmonic watercolor puddle contour with natural
 * capillary edge variation (crisp wet-on-dry paper edge, not an airbrush oval).
 */
function organicWashPath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rand: () => number,
  points = 36,
  lobes = 5,
  rough = 0.22,
): string {
  const p1 = rand() * Math.PI * 2;
  const p2 = rand() * Math.PI * 2;
  const p3 = rand() * Math.PI * 2;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const wave =
      1 +
      rough * 0.65 * Math.sin(a * lobes + p1) +
      rough * 0.42 * Math.cos(a * (lobes + 2) + p2) +
      rough * 0.22 * Math.sin(a * (lobes * 2 + 1) + p3) +
      (rand() - 0.5) * rough * 0.55;
    pts.push([cx + Math.cos(a) * rx * wave, cy + Math.sin(a) * ry * wave]);
  }
  const n = pts.length;
  const mid = (i: number): [number, number] => [
    (pts[i % n][0] + pts[(i + 1) % n][0]) / 2,
    (pts[i % n][1] + pts[(i + 1) % n][1]) / 2,
  ];
  const s = mid(n - 1);
  let d = `M ${s[0].toFixed(1)} ${s[1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const [px, py] = pts[i];
    const [mx, my] = mid(i);
    d += ` Q ${px.toFixed(1)} ${py.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  return d + ' Z';
}

function buildWatercolorSvg(opts: {
  width: number;
  height: number;
  seed: number;
  splashes: SplashSpec[];
  turbFreq?: number;
  dispScale?: number;
  edgeBlur?: number;
}): string {
  const {
    width,
    height,
    seed,
    splashes,
    turbFreq = 0.042,
    dispScale = 12,
    edgeBlur = 0.7,
  } = opts;
  const rand = mulberry32(seed);
  const elems: string[] = [];

  for (const s of splashes) {
    const fill = PIGMENTS[s.pigment];
    const dMain = organicWashPath(s.cx, s.cy, s.rx, s.ry, rand, 38, s.lobes ?? 5, s.rough ?? 0.22);
    // Main crisp-edged translucent wash with subtle drying rim
    elems.push(
      `    <path d="${dMain}" fill="${fill}" fill-opacity="${(s.opacity * 0.62).toFixed(3)}" stroke="${fill}" stroke-opacity="${(s.opacity * 0.78).toFixed(3)}" stroke-width="1.2" transform="rotate(${s.rot.toFixed(1)} ${s.cx.toFixed(1)} ${s.cy.toFixed(1)})" />`,
    );
    // Secondary wet-on-wet inner pool
    const dInner = organicWashPath(
      s.cx + (rand() - 0.5) * s.rx * 0.26,
      s.cy + (rand() - 0.5) * s.ry * 0.26,
      s.rx * 0.72,
      s.ry * 0.72,
      rand,
      30,
      (s.lobes ?? 5) + 1,
      (s.rough ?? 0.22) * 1.1,
    );
    elems.push(
      `    <path d="${dInner}" fill="${fill}" fill-opacity="${(s.opacity * 0.44).toFixed(3)}" transform="rotate(${(s.rot + 18).toFixed(1)} ${s.cx.toFixed(1)} ${s.cy.toFixed(1)})" />`,
    );
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <filter id="wc-pigment" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="${turbFreq}" numOctaves="4" seed="${seed % 997}" result="noise"/>
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="${dispScale}" xChannelSelector="R" yChannelSelector="G" result="displaced"/>
      <feGaussianBlur in="displaced" stdDeviation="${edgeBlur}" result="soft"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.18" numOctaves="2" seed="${(seed + 53) % 997}" result="grain"/>
      <feColorMatrix in="grain" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.14 0.86" result="paper"/>
      <feComposite in="soft" in2="paper" operator="in" result="textured"/>
      <feComponentTransfer in="textured">
        <feFuncR type="gamma" amplitude="1" exponent="1.7" offset="0"/>
        <feFuncG type="gamma" amplitude="1" exponent="1.7" offset="0"/>
        <feFuncB type="gamma" amplitude="1" exponent="1.7" offset="0"/>
        <feFuncA type="linear" slope="1.25" intercept="0"/>
      </feComponentTransfer>
    </filter>
  </defs>
  <g filter="url(#wc-pigment)">
${elems.join('\n')}
  </g>
</svg>
`;
}

// 1. watercolor-chat-head.svg (320 x 96) — whisper-soft corner accent keeping clear of clock
writeFileSync(
  resolve(publicDir, 'watercolor-chat-head.svg'),
  buildWatercolorSvg({
    width: 320,
    height: 96,
    seed: 41911,
    turbFreq: 0.048,
    dispScale: 10,
    edgeBlur: 0.9,
    splashes: [
      { cx: 14, cy: 4, rx: 46, ry: 20, pigment: 'ochre', opacity: 0.42, rot: -6, lobes: 4, rough: 0.24 },
      { cx: 52, cy: -4, rx: 38, ry: 16, pigment: 'rose', opacity: 0.34, rot: 8, lobes: 5, rough: 0.2 },
    ],
  }),
);

// 2. watercolor-chat-left.svg (368 x 345) — exact match to ref-left.jpg:
//    crisp ochre dab at very top-left + luminous coral/rose bloom flowing behind the balance wheel + faint lilac whisper
writeFileSync(
  resolve(publicDir, 'watercolor-chat-left.svg'),
  buildWatercolorSvg({
    width: 368,
    height: 345,
    seed: 41927,
    turbFreq: 0.044,
    dispScale: 14,
    edgeBlur: 0.75,
    splashes: [
      { cx: 28, cy: 26, rx: 38, ry: 20, pigment: 'ochre', opacity: 0.72, rot: -8, lobes: 4, rough: 0.28 },
      { cx: 16, cy: 112, rx: 66, ry: 82, pigment: 'rose', opacity: 0.78, rot: -12, lobes: 5, rough: 0.24 },
      { cx: 36, cy: 148, rx: 44, ry: 48, pigment: 'rose', opacity: 0.56, rot: 14, lobes: 4, rough: 0.2 },
      { cx: 88, cy: 222, rx: 42, ry: 34, pigment: 'lilac', opacity: 0.36, rot: -6, lobes: 4, rough: 0.2 },
    ],
  }),
);

// 3. watercolor-bottom-right.svg (555 x 680) — exact match to ref-right.jpg:
//    crisp pale ochre pool behind dial center + soft mint/sage wash sweeping bottom-right
writeFileSync(
  resolve(publicDir, 'watercolor-bottom-right.svg'),
  buildWatercolorSvg({
    width: 555,
    height: 680,
    seed: 41939,
    turbFreq: 0.036,
    dispScale: 16,
    edgeBlur: 0.85,
    splashes: [
      { cx: 472, cy: 486, rx: 78, ry: 66, pigment: 'ochre', opacity: 0.58, rot: -14, lobes: 5, rough: 0.24 },
      { cx: 476, cy: 612, rx: 145, ry: 110, pigment: 'sage', opacity: 0.76, rot: -8, lobes: 5, rough: 0.22 },
      { cx: 358, cy: 642, rx: 64, ry: 48, pigment: 'ochre', opacity: 0.44, rot: 12, lobes: 4, rough: 0.25 },
      { cx: 510, cy: 560, rx: 92, ry: 74, pigment: 'sage', opacity: 0.55, rot: 10, lobes: 4, rough: 0.18 },
    ],
  }),
);

// 4. watercolor-option.svg (440 x 96)
writeFileSync(
  resolve(publicDir, 'watercolor-option.svg'),
  buildWatercolorSvg({
    width: 440,
    height: 96,
    seed: 41944,
    turbFreq: 0.04,
    dispScale: 12,
    edgeBlur: 1.0,
    splashes: [
      { cx: 108, cy: 48, rx: 108, ry: 36, pigment: 'lilac', opacity: 0.56, rot: -4, lobes: 4 },
      { cx: 256, cy: 44, rx: 118, ry: 34, pigment: 'ochre', opacity: 0.45, rot: 5, lobes: 5 },
      { cx: 368, cy: 52, rx: 86, ry: 30, pigment: 'rose', opacity: 0.38, rot: -6, lobes: 4 },
    ],
  }),
);

// 5. watercolor-option-mask.svg (440 x 96)
writeFileSync(
  resolve(publicDir, 'watercolor-option-mask.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 96" width="440" height="96">
  <defs>
    <linearGradient id="om" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#fff" stop-opacity="0.25"/>
      <stop offset="35%" stop-color="#fff" stop-opacity="0.72"/>
      <stop offset="100%" stop-color="#fff" stop-opacity="0.95"/>
    </linearGradient>
  </defs>
  <rect width="440" height="96" rx="10" fill="url(#om)"/>
</svg>
`,
);

console.log('Regenerated crisp-edged watercolor SVGs in public/');
