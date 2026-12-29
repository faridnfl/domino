import { useId } from 'react';
import type { PipStyle, PipValue } from '../game/types';

interface DominoFaceProps {
  firstVal: PipValue;
  secondVal: PipValue;
  orientation: 'horizontal' | 'vertical';
  pipStyle: PipStyle;
  /** Render width in px (long side = 2x short side) */
  width: number;
  height: number;
  highlighted?: boolean;
  selected?: boolean;
  dimmed?: boolean;
  isLastPlayed?: boolean;
  className?: string;
}

const PIP_COORDS: Record<PipValue, [number, number][]> = {
  0: [],
  1: [[50, 50]],
  2: [
    [25, 25],
    [75, 75],
  ],
  3: [
    [25, 25],
    [50, 50],
    [75, 75],
  ],
  4: [
    [25, 25],
    [75, 25],
    [25, 75],
    [75, 75],
  ],
  5: [
    [25, 25],
    [75, 25],
    [50, 50],
    [25, 75],
    [75, 75],
  ],
  6: [
    [25, 22],
    [75, 22],
    [25, 50],
    [75, 50],
    [25, 78],
    [75, 78],
  ],
};

function getPipColor(val: PipValue, style: PipStyle): string {
  if (style === 'merah') {
    return '#b91c1c';
  }
  // Classic bakelite style: deep charcoal with subtle red 1 & 4 for fast reading
  if (val === 1) return '#b91c1c';
  return '#1c2228';
}

function PipHalf({
  value,
  pipStyle,
  offsetX,
  offsetY,
}: {
  value: PipValue;
  pipStyle: PipStyle;
  offsetX: number;
  offsetY: number;
}) {
  const coords = PIP_COORDS[value];
  const color = getPipColor(value, pipStyle);
  const radius = value === 1 ? 11 : 8.8;

  return (
    <g transform={`translate(${offsetX}, ${offsetY})`}>
      {coords.map(([cx, cy], idx) => (
        <g key={idx}>
          {/* Subtle recessed pit highlight */}
          <circle cx={cx} cy={cy + 1.2} r={radius + 0.6} fill="rgba(255,255,255,0.65)" />
          <circle cx={cx} cy={cy} r={radius} fill={color} />
          <circle
            cx={cx - radius * 0.25}
            cy={cy - radius * 0.25}
            r={radius * 0.28}
            fill="rgba(255,255,255,0.18)"
          />
        </g>
      ))}
    </g>
  );
}

export function DominoFace({
  firstVal,
  secondVal,
  orientation,
  pipStyle,
  width,
  height,
  highlighted = false,
  selected = false,
  dimmed = false,
  isLastPlayed = false,
  className = '',
}: DominoFaceProps) {
  const gradId = useId();
  const isHoriz = orientation === 'horizontal';
  const vbW = isHoriz ? 200 : 100;
  const vbH = isHoriz ? 100 : 200;

  let ringClass = '';
  if (selected) {
    ringClass = 'ring-2 ring-amber-400 shadow-[0_0_0_4px_rgba(245,158,11,0.28),0_12px_20px_rgba(0,0,0,0.48)]';
  } else if (isLastPlayed) {
    ringClass = 'ring-2 ring-amber-400/90 shadow-[0_0_16px_rgba(245,158,11,0.35),0_6px_14px_rgba(0,0,0,0.45)]';
  } else if (highlighted) {
    ringClass = 'ring-2 ring-emerald-400/90 shadow-[0_10px_18px_rgba(0,0,0,0.42)]';
  } else {
    ringClass = 'shadow-[0_4px_10px_rgba(0,0,0,0.38)]';
  }

  return (
    <div
      style={{ width, height }}
      className={`relative rounded-[7px] transition-[transform,opacity,box-shadow] duration-150 select-none ${ringClass} ${
        dimmed ? 'opacity-45' : 'opacity-100'
      } ${className}`}
    >
      <svg
        viewBox={`0 0 ${vbW} ${vbH}`}
        className="w-full h-full block rounded-[7px]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fdfaf3" />
            <stop offset="55%" stopColor="#f5eedf" />
            <stop offset="100%" stopColor="#e5dbc6" />
          </linearGradient>
        </defs>

        {/* Tile ceramic body */}
        <rect
          x="1.5"
          y="1.5"
          width={vbW - 3}
          height={vbH - 3}
          rx="14"
          fill={`url(#${gradId})`}
          stroke="#c8bea9"
          strokeWidth="3"
        />

        {/* Subtle inner bevel */}
        <rect
          x="6"
          y="6"
          width={vbW - 12}
          height={vbH - 12}
          rx="10"
          fill="none"
          stroke="rgba(255,255,255,0.72)"
          strokeWidth="2"
        />

        {/* Divider line & brass rivet */}
        {isHoriz ? (
          <>
            <line
              x1="100"
              y1="14"
              x2="100"
              y2="86"
              stroke="#5c5346"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <circle cx="100" cy="50" r="4.5" fill="#c9973e" stroke="#6d4f1b" strokeWidth="1.5" />
          </>
        ) : (
          <>
            <line
              x1="14"
              y1="100"
              x2="86"
              y2="100"
              stroke="#5c5346"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <circle cx="50" cy="100" r="4.5" fill="#c9973e" stroke="#6d4f1b" strokeWidth="1.5" />
          </>
        )}

        {/* Pips */}
        <PipHalf value={firstVal} pipStyle={pipStyle} offsetX={0} offsetY={0} />
        <PipHalf
          value={secondVal}
          pipStyle={pipStyle}
          offsetX={isHoriz ? 100 : 0}
          offsetY={isHoriz ? 0 : 100}
        />
      </svg>
    </div>
  );
}

export function DominoBack({
  width,
  height,
  orientation = 'vertical',
}: {
  width: number;
  height: number;
  orientation?: 'horizontal' | 'vertical';
}) {
  return (
    <div
      style={{ width, height }}
      className="rounded-[5px] bg-gradient-to-br from-[#6e2420] via-[#511916] to-[#340f0d] border border-[#9e473f]/55 shadow-[0_3px_6px_rgba(0,0,0,0.45)] flex items-center justify-center shrink-0"
      aria-hidden="true"
    >
      <div
        className={`rounded-[2px] border border-amber-300/30 ${
          orientation === 'vertical' ? 'w-[62%] h-[78%]' : 'w-[78%] h-[62%]'
        }`}
      />
    </div>
  );
}
