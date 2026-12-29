import { useEffect, useMemo, useRef, useState } from 'react';
import { computeBoardLayout } from '../game/layout';
import type { PipStyle, PipValue, PlacedTile, Side } from '../game/types';
import { DominoFace } from './DominoTile';

interface BoardChainProps {
  board: PlacedTile[];
  leftEnd: PipValue | null;
  rightEnd: PipValue | null;
  pipStyle: PipStyle;
  lastPlayedOrder: number | null;
  /** Sides highlighted for interactive click-to-place when a player selects a tile */
  activeTargetSides: Side[];
  onPlaceOnSide: (side: Side) => void;
  showEmptyHint: boolean;
  mustPlaySixSix: boolean;
  isHumanTurn: boolean;
}

export function BoardChain({
  board,
  leftEnd,
  rightEnd,
  pipStyle,
  lastPlayedOrder,
  activeTargetSides,
  onPlaceOnSide,
  showEmptyHint,
  mustPlaySixSix,
  isHumanTurn,
}: BoardChainProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 800, height: 420 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      setSize({
        width: Math.max(260, el.clientWidth),
        height: Math.max(180, el.clientHeight),
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const layout = useMemo(
    () => computeBoardLayout(board, leftEnd, rightEnd),
    [board, leftEnd, rightEnd]
  );

  // Compute crisp pixel unit so the entire chain fits with comfortable padding
  const pxPerUnit = useMemo(() => {
    const padX = 28;
    const padY = 24;
    const availW = Math.max(180, size.width - padX);
    const availH = Math.max(140, size.height - padY);
    const fitW = availW / layout.bounds.width;
    const fitH = availH / layout.bounds.height;
    return Math.max(18, Math.min(54, fitW, fitH));
  }, [size.width, size.height, layout.bounds.width, layout.bounds.height]);

  const centerLogicalX = (layout.bounds.minX + layout.bounds.maxX) / 2;
  const centerLogicalY = (layout.bounds.minY + layout.bounds.maxY) / 2;

  const toScreen = (lx: number, ly: number) => ({
    x: size.width / 2 + (lx - centerLogicalX) * pxPerUnit,
    y: size.height / 2 + (ly - centerLogicalY) * pxPerUnit,
  });

  if (board.length === 0) {
    return (
      <div
        ref={containerRef}
        className="relative w-full h-full flex items-center justify-center"
      >
        <div className="text-center px-6 py-4 rounded-xl border border-amber-200/15 bg-black/15">
          <p className="font-display text-lg sm:text-xl text-amber-100/90">
            {showEmptyHint
              ? mustPlaySixSix
                ? 'Giliranmu membuka meja dengan Balak 6'
                : 'Giliranmu meletakkan kartu pertama'
              : 'Menunggu pembukaan ronde...'}
          </p>
          {showEmptyHint && (
            <p className="text-xs sm:text-sm text-emerald-100/70 mt-1">
              {mustPlaySixSix
                ? 'Pilih kartu 6 | 6 di tanganmu untuk memulai.'
                : 'Pilih salah satu kartu di tanganmu.'}
            </p>
          )}
        </div>
      </div>
    );
  }

  const ghosts = [
    layout.leftGhost,
    layout.rightGhost,
  ].filter((g): g is NonNullable<typeof g> => g !== null);

  return (
    <div ref={containerRef} className="relative w-full h-full overflow-hidden">
      {/* Subtle table center medallion ornament */}
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[56%] max-w-[420px] aspect-[16/9] rounded-full border border-amber-300/10"
        aria-hidden="true"
      />

      {/* Placed Domino Tiles */}
      {layout.tiles.map((pt) => {
        const pos = toScreen(pt.cx, pt.cy);
        const w = pt.width * pxPerUnit;
        const h = pt.height * pxPerUnit;
        const isLast = lastPlayedOrder !== null && pt.placed.order === lastPlayedOrder;

        return (
          <div
            key={pt.placed.tile.id}
            style={{
              left: pos.x - w / 2,
              top: pos.y - h / 2,
              width: w,
              height: h,
            }}
            className={`absolute transition-[left,top,width,height] duration-200 ease-out ${
              isLast ? 'animate-tile-pop z-10' : 'z-0'
            }`}
          >
            <DominoFace
              firstVal={pt.firstVal}
              secondVal={pt.secondVal}
              orientation={pt.orientation}
              pipStyle={pipStyle}
              width={w}
              height={h}
              isLastPlayed={isLast}
            />
          </div>
        );
      })}

      {/* Open-End Indicators / Clickable Drop Slots */}
      {ghosts.map((ghost) => {
        const isClickable = activeTargetSides.includes(ghost.side);
        const pos = toScreen(ghost.cx, ghost.cy);
        const w = ghost.width * pxPerUnit;
        const h = ghost.height * pxPerUnit;

        if (!isClickable) {
          // Subtle quiet open-end number cue only when it's human turn so player sees both ends clearly
          if (!isHumanTurn) return null;
          return (
            <div
              key={`hint-${ghost.side}`}
              style={{
                left: pos.x - Math.max(26, pxPerUnit * 0.6) / 2,
                top: pos.y - Math.max(26, pxPerUnit * 0.6) / 2,
                width: Math.max(26, pxPerUnit * 0.6),
                height: Math.max(26, pxPerUnit * 0.6),
              }}
              className="pointer-events-none absolute flex items-center justify-center rounded-md border border-dashed border-amber-200/35 bg-black/25 text-amber-100/85 text-xs font-semibold tabular-nums transition-all duration-200"
              title={`Ujung ${ghost.side === 'left' ? 'kiri' : 'kanan'}: butuh ${ghost.expectedVal}`}
            >
              {ghost.expectedVal}
            </div>
          );
        }

        return (
          <button
            key={`target-${ghost.side}`}
            type="button"
            onClick={() => onPlaceOnSide(ghost.side)}
            style={{
              left: pos.x - w / 2,
              top: pos.y - h / 2,
              width: Math.max(40, w),
              height: Math.max(40, h),
            }}
            className="absolute z-20 flex items-center justify-center rounded-[7px] border-2 border-dashed border-amber-300 bg-amber-400/25 hover:bg-amber-400/40 text-amber-50 font-semibold shadow-[0_0_20px_rgba(251,191,36,0.38)] transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            aria-label={`Letakkan kartu di ujung ${ghost.side === 'left' ? 'kiri' : 'kanan'} (nilai ${ghost.expectedVal})`}
          >
            <span className="text-[11px] sm:text-xs font-semibold tracking-tight px-1.5 py-0.5 rounded bg-[#0c2e22]/90 text-amber-200 whitespace-nowrap tabular-nums">
              {ghost.side === 'left' ? 'Kiri' : 'Kanan'} · {ghost.expectedVal}
            </span>
          </button>
        );
      })}
    </div>
  );
}
