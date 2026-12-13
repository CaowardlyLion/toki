import React, { useMemo } from 'react';
import './icons.css';

// --- Orbit Geometry Helpers ---
export function hour(h: number): number {
  return h * 30 - 90;
}

export const ONE = hour(1); // -60°

const DEG = Math.PI / 180;

export function polar(cx: number, cy: number, r: number, deg: number): [number, number] {
  const rad = deg * DEG;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

export function Orbit({
  cx,
  cy,
  r,
  a,
  gap = 62,
  stroke = 'currentColor',
  strokeWidth = 2,
  opacity,
  className,
}: {
  cx: number;
  cy: number;
  r: number;
  a: number;
  gap?: number;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  className?: string;
}) {
  const half = gap / 2;
  const start = a + half;
  const end = a + 360 - half;
  const [x1, y1] = polar(cx, cy, r, start);
  const [x2, y2] = polar(cx, cy, r, end);
  const large = 360 - gap > 180 ? 1 : 0;
  const d = `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  return (
    <path
      d={d}
      fill="none"
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      opacity={opacity}
      className={className}
    />
  );
}

export function Sat({
  cx,
  cy,
  r,
  a,
  dot = 2.7,
  fill = 'currentColor',
  className,
}: {
  cx: number;
  cy: number;
  r: number;
  a: number;
  dot?: number;
  fill?: string;
  className?: string;
}) {
  const [x, y] = polar(cx, cy, r, a);
  return <circle cx={x} cy={y} r={dot} fill={fill} className={className} />;
}

// --- Deterministic Worker Color & Hour Hash (FNV-1a) ---
export type WorkerColor = 'indigo' | 'clay' | 'sage' | 'ochre' | 'plum' | 'teal';

const WORKER_COLORS: WorkerColor[] = ['clay', 'sage', 'ochre', 'plum', 'teal'];
const WORKER_HOURS = [3, 5, 6, 7, 9, 11];

export function fnv1a(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function sessionPalette(id: string, isManager?: boolean): {
  color: WorkerColor;
  hourPos: number;
  varColor: string;
  varTint: string;
  satColor: string;
} {
  if (isManager) {
    return {
      color: 'indigo',
      hourPos: 1,
      varColor: 'var(--w-indigo)',
      varTint: 'var(--w-indigo-t)',
      satColor: 'var(--w-ochre)',
    };
  }
  const h = fnv1a(id);
  const color = WORKER_COLORS[h % WORKER_COLORS.length];
  const hourPos = WORKER_HOURS[Math.floor(h / WORKER_COLORS.length) % WORKER_HOURS.length];
  return {
    color,
    hourPos,
    varColor: `var(--w-${color})`,
    varTint: `var(--w-${color}-t)`,
    satColor: `var(--w-${color})`,
  };
}

// --- LogoMark (32x32 viewBox, rendered at 30-34px) ---
export function LogoMark({ size = 34, className }: { size?: number; className?: string }) {
  return (
    <svg
      className={className ? `logo-mark ${className}` : 'logo-mark'}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
    >
      <Orbit cx={16} cy={16} r={11.8} a={ONE} gap={64} stroke="var(--logo-accent, var(--accent))" strokeWidth={2.7} />
      <circle cx={16} cy={16} r={5.4} fill="var(--logo-accent, var(--accent))" />
      <Sat cx={16} cy={16} r={11.8} a={ONE} dot={3.4} fill="var(--logo-sat, var(--w-ochre))" />
    </svg>
  );
}

// --- Session Badge (28x28 viewBox, sizes 16/20/24/28) ---
export function Badge({
  id,
  isManager,
  size = 28,
  working = false,
  className,
}: {
  id: string;
  isManager?: boolean;
  size?: 16 | 20 | 24 | 28;
  working?: boolean;
  className?: string;
}) {
  const p = sessionPalette(id, isManager);
  const angle = hour(p.hourPos);
  return (
    <svg
      className={`session-badge${working ? ' is-working' : ''}${className ? ` ${className}` : ''}`}
      width={size}
      height={size}
      viewBox="0 0 28 28"
      aria-hidden="true"
    >
      <circle cx={14} cy={14} r={14} fill={p.varTint} />
      <g>
        <Orbit cx={14} cy={14} r={8.6} a={angle} gap={62} stroke={p.varColor} strokeWidth={2.2} />
        <Sat cx={14} cy={14} r={8.6} a={angle} dot={2.7} fill={p.satColor} />
      </g>
      <circle cx={14} cy={14} r={4.2} fill={p.varColor} />
    </svg>
  );
}

// --- QuestionsHeadBadge (24x24 tinted circular indigo orbit-badge with ? for Questions header) ---
export function QuestionsHeadBadge({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg
      className={className ? `q-head-badge ${className}` : 'q-head-badge'}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <circle cx={12} cy={12} r={11.5} fill="var(--accent-tint)" />
      <Orbit cx={12} cy={12} r={8.2} a={ONE} gap={58} stroke="var(--accent)" strokeWidth={1.5} />
      <Sat cx={12} cy={12} r={8.2} a={ONE} dot={2.0} fill="var(--w-ochre)" />
      <path
        d="M10.2 9.6a1.9 1.9 0 0 1 3.6.7c0 1.2-1.8 1.5-1.8 2.6"
        fill="none"
        stroke="var(--accent)"
        strokeWidth={1.5}
        strokeLinecap="round"
      />
      <circle cx={12} cy={15.2} r={0.85} fill="var(--accent)" />
    </svg>
  );
}

// --- QuestionsEmptyEmblem (60x60 clock-dial emblem matching ref-questions.jpg) ---
export function QuestionsEmptyEmblem({ size = 60, className }: { size?: number; className?: string }) {
  const ticks = [];
  for (let i = 0; i < 12; i++) {
    const deg = i * 30 - 90;
    const isQuarter = i % 3 === 0;
    const [x1, y1] = polar(30, 30, 21.5, deg);
    const [x2, y2] = polar(30, 30, isQuarter ? 16.8 : 18.4, deg);
    ticks.push(
      <line
        key={i}
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke="var(--line-strong)"
        strokeWidth={isQuarter ? 1.15 : 0.75}
        strokeLinecap="round"
      />,
    );
  }
  return (
    <svg
      className={className ? `q-empty-emblem ${className}` : 'q-empty-emblem'}
      width={size}
      height={size}
      viewBox="0 0 60 60"
      aria-hidden="true"
    >
      {/* Outer soft ring + tiny indigo satellite at ~7:30 */}
      <circle cx={30} cy={30} r={26.5} fill="none" stroke="var(--line)" strokeWidth={0.85} />
      <Sat cx={30} cy={30} r={26.5} a={148} dot={2.1} fill="var(--accent)" />
      {/* Chapter ring + 12 ticks */}
      <circle cx={30} cy={30} r={21.5} fill="none" stroke="var(--line-strong)" strokeWidth={0.9} opacity={0.85} />
      {ticks}
      {/* Inner orbit + tiny ochre satellite at ~1 o'clock */}
      <Orbit cx={30} cy={30} r={14.4} a={ONE} gap={54} stroke="var(--accent)" strokeWidth={1.35} opacity={0.75} />
      <Sat cx={30} cy={30} r={14.4} a={ONE} dot={2.2} fill="var(--w-ochre)" />
      {/* Solid indigo checkmark core */}
      <circle cx={30} cy={30} r={9.6} fill="var(--accent)" />
      <path
        d="M25.8 30.2l2.7 2.7 5.7-6.1"
        fill="none"
        stroke="var(--on-accent)"
        strokeWidth={1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// --- ThinkingDial (20x20 viewBox, rendered at 16px) ---
export function ThinkingDial({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg
      className={className ? `thinking-dial ${className}` : 'thinking-dial'}
      width={size}
      height={size}
      viewBox="0 0 20 20"
      aria-hidden="true"
    >
      <circle cx={10} cy={10} r={8.2} fill="none" stroke="var(--line-strong)" strokeWidth={1.5} />
      <line x1={10} y1={1.8} x2={10} y2={4} stroke="var(--line-strong)" strokeWidth={1.2} strokeLinecap="round" />
      <line x1={18.2} y1={10} x2={16} y2={10} stroke="var(--line-strong)" strokeWidth={1.2} strokeLinecap="round" />
      <line x1={10} y1={18.2} x2={10} y2={16} stroke="var(--line-strong)" strokeWidth={1.2} strokeLinecap="round" />
      <line x1={1.8} y1={10} x2={4} y2={10} stroke="var(--line-strong)" strokeWidth={1.2} strokeLinecap="round" />
      <g className="thinking-hand">
        <line x1={10} y1={10} x2={10} y2={3.6} stroke="var(--accent)" strokeWidth={1.5} strokeLinecap="round" />
        <circle cx={10} cy={3.4} r={1.8} fill="var(--w-ochre)" />
      </g>
      <circle cx={10} cy={10} r={1.6} fill="var(--accent)" />
    </svg>
  );
}

// --- SendOrbit (28x28 viewBox) ---
export function SendOrbit({
  turns = 0,
  sending = false,
  className,
}: {
  turns?: number;
  sending?: boolean;
  className?: string;
}) {
  return (
    <svg
      className={`send-orbit${sending ? ' is-sending' : ''}${className ? ` ${className}` : ''}`}
      width={28}
      height={28}
      viewBox="0 0 28 28"
      aria-hidden="true"
    >
      <g
        className="orbit-turn"
        style={{ transform: `rotate(${turns * 30}deg)` }}
      >
        <Orbit cx={14} cy={14} r={11.4} a={ONE} gap={62} stroke="currentColor" strokeWidth={1.8} />
        <Sat cx={14} cy={14} r={11.4} a={ONE} dot={2.5} fill="var(--w-ochre)" />
      </g>
      <circle className="orbit-core" cx={14} cy={14} r={7.6} fill="currentColor" />
      <path
        d="M14 18V10M10.8 13.2L14 10l3.2 3.2"
        fill="none"
        stroke="var(--on-accent)"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// --- StopDial (24x24 viewBox, rendered at 28px) ---
export function StopDial({ className }: { className?: string }) {
  const ticks = [];
  for (let i = 0; i < 12; i++) {
    const deg = i * 30;
    const isQuarter = i % 3 === 0;
    const [x1, y1] = polar(12, 12, 8.05, deg);
    const [x2, y2] = polar(12, 12, isQuarter ? 6.5 : 7.2, deg);
    ticks.push(
      <line
        key={i}
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke="currentColor"
        strokeWidth={isQuarter ? 1 : 0.7}
        strokeLinecap="round"
      />,
    );
  }
  return (
    <svg
      className={className ? `stop-dial ${className}` : 'stop-dial'}
      width={28}
      height={28}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <circle cx={12} cy={12} r={8.9} fill="none" stroke="currentColor" strokeWidth={0.9} />
      <g className="dial-turn">{ticks}</g>
      <rect x={9.75} y={9.75} width={4.5} height={4.5} rx={1} fill="currentColor" />
    </svg>
  );
}

// --- ForceSendDial (24x24 viewBox) ---
export function ForceSendDial({ turns = 0, className }: { turns?: number; className?: string }) {
  const ticks = [];
  for (let i = 0; i < 12; i++) {
    const deg = i * 30;
    const isQuarter = i % 3 === 0;
    const [x1, y1] = polar(12, 12, 10.4, deg);
    const [x2, y2] = polar(12, 12, isQuarter ? 8.2 : 9.1, deg);
    ticks.push(
      <line
        key={i}
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke="currentColor"
        strokeWidth={isQuarter ? 1.15 : 0.75}
        strokeLinecap="round"
      />,
    );
  }
  return (
    <svg
      className={className ? `force-send-dial ${className}` : 'force-send-dial'}
      width={20}
      height={20}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <g
        className="force-dial-ring"
        style={{ transform: `rotate(${turns * 30}deg)` }}
      >
        <circle cx={12} cy={12} r={10.4} fill="none" stroke="currentColor" strokeWidth={0.85} opacity={0.5} />
        {ticks}
      </g>
      <path
        d="M8.5 8.8L12 12l-3.5 3.2M13.2 8.8L16.7 12l-3.5 3.2"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// --- Horological Cycloidal / Involute Gear Generator ---
function horologicalGearPath(teeth: number, moduleSize: number, addendum = 0.88, dedendum = 1.12): string {
  const pitchR = (teeth * moduleSize) / 2;
  const outerR = pitchR + moduleSize * addendum;
  const rootR = Math.max(2, pitchR - moduleSize * dedendum);
  const step = (Math.PI * 2) / teeth;
  const segs: string[] = [];

  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const aRoot1 = a0 + step * 0.14;
    const aPitch1 = a0 + step * 0.24;
    const aTip1 = a0 + step * 0.34;
    const aTipMid = a0 + step * 0.42;
    const aTip2 = a0 + step * 0.50;
    const aPitch2 = a0 + step * 0.60;
    const aRoot2 = a0 + step * 0.70;

    const p = (r: number, a: number) => `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
    if (i === 0) segs.push(`M ${p(rootR, a0)}`);
    else segs.push(`L ${p(rootR, a0)}`);
    segs.push(`L ${p(rootR, aRoot1)}`);
    segs.push(`Q ${p(pitchR, aPitch1)} ${p(outerR * 0.992, aTip1)}`);
    segs.push(`Q ${p(outerR * 1.008, aTipMid)} ${p(outerR * 0.992, aTip2)}`);
    segs.push(`Q ${p(pitchR, aPitch2)} ${p(rootR, aRoot2)}`);
  }
  return segs.join(' ') + ' Z';
}

// Slender raked Graham deadbeat escape wheel teeth
function grahamEscapeWheelPath(teeth: number, outerR: number, rootR: number): string {
  const step = (Math.PI * 2) / teeth;
  const segs: string[] = [];
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const aFrontBase = a;
    const aTipLead = a + step * 0.48;
    const aTipTrail = a + step * 0.57;
    const aBackCurve = a + step * 0.44;
    const aBackBase = a + step * 0.62;
    const p = (r: number, ang: number) => `${(Math.cos(ang) * r).toFixed(2)} ${(Math.sin(ang) * r).toFixed(2)}`;
    segs.push(`${i === 0 ? 'M' : 'L'} ${p(rootR, aFrontBase)}`);
    segs.push(`L ${p(outerR, aTipLead)}`);
    segs.push(`L ${p(outerR - 0.5, aTipTrail)}`);
    segs.push(`Q ${p((outerR + rootR) * 0.48, aBackCurve)} ${p(rootR, aBackBase)}`);
  }
  return segs.join(' ') + ' Z';
}

function roundedPinionPath(leaves: number, outerR: number, rootR: number): string {
  const step = (Math.PI * 2) / leaves;
  const segs: string[] = [];
  for (let i = 0; i < leaves; i++) {
    const a0 = i * step;
    const aFlank1 = a0 + step * 0.16;
    const aTip1 = a0 + step * 0.25;
    const aTipMid = a0 + step * 0.42;
    const aTip2 = a0 + step * 0.59;
    const aFlank2 = a0 + step * 0.68;
    const p = (r: number, a: number) => `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
    segs.push(`${i === 0 ? 'M' : 'L'} ${p(rootR, a0)}`);
    segs.push(`Q ${p(rootR, aFlank1)} ${p(outerR * 0.94, aTip1)}`);
    segs.push(`Q ${p(outerR * 1.04, aTipMid)} ${p(outerR * 0.94, aTip2)}`);
    segs.push(`Q ${p(rootR, aFlank2)} ${p(rootR, a0 + step * 0.84)}`);
  }
  return segs.join(' ') + ' Z';
}

function spiralPath(turns: number, rStart: number, rEnd: number, steps = 180): string {
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = t * turns * Math.PI * 2;
    const r = rStart + (rEnd - rStart) * t;
    pts.push(`${i === 0 ? 'M' : 'L'}${(Math.cos(ang) * r).toFixed(2)} ${(Math.sin(ang) * r).toFixed(2)}`);
  }
  return pts.join(' ');
}

/**
 * Watchmaker wheel crossings: carved-out sector windows between slender tapered spokes.
 */
function WheelCrossings({
  rInnerRim,
  rHub,
  spokes = 5,
  stroke = 'var(--eng)',
  detailWidth = 0.85,
  hairWidth = 0.5,
}: {
  rInnerRim: number;
  rHub: number;
  spokes?: number;
  stroke?: string;
  detailWidth?: number;
  hairWidth?: number;
}) {
  const step = (Math.PI * 2) / spokes;
  const halfGap = Math.max(0.11, 0.14 * (5 / spokes));
  const windows: string[] = [];

  for (let i = 0; i < spokes; i++) {
    const a1 = i * step + halfGap;
    const a2 = (i + 1) * step - halfGap;
    const rOut = rInnerRim;
    const rIn = rHub;
    const x1o = Math.cos(a1) * rOut;
    const y1o = Math.sin(a1) * rOut;
    const x2o = Math.cos(a2) * rOut;
    const y2o = Math.sin(a2) * rOut;
    const x2i = Math.cos(a2) * rIn;
    const y2i = Math.sin(a2) * rIn;
    const x1i = Math.cos(a1) * rIn;
    const y1i = Math.sin(a1) * rIn;
    windows.push(
      `M ${x1o.toFixed(2)} ${y1o.toFixed(2)} A ${rOut.toFixed(2)} ${rOut.toFixed(2)} 0 0 1 ${x2o.toFixed(2)} ${y2o.toFixed(2)} L ${x2i.toFixed(2)} ${y2i.toFixed(2)} A ${rIn.toFixed(2)} ${rIn.toFixed(2)} 0 0 0 ${x1i.toFixed(2)} ${y1i.toFixed(2)} Z`,
    );
  }

  return (
    <>
      {windows.map((d, idx) => (
        <path key={idx} d={d} fill="var(--paper)" stroke={stroke} strokeWidth={detailWidth} />
      ))}
      <circle cx={0} cy={0} r={rInnerRim + 2.2} fill="none" stroke={stroke} strokeWidth={hairWidth} opacity={0.6} />
      <circle cx={0} cy={0} r={rHub * 0.55} fill="var(--paper)" stroke={stroke} strokeWidth={detailWidth} />
      <circle cx={0} cy={0} r={Math.max(1.5, rHub * 0.24)} fill="var(--tone)" stroke={stroke} strokeWidth={hairWidth} />
    </>
  );
}

// --- SteeringGears: 4-wheel meshing train in -262 -92 360 184 rendered at half size ---
export function SteeringGears({ turns = 0 }: { turns?: number }) {
  const wheels = useMemo(() => {
    const m = 4.2;
    const teethList = [26, 16, 20, 12];
    const angles = [172, 198, 164];
    const placed: Array<{
      cx: number;
      cy: number;
      teeth: number;
      r: number;
      ratio: number;
      path: string;
    }> = [];
    let cx = 24;
    let cy = 8;
    let ratio = 1;
    for (let i = 0; i < teethList.length; i++) {
      const t = teethList[i];
      const r = (t * m) / 2;
      if (i > 0) {
        const prev = placed[i - 1];
        const dist = prev.r + r;
        const ang = angles[i - 1] * DEG;
        cx = prev.cx + Math.cos(ang) * dist;
        cy = prev.cy + Math.sin(ang) * dist;
        ratio = -prev.ratio * (prev.teeth / t);
      }
      placed.push({ cx, cy, teeth: t, r, ratio, path: horologicalGearPath(t, m) });
    }
    return placed;
  }, []);

  return (
    <svg
      className="steering-gears"
      width={180}
      height={92}
      viewBox="-262 -92 360 184"
      aria-hidden="true"
    >
      {wheels.map((w, idx) => (
        <g key={idx} transform={`translate(${w.cx.toFixed(1)} ${w.cy.toFixed(1)})`}>
          <g
            className="gear"
            style={{ transform: `rotate(${(turns * 30 * w.ratio).toFixed(1)}deg)` }}
          >
            <path d={w.path} fill="var(--tone)" stroke="var(--eng)" strokeWidth={1.35} />
            <WheelCrossings
              rInnerRim={Math.max(8, w.r - 9)}
              rHub={Math.max(5, w.r * 0.28)}
              spokes={w.teeth >= 20 ? 5 : 4}
            />
          </g>
        </g>
      ))}
    </svg>
  );
}

// --- OptionArt: 48x47 left dial-and-wheel (hidden when idle) + faded 6-wheel meshing gear train ---
export function OptionArt({ selected, index = 0 }: { selected: boolean; index?: number }) {
  const train = useMemo(() => {
    const teethList = [40, 24, 16, 12, 22, 14];
    const m = 2.4;
    const placed: Array<{
      x: number;
      y: number;
      teeth: number;
      path: string;
      r: number;
      ratio: number;
    }> = [];
    const anglesDeg = [192, 158, 202, 156, 194];
    let x = 258;
    let y = 38;
    let ratio = 1;
    for (let i = 0; i < teethList.length; i++) {
      const t = teethList[i];
      const r = (t * m) / 2;
      if (i > 0) {
        const prev = placed[i - 1];
        const dist = prev.r + r + 0.2;
        const ang = anglesDeg[i - 1] * DEG;
        x = prev.x + Math.cos(ang) * dist;
        y = prev.y + Math.sin(ang) * dist;
        ratio = -prev.ratio * (prev.teeth / t);
      }
      placed.push({
        x,
        y,
        teeth: t,
        path: horologicalGearPath(t, m),
        r,
        ratio,
      });
    }
    return { placed, leftGear: horologicalGearPath(16, 1.55) };
  }, []);

  const baseAngle = selected ? 38 + index * 6 : 0;

  return (
    <>
      <svg
        className={`option-art-left${selected ? ' is-selected' : ''}`}
        width={48}
        height={47}
        viewBox="-8 -8 41 40"
        aria-hidden="true"
      >
        <g transform="translate(12 12)">
          <g
            className="gear option-dial-gear"
            style={{ ['--turn' as string]: `${baseAngle}deg` }}
          >
            <path d={train.leftGear} fill="var(--tone)" stroke="var(--eng)" strokeWidth={0.75} />
            <circle cx={0} cy={0} r={8.2} fill="var(--paper)" stroke="var(--eng)" strokeWidth={0.8} />
            {[0, 90, 180, 270].map((d) => {
              const [x1, y1] = polar(0, 0, 7.1, d);
              const [x2, y2] = polar(0, 0, 5.2, d);
              return <line key={d} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--eng)" strokeWidth={0.65} />;
            })}
            <line x1={0} y1={0} x2={0} y2={-5.5} stroke="var(--accent)" strokeWidth={1.1} strokeLinecap="round" />
            <circle cx={0} cy={0} r={1.5} fill="var(--accent)" />
          </g>
        </g>
      </svg>

      <svg
        className={`option-art-train${selected ? ' is-selected' : ''}`}
        viewBox="0 0 264 78"
        preserveAspectRatio="xMaxYMid slice"
        aria-hidden="true"
      >
        {train.placed.map((g, i) => (
          <g key={i} transform={`translate(${g.x.toFixed(1)} ${g.y.toFixed(1)})`}>
            <g
              className="gear option-train-gear"
              style={{ ['--turn' as string]: `${(baseAngle * g.ratio).toFixed(1)}deg` }}
            >
              <path d={g.path} fill="var(--tone)" stroke="var(--eng)" strokeWidth={0.8} />
              <WheelCrossings
                rInnerRim={Math.max(4, g.r - 5)}
                rHub={Math.max(2.6, g.r * 0.26)}
                spokes={g.teeth >= 22 ? 5 : 4}
                detailWidth={0.65}
                hairWidth={0.45}
              />
            </g>
          </g>
        ))}
      </svg>
    </>
  );
}

// --- SidebarMotif: static faded clock face (r=164 centered at 148, 236, sat at 11 o'clock) ---
export function SidebarMotif() {
  const ticks = [];
  for (let i = 0; i < 12; i++) {
    const a = i * 30 - 90;
    const [x1, y1] = polar(148, 236, 152, a);
    const [x2, y2] = polar(148, 236, i % 3 === 0 ? 138 : 145, a);
    ticks.push(
      <line
        key={i}
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke="var(--orbit-fine)"
        strokeWidth={i % 3 === 0 ? 1.4 : 0.85}
      />,
    );
  }
  const satAngle = hour(11);
  return (
    <svg className="side-motif" viewBox="0 0 296 180" aria-hidden="true">
      <Orbit cx={148} cy={236} r={164} a={satAngle} gap={26} stroke="var(--orbit-fine)" strokeWidth={1.15} />
      <circle cx={148} cy={236} r={118} fill="none" stroke="var(--orbit-faint)" strokeWidth={0.85} strokeDasharray="3 5" />
      {ticks}
      <Sat cx={148} cy={236} r={164} a={satAngle} dot={6} fill="var(--orbit-fine)" />
    </svg>
  );
}

// --- Decorative Horological Technical Drawings (zero filler text) ---
export type ArtVariant = 'side' | 'chat' | 'margin-left' | 'margin-right' | 'bulletins-margin';

export function Art({ variant, className }: { variant: ArtVariant; className?: string }) {
  const geom = useMemo(() => {
    if (variant === 'margin-left') {
      return {
        firstWheel: horologicalGearPath(24, 8.4, 0.85, 1.05),
        pinion: roundedPinionPath(8, 35, 20),
        secondWheel: horologicalGearPath(20, 5.6, 0.88, 1.05),
        hairspring: spiralPath(5.2, 16, 50, 220),
      };
    }
    if (variant === 'margin-right') {
      return {
        escapeWheel: grahamEscapeWheelPath(30, 38, 29),
      };
    }
    return null;
  }, [variant]);

  if (variant === 'side') {
    const cx = 278;
    const cy = 6;
    return (
      <svg className={className ?? 'art-side'} viewBox="0 0 296 96" aria-hidden="true">
        <defs>
          <linearGradient id="side-art-mask-grad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#000" stopOpacity="0" />
            <stop offset="44%" stopColor="#fff" stopOpacity="0.22" />
            <stop offset="72%" stopColor="#fff" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#fff" stopOpacity="1" />
          </linearGradient>
          <radialGradient id="side-planet-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#a8b8ff" stopOpacity="0.55" />
            <stop offset="60%" stopColor="#8496f0" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#8496f0" stopOpacity="0" />
          </radialGradient>
          <mask id="side-art-mask">
            <rect width="296" height="96" fill="url(#side-art-mask-grad)" />
          </mask>
        </defs>
        <g mask="url(#side-art-mask)">
          {/* Soft periwinkle glow at very top-right corner */}
          <circle cx={292} cy={4} r={22} fill="rgba(148, 166, 245, 0.24)" />
          {/* Tilted elliptical orbital tracks sweeping top-center down to right edge */}
          <g transform="rotate(-18 258 24)">
            <ellipse cx={258} cy={22} rx={118} ry={42} fill="none" stroke="rgba(255,255,255,0.11)" strokeWidth={0.8} />
            <ellipse cx={258} cy={22} rx={86} ry={30} fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth={0.85} />
          </g>
          {/* Fine concentric circular orbits centered at top-right */}
          <circle cx={cx} cy={cy} r={32} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth={0.85} />
          <circle cx={cx} cy={cy} r={54} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth={0.85} />
          <circle cx={cx} cy={cy} r={82} fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth={0.8} />
          <circle cx={cx} cy={cy} r={112} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={0.75} />
          {/* Prominent bright curved white arc near top-right */}
          <path
            d="M 244 10 A 44 44 0 0 0 278 52"
            fill="none"
            stroke="rgba(255,255,255,0.72)"
            strokeWidth={1.85}
            strokeLinecap="round"
          />
          {/* Diagonal star-path line through planet node */}
          <line
            x1={194}
            y1={12}
            x2={272}
            y2={74}
            stroke="rgba(255,255,255,0.16)"
            strokeWidth={0.7}
          />
          {/* Glowing periwinkle planet node */}
          <circle cx={231} cy={41} r={10} fill="url(#side-planet-glow)" />
          <circle cx={231} cy={41} r={3.1} fill="#b2c0ff" />
          {/* Fine orbital pinpoint stars */}
          <circle cx={213} cy={27} r={1.0} fill="rgba(255,255,255,0.38)" />
          <circle cx={249} cy={56} r={1.3} fill="rgba(255,255,255,0.52)" />
          <circle cx={260} cy={65} r={0.9} fill="rgba(255,255,255,0.32)" />
          <circle cx={198} cy={48} r={0.95} fill="rgba(255,255,255,0.24)" />
          <circle cx={265} cy={36} r={1.1} fill="rgba(255,255,255,0.34)" />
        </g>
      </svg>
    );
  }

  if (variant === 'chat') {
    return (
      <svg className={className ?? 'art-chat'} viewBox="0 0 300 96" aria-hidden="true">
        <defs>
          <radialGradient id="chat-q-cutout" cx="0.80" cy="0.62" r="0.30">
            <stop offset="0%" stopColor="#000" />
            <stop offset="52%" stopColor="#000" />
            <stop offset="100%" stopColor="#fff" />
          </radialGradient>
          <mask id="chat-art-mask">
            <rect width="300" height="96" fill="#fff" />
            <rect width="300" height="96" fill="url(#chat-q-cutout)" />
          </mask>
        </defs>
        <g mask="url(#chat-art-mask)">
          <circle cx={298} cy={96} r={46} fill="none" stroke="var(--orbit-fine)" strokeWidth={0.95} />
          <circle cx={298} cy={96} r={78} fill="none" stroke="var(--orbit-fine)" strokeWidth={0.95} opacity={0.88} />
          <circle cx={298} cy={96} r={112} fill="none" stroke="var(--orbit-faint)" strokeWidth={0.85} />
          <circle cx={298} cy={96} r={146} fill="none" stroke="var(--orbit-faint)" strokeWidth={0.8} opacity={0.7} />
          <circle
            cx={298}
            cy={96}
            r={180}
            fill="none"
            stroke="var(--orbit-faint)"
            strokeWidth={0.75}
            strokeDasharray="3 5"
            opacity={0.65}
          />
          <Sat cx={298} cy={96} r={112} a={206} dot={2.4} fill="var(--orbit-fine)" />
        </g>
        {/* Solid ochre satellite dot above count (~12 o'clock) */}
        <circle cx={266} cy={14} r={3.9} fill="var(--w-ochre)" />
        {/* Solid indigo corner accent core peeking up at bottom-right corner */}
        <circle cx={300} cy={96} r={20} fill="var(--accent)" />
      </svg>
    );
  }

  if (variant === 'margin-left' && geom) {
    const CONTOUR = 1.35;
    const DETAIL = 0.85;
    const HAIR = 0.5;
    return (
      <svg className={className ?? 'margin-art margin-art-left'} viewBox="0 0 240 640" aria-hidden="true">
        <defs>
          <linearGradient id="ml-fade-x-grad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="240" y2="0">
            <stop offset="0%" stopColor="#fff" stopOpacity="1" />
            <stop offset="32%" stopColor="#fff" stopOpacity="0.92" />
            <stop offset="58%" stopColor="#fff" stopOpacity="0.42" />
            <stop offset="80%" stopColor="#fff" stopOpacity="0.1" />
            <stop offset="96%" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="ml-fade-y-grad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="640">
            <stop offset="0%" stopColor="#fff" stopOpacity="0" />
            <stop offset="6%" stopColor="#fff" stopOpacity="1" />
            <stop offset="76%" stopColor="#fff" stopOpacity="1" />
            <stop offset="90%" stopColor="#fff" stopOpacity="0.4" />
            <stop offset="98%" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <mask id="ml-fade-x" maskUnits="userSpaceOnUse" x="0" y="0" width="240" height="640">
            <rect x="0" y="0" width="240" height="640" fill="url(#ml-fade-x-grad)" />
          </mask>
          <mask id="ml-fade-y" maskUnits="userSpaceOnUse" x="0" y="0" width="240" height="640">
            <rect x="0" y="0" width="240" height="640" fill="url(#ml-fade-y-grad)" />
          </mask>
        </defs>
        <g mask="url(#ml-fade-y)">
          <g mask="url(#ml-fade-x)">
            <g transform="translate(0 32)">
            {/* 1. Middle 20-Tooth Second Wheel + Coaxial 8-Leaf Rounded Pinion (tucked beneath balance wheel, meshing directly with great wheel) */}
            <g transform="translate(92 282) rotate(4.6)">
          <g transform="translate(1.5 1.5)" opacity={0.2}>
            <path d={geom.secondWheel} fill="none" stroke="var(--eng)" strokeWidth={HAIR} />
          </g>
          <path d={geom.secondWheel} fill="var(--paper)" fillOpacity={0.62} stroke="var(--eng)" strokeWidth={CONTOUR} />
          <circle cx={0} cy={0} r={47} fill="none" stroke="var(--eng)" strokeWidth={DETAIL} opacity={0.65} />
          {/* 8-leaf rounded-lobe pinion (valley aligned to 136° for exact mesh with great wheel) */}
          <g transform="translate(1.5 1.5)" opacity={0.2}>
            <path d={geom.pinion} fill="none" stroke="var(--eng)" strokeWidth={HAIR} />
          </g>
          <path d={geom.pinion} fill="var(--paper)" stroke="var(--eng)" strokeWidth={CONTOUR} />
          <circle cx={0} cy={0} r={11.5} fill="none" stroke="var(--eng)" strokeWidth={HAIR} opacity={0.65} />
          <circle cx={0} cy={0} r={6.6} fill="var(--tone)" stroke="var(--eng)" strokeWidth={DETAIL} />
          <circle cx={0} cy={0} r={3.8} fill="var(--w-clay)" fillOpacity={0.55} />
        </g>

        {/* 2. Great 24-Tooth Wheel (pitchR=100.8, center (-0.6, 371.5), dist=128.8 to pinion -> exact tooth-in-valley mesh, bottom at y=480 so zero bottom cutoff) */}
        <g transform="translate(-0.6 371.5) rotate(-5.3)">
          <g transform="translate(1.5 1.5)" opacity={0.2}>
            <path d={geom.firstWheel} fill="none" stroke="var(--eng)" strokeWidth={HAIR} />
          </g>
          <path d={geom.firstWheel} fill="var(--paper)" fillOpacity={0.76} stroke="var(--eng)" strokeWidth={CONTOUR} />
          <circle cx={0} cy={0} r={86} fill="var(--paper)" stroke="var(--eng)" strokeWidth={DETAIL} />
          <circle cx={0} cy={0} r={81} fill="none" stroke="var(--eng)" strokeWidth={HAIR} opacity={0.55} />
          {/* 5 slender straight radial spokes */}
          {[14, 86, 158, 230, 302].map((deg) => {
            const [x1, y1] = polar(0, 0, 18, deg - 8);
            const [x2, y2] = polar(0, 0, 81, deg - 2.3);
            const [x3, y3] = polar(0, 0, 81, deg + 2.3);
            const [x4, y4] = polar(0, 0, 18, deg + 8);
            return (
              <path
                key={deg}
                d={`M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)} L ${x3.toFixed(1)} ${y3.toFixed(1)} L ${x4.toFixed(1)} ${y4.toFixed(1)} Z`}
                fill="var(--tone)"
                stroke="var(--eng)"
                strokeWidth={DETAIL}
              />
            );
          })}
          <circle cx={0} cy={0} r={20} fill="var(--paper)" stroke="var(--eng)" strokeWidth={DETAIL} />
          <circle cx={0} cy={0} r={10} fill="var(--tone)" stroke="var(--eng)" strokeWidth={HAIR} />
        </g>

        {/* 3. Upper Half: Smooth Balance Wheel (cx=16, cy=158, r=74), Recessed Gold Timing Screws, Blued Hairspring & Finger Bridge */}
        <g transform="translate(16 158)">
          <circle cx={1.5} cy={1.5} r={74} fill="none" stroke="var(--eng)" strokeWidth={HAIR} opacity={0.22} />
          <circle cx={0} cy={0} r={74} fill="var(--paper)" fillOpacity={0.35} stroke="var(--eng)" strokeWidth={CONTOUR} />
          <circle cx={0} cy={0} r={67} fill="none" stroke="var(--eng)" strokeWidth={DETAIL} />
          <circle cx={0} cy={0} r={70.5} fill="none" stroke="var(--eng)" strokeWidth={HAIR} opacity={0.4} />

          {/* Recessed gold/ochre slotted timing screws inside rim */}
          {[-72, -12, 18, 102, 166, 214].map((deg) => {
            const [sx, sy] = polar(0, 0, 70.5, deg);
            return (
              <g key={deg} transform={`translate(${sx.toFixed(1)} ${sy.toFixed(1)}) rotate(${deg + 35})`}>
                <circle cx={0} cy={0} r={3.4} fill="var(--w-ochre-t)" stroke="var(--w-ochre)" strokeWidth={0.85} opacity={0.82} />
                <line x1={-2.4} y1={0} x2={2.4} y2={0} stroke="var(--w-ochre)" strokeWidth={0.75} opacity={0.82} />
              </g>
            );
          })}

          {/* Blued steel spiral hairspring */}
          <path d={geom.hairspring} fill="none" stroke="var(--accent)" strokeWidth={0.9} opacity={0.5} />

          {/* Clean straight capsule watchmaker's finger bridge angled up-right (-36°) */}
          <g transform="rotate(-36)">
            <circle cx={44} cy={17} r={2.5} fill="var(--paper)" stroke="var(--eng)" strokeWidth={DETAIL} />
            <g transform="translate(1.5 1.5)" opacity={0.22}>
              <rect x={-17} y={-17} width={136} height={34} rx={17} fill="none" stroke="var(--eng)" strokeWidth={HAIR} />
            </g>
            <rect
              x={-17}
              y={-17}
              width={136}
              height={34}
              rx={17}
              fill="var(--paper)"
              fillOpacity={0.92}
              stroke="var(--eng)"
              strokeWidth={CONTOUR}
            />
            <rect
              x={-13}
              y={-13}
              width={128}
              height={26}
              rx={13}
              fill="none"
              stroke="var(--eng)"
              strokeWidth={HAIR}
              opacity={0.55}
            />
            {/* Upper-right slotted mounting screw */}
            <circle cx={101} cy={0} r={6} fill="var(--tone)" stroke="var(--eng)" strokeWidth={DETAIL} />
            <line x1={97} y1={-4} x2={105} y2={4} stroke="var(--eng)" strokeWidth={DETAIL} />
            {/* Concentric balance arbor & ruby chaton jewel */}
            <circle cx={0} cy={0} r={14.5} fill="var(--paper)" stroke="var(--eng)" strokeWidth={DETAIL} />
            <circle cx={0} cy={0} r={10.5} fill="none" stroke="var(--eng)" strokeWidth={DETAIL} />
            <circle cx={0} cy={0} r={6.8} fill="var(--paper)" stroke="var(--eng)" strokeWidth={HAIR} />
            <circle cx={0} cy={0} r={4.5} fill="var(--w-clay)" fillOpacity={0.72} stroke="var(--eng)" strokeWidth={HAIR} />
          </g>
        </g>
            </g>
          </g>
        </g>
      </svg>
    );
  }

  if (variant === 'margin-right' && geom) {
    const CONTOUR = 1.35;
    const DETAIL = 0.85;
    const HAIR = 0.5;
    const ROMAN = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    // Hands fixed at 9:43 — bold prominent blued Breguet pomme hands matching ref-right.jpg
    const minAngle = 43 * 6 - 90;
    const hrAngle = (9 + 43 / 60) * 30 - 90;
    const [hx, hy] = polar(0, 0, 84, hrAngle);
    const [hRingX, hRingY] = polar(0, 0, 62, hrAngle);
    const [mx, my] = polar(0, 0, 126, minAngle);
    const [mRingX, mRingY] = polar(0, 0, 90, minAngle);

    return (
      <svg className={className ?? 'margin-art margin-art-right'} viewBox="0 0 240 640" aria-hidden="true">
        <defs>
          <linearGradient id="mr-fade-x-grad" gradientUnits="userSpaceOnUse" x1="240" y1="0" x2="0" y2="0">
            <stop offset="0%" stopColor="#fff" stopOpacity="1" />
            <stop offset="34%" stopColor="#fff" stopOpacity="0.92" />
            <stop offset="60%" stopColor="#fff" stopOpacity="0.44" />
            <stop offset="82%" stopColor="#fff" stopOpacity="0.1" />
            <stop offset="97%" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="mr-fade-y-grad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="640">
            <stop offset="0%" stopColor="#fff" stopOpacity="0" />
            <stop offset="4%" stopColor="#fff" stopOpacity="1" />
            <stop offset="88%" stopColor="#fff" stopOpacity="1" />
            <stop offset="99%" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <mask id="mr-fade-x" maskUnits="userSpaceOnUse" x="0" y="0" width="240" height="640">
            <rect x="0" y="0" width="240" height="640" fill="url(#mr-fade-x-grad)" />
          </mask>
          <mask id="mr-fade-y" maskUnits="userSpaceOnUse" x="0" y="0" width="240" height="640">
            <rect x="0" y="0" width="240" height="640" fill="url(#mr-fade-y-grad)" />
          </mask>
        </defs>
        <g mask="url(#mr-fade-y)">
          <g mask="url(#mr-fade-x)">
            {/* 1. Upper Half (cx = 168, compact vertical fit above Roman dial): Suspension, Anchor, 30-Tooth Escape Wheel & Tilted (2.2°) Pendulum */}
            <g transform="translate(168 128) scale(0.84)">
          {/* Top suspension bracket (horizontal plate with 2 screws) */}
          <g transform="translate(0 -116)">
            <rect x={-16} y={-5} width={32} height={11} rx={1.5} fill="var(--tone)" stroke="var(--eng)" strokeWidth={DETAIL} />
            <circle cx={-10} cy={0.5} r={2} fill="var(--paper)" stroke="var(--eng)" strokeWidth={HAIR} />
            <circle cx={10} cy={0.5} r={2} fill="var(--paper)" stroke="var(--eng)" strokeWidth={HAIR} />
            <rect x={-2} y={6} width={4} height={24} fill="var(--tone)" stroke="var(--eng)" strokeWidth={DETAIL} />
            <rect x={-5.5} y={30} width={11} height={7} rx={1.2} fill="var(--paper)" stroke="var(--eng)" strokeWidth={DETAIL} />
          </g>

          {/* Tilted 2.2° Pendulum rod & lenticular bob passing behind escape wheel */}
          <g transform="rotate(2.2 0 -64)">
            <rect x={-1.8} y={-58} width={3.6} height={184} fill="var(--paper)" stroke="var(--eng)" strokeWidth={DETAIL} />
            {/* Mid-rod rectangular guide block */}
            <rect x={-7.5} y={64} width={15} height={12} rx={2} fill="var(--paper)" stroke="var(--eng)" strokeWidth={DETAIL} />
            <circle cx={0} cy={70} r={2.2} fill="var(--tone)" stroke="var(--eng)" strokeWidth={HAIR} />
            {/* Lenticular pendulum bob with engine-turned lower-right crescent arcs */}
            <g transform="translate(0 132)">
              <circle cx={1.5} cy={1.5} r={33} fill="none" stroke="var(--eng)" strokeWidth={HAIR} opacity={0.22} />
              <circle cx={0} cy={0} r={33} fill="var(--paper)" stroke="var(--eng)" strokeWidth={CONTOUR} />
              <circle cx={0} cy={0} r={29.5} fill="none" stroke="var(--eng)" strokeWidth={HAIR} opacity={0.65} />
              {/* Concentric shading arcs in lower-right quadrant */}
              {[25, 22, 19, 16, 13, 10].map((r) => (
                <path
                  key={r}
                  d={`M ${r} 0 A ${r} ${r} 0 0 1 0 ${r}`}
                  fill="none"
                  stroke="var(--eng)"
                  strokeWidth={HAIR}
                  opacity={0.45}
                />
              ))}
              <circle cx={0} cy={0} r={4.5} fill="var(--tone)" stroke="var(--eng)" strokeWidth={DETAIL} />
              <circle cx={0} cy={0} r={1.8} fill="var(--paper)" stroke="var(--eng)" strokeWidth={HAIR} />
              {/* Bottom rating nut */}
              <rect x={-6.5} y={33} width={13} height={9} rx={2} fill="var(--tone)" stroke="var(--eng)" strokeWidth={DETAIL} />
            </g>
          </g>

          {/* 30-Tooth Graham deadbeat escape wheel with 3 slender radial spokes */}
          <g>
            <g transform="translate(1.5 1.5)" opacity={0.2}>
              <path d={geom.escapeWheel} fill="none" stroke="var(--eng)" strokeWidth={HAIR} />
            </g>
            <path d={geom.escapeWheel} fill="var(--paper)" fillOpacity={0.92} stroke="var(--eng)" strokeWidth={CONTOUR} />
            <circle cx={0} cy={0} r={26.5} fill="var(--paper)" stroke="var(--eng)" strokeWidth={DETAIL} />
            {[30, 150, 270].map((deg) => {
              const [x1, y1] = polar(0, 0, 6.5, deg - 9);
              const [x2, y2] = polar(0, 0, 26.5, deg - 3.2);
              const [x3, y3] = polar(0, 0, 26.5, deg + 3.2);
              const [x4, y4] = polar(0, 0, 6.5, deg + 9);
              return (
                <path
                  key={deg}
                  d={`M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)} L ${x3.toFixed(1)} ${y3.toFixed(1)} L ${x4.toFixed(1)} ${y4.toFixed(1)} Z`}
                  fill="var(--tone)"
                  stroke="var(--eng)"
                  strokeWidth={DETAIL}
                />
              );
            })}
            <circle cx={0} cy={0} r={6.8} fill="var(--paper)" stroke="var(--eng)" strokeWidth={DETAIL} />
            <circle cx={0} cy={0} r={2.8} fill="var(--tone)" stroke="var(--eng)" strokeWidth={HAIR} />
          </g>

          {/* Sculpted Graham deadbeat anchor hood seated above escape wheel */}
          <g transform="translate(0 -58)">
            <g transform="translate(1.5 1.5)" opacity={0.2}>
              <path
                d="M -32 25 C -30 4, -18 -8, 0 -8 C 18 -8, 30 4, 32 25 L 25 29 C 20 14, 11 7, 0 7 C -11 7, -20 14, -25 29 Z"
                fill="none"
                stroke="var(--eng)"
                strokeWidth={HAIR}
              />
            </g>
            <path
              d="M -32 25 C -30 4, -18 -8, 0 -8 C 18 -8, 30 4, 32 25 L 25 29 C 20 14, 11 7, 0 7 C -11 7, -20 14, -25 29 Z"
              fill="var(--paper)"
              stroke="var(--eng)"
              strokeWidth={CONTOUR}
            />
            {/* Impulse pallet faces */}
            <path d="M -32 25 L -26 32 L -22 29 L -25 29 Z" fill="var(--tone)" stroke="var(--eng)" strokeWidth={DETAIL} />
            <path d="M 32 25 L 26 32 L 22 29 L 25 29 Z" fill="var(--tone)" stroke="var(--eng)" strokeWidth={DETAIL} />
            <circle cx={0} cy={0} r={5.4} fill="var(--paper)" stroke="var(--eng)" strokeWidth={DETAIL} />
            <circle cx={0} cy={0} r={2.2} fill="var(--eng)" />
          </g>
        </g>

        {/* 2. Lower Half: Clean Didot Roman-Numeral Dial (XII to VI completely above bottom edge, cropped cleanly off right border) */}
        <g transform="translate(226 446)">
          <circle cx={1.5} cy={1.5} r={148} fill="none" stroke="var(--eng)" strokeWidth={HAIR} opacity={0.22} />
          <circle cx={0} cy={0} r={148} fill="var(--paper)" fillOpacity={0.35} stroke="var(--eng)" strokeWidth={CONTOUR} />
          <circle cx={0} cy={0} r={142} fill="none" stroke="var(--eng)" strokeWidth={DETAIL} />
          <circle cx={0} cy={0} r={133} fill="none" stroke="var(--eng)" strokeWidth={HAIR} />
          {/* Single crisp inner chapter circle */}
          <circle cx={0} cy={0} r={94} fill="none" stroke="var(--eng)" strokeWidth={CONTOUR} opacity={0.85} />
          <circle cx={0} cy={0} r={91.5} fill="none" stroke="var(--eng)" strokeWidth={HAIR} opacity={0.4} />

          {/* 60-minute railroad track */}
          {Array.from({ length: 60 }).map((_, i) => {
            const deg = i * 6 - 90;
            const isHr = i % 5 === 0;
            const [x1, y1] = polar(0, 0, 142, deg);
            const [x2, y2] = polar(0, 0, isHr ? 131 : 133, deg);
            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="var(--eng)"
                strokeWidth={isHr ? 1.15 : 0.45}
              />
            );
          })}

          {/* Tall Didot Roman numerals (IIII for 4) */}
          {ROMAN.map((num, idx) => {
            const deg = idx * 30 - 90;
            const [x, y] = polar(0, 0, 114, deg);
            return (
              <text
                key={num}
                x={x}
                y={y}
                textAnchor="middle"
                dominantBaseline="central"
                fontFamily="var(--display)"
                fontSize={15.5}
                fill="var(--eng)"
                transform={`rotate(${idx * 30} ${x.toFixed(1)} ${y.toFixed(1)})`}
              >
                {num}
              </text>
            );
          })}

          {/* Prominent Blued Breguet Pomme Hands fixed at 9:43 */}
          <g transform="translate(2 3)" opacity={0.14}>
            <line x1={0} y1={0} x2={hx} y2={hy} stroke="var(--accent)" strokeWidth={3.2} strokeLinecap="round" />
            <circle cx={hRingX} cy={hRingY} r={5.8} fill="none" stroke="var(--accent)" strokeWidth={2.4} />
            <line x1={0} y1={0} x2={mx} y2={my} stroke="var(--accent)" strokeWidth={2.5} strokeLinecap="round" />
            <circle cx={mRingX} cy={mRingY} r={7.2} fill="none" stroke="var(--accent)" strokeWidth={2.2} />
          </g>
          {/* Hour hand */}
          <line x1={0} y1={0} x2={hx} y2={hy} stroke="var(--accent)" strokeWidth={2.8} strokeLinecap="round" opacity={0.88} />
          <circle cx={hRingX} cy={hRingY} r={5.8} fill="var(--paper)" stroke="var(--accent)" strokeWidth={2.2} opacity={0.92} />
          {/* Minute hand */}
          <line x1={0} y1={0} x2={mx} y2={my} stroke="var(--accent)" strokeWidth={2.2} strokeLinecap="round" opacity={0.88} />
          <circle cx={mRingX} cy={mRingY} r={7.2} fill="var(--paper)" stroke="var(--accent)" strokeWidth={2.0} opacity={0.92} />
          {/* Center arbor cap */}
          <circle cx={0} cy={0} r={6.8} fill="var(--accent)" opacity={0.92} />
          <circle cx={0} cy={0} r={2.6} fill="var(--paper)" />
        </g>
          </g>
        </g>
      </svg>
    );
  }

  // bulletins-margin: mitered timber cork-board receding off right edge with 5 pinned notes (23, 22, 19 + perforated ticket, 18)
  const renderPin = (cx: number, cy: number, color: string) => (
    <g>
      {/* Cast shadow + pin shaft shadow */}
      <ellipse cx={cx + 3.2} cy={cy + 5.2} rx={5.2} ry={3.4} fill="var(--eng)" opacity={0.14} />
      <line x1={cx + 1.2} y1={cy + 3.6} x2={cx + 5.8} y2={cy + 9.2} stroke="var(--eng)" strokeWidth={0.9} opacity={0.38} strokeLinecap="round" />
      {/* Colored dome head */}
      <circle cx={cx} cy={cy} r={6.2} fill={color} fillOpacity={0.72} stroke="var(--eng)" strokeWidth={0.75} />
      {/* Inner recessed rim */}
      <circle cx={cx - 0.3} cy={cy - 0.3} r={3.7} fill="var(--paper)" fillOpacity={0.35} stroke={color} strokeWidth={0.85} opacity={0.85} />
      {/* Specular highlight */}
      <circle cx={cx - 1.9} cy={cy - 1.9} r={1.35} fill="var(--white)" opacity={0.88} />
    </g>
  );

  const curledSheetPath = (w: number, h: number, curl = 15) =>
    `M 0 0 L ${w} 0 L ${w} ${h - curl} L ${w - curl} ${h} L 0 ${h} Z`;

  const curledFlapPath = (w: number, h: number, curl = 15) =>
    `M ${w} ${h - curl} L ${w - curl} ${h - curl + 1.2} L ${w - curl} ${h} Z`;

  // Scalloped perforated top edge path for the 5th ticket tucked behind card 19
  const ticketPath = (w: number, h: number) => {
    const notches = 9;
    const step = w / notches;
    let d = 'M 0 3';
    for (let i = 0; i < notches; i++) {
      const xMid = (i + 0.5) * step;
      const xEnd = (i + 1) * step;
      d += ` Q ${xMid.toFixed(1)} -0.8 ${xEnd.toFixed(1)} 3`;
    }
    d += ` L ${w} ${h} L 0 ${h} Z`;
    return d;
  };

  return (
    <svg className={className ?? 'margin-art margin-art-bulletins'} viewBox="0 0 260 660" aria-hidden="true">
      <defs>
        <pattern id="cork-hatch" width="4.2" height="4.2" patternUnits="userSpaceOnUse" patternTransform="rotate(42)">
          <line x1="0" y1="0" x2="0" y2="4.2" stroke="var(--eng)" strokeWidth="0.55" opacity="0.34" />
        </pattern>
        <linearGradient id="bul-fade-x-grad" gradientUnits="userSpaceOnUse" x1="260" y1="0" x2="0" y2="0">
          <stop offset="0%" stopColor="#fff" stopOpacity="1" />
          <stop offset="56%" stopColor="#fff" stopOpacity="0.92" />
          <stop offset="78%" stopColor="#fff" stopOpacity="0.36" />
          <stop offset="96%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="bul-fade-y-grad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="660">
          <stop offset="0%" stopColor="#fff" stopOpacity="0" />
          <stop offset="5%" stopColor="#fff" stopOpacity="1" />
          <stop offset="84%" stopColor="#fff" stopOpacity="1" />
          <stop offset="99%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id="bul-fade-x" maskUnits="userSpaceOnUse" x="0" y="0" width="260" height="660">
          <rect x="0" y="0" width="260" height="660" fill="url(#bul-fade-x-grad)" />
        </mask>
        <mask id="bul-fade-y" maskUnits="userSpaceOnUse" x="0" y="0" width="260" height="660">
          <rect x="0" y="0" width="260" height="660" fill="url(#bul-fade-y-grad)" />
        </mask>
      </defs>

      <g mask="url(#bul-fade-y)">
        <g mask="url(#bul-fade-x)">
      {/* Mitered wooden cork-board frame receding off right and bottom edges */}
      <g>
        {/* Outer timber moulding */}
        <path
          d="M 40 668 L 40 46 L 268 46"
          fill="none"
          stroke="var(--eng)"
          strokeWidth={1.0}
          opacity={0.72}
        />
        {/* Rail fill */}
        <path
          d="M 40 668 L 40 46 L 268 46 L 268 62 L 56 62 L 56 668 Z"
          fill="var(--tone)"
          fillOpacity={0.58}
        />
        {/* Inner moulding bevel */}
        <path
          d="M 56 668 L 56 62 L 268 62"
          fill="none"
          stroke="var(--eng)"
          strokeWidth={0.85}
          opacity={0.75}
        />
        <path
          d="M 59 668 L 59 65 L 268 65"
          fill="none"
          stroke="var(--eng)"
          strokeWidth={0.4}
          opacity={0.32}
        />
        {/* Subtle wood-grain parallel grooves along rails */}
        <line x1={46} y1={52} x2={46} y2={668} stroke="var(--eng)" strokeWidth={0.35} opacity={0.26} />
        <line x1={51} y1={57} x2={51} y2={668} stroke="var(--eng)" strokeWidth={0.35} opacity={0.22} />
        <line x1={46} y1={52} x2={268} y2={52} stroke="var(--eng)" strokeWidth={0.35} opacity={0.26} />
        <line x1={51} y1={57} x2={268} y2={57} stroke="var(--eng)" strokeWidth={0.35} opacity={0.22} />
        {/* 45° mitered top-left corner joint */}
        <line x1={40} y1={46} x2={56} y2={62} stroke="var(--eng)" strokeWidth={0.75} opacity={0.55} />
        {/* Pale recessed frame nail/rivet dots */}
        {[
          [206, 54],
          [48, 212],
          [48, 316],
          [48, 422],
          [48, 526],
          [48, 622],
        ].map(([rx, ry], idx) => (
          <g key={idx}>
            <circle cx={rx} cy={ry} r={2.3} fill="var(--paper)" stroke="var(--eng)" strokeWidth={0.5} opacity={0.55} />
            <circle cx={rx} cy={ry} r={0.85} fill="var(--eng)" opacity={0.28} />
          </g>
        ))}
      </g>

      {/* Sheet 1: 23 (top, curled bottom-right corner, indigo pushpin) */}
      <g transform="translate(96 108) rotate(-1.6)">
        <path d={curledSheetPath(134, 174, 16)} transform="translate(5 6)" fill="url(#cork-hatch)" />
        <path d={curledSheetPath(134, 174, 16)} fill="var(--paper)" stroke="var(--eng)" strokeWidth={0.9} />
        <path d={curledFlapPath(134, 174, 16)} fill="var(--tone)" stroke="var(--eng)" strokeWidth={0.65} />
        <text x={11} y={22} fontFamily="var(--display)" fontSize={14} fill="var(--eng)" opacity={0.48}>
          23
        </text>
        <line x1={12} y1={28} x2={122} y2={28} stroke="var(--eng)" strokeWidth={0.6} opacity={0.62} />
        {[40, 56, 72, 88, 104, 120, 136].map((y) => (
          <line key={y} x1={12} y1={y} x2={122} y2={y} stroke="var(--eng)" strokeWidth={0.35} opacity={0.32} />
        ))}
        {/* Handwritten/printed line segments */}
        <line x1={12} y1={37} x2={72} y2={37} stroke="var(--eng)" strokeWidth={0.7} opacity={0.52} />
        <line x1={12} y1={53} x2={64} y2={53} stroke="var(--eng)" strokeWidth={0.7} opacity={0.52} />
        <line x1={12} y1={69} x2={82} y2={69} stroke="var(--eng)" strokeWidth={0.65} opacity={0.48} />
        <line x1={12} y1={117} x2={58} y2={117} stroke="var(--eng)" strokeWidth={0.65} opacity={0.45} />
        <line x1={12} y1={133} x2={46} y2={133} stroke="var(--eng)" strokeWidth={0.6} opacity={0.4} />
        {renderPin(66, 13, 'var(--accent)')}
      </g>

      {/* Sheet 2: 22 (overlapping lower-right of 23, curled bottom-right corner, ochre pushpin) */}
      <g transform="translate(118 264) rotate(3.2)">
        <path d={curledSheetPath(112, 138, 15)} transform="translate(5 6)" fill="url(#cork-hatch)" />
        <path d={curledSheetPath(112, 138, 15)} fill="var(--paper)" stroke="var(--eng)" strokeWidth={0.9} />
        <path d={curledFlapPath(112, 138, 15)} fill="var(--tone)" stroke="var(--eng)" strokeWidth={0.65} />
        <text x={11} y={20} fontFamily="var(--display)" fontSize={12.5} fill="var(--eng)" opacity={0.48}>
          22
        </text>
        <line x1={10} y1={25} x2={102} y2={25} stroke="var(--eng)" strokeWidth={0.6} opacity={0.62} />
        {[38, 52, 66, 80, 94, 108].map((y) => (
          <line key={y} x1={10} y1={y} x2={102} y2={y} stroke="var(--eng)" strokeWidth={0.35} opacity={0.32} />
        ))}
        <line x1={10} y1={35} x2={58} y2={35} stroke="var(--eng)" strokeWidth={0.65} opacity={0.5} />
        <line x1={10} y1={63} x2={72} y2={63} stroke="var(--eng)" strokeWidth={0.65} opacity={0.48} />
        <line x1={10} y1={105} x2={48} y2={105} stroke="var(--eng)" strokeWidth={0.6} opacity={0.42} />
        {renderPin(56, 12, 'var(--w-ochre)')}
      </g>

      {/* 5th Piece: Perforated scalloped-top ticket tucked behind right side of card 19 (teal pushpin) */}
      <g transform="translate(148 420) rotate(5.8)">
        <path d={ticketPath(72, 46)} transform="translate(4 5)" fill="url(#cork-hatch)" />
        <path d={ticketPath(72, 46)} fill="var(--paper)" stroke="var(--eng)" strokeWidth={0.8} />
        {/* Perforation dot row + rule */}
        <line
          x1={5}
          y1={9}
          x2={67}
          y2={9}
          stroke="var(--eng)"
          strokeWidth={0.85}
          strokeDasharray="1.2 2.8"
          opacity={0.5}
        />
        <line x1={5} y1={14} x2={67} y2={14} stroke="var(--eng)" strokeWidth={0.45} opacity={0.42} />
        <line x1={8} y1={25} x2={58} y2={25} stroke="var(--eng)" strokeWidth={0.35} opacity={0.32} />
        <line x1={8} y1={34} x2={46} y2={34} stroke="var(--eng)" strokeWidth={0.35} opacity={0.3} />
        {renderPin(34, 24, 'var(--w-teal)')}
      </g>

      {/* Sheet 3: 19 (wide landscape card overlapping left of ticket, curled corner, clay pushpin) */}
      <g transform="translate(70 432) rotate(-4.2)">
        <path d={curledSheetPath(98, 66, 11)} transform="translate(5 5)" fill="url(#cork-hatch)" />
        <path d={curledSheetPath(98, 66, 11)} fill="var(--paper)" stroke="var(--eng)" strokeWidth={0.9} />
        <path d={curledFlapPath(98, 66, 11)} fill="var(--tone)" stroke="var(--eng)" strokeWidth={0.65} />
        <text x={10} y={20} fontFamily="var(--display)" fontSize={12} fill="var(--eng)" opacity={0.46}>
          19
        </text>
        <line x1={10} y1={25} x2={88} y2={25} stroke="var(--eng)" strokeWidth={0.5} opacity={0.5} />
        <line x1={10} y1={37} x2={88} y2={37} stroke="var(--eng)" strokeWidth={0.35} opacity={0.32} />
        <line x1={10} y1={49} x2={72} y2={49} stroke="var(--eng)" strokeWidth={0.35} opacity={0.32} />
        <line x1={10} y1={34} x2={54} y2={34} stroke="var(--eng)" strokeWidth={0.6} opacity={0.45} />
        {renderPin(49, 10, 'var(--w-clay)')}
      </g>

      {/* Sheet 4: 18 (bottom sheet, teal pushpin) */}
      <g transform="translate(88 534) rotate(1.4)">
        <rect x={5} y={6} width={116} height={122} fill="url(#cork-hatch)" />
        <rect x={0} y={0} width={116} height={122} fill="var(--paper)" stroke="var(--eng)" strokeWidth={0.9} />
        <text x={11} y={20} fontFamily="var(--display)" fontSize={12.5} fill="var(--eng)" opacity={0.48}>
          18
        </text>
        <line x1={10} y1={26} x2={106} y2={26} stroke="var(--eng)" strokeWidth={0.6} opacity={0.62} />
        {[40, 54, 68, 82, 96, 110].map((y) => (
          <line key={y} x1={10} y1={y} x2={106} y2={y} stroke="var(--eng)" strokeWidth={0.35} opacity={0.32} />
        ))}
        <line x1={10} y1={37} x2={64} y2={37} stroke="var(--eng)" strokeWidth={0.65} opacity={0.48} />
        <line x1={10} y1={65} x2={76} y2={65} stroke="var(--eng)" strokeWidth={0.65} opacity={0.46} />
        <line x1={10} y1={93} x2={52} y2={93} stroke="var(--eng)" strokeWidth={0.6} opacity={0.4} />
        {renderPin(58, 12, 'var(--w-teal)')}
      </g>
        </g>
      </g>
    </svg>
  );
}

// --- 16x16 Status & UI Icon Library ---
export type IconName =
  | 'comment'
  | 'search'
  | 'plus'
  | 'close'
  | 'list'
  | 'board'
  | 'chevron'
  | 'expand'
  | 'copy'
  | 'check'
  | 'bell'
  | 'archive'
  | 'trash'
  | 'restore'
  | 'attach'
  | 'skills'
  | 'send'
  | 'reply'
  | 'supervised'
  | 'unsupervised'
  | 'working'
  | 'needs'
  | 'approval'
  | 'idle'
  | 'done'
  | 'error'
  | 'question'
  | 'bulletin'
  | 'project'
  | 'pr'
  | 'worker'
  | 'manager'
  | 'code'
  | 'settings'
  | 'terminal'
  | 'handoff'
  | 'refresh'
  | 'external'
  | 'file'
  | 'doc';

export function Icon({
  name,
  size = 16,
  className,
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  const cls = `ic ic-${name}${className ? ` ${className}` : ''}`;
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className: cls,
    'aria-hidden': true as const,
  };

  switch (name) {
    case 'working':
      return (
        <svg {...common}>
          <circle cx={8} cy={8} r={5.6} opacity={0.28} strokeWidth={1.4} />
          <g className="ic-spin">
            <circle cx={13.6} cy={8} r={2.2} fill="currentColor" stroke="none" />
          </g>
        </svg>
      );
    case 'needs':
      return (
        <svg {...common}>
          <circle cx={8} cy={8} r={2.6} fill="currentColor" stroke="none" />
          <g className="ic-wave ic-wave-1">
            <path d="M4.6 3.9a5.3 5.3 0 0 0 0 8.2" strokeWidth={1.4} />
            <path d="M11.4 3.9a5.3 5.3 0 0 1 0 8.2" strokeWidth={1.4} />
          </g>
          <g className="ic-wave ic-wave-2">
            <path d="M2.4 2.9a7.6 7.6 0 0 0 0 10.2" strokeWidth={1.3} opacity={0.5} />
            <path d="M13.6 2.9a7.6 7.6 0 0 1 0 10.2" strokeWidth={1.3} opacity={0.5} />
          </g>
        </svg>
      );
    case 'approval':
      return (
        <svg {...common}>
          <path d="M5.1 8.4V6.6a2.9 2.9 0 0 1 5.8 0v1.8" strokeWidth={1.6} />
          <circle cx={8} cy={10.6} r={4.4} fill="currentColor" stroke="none" />
          <circle cx={8} cy={10.3} r={1.25} fill="var(--white)" stroke="none" />
        </svg>
      );
    case 'idle':
      return (
        <svg {...common}>
          <circle cx={8} cy={8} r={5.6} strokeDasharray="2.3 2.1" strokeWidth={1.35} />
          <circle cx={8} cy={8} r={1.7} fill="currentColor" stroke="none" />
        </svg>
      );
    case 'done':
      return (
        <svg {...common}>
          <circle cx={8} cy={8} r={7} fill="var(--accent-tint)" stroke="none" />
          <path d="M4.9 8.2l2.1 2.1 4.2-4.6" stroke="var(--accent-text)" strokeWidth={1.7} />
        </svg>
      );
    case 'error':
      return (
        <svg {...common}>
          <circle cx={8} cy={8} r={6.2} />
          <line x1={8} y1={4.8} x2={8} y2={8.6} strokeWidth={1.6} />
          <circle cx={8} cy={11.1} r={0.9} fill="currentColor" stroke="none" />
        </svg>
      );
    case 'comment':
      return (
        <svg {...common}>
          <path d="M3 4.2A1.7 1.7 0 0 1 4.7 2.5h6.6A1.7 1.7 0 0 1 13 4.2v5.1A1.7 1.7 0 0 1 11.3 11H6.5L3.6 13.4V11H4.7A1.7 1.7 0 0 1 3 9.3Z" />
        </svg>
      );
    case 'search':
      return (
        <svg {...common}>
          <circle cx={7.2} cy={7.2} r={4.5} />
          <line x1={10.6} y1={10.6} x2={13.6} y2={13.6} />
        </svg>
      );
    case 'plus':
      return (
        <svg {...common}>
          <line x1={8} y1={3.2} x2={8} y2={12.8} />
          <line x1={3.2} y1={8} x2={12.8} y2={8} />
        </svg>
      );
    case 'close':
      return (
        <svg {...common}>
          <line x1={4.2} y1={4.2} x2={11.8} y2={11.8} />
          <line x1={11.8} y1={4.2} x2={4.2} y2={11.8} />
        </svg>
      );
    case 'list':
      return (
        <svg {...common}>
          <circle cx={3.2} cy={4.5} r={0.85} fill="currentColor" stroke="none" />
          <circle cx={3.2} cy={8} r={0.85} fill="currentColor" stroke="none" />
          <circle cx={3.2} cy={11.5} r={0.85} fill="currentColor" stroke="none" />
          <line x1={6} y1={4.5} x2={13.2} y2={4.5} />
          <line x1={6} y1={8} x2={13.2} y2={8} />
          <line x1={6} y1={11.5} x2={13.2} y2={11.5} />
        </svg>
      );
    case 'board':
      return (
        <svg {...common}>
          <rect x={2.4} y={3.4} width={11.2} height={3.6} rx={1.1} />
          <rect x={2.4} y={9.0} width={11.2} height={3.6} rx={1.1} />
        </svg>
      );
    case 'chevron':
      return (
        <svg {...common}>
          <path d="M5.5 6.2L8 8.8l2.5-2.6" />
        </svg>
      );
    case 'expand':
      return (
        <svg {...common}>
          <path d="M9.5 3H13v3.5M6.5 13H3V9.5M13 3L9 7M3 13l4-4" />
        </svg>
      );
    case 'copy':
      return (
        <svg {...common}>
          <rect x={5.5} y={5.5} width={7.5} height={7.5} rx={1.4} />
          <path d="M10.5 5.5V4a1.4 1.4 0 0 0-1.4-1.4H4A1.4 1.4 0 0 0 2.6 4v5.1A1.4 1.4 0 0 0 4 10.5h1.5" />
        </svg>
      );
    case 'check':
      return (
        <svg {...common}>
          <path d="M3.5 8.2l3 3 6-6.5" strokeWidth={1.7} />
        </svg>
      );
    case 'bell':
      return (
        <svg {...common}>
          <path d="M11.8 10.5H4.2c.8-.9 1.2-2 1.2-3.5a2.6 2.6 0 0 1 5.2 0c0 1.5.4 2.6 1.2 3.5Z" />
          <path d="M6.6 12.2a1.5 1.5 0 0 0 2.8 0" />
        </svg>
      );
    case 'archive':
      return (
        <svg {...common}>
          <rect x={2.5} y={3.2} width={11} height={2.8} rx={0.8} />
          <path d="M3.6 6v6.2a1.2 1.2 0 0 0 1.2 1.2h6.4a1.2 1.2 0 0 0 1.2-1.2V6" />
          <line x1={6.4} y1={8.8} x2={9.6} y2={8.8} />
        </svg>
      );
    case 'trash':
      return (
        <svg {...common}>
          <path d="M3.2 4.5h9.6M6 4.5V3.2h4v1.3M4.4 4.5l.6 8.2a1 1 0 0 0 1 .9h4a1 1 0 0 0 1-.9l.6-8.2" />
        </svg>
      );
    case 'restore':
      return (
        <svg {...common}>
          <path d="M4 6.5A4.6 4.6 0 1 1 4.6 11" />
          <path d="M4 3.4v3.2h3.2" />
        </svg>
      );
    case 'attach':
      return (
        <svg {...common}>
          <path d="M11.4 7.4l-4.5 4.5a2.6 2.6 0 0 1-3.7-3.7l5-5a1.7 1.7 0 0 1 2.4 2.4l-4.6 4.6a.85.85 0 0 1-1.2-1.2l4-4" />
        </svg>
      );
    case 'skills':
      return (
        <svg {...common}>
          <rect x={2.4} y={2.4} width={11.2} height={11.2} rx={2.2} strokeWidth={1.35} />
          <line x1={9.4} y1={4.8} x2={6.6} y2={11.2} strokeWidth={1.35} />
        </svg>
      );
    case 'send':
      return (
        <svg {...common}>
          <path d="M8 12.6V3.4M4.6 6.8L8 3.4l3.4 3.4" />
        </svg>
      );
    case 'reply':
      return (
        <svg {...common}>
          <path d="M6.2 4.2L2.8 7.4l3.4 3.2" />
          <path d="M3 7.4h6.4a3.6 3.6 0 0 1 3.6 3.6v1.2" />
        </svg>
      );
    case 'supervised':
      return (
        <svg {...common}>
          <path d="M1.8 8s2.3-3.8 6.2-3.8S14.2 8 14.2 8s-2.3 3.8-6.2 3.8S1.8 8 1.8 8Z" />
          <circle cx={8} cy={8} r={1.8} fill="currentColor" stroke="none" />
        </svg>
      );
    case 'unsupervised':
      return (
        <svg {...common}>
          <path d="M6.3 4.4A6.7 6.7 0 0 1 8 4.2c3.9 0 6.2 3.8 6.2 3.8a11.3 11.3 0 0 1-1.9 2.2" />
          <path d="M10.1 11.4A6.5 6.5 0 0 1 8 11.8c-3.9 0-6.2-3.8-6.2-3.8a11.4 11.4 0 0 1 2.4-2.6" />
          <path d="M6.8 6.9a1.8 1.8 0 0 0 2.3 2.3" />
          <line x1={2.6} y1={2.6} x2={13.4} y2={13.4} />
        </svg>
      );
    case 'question':
      return (
        <svg {...common}>
          <circle cx={8} cy={8} r={6.2} />
          <path d="M6.2 6.2a1.9 1.9 0 0 1 3.5.9c0 1.2-1.7 1.5-1.7 2.4" />
          <circle cx={8} cy={11.6} r={0.8} fill="currentColor" stroke="none" />
        </svg>
      );
    case 'bulletin':
      return (
        <svg {...common}>
          <rect x={3} y={2.6} width={10} height={10.8} rx={1.4} />
          <line x1={5.5} y1={5.8} x2={10.5} y2={5.8} />
          <line x1={5.5} y1={8.4} x2={10.5} y2={8.4} />
          <line x1={5.5} y1={10.8} x2={8.4} y2={10.8} />
        </svg>
      );
    case 'project':
      return (
        <svg {...common}>
          <rect x={2.4} y={2.8} width={4.6} height={4.6} rx={1} />
          <rect x={9} y={2.8} width={4.6} height={4.6} rx={1} />
          <rect x={2.4} y={9.2} width={4.6} height={4.2} rx={1} />
          <rect x={9} y={9.2} width={4.6} height={4.2} rx={1} />
        </svg>
      );
    case 'pr':
      return (
        <svg {...common}>
          <circle cx={4.6} cy={4} r={1.6} />
          <circle cx={4.6} cy={12} r={1.6} />
          <circle cx={11.4} cy={12} r={1.6} />
          <line x1={4.6} y1={5.6} x2={4.6} y2={10.4} />
          <path d="M11.4 10.4V6.4a2.2 2.2 0 0 0-2.2-2.2H7.6" />
        </svg>
      );
    case 'worker':
      return (
        <svg {...common}>
          <circle cx={8} cy={8} r={4.8} />
          <circle cx={8} cy={8} r={1.8} fill="currentColor" stroke="none" />
        </svg>
      );
    case 'manager':
      return (
        <svg {...common}>
          <Orbit cx={8} cy={8} r={5.4} a={ONE} gap={72} stroke="currentColor" strokeWidth={1.5} />
          <circle cx={8} cy={8} r={2.2} fill="currentColor" stroke="none" />
          <Sat cx={8} cy={8} r={5.4} a={ONE} dot={1.5} fill="var(--w-ochre)" />
        </svg>
      );
    case 'code':
      return (
        <svg {...common}>
          <path d="M5.4 4.8L2.2 8l3.2 3.2M10.6 4.8L13.8 8l-3.2 3.2M8.8 3.6L7.2 12.4" />
        </svg>
      );
    case 'settings':
      return (
        <svg {...common}>
          <circle cx={8} cy={8} r={2.3} />
          <path d="M8 2.4v1.4M8 12.2v1.4M2.4 8h1.4M12.2 8h1.4M4.1 4.1l1 1M10.9 10.9l1 1M11.9 4.1l-1 1M5.1 10.9l-1 1" />
        </svg>
      );
    case 'terminal':
      return (
        <svg {...common}>
          <rect x={2.4} y={3} width={11.2} height={10} rx={1.6} />
          <path d="M5 6.4l2.2 1.8L5 10M8.4 10h2.6" />
        </svg>
      );
    case 'handoff':
      return (
        <svg {...common}>
          <path d="M3 6h9.2M9.6 3.4L12.4 6 9.6 8.6" />
          <path d="M13 10H3.8M6.4 7.4L3.6 10l2.8 2.6" />
        </svg>
      );
    case 'refresh':
      return (
        <svg {...common}>
          <path d="M12.8 6.4A5 5 0 1 0 13 9.4" />
          <path d="M13 3.2v3.3H9.7" />
        </svg>
      );
    case 'external':
      return (
        <svg {...common}>
          <path d="M9.4 3H13v3.6M13 3L7.4 8.6M11.6 9.4v2.4a1.2 1.2 0 0 1-1.2 1.2H4.2A1.2 1.2 0 0 1 3 11.8V5.6a1.2 1.2 0 0 1 1.2-1.2h2.4" />
        </svg>
      );
    case 'file':
      return (
        <svg {...common}>
          <path d="M4.2 2.4h5l3.2 3.2v8a1 1 0 0 1-1 1H4.2a1 1 0 0 1-1-1V3.4a1 1 0 0 1 1-1Z" />
          <path d="M9.2 2.4v3.2h3.2" />
        </svg>
      );
    case 'doc':
      return (
        <svg {...common}>
          <path d="M3.6 2.6h8.8a1 1 0 0 1 1 1v9.8a1 1 0 0 1-1 1H3.6a1 1 0 0 1-1-1V3.6a1 1 0 0 1 1-1Z" />
          <line x1={5.4} y1={5.8} x2={10.6} y2={5.8} />
          <line x1={5.4} y1={8.4} x2={10.6} y2={8.4} />
          <line x1={5.4} y1={11} x2={8.8} y2={11} />
        </svg>
      );
  }
}
