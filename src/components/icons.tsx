import React, { useId, useMemo } from 'react';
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

// --- 16x16 Status & UI Icon Library ---
export const ICON_NAMES = [
  'comment',
  'search',
  'plus',
  'close',
  'list',
  'board',
  'chevron',
  'expand',
  'copy',
  'check',
  'bell',
  'archive',
  'trash',
  'restore',
  'attach',
  'skills',
  'send',
  'reply',
  'supervised',
  'eyeoff',
  'working',
  'needs',
  'approval',
  'idle',
  'done',
  'error',
  'question',
  'bulletin',
  'project',
  'pr',
  'worker',
  'manager',
] as const;

export type IconName = (typeof ICON_NAMES)[number];

const LIGHT = {
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

const BOLD = {
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

export function Icon({
  name,
  size = 16,
  className,
}: {
  name: IconName;
  size?: 14 | 16 | 20;
  className?: string;
}) {
  const maskId = useId();
  const cls = `ic ic-${name}${className ? ` ${className}` : ''}`;

  const glyph = (() => {
    switch (name) {
      case 'comment':
        return (
          <path
            d="M3 4.2A1.7 1.7 0 0 1 4.7 2.5h6.6A1.7 1.7 0 0 1 13 4.2v5.1A1.7 1.7 0 0 1 11.3 11H6.5L3.6 13.4V11H4.7A1.7 1.7 0 0 1 3 9.3Z"
            {...LIGHT}
          />
        );
      case 'search':
        return (
          <>
            <circle cx={6.8} cy={6.8} r={4.3} {...LIGHT} />
            <line x1={10} y1={10} x2={11.8} y2={11.8} {...LIGHT} />
            <circle cx={13.2} cy={13.2} r={1.6} fill="currentColor" />
          </>
        );
      case 'plus':
        return (
          <>
            <line x1={8} y1={3.2} x2={8} y2={12.8} {...BOLD} />
            <line x1={3.2} y1={8} x2={12.8} y2={8} {...BOLD} />
          </>
        );
      case 'close':
        return (
          <>
            <line x1={4.2} y1={4.2} x2={11.8} y2={11.8} {...BOLD} />
            <line x1={11.8} y1={4.2} x2={4.2} y2={11.8} {...BOLD} />
          </>
        );
      case 'list':
        return (
          <>
            <circle cx={3.2} cy={4.5} r={0.9} fill="currentColor" />
            <circle cx={3.2} cy={8} r={0.9} fill="currentColor" />
            <circle cx={3.2} cy={11.5} r={0.9} fill="currentColor" />
            <line x1={6} y1={4.5} x2={13.2} y2={4.5} {...LIGHT} />
            <line x1={6} y1={8} x2={13.2} y2={8} {...LIGHT} />
            <line x1={6} y1={11.5} x2={13.2} y2={11.5} {...LIGHT} />
          </>
        );
      case 'board':
        return (
          <>
            <rect x={2.4} y={3.2} width={11.2} height={3.8} rx={1.1} {...LIGHT} />
            <rect x={2.4} y={9} width={11.2} height={3.8} rx={1.1} {...LIGHT} />
          </>
        );
      case 'chevron':
        return <path d="M6 4l4 4-4 4" {...LIGHT} />;
      case 'expand':
        return <path d="M9.5 3H13v3.5M6.5 13H3V9.5M13 3L9 7M3 13l4-4" {...LIGHT} />;
      case 'copy':
        return (
          <>
            <rect x={5.5} y={5.5} width={7.5} height={7.5} rx={1.4} {...LIGHT} />
            <path
              d="M10.5 5.5V4a1.4 1.4 0 0 0-1.4-1.4H4A1.4 1.4 0 0 0 2.6 4v5.1A1.4 1.4 0 0 0 4 10.5h1.5"
              {...LIGHT}
            />
          </>
        );
      case 'check':
        return <path d="M3.5 8.2l3 3 6-6.5" {...BOLD} />;
      case 'bell':
        return (
          <>
            <path
              d="M11.8 10.5H4.2c.8-.9 1.2-2 1.2-3.5a2.6 2.6 0 0 1 5.2 0c0 1.5.4 2.6 1.2 3.5Z"
              {...LIGHT}
            />
            <path d="M6.6 12.2a1.5 1.5 0 0 0 2.8 0" {...LIGHT} />
          </>
        );
      case 'archive':
        return (
          <>
            <rect x={2.5} y={3.2} width={11} height={2.8} rx={0.8} {...LIGHT} />
            <path d="M3.6 6v6.2a1.2 1.2 0 0 0 1.2 1.2h6.4a1.2 1.2 0 0 0 1.2-1.2V6" {...LIGHT} />
            <line x1={6.4} y1={8.8} x2={9.6} y2={8.8} {...BOLD} />
          </>
        );
      case 'trash':
        return (
          <>
            <path
              d="M3.2 4.5h9.6M6 4.5V3.2h4v1.3M4.4 4.5l.6 8.2a1 1 0 0 0 1 .9h4a1 1 0 0 0 1-.9l.6-8.2"
              {...LIGHT}
            />
            <line x1={6.6} y1={7.2} x2={6.8} y2={11.1} {...LIGHT} />
            <line x1={9.4} y1={7.2} x2={9.2} y2={11.1} {...LIGHT} />
          </>
        );
      case 'restore':
        return (
          <>
            <rect x={2.5} y={3.2} width={11} height={2.8} rx={0.8} {...LIGHT} />
            <path d="M3.6 6v6.2a1.2 1.2 0 0 0 1.2 1.2h6.4a1.2 1.2 0 0 0 1.2-1.2V6" {...LIGHT} />
            <path d="M8 11.4V7.8M6.3 9.4L8 7.6l1.7 1.8" {...LIGHT} />
          </>
        );
      case 'attach':
        return (
          <path
            d="M11.4 7.4l-4.5 4.5a2.6 2.6 0 0 1-3.7-3.7l5-5a1.7 1.7 0 0 1 2.4 2.4l-4.6 4.6a.85.85 0 0 1-1.2-1.2l4-4"
            {...LIGHT}
          />
        );
      case 'skills':
        return (
          <>
            <rect x={2.4} y={2.4} width={11.2} height={11.2} rx={2.2} {...LIGHT} />
            <line x1={9.4} y1={4.8} x2={6.6} y2={11.2} {...BOLD} />
          </>
        );
      case 'send':
        return <path d="M2.8 8h9.4M8.6 4l4 4-4 4" {...BOLD} />;
      case 'reply':
        return (
          <>
            <path d="M6.2 4.2L2.8 7.4l3.4 3.2" {...BOLD} />
            <path d="M3 7.4h6.4a3.6 3.6 0 0 1 3.6 3.6v1.2" {...BOLD} />
          </>
        );
      case 'supervised':
        return (
          <>
            <path d="M1.8 8s2.3-3.8 6.2-3.8S14.2 8 14.2 8s-2.3 3.8-6.2 3.8S1.8 8 1.8 8Z" {...LIGHT} />
            <circle cx={8} cy={8} r={1.8} fill="currentColor" />
          </>
        );
      case 'eyeoff':
        return (
          <>
            <defs>
              <mask id={maskId}>
                <rect width="16" height="16" fill="#fff" />
                <line x1={2.4} y1={2.4} x2={13.6} y2={13.6} stroke="#000" strokeWidth={3.4} strokeLinecap="round" />
              </mask>
            </defs>
            <g mask={`url(#${maskId})`}>
              <path d="M1.8 8s2.3-3.8 6.2-3.8S14.2 8 14.2 8s-2.3 3.8-6.2 3.8S1.8 8 1.8 8Z" {...LIGHT} />
              <circle cx={8} cy={8} r={1.8} fill="currentColor" />
            </g>
            <line x1={2.4} y1={2.4} x2={13.6} y2={13.6} {...LIGHT} />
          </>
        );
      case 'working':
        return (
          <>
            <circle cx={8} cy={8} r={5.4} opacity={0.28} {...BOLD} />
            <g className="ic-spin">
              <circle cx={13.4} cy={8} r={2.2} fill="currentColor" />
            </g>
          </>
        );
      case 'needs':
        return (
          <>
            <circle cx={8} cy={8} r={2.6} fill="currentColor" />
            <g className="ic-wave ic-wave-1">
              <path d="M4.6 3.9a5.3 5.3 0 0 0 0 8.2" {...BOLD} />
              <path d="M11.4 3.9a5.3 5.3 0 0 1 0 8.2" {...BOLD} />
            </g>
            <g className="ic-wave ic-wave-2">
              <path d="M2.4 2.9a7.6 7.6 0 0 0 0 10.2" opacity={0.5} {...LIGHT} />
              <path d="M13.6 2.9a7.6 7.6 0 0 1 0 10.2" opacity={0.5} {...LIGHT} />
            </g>
          </>
        );
      case 'approval':
        return (
          <>
            <path d="M5.1 8.4V6.6a2.9 2.9 0 0 1 5.8 0v1.8" {...BOLD} />
            <circle cx={8} cy={10.6} r={4.4} fill="currentColor" />
            <circle cx={8} cy={10.3} r={1.25} fill="var(--icon-cutout, var(--white))" />
          </>
        );
      case 'idle':
        return (
          <>
            <circle cx={8} cy={8} r={5.4} strokeDasharray="2.3 2.3" {...BOLD} />
            <circle cx={8} cy={8} r={1.8} fill="currentColor" />
          </>
        );
      case 'done':
        return (
          <>
            <circle cx={8} cy={8} r={7} fill="var(--accent-tint)" />
            <path d="M4.9 8.2l2.1 2.1 4.2-4.6" {...BOLD} stroke="var(--accent-text)" />
          </>
        );
      case 'error':
        return (
          <>
            <Orbit cx={8} cy={8} r={5.6} a={ONE} gap={74} stroke="var(--w-clay)" strokeWidth={1.8} />
            <line x1={8} y1={5.1} x2={8} y2={8.5} {...BOLD} stroke="var(--w-clay)" />
            <circle cx={8} cy={10.8} r={1} fill="var(--w-clay)" />
          </>
        );
      case 'question':
        return (
          <>
            <circle cx={8} cy={8} r={7} fill="var(--accent-tint)" />
            <path d="M6.2 6.1a1.9 1.9 0 0 1 3.6.8c0 1.2-1.8 1.5-1.8 2.5" {...BOLD} />
            <circle cx={8} cy={11.8} r={0.95} fill="currentColor" />
          </>
        );
      case 'bulletin':
        return (
          <>
            <rect x={3} y={2.6} width={10} height={10.8} rx={1.4} {...LIGHT} />
            <line x1={5.5} y1={5.8} x2={10.5} y2={5.8} {...LIGHT} />
            <line x1={5.5} y1={8.4} x2={10.5} y2={8.4} {...LIGHT} />
            <line x1={5.5} y1={10.8} x2={8.4} y2={10.8} {...LIGHT} />
          </>
        );
      case 'project':
        return (
          <path
            d="M2.2 4.6a1.2 1.2 0 0 1 1.2-1.2h3.1l1.3 1.4h4.8a1.2 1.2 0 0 1 1.2 1.2v5.4a1.2 1.2 0 0 1-1.2 1.2H3.4a1.2 1.2 0 0 1-1.2-1.2Z"
            {...LIGHT}
          />
        );
      case 'pr':
        return (
          <>
            <circle cx={4.6} cy={4} r={1.6} {...LIGHT} />
            <circle cx={4.6} cy={12} r={1.6} {...LIGHT} />
            <circle cx={11.4} cy={12} r={1.6} {...LIGHT} />
            <line x1={4.6} y1={5.6} x2={4.6} y2={10.4} {...LIGHT} />
            <path d="M11.4 10.4V6.4a2.2 2.2 0 0 0-2.2-2.2H7.6" {...LIGHT} />
          </>
        );
      case 'worker':
        return (
          <>
            <Orbit cx={8} cy={8} r={5.4} a={hour(5)} gap={74} stroke="currentColor" strokeWidth={1.8} />
            <circle cx={8} cy={8} r={2.1} fill="currentColor" />
            <Sat cx={8} cy={8} r={5.4} a={hour(5)} dot={1.45} fill="currentColor" />
          </>
        );
      case 'manager':
        return (
          <>
            <Orbit cx={8} cy={8} r={5.4} a={ONE} gap={74} stroke="currentColor" strokeWidth={1.8} />
            <circle cx={8} cy={8} r={2.2} fill="currentColor" />
            <Sat cx={8} cy={8} r={5.4} a={ONE} dot={1.55} fill="var(--w-ochre)" />
          </>
        );
    }
  })();

  return (
    <svg
      className={cls}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      {glyph}
    </svg>
  );
}

// --- Deterministic Worker Color & Hour Hash (FNV-1a) ---
export const BADGE_COLORS = ['clay', 'sage', 'ochre', 'plum', 'teal'] as const;
export const BADGE_HOURS = [3, 5, 6, 7, 9, 11] as const;

export type WorkerColor = 'indigo' | (typeof BADGE_COLORS)[number];
export type BadgeColor = WorkerColor;

export function fnv1a(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function badgeFor(
  id: string,
  isManager?: boolean,
): { color: BadgeColor; hour: number } {
  if (isManager) {
    return { color: 'indigo', hour: 1 };
  }
  const h = fnv1a(id);
  const color = BADGE_COLORS[h % BADGE_COLORS.length];
  const hourPos = BADGE_HOURS[Math.floor(h / BADGE_COLORS.length) % BADGE_HOURS.length];
  return { color, hour: hourPos };
}

// --- Session Badge (28x28 viewBox) ---
export function Badge({
  id,
  isManager,
  size = 28,
  working = false,
  className,
}: {
  id: string;
  isManager?: boolean;
  size?: 16 | 20 | 24 | 28 | number;
  working?: boolean;
  className?: string;
}) {
  const b = badgeFor(id, isManager);
  const angle = hour(b.hour);
  const varColor = `var(--badge-${b.color}, var(--w-${b.color}))`;
  const varTint = `var(--badge-${b.color}-t, var(--w-${b.color}-t))`;
  const satColor = isManager ? 'var(--badge-sat, var(--w-ochre))' : varColor;

  return (
    <svg
      className={`badge badge-${b.color}${working ? ' is-working' : ''}${className ? ` ${className}` : ''}`}
      width={size}
      height={size}
      viewBox="0 0 28 28"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx={14} cy={14} r={14} fill={varTint} />
      <g>
        <Orbit cx={14} cy={14} r={8.6} a={angle} gap={62} stroke={varColor} strokeWidth={2.2} />
        <Sat cx={14} cy={14} r={8.6} a={angle} dot={2.7} fill={satColor} />
      </g>
      <circle cx={14} cy={14} r={4.2} fill={varColor} />
    </svg>
  );
}

// --- BadgeAperture (40x40 brass ring r=19, 4 quarter ticks, satellite r=1.8) ---
export function BadgeAperture({
  hourPos = 1,
  className,
}: {
  hourPos?: number;
  className?: string;
}) {
  const satAngle = hour(hourPos);
  return (
    <svg
      className={className ? `aperture ${className}` : 'aperture'}
      width={40}
      height={40}
      viewBox="0 0 40 40"
      aria-hidden="true"
      focusable="false"
    >
      <Orbit
        cx={20}
        cy={20}
        r={19}
        a={satAngle}
        gap={22}
        stroke="var(--side-brass, var(--w-ochre))"
        strokeWidth={1}
      />
      {[0, 90, 180, 270].map((deg) => {
        const [x1, y1] = polar(20, 20, 19, deg);
        const [x2, y2] = polar(20, 20, 16.2, deg);
        return (
          <line
            key={deg}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="var(--side-brass, var(--w-ochre))"
            strokeWidth={1}
            strokeLinecap="round"
          />
        );
      })}
      <Sat cx={20} cy={20} r={19} a={satAngle} dot={1.8} fill="var(--side-brass, var(--w-ochre))" />
    </svg>
  );
}

// --- LogoMark (32x32 viewBox, fixed indigo/ochre, r=12 orbit) ---
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg
      className={className ? `logo-mark ${className}` : 'logo-mark'}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
    >
      <Orbit cx={16} cy={16} r={12} a={ONE} gap={64} stroke="#3f4799" strokeWidth={2.7} />
      <circle cx={16} cy={16} r={5.4} fill="#3f4799" />
      <Sat cx={16} cy={16} r={12} a={ONE} dot={3.4} fill="#946a1a" />
    </svg>
  );
}

// --- SectionMark (10x10 orbit bullet) ---
export function SectionMark({ className }: { className?: string }) {
  return (
    <svg
      className={className ? `section-mark ${className}` : 'section-mark'}
      width={10}
      height={10}
      viewBox="0 0 10 10"
      aria-hidden="true"
      focusable="false"
    >
      <Orbit cx={5} cy={5} r={3.6} a={ONE} gap={72} stroke="currentColor" strokeWidth={1.1} />
      <circle cx={5} cy={5} r={1.4} fill="currentColor" />
      <Sat cx={5} cy={5} r={3.6} a={ONE} dot={0.95} fill="currentColor" />
    </svg>
  );
}

// --- ThinkingDial (16x16 rendered from 20x20 viewBox, 1.5px ticks) ---
export function ThinkingDial({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg
      className={className ? `thinking-dial ${className}` : 'thinking-dial'}
      width={size}
      height={size}
      viewBox="0 0 20 20"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx={10} cy={10} r={8.2} fill="none" stroke="var(--line-strong)" strokeWidth={1.5} />
      <line x1={10} y1={1.8} x2={10} y2={4.1} stroke="var(--line-strong)" strokeWidth={1.5} strokeLinecap="round" />
      <line x1={18.2} y1={10} x2={15.9} y2={10} stroke="var(--line-strong)" strokeWidth={1.5} strokeLinecap="round" />
      <line x1={10} y1={18.2} x2={10} y2={15.9} stroke="var(--line-strong)" strokeWidth={1.5} strokeLinecap="round" />
      <line x1={1.8} y1={10} x2={4.1} y2={10} stroke="var(--line-strong)" strokeWidth={1.5} strokeLinecap="round" />
      <g className="thinking-hand">
        <line x1={10} y1={10} x2={10} y2={3.6} stroke="var(--accent)" strokeWidth={1.5} strokeLinecap="round" />
        <circle cx={10} cy={3.4} r={1.8} fill="var(--w-ochre)" />
      </g>
      <circle cx={10} cy={10} r={1.6} fill="var(--accent)" />
    </svg>
  );
}

// --- SendOrbit (28x28, CSS-driven 30deg press & 3.6s sending spin) ---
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
      className={`send-orbit${sending ? ' sending' : ''}${className ? ` ${className}` : ''}`}
      width={28}
      height={28}
      viewBox="0 0 28 28"
      style={turns ? ({ ['--turns' as string]: turns } as React.CSSProperties) : undefined}
      aria-hidden="true"
      focusable="false"
    >
      <g className="orbit-turn">
        <Orbit cx={14} cy={14} r={11.4} a={ONE} gap={62} stroke="currentColor" strokeWidth={1.8} />
        <Sat cx={14} cy={14} r={11.4} a={ONE} dot={2.5} fill="currentColor" />
      </g>
      <circle className="orbit-core" cx={14} cy={14} r={7.6} fill="currentColor" />
      <path
        className="orbit-arrow"
        d="M10.4 14h7.2M14.4 10.8L17.6 14l-3.2 3.2"
        fill="none"
        stroke="var(--on-accent)"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// --- StopDial (28x28 rendered from 24x24 viewBox, -30deg press) ---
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
      focusable="false"
    >
      <circle cx={12} cy={12} r={8.9} fill="none" stroke="currentColor" strokeWidth={0.9} />
      <g className="dial-turn">{ticks}</g>
      <rect x={9.75} y={9.75} width={4.5} height={4.5} rx={1} fill="currentColor" />
    </svg>
  );
}

// --- ForceSendDial (24x24 solid right-pointing arrow) ---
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
      width={24}
      height={24}
      viewBox="0 0 24 24"
      style={turns ? ({ ['--turns' as string]: turns } as React.CSSProperties) : undefined}
      aria-hidden="true"
      focusable="false"
    >
      <g className="force-dial-ring">
        <circle cx={12} cy={12} r={10.4} fill="none" stroke="currentColor" strokeWidth={0.9} opacity={0.55} />
        {ticks}
      </g>
      <path d="M8.5 7.8L16.5 12L8.5 16.2V7.8Z" fill="currentColor" />
    </svg>
  );
}

// --- Horological Cycloidal / Involute Gear Generators ---
function horologicalGearPath(
  teeth: number,
  moduleSize: number,
  addendum = 0.88,
  dedendum = 1.12,
): string {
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
    const aTip2 = a0 + step * 0.5;
    const aPitch2 = a0 + step * 0.6;
    const aRoot2 = a0 + step * 0.7;

    const p = (r: number, a: number) =>
      `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
    segs.push(`${i === 0 ? 'M' : 'L'} ${p(rootR, a0)}`);
    segs.push(`L ${p(rootR, aRoot1)}`);
    segs.push(`Q ${p(pitchR, aPitch1)} ${p(outerR * 0.992, aTip1)}`);
    segs.push(`Q ${p(outerR * 1.008, aTipMid)} ${p(outerR * 0.992, aTip2)}`);
    segs.push(`Q ${p(pitchR, aPitch2)} ${p(rootR, aRoot2)}`);
  }
  return segs.join(' ') + ' Z';
}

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
    const p = (r: number, ang: number) =>
      `${(Math.cos(ang) * r).toFixed(2)} ${(Math.sin(ang) * r).toFixed(2)}`;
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
    const p = (r: number, a: number) =>
      `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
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

function WheelCrossings({
  rInnerRim,
  rHub,
  spokes = 5,
  stroke = 'var(--eng)',
  detailWidth = 0.85,
  hairWidth = 0.5,
  jewel = false,
}: {
  rInnerRim: number;
  rHub: number;
  spokes?: number;
  stroke?: string;
  detailWidth?: number;
  hairWidth?: number;
  jewel?: boolean;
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
      <circle cx={0} cy={0} r={rHub * 0.6} fill="var(--paper)" stroke={stroke} strokeWidth={detailWidth} />
      <circle
        cx={0}
        cy={0}
        r={Math.max(1.8, rHub * 0.28)}
        fill={jewel ? 'var(--w-clay)' : 'var(--tone)'}
        fillOpacity={jewel ? 0.65 : 1}
        stroke={stroke}
        strokeWidth={hairWidth}
      />
    </>
  );
}

// --- SteeringGears: 5-part train (36-, 30-, 16-, 26-tooth wheels + 10-leaf pinion + jewels + shadows) ---
export function SteeringGears({ turns = 0 }: { turns?: number }) {
  const train = useMemo(() => {
    const m = 3.2;
    // 36-tooth primary -> 30-tooth -> 16-tooth -> 26-tooth + coaxial 10-leaf pinion on wheel 2
    const specs: Array<{ teeth: number; angleDeg?: number; spokes: number; jewel: boolean }> = [
      { teeth: 36, spokes: 6, jewel: true },
      { teeth: 30, angleDeg: 174, spokes: 5, jewel: true },
      { teeth: 16, angleDeg: 196, spokes: 4, jewel: false },
      { teeth: 26, angleDeg: 166, spokes: 5, jewel: true },
    ];
    const placed: Array<{
      cx: number;
      cy: number;
      teeth: number;
      r: number;
      ratio: number;
      spokes: number;
      jewel: boolean;
      path: string;
    }> = [];

    let cx = 30;
    let cy = 10;
    let ratio = 1;
    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      const r = (sp.teeth * m) / 2;
      if (i > 0 && sp.angleDeg !== undefined) {
        const prev = placed[i - 1];
        const dist = prev.r + r;
        const ang = sp.angleDeg * DEG;
        cx = prev.cx + Math.cos(ang) * dist;
        cy = prev.cy + Math.sin(ang) * dist;
        ratio = -prev.ratio * (prev.teeth / sp.teeth);
      }
      placed.push({
        cx,
        cy,
        teeth: sp.teeth,
        r,
        ratio,
        spokes: sp.spokes,
        jewel: sp.jewel,
        path: horologicalGearPath(sp.teeth, m),
      });
    }

    // 5th part: 10-leaf pinion coaxial with the 30-tooth wheel
    const host = placed[1];
    const pinionPath = roundedPinionPath(10, 17, 10.2);

    return { placed, pinion: { cx: host.cx, cy: host.cy, ratio: host.ratio, path: pinionPath } };
  }, []);

  return (
    <svg
      className="steering-gears"
      width={180}
      height={92}
      viewBox="-262 -92 360 184"
      aria-hidden="true"
      focusable="false"
    >
      {train.placed.map((w, idx) => (
        <g key={idx} transform={`translate(${w.cx.toFixed(1)} ${w.cy.toFixed(1)})`}>
          <g
            className="gear"
            style={{ transform: `rotate(${(turns * 30 * w.ratio).toFixed(1)}deg)` }}
          >
            {/* Engraved drop shadow */}
            <g transform="translate(2 2.4)" opacity={0.18}>
              <path d={w.path} fill="var(--eng)" />
            </g>
            <path d={w.path} fill="var(--tone)" stroke="var(--eng)" strokeWidth={1.35} />
            <WheelCrossings
              rInnerRim={Math.max(8, w.r - 8.5)}
              rHub={Math.max(5.5, w.r * 0.28)}
              spokes={w.spokes}
              jewel={w.jewel}
            />
          </g>
        </g>
      ))}
      {/* 10-leaf pinion with jewel */}
      <g transform={`translate(${train.pinion.cx.toFixed(1)} ${train.pinion.cy.toFixed(1)})`}>
        <g
          className="gear"
          style={{ transform: `rotate(${(turns * 30 * train.pinion.ratio).toFixed(1)}deg)` }}
        >
          <g transform="translate(1.5 1.8)" opacity={0.18}>
            <path d={train.pinion.path} fill="var(--eng)" />
          </g>
          <path d={train.pinion.path} fill="var(--paper)" stroke="var(--eng)" strokeWidth={1.2} />
          <circle cx={0} cy={0} r={6.2} fill="var(--tone)" stroke="var(--eng)" strokeWidth={0.85} />
          <circle cx={0} cy={0} r={3.2} fill="var(--w-clay)" fillOpacity={0.72} stroke="var(--eng)" strokeWidth={0.5} />
        </g>
      </g>
    </svg>
  );
}

// --- OptionArt: 48x47 12-tooth dial + 6-wheel [40, 24, 16, 12, 22, 14] train at module 2.4 ---
export function OptionArt({ selected = false, index = 0 }: { selected?: boolean; index?: number }) {
  const train = useMemo(() => {
    const teethList = [40, 24, 16, 12, 22, 14];
    const m = 2.4;
    const anglesDeg = [192, 158, 202, 156, 194];
    const placed: Array<{
      x: number;
      y: number;
      teeth: number;
      path: string;
      r: number;
      ratio: number;
    }> = [];

    let x = 258;
    let y = 38;
    let ratio = 1;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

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
      const outer = r + m * 1.1;
      minX = Math.min(minX, x - outer);
      minY = Math.min(minY, y - outer);
      maxX = Math.max(maxX, x + outer);
      maxY = Math.max(maxY, y + outer);

      placed.push({
        x,
        y,
        teeth: t,
        path: horologicalGearPath(t, m),
        r,
        ratio,
      });
    }

    const pad = 4;
    const viewBox = `${(minX - pad).toFixed(1)} ${(minY - pad).toFixed(1)} ${(maxX - minX + pad * 2).toFixed(1)} ${(maxY - minY + pad * 2).toFixed(1)}`;
    return { placed, viewBox, leftGear: horologicalGearPath(12, 1.9) };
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
        focusable="false"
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
        viewBox={train.viewBox}
        preserveAspectRatio="xMaxYMid slice"
        aria-hidden="true"
        focusable="false"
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

// --- Adaptive SidebarMotif (MOTIF_MIN=96, MOTIF_MAX=180, clock & orrery variants) ---
export const MOTIF_MIN = 96;
export const MOTIF_MAX = 180;

export function SidebarMotif({
  variant = 'clock',
  height = MOTIF_MAX,
  className,
}: {
  variant?: 'clock' | 'orrery';
  height?: number;
  className?: string;
}) {
  const h = Math.max(MOTIF_MIN, Math.min(MOTIF_MAX, Math.round(height)));

  if (variant === 'orrery') {
    const cx = 148;
    const cy = h + 46;
    return (
      <svg
        className={className ? `side-motif side-motif-orrery ${className}` : 'side-motif side-motif-orrery'}
        viewBox={`0 0 296 ${h}`}
        style={{ height: `${h}px` }}
        aria-hidden="true"
        focusable="false"
      >
        <circle cx={cx} cy={cy} r={168} fill="none" stroke="var(--side-line, var(--orbit-fine))" strokeWidth={1} />
        <circle
          cx={cx}
          cy={cy}
          r={132}
          fill="none"
          stroke="var(--side-line, var(--orbit-faint))"
          strokeWidth={0.9}
          strokeDasharray="3 5"
        />
        <circle cx={cx} cy={cy} r={96} fill="none" stroke="var(--side-line, var(--orbit-fine))" strokeWidth={1} />
        <circle cx={cx} cy={cy} r={60} fill="none" stroke="var(--side-line, var(--orbit-faint))" strokeWidth={0.85} />
        <line
          x1={cx - 170}
          y1={cy - 18}
          x2={cx + 170}
          y2={cy - 18}
          stroke="var(--side-line, var(--orbit-faint))"
          strokeWidth={0.6}
          opacity={0.55}
        />
        <Sat cx={cx} cy={cy} r={168} a={hour(11)} dot={4.8} fill="var(--side-brass, var(--orbit-fine))" />
        <Sat cx={cx} cy={cy} r={132} a={hour(1.4)} dot={3.4} fill="var(--side-accent, var(--orbit-fine))" />
        <Sat cx={cx} cy={cy} r={96} a={hour(10.2)} dot={2.8} fill="var(--side-muted, var(--orbit-fine))" />
      </svg>
    );
  }

  const cx = 148;
  const cy = h + 56;
  const ticks = [];
  for (let i = 0; i < 12; i++) {
    const a = i * 30 - 90;
    const [x1, y1] = polar(cx, cy, 152, a);
    const [x2, y2] = polar(cx, cy, i % 3 === 0 ? 138 : 145, a);
    ticks.push(
      <line
        key={i}
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke="var(--side-line, var(--orbit-fine))"
        strokeWidth={i % 3 === 0 ? 1.4 : 0.85}
      />,
    );
  }
  const satAngle = hour(11);
  return (
    <svg
      className={className ? `side-motif side-motif-clock ${className}` : 'side-motif side-motif-clock'}
      viewBox={`0 0 296 ${h}`}
      style={{ height: `${h}px` }}
      aria-hidden="true"
      focusable="false"
    >
      <Orbit cx={cx} cy={cy} r={164} a={satAngle} gap={26} stroke="var(--side-line, var(--orbit-fine))" strokeWidth={1.15} />
      <circle
        cx={cx}
        cy={cy}
        r={118}
        fill="none"
        stroke="var(--side-line, var(--orbit-faint))"
        strokeWidth={0.85}
        strokeDasharray="3 5"
      />
      {ticks}
      <g className="side-motif-hand" transform={`rotate(-30 ${cx} ${cy})`}>
        <line
          x1={cx}
          y1={cy}
          x2={cx}
          y2={cy - 122}
          stroke="var(--side-line-strong, var(--orbit-fine))"
          strokeWidth={1.3}
          strokeLinecap="round"
        />
      </g>
      <Sat cx={cx} cy={cy} r={164} a={satAngle} dot={5.5} fill="var(--side-brass, var(--orbit-fine))" />
    </svg>
  );
}

// --- Art Wrapper & Decorative Horological Illustrations ---
export type ArtName =
  | 'side'
  | 'chat'
  | 'margin-left'
  | 'margin-right'
  | 'bulletins-right'
  | 'question'
  | 'sessions'
  | 'questions'
  | 'bulletins';

export function Art({
  name,
  className,
}: {
  name: ArtName;
  className?: string;
}) {
  const resolved = name;

  const geom = useMemo(() => {
    if (resolved === 'margin-left') {
      return {
        firstWheel: horologicalGearPath(24, 8.4, 0.85, 1.05),
        pinion: roundedPinionPath(8, 35, 20),
        secondWheel: horologicalGearPath(20, 5.6, 0.88, 1.05),
        hairspring: spiralPath(5.2, 16, 50, 220),
      };
    }
    if (resolved === 'margin-right') {
      return {
        escapeWheel: grahamEscapeWheelPath(30, 38, 29),
      };
    }
    return null;
  }, [resolved]);

  const wrapClass = `art-wrap art-${resolved}${className ? ` ${className}` : ''}`;

  const renderSvg = () => {
    if (resolved === 'side') {
      const cx = 278;
      const cy = 6;
      return (
        <svg viewBox="0 0 296 96" aria-hidden="true" focusable="false">
          <defs>
            <radialGradient id="side-planet-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#a8b8ff" stopOpacity="0.55" />
              <stop offset="60%" stopColor="#8496f0" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#8496f0" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx={292} cy={4} r={22} fill="rgba(148, 166, 245, 0.24)" />
          <g transform="rotate(-18 258 24)">
            <ellipse cx={258} cy={22} rx={118} ry={42} fill="none" stroke="rgba(255,255,255,0.11)" strokeWidth={0.8} />
            <ellipse cx={258} cy={22} rx={86} ry={30} fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth={0.85} />
          </g>
          <circle cx={cx} cy={cy} r={32} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth={0.85} />
          <circle cx={cx} cy={cy} r={54} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth={0.85} />
          <circle cx={cx} cy={cy} r={82} fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth={0.8} />
          <circle cx={cx} cy={cy} r={112} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={0.75} />
          <path
            d="M 244 10 A 44 44 0 0 0 278 52"
            fill="none"
            stroke="rgba(255,255,255,0.72)"
            strokeWidth={1.85}
            strokeLinecap="round"
          />
          <line x1={194} y1={12} x2={272} y2={74} stroke="rgba(255,255,255,0.16)" strokeWidth={0.7} />
          <circle cx={231} cy={41} r={10} fill="url(#side-planet-glow)" />
          <circle cx={231} cy={41} r={3.1} fill="#b2c0ff" />
          <circle cx={213} cy={27} r={1.0} fill="rgba(255,255,255,0.38)" />
          <circle cx={249} cy={56} r={1.3} fill="rgba(255,255,255,0.52)" />
          <circle cx={260} cy={65} r={0.9} fill="rgba(255,255,255,0.32)" />
          <circle cx={198} cy={48} r={0.95} fill="rgba(255,255,255,0.24)" />
          <circle cx={265} cy={36} r={1.1} fill="rgba(255,255,255,0.34)" />
        </svg>
      );
    }

    if (resolved === 'chat') {
      return (
        <svg viewBox="0 0 300 96" aria-hidden="true" focusable="false">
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
          <circle cx={266} cy={14} r={3.9} fill="var(--w-ochre)" />
          <circle cx={300} cy={96} r={20} fill="var(--accent)" />
        </svg>
      );
    }

    if (resolved === 'question') {
      return (
        <svg width={30} height={30} viewBox="0 0 30 30" aria-hidden="true" focusable="false">
          <circle cx={15} cy={15} r={14} fill="var(--accent-tint)" />
          <Orbit cx={15} cy={15} r={10.2} a={ONE} gap={58} stroke="var(--accent)" strokeWidth={1.6} />
          <Sat cx={15} cy={15} r={10.2} a={ONE} dot={2.3} fill="var(--w-ochre)" />
          <path
            d="M12.6 12a2.4 2.4 0 0 1 4.6.9c0 1.5-2.2 1.9-2.2 3.2"
            fill="none"
            stroke="var(--accent)"
            strokeWidth={1.8}
            strokeLinecap="round"
          />
          <circle cx={15} cy={19.4} r={1.05} fill="var(--accent)" />
        </svg>
      );
    }

    if (resolved === 'sessions') {
      const ticks = [];
      for (let i = 0; i < 12; i++) {
        const deg = i * 30 - 90;
        const isQuarter = i % 3 === 0;
        const [x1, y1] = polar(60, 46, 26, deg);
        const [x2, y2] = polar(60, 46, isQuarter ? 20.5 : 22.8, deg);
        ticks.push(
          <line
            key={i}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="var(--line-strong)"
            strokeWidth={isQuarter ? 1.2 : 0.75}
            strokeLinecap="round"
          />,
        );
      }
      return (
        <svg width={120} height={92} viewBox="0 0 120 92" aria-hidden="true" focusable="false">
          <circle cx={60} cy={46} r={39} fill="none" stroke="var(--orbit-faint)" strokeWidth={0.85} strokeDasharray="3 4" />
          <Orbit cx={60} cy={46} r={31} a={hour(11)} gap={42} stroke="var(--orbit-fine)" strokeWidth={1.1} />
          <Sat cx={60} cy={46} r={31} a={hour(11)} dot={2.6} fill="var(--accent)" />
          <circle cx={60} cy={46} r={26} fill="var(--paper)" stroke="var(--line-strong)" strokeWidth={1} />
          {ticks}
          <Orbit cx={60} cy={46} r={14} a={ONE} gap={62} stroke="var(--accent)" strokeWidth={1.6} />
          <Sat cx={60} cy={46} r={14} a={ONE} dot={2.5} fill="var(--w-ochre)" />
          <circle cx={60} cy={46} r={5.4} fill="var(--accent)" />
        </svg>
      );
    }

    if (resolved === 'questions') {
      const ticks = [];
      for (let i = 0; i < 12; i++) {
        const deg = i * 30 - 90;
        const isQuarter = i % 3 === 0;
        const [x1, y1] = polar(56, 42, 23, deg);
        const [x2, y2] = polar(56, 42, isQuarter ? 18 : 20, deg);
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
        <svg width={112} height={84} viewBox="0 0 112 84" aria-hidden="true" focusable="false">
          <circle cx={56} cy={42} r={34} fill="none" stroke="var(--orbit-faint)" strokeWidth={0.85} />
          <Sat cx={56} cy={42} r={34} a={150} dot={2.4} fill="var(--accent)" />
          <circle cx={56} cy={42} r={23} fill="var(--paper)" stroke="var(--line-strong)" strokeWidth={0.95} />
          {ticks}
          <Orbit cx={56} cy={42} r={15.2} a={ONE} gap={54} stroke="var(--accent)" strokeWidth={1.4} opacity={0.8} />
          <Sat cx={56} cy={42} r={15.2} a={ONE} dot={2.4} fill="var(--w-ochre)" />
          <circle cx={56} cy={42} r={10} fill="var(--accent)" />
          <path
            d="M51.6 42.2l2.9 2.9 5.9-6.4"
            fill="none"
            stroke="var(--on-accent)"
            strokeWidth={1.9}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    }

    if (resolved === 'bulletins') {
      return (
        <svg width={120} height={84} viewBox="0 0 120 84" aria-hidden="true" focusable="false">
          <rect x={14} y={10} width={92} height={64} rx={6} fill="var(--side)" stroke="var(--line-strong)" strokeWidth={1} />
          <rect x={19} y={15} width={82} height={54} rx={3} fill="var(--paper)" stroke="var(--line)" strokeWidth={0.85} />
          <g transform="translate(30 22) rotate(-3)">
            <rect x={2} y={2} width={30} height={36} fill="var(--tone)" />
            <rect x={0} y={0} width={30} height={36} fill="var(--white)" stroke="var(--line-strong)" strokeWidth={0.85} />
            <line x1={6} y1={13} x2={24} y2={13} stroke="var(--line-strong)" strokeWidth={0.9} />
            <line x1={6} y1={19} x2={21} y2={19} stroke="var(--line)" strokeWidth={0.85} />
            <line x1={6} y1={25} x2={17} y2={25} stroke="var(--line)" strokeWidth={0.85} />
            <circle cx={15} cy={5} r={2.6} fill="var(--accent)" />
          </g>
          <g transform="translate(59 24) rotate(4)">
            <rect x={2} y={2} width={28} height={34} fill="var(--tone)" />
            <rect x={0} y={0} width={28} height={34} fill="var(--white)" stroke="var(--line-strong)" strokeWidth={0.85} />
            <line x1={5} y1={13} x2={22} y2={13} stroke="var(--line-strong)" strokeWidth={0.9} />
            <line x1={5} y1={19} x2={19} y2={19} stroke="var(--line)" strokeWidth={0.85} />
            <circle cx={14} cy={5} r={2.6} fill="var(--w-ochre)" />
          </g>
        </svg>
      );
    }

    if (resolved === 'margin-left' && geom) {
      const CONTOUR = 1.35;
      const DETAIL = 0.85;
      const HAIR = 0.5;
      return (
        <svg viewBox="0 0 240 640" aria-hidden="true" focusable="false">
          <g transform="translate(0 32)">
            {/* 1. Middle 20-Tooth Second Wheel + Coaxial 8-Leaf Rounded Pinion */}
            <g transform="translate(92 282) rotate(4.6)">
              <g transform="translate(1.5 1.5)" opacity={0.2}>
                <path d={geom.secondWheel} fill="none" stroke="var(--eng)" strokeWidth={HAIR} />
              </g>
              <path d={geom.secondWheel} fill="var(--paper)" fillOpacity={0.62} stroke="var(--eng)" strokeWidth={CONTOUR} />
              <circle cx={0} cy={0} r={47} fill="none" stroke="var(--eng)" strokeWidth={DETAIL} opacity={0.65} />
              <g transform="translate(1.5 1.5)" opacity={0.2}>
                <path d={geom.pinion} fill="none" stroke="var(--eng)" strokeWidth={HAIR} />
              </g>
              <path d={geom.pinion} fill="var(--paper)" stroke="var(--eng)" strokeWidth={CONTOUR} />
              <circle cx={0} cy={0} r={11.5} fill="none" stroke="var(--eng)" strokeWidth={HAIR} opacity={0.65} />
              <circle cx={0} cy={0} r={6.6} fill="var(--tone)" stroke="var(--eng)" strokeWidth={DETAIL} />
              <circle cx={0} cy={0} r={3.8} fill="var(--w-clay)" fillOpacity={0.55} />
            </g>

            {/* 2. Great 24-Tooth Wheel */}
            <g transform="translate(-0.6 371.5) rotate(-5.3)">
              <g transform="translate(1.5 1.5)" opacity={0.2}>
                <path d={geom.firstWheel} fill="none" stroke="var(--eng)" strokeWidth={HAIR} />
              </g>
              <path d={geom.firstWheel} fill="var(--paper)" fillOpacity={0.76} stroke="var(--eng)" strokeWidth={CONTOUR} />
              <circle cx={0} cy={0} r={86} fill="var(--paper)" stroke="var(--eng)" strokeWidth={DETAIL} />
              <circle cx={0} cy={0} r={81} fill="none" stroke="var(--eng)" strokeWidth={HAIR} opacity={0.55} />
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

            {/* 3. Upper Smooth Balance Wheel, Timing Screws, Blued Hairspring & Finger Bridge */}
            <g transform="translate(16 158)">
              <circle cx={1.5} cy={1.5} r={74} fill="none" stroke="var(--eng)" strokeWidth={HAIR} opacity={0.22} />
              <circle cx={0} cy={0} r={74} fill="var(--paper)" fillOpacity={0.35} stroke="var(--eng)" strokeWidth={CONTOUR} />
              <circle cx={0} cy={0} r={67} fill="none" stroke="var(--eng)" strokeWidth={DETAIL} />
              <circle cx={0} cy={0} r={70.5} fill="none" stroke="var(--eng)" strokeWidth={HAIR} opacity={0.4} />
              {[-72, -12, 18, 102, 166, 214].map((deg) => {
                const [sx, sy] = polar(0, 0, 70.5, deg);
                return (
                  <g key={deg} transform={`translate(${sx.toFixed(1)} ${sy.toFixed(1)}) rotate(${deg + 35})`}>
                    <circle cx={0} cy={0} r={3.4} fill="var(--w-ochre-t)" stroke="var(--w-ochre)" strokeWidth={0.85} opacity={0.82} />
                    <line x1={-2.4} y1={0} x2={2.4} y2={0} stroke="var(--w-ochre)" strokeWidth={0.75} opacity={0.82} />
                  </g>
                );
              })}
              <path d={geom.hairspring} fill="none" stroke="var(--accent)" strokeWidth={0.9} opacity={0.5} />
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
                <circle cx={101} cy={0} r={6} fill="var(--tone)" stroke="var(--eng)" strokeWidth={DETAIL} />
                <line x1={97} y1={-4} x2={105} y2={4} stroke="var(--eng)" strokeWidth={DETAIL} />
                <circle cx={0} cy={0} r={14.5} fill="var(--paper)" stroke="var(--eng)" strokeWidth={DETAIL} />
                <circle cx={0} cy={0} r={10.5} fill="none" stroke="var(--eng)" strokeWidth={DETAIL} />
                <circle cx={0} cy={0} r={6.8} fill="var(--paper)" stroke="var(--eng)" strokeWidth={HAIR} />
                <circle cx={0} cy={0} r={4.5} fill="var(--w-clay)" fillOpacity={0.72} stroke="var(--eng)" strokeWidth={HAIR} />
              </g>
            </g>
          </g>
        </svg>
      );
    }

    if (resolved === 'margin-right' && geom) {
      const CONTOUR = 1.35;
      const DETAIL = 0.85;
      const HAIR = 0.5;
      const ROMAN = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
      const minAngle = 43 * 6 - 90;
      const hrAngle = (9 + 43 / 60) * 30 - 90;
      const [hx, hy] = polar(0, 0, 84, hrAngle);
      const [hRingX, hRingY] = polar(0, 0, 62, hrAngle);
      const [mx, my] = polar(0, 0, 126, minAngle);
      const [mRingX, mRingY] = polar(0, 0, 90, minAngle);

      return (
        <svg viewBox="0 0 240 640" aria-hidden="true" focusable="false">
          {/* Upper Suspension, Anchor, 30-Tooth Escape Wheel & Tilted Pendulum */}
          <g transform="translate(168 128) scale(0.84)">
            <g transform="translate(0 -116)">
              <rect x={-16} y={-5} width={32} height={11} rx={1.5} fill="var(--tone)" stroke="var(--eng)" strokeWidth={DETAIL} />
              <circle cx={-10} cy={0.5} r={2} fill="var(--paper)" stroke="var(--eng)" strokeWidth={HAIR} />
              <circle cx={10} cy={0.5} r={2} fill="var(--paper)" stroke="var(--eng)" strokeWidth={HAIR} />
              <rect x={-2} y={6} width={4} height={24} fill="var(--tone)" stroke="var(--eng)" strokeWidth={DETAIL} />
              <rect x={-5.5} y={30} width={11} height={7} rx={1.2} fill="var(--paper)" stroke="var(--eng)" strokeWidth={DETAIL} />
            </g>
            <g transform="rotate(2.2 0 -64)">
              <rect x={-1.8} y={-58} width={3.6} height={184} fill="var(--paper)" stroke="var(--eng)" strokeWidth={DETAIL} />
              <rect x={-7.5} y={64} width={15} height={12} rx={2} fill="var(--paper)" stroke="var(--eng)" strokeWidth={DETAIL} />
              <circle cx={0} cy={70} r={2.2} fill="var(--tone)" stroke="var(--eng)" strokeWidth={HAIR} />
              <g transform="translate(0 132)">
                <circle cx={1.5} cy={1.5} r={33} fill="none" stroke="var(--eng)" strokeWidth={HAIR} opacity={0.22} />
                <circle cx={0} cy={0} r={33} fill="var(--paper)" stroke="var(--eng)" strokeWidth={CONTOUR} />
                <circle cx={0} cy={0} r={29.5} fill="none" stroke="var(--eng)" strokeWidth={HAIR} opacity={0.65} />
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
                <rect x={-6.5} y={33} width={13} height={9} rx={2} fill="var(--tone)" stroke="var(--eng)" strokeWidth={DETAIL} />
              </g>
            </g>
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
              <path d="M -32 25 L -26 32 L -22 29 L -25 29 Z" fill="var(--tone)" stroke="var(--eng)" strokeWidth={DETAIL} />
              <path d="M 32 25 L 26 32 L 22 29 L 25 29 Z" fill="var(--tone)" stroke="var(--eng)" strokeWidth={DETAIL} />
              <circle cx={0} cy={0} r={5.4} fill="var(--paper)" stroke="var(--eng)" strokeWidth={DETAIL} />
              <circle cx={0} cy={0} r={2.2} fill="var(--eng)" />
            </g>
          </g>

          {/* Lower Didot Roman-Numeral Dial (IIII) with Blued Breguet Pomme Hands */}
          <g transform="translate(226 446)">
            <circle cx={1.5} cy={1.5} r={148} fill="none" stroke="var(--eng)" strokeWidth={HAIR} opacity={0.22} />
            <circle cx={0} cy={0} r={148} fill="var(--paper)" fillOpacity={0.35} stroke="var(--eng)" strokeWidth={CONTOUR} />
            <circle cx={0} cy={0} r={142} fill="none" stroke="var(--eng)" strokeWidth={DETAIL} />
            <circle cx={0} cy={0} r={133} fill="none" stroke="var(--eng)" strokeWidth={HAIR} />
            <circle cx={0} cy={0} r={94} fill="none" stroke="var(--eng)" strokeWidth={CONTOUR} opacity={0.85} />
            <circle cx={0} cy={0} r={91.5} fill="none" stroke="var(--eng)" strokeWidth={HAIR} opacity={0.4} />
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
            <g transform="translate(2 3)" opacity={0.14}>
              <line x1={0} y1={0} x2={hx} y2={hy} stroke="var(--accent)" strokeWidth={3.2} strokeLinecap="round" />
              <circle cx={hRingX} cy={hRingY} r={5.8} fill="none" stroke="var(--accent)" strokeWidth={2.4} />
              <line x1={0} y1={0} x2={mx} y2={my} stroke="var(--accent)" strokeWidth={2.5} strokeLinecap="round" />
              <circle cx={mRingX} cy={mRingY} r={7.2} fill="none" stroke="var(--accent)" strokeWidth={2.2} />
            </g>
            <line x1={0} y1={0} x2={hx} y2={hy} stroke="var(--accent)" strokeWidth={2.8} strokeLinecap="round" opacity={0.88} />
            <circle cx={hRingX} cy={hRingY} r={5.8} fill="var(--paper)" stroke="var(--accent)" strokeWidth={2.2} opacity={0.92} />
            <line x1={0} y1={0} x2={mx} y2={my} stroke="var(--accent)" strokeWidth={2.2} strokeLinecap="round" opacity={0.88} />
            <circle cx={mRingX} cy={mRingY} r={7.2} fill="var(--paper)" stroke="var(--accent)" strokeWidth={2.0} opacity={0.92} />
            <circle cx={0} cy={0} r={6.8} fill="var(--accent)" opacity={0.92} />
            <circle cx={0} cy={0} r={2.6} fill="var(--paper)" />
          </g>
        </svg>
      );
    }

    // bulletins-right: 0 40 240 880 mitered timber cork-board with pinned notes
    const renderPin = (cx: number, cy: number, color: string) => (
      <g>
        <ellipse cx={cx + 3.2} cy={cy + 5.2} rx={5.2} ry={3.4} fill="var(--eng)" opacity={0.14} />
        <line x1={cx + 1.2} y1={cy + 3.6} x2={cx + 5.8} y2={cy + 9.2} stroke="var(--eng)" strokeWidth={0.9} opacity={0.38} strokeLinecap="round" />
        <circle cx={cx} cy={cy} r={6.2} fill={color} fillOpacity={0.72} stroke="var(--eng)" strokeWidth={0.75} />
        <circle cx={cx - 0.3} cy={cy - 0.3} r={3.7} fill="var(--paper)" fillOpacity={0.35} stroke={color} strokeWidth={0.85} opacity={0.85} />
        <circle cx={cx - 1.9} cy={cy - 1.9} r={1.35} fill="var(--white)" opacity={0.88} />
      </g>
    );

    const curledSheetPath = (w: number, h: number, curl = 15) =>
      `M 0 0 L ${w} 0 L ${w} ${h - curl} L ${w - curl} ${h} L 0 ${h} Z`;

    const curledFlapPath = (w: number, h: number, curl = 15) =>
      `M ${w} ${h - curl} L ${w - curl} ${h - curl + 1.2} L ${w - curl} ${h} Z`;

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
      <svg viewBox="0 40 240 880" aria-hidden="true" focusable="false">
        <defs>
          <pattern id="cork-hatch" width="4.2" height="4.2" patternUnits="userSpaceOnUse" patternTransform="rotate(42)">
            <line x1="0" y1="0" x2="0" y2="4.2" stroke="var(--eng)" strokeWidth="0.55" opacity="0.34" />
          </pattern>
        </defs>
        {/* Mitered wooden cork-board frame */}
        <g>
          <path d="M 32 928 L 32 62 L 248 62" fill="none" stroke="var(--eng)" strokeWidth={1.0} opacity={0.72} />
          <path d="M 32 928 L 32 62 L 248 62 L 248 78 L 48 78 L 48 928 Z" fill="var(--tone)" fillOpacity={0.58} />
          <path d="M 48 928 L 48 78 L 248 78" fill="none" stroke="var(--eng)" strokeWidth={0.85} opacity={0.75} />
          <path d="M 51 928 L 51 81 L 248 81" fill="none" stroke="var(--eng)" strokeWidth={0.4} opacity={0.32} />
          <line x1={38} y1={68} x2={38} y2={928} stroke="var(--eng)" strokeWidth={0.35} opacity={0.26} />
          <line x1={43} y1={73} x2={43} y2={928} stroke="var(--eng)" strokeWidth={0.35} opacity={0.22} />
          <line x1={38} y1={68} x2={248} y2={68} stroke="var(--eng)" strokeWidth={0.35} opacity={0.26} />
          <line x1={43} y1={73} x2={248} y2={73} stroke="var(--eng)" strokeWidth={0.35} opacity={0.22} />
          <line x1={32} y1={62} x2={48} y2={78} stroke="var(--eng)" strokeWidth={0.75} opacity={0.55} />
          {[
            [188, 70],
            [40, 224],
            [40, 356],
            [40, 488],
            [40, 620],
            [40, 752],
          ].map(([rx, ry], idx) => (
            <g key={idx}>
              <circle cx={rx} cy={ry} r={2.3} fill="var(--paper)" stroke="var(--eng)" strokeWidth={0.5} opacity={0.55} />
              <circle cx={rx} cy={ry} r={0.85} fill="var(--eng)" opacity={0.28} />
            </g>
          ))}
        </g>

        {/* Sheet 23 */}
        <g transform="translate(86 122) rotate(-1.6)">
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
          <line x1={12} y1={37} x2={72} y2={37} stroke="var(--eng)" strokeWidth={0.7} opacity={0.52} />
          <line x1={12} y1={53} x2={64} y2={53} stroke="var(--eng)" strokeWidth={0.7} opacity={0.52} />
          <line x1={12} y1={69} x2={82} y2={69} stroke="var(--eng)" strokeWidth={0.65} opacity={0.48} />
          {renderPin(66, 13, 'var(--accent)')}
        </g>

        {/* Sheet 22 */}
        <g transform="translate(106 312) rotate(3.2)">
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
          {renderPin(56, 12, 'var(--w-ochre)')}
        </g>

        {/* Perforated Ticket */}
        <g transform="translate(136 492) rotate(5.8)">
          <path d={ticketPath(72, 46)} transform="translate(4 5)" fill="url(#cork-hatch)" />
          <path d={ticketPath(72, 46)} fill="var(--paper)" stroke="var(--eng)" strokeWidth={0.8} />
          <line x1={5} y1={9} x2={67} y2={9} stroke="var(--eng)" strokeWidth={0.85} strokeDasharray="1.2 2.8" opacity={0.5} />
          <line x1={5} y1={14} x2={67} y2={14} stroke="var(--eng)" strokeWidth={0.45} opacity={0.42} />
          <line x1={8} y1={25} x2={58} y2={25} stroke="var(--eng)" strokeWidth={0.35} opacity={0.32} />
          {renderPin(34, 24, 'var(--w-teal)')}
        </g>

        {/* Sheet 19 */}
        <g transform="translate(64 510) rotate(-4.2)">
          <path d={curledSheetPath(98, 66, 11)} transform="translate(5 5)" fill="url(#cork-hatch)" />
          <path d={curledSheetPath(98, 66, 11)} fill="var(--paper)" stroke="var(--eng)" strokeWidth={0.9} />
          <path d={curledFlapPath(98, 66, 11)} fill="var(--tone)" stroke="var(--eng)" strokeWidth={0.65} />
          <text x={10} y={20} fontFamily="var(--display)" fontSize={12} fill="var(--eng)" opacity={0.46}>
            19
          </text>
          <line x1={10} y1={25} x2={88} y2={25} stroke="var(--eng)" strokeWidth={0.5} opacity={0.5} />
          <line x1={10} y1={37} x2={88} y2={37} stroke="var(--eng)" strokeWidth={0.35} opacity={0.32} />
          <line x1={10} y1={49} x2={72} y2={49} stroke="var(--eng)" strokeWidth={0.35} opacity={0.32} />
          {renderPin(49, 10, 'var(--w-clay)')}
        </g>

        {/* Sheet 18 */}
        <g transform="translate(80 638) rotate(1.4)">
          <rect x={5} y={6} width={116} height={142} fill="url(#cork-hatch)" />
          <rect x={0} y={0} width={116} height={142} fill="var(--paper)" stroke="var(--eng)" strokeWidth={0.9} />
          <text x={11} y={20} fontFamily="var(--display)" fontSize={12.5} fill="var(--eng)" opacity={0.48}>
            18
          </text>
          <line x1={10} y1={26} x2={106} y2={26} stroke="var(--eng)" strokeWidth={0.6} opacity={0.62} />
          {[40, 54, 68, 82, 96, 110, 124].map((y) => (
            <line key={y} x1={10} y1={y} x2={106} y2={y} stroke="var(--eng)" strokeWidth={0.35} opacity={0.32} />
          ))}
          <line x1={10} y1={37} x2={64} y2={37} stroke="var(--eng)" strokeWidth={0.65} opacity={0.48} />
          <line x1={10} y1={65} x2={76} y2={65} stroke="var(--eng)" strokeWidth={0.65} opacity={0.46} />
          {renderPin(58, 12, 'var(--w-teal)')}
        </g>
      </svg>
    );
  };

  return (
    <span className={wrapClass} aria-hidden="true">
      {renderSvg()}
    </span>
  );
}
