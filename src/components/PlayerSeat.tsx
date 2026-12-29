import { useState } from 'react';
import type { Player } from '../game/types';
import { DominoBack } from './DominoTile';

interface PlayerSeatProps {
  player: Player;
  isActive: boolean;
  layout: 'left' | 'top' | 'right';
  tileCountOverride?: number;
  statusNote?: string;
  teamTag?: string;
}

export function PlayerSeat({
  player,
  isActive,
  layout,
  tileCountOverride,
  statusNote,
  teamTag,
}: PlayerSeatProps) {
  const [imgError, setImgError] = useState(false);

  const isHorizontalBar = layout === 'top';
  const tileCount = tileCountOverride ?? player.hand.length;
  const maxShownBacks = 7;

  return (
    <div
      className={`flex items-center gap-2.5 px-3 py-2 rounded-xl transition-all duration-200 ${
        isHorizontalBar ? 'flex-row' : 'flex-col text-center'
      } ${
        isActive
          ? 'bg-[#0a2b20]/90 ring-2 ring-amber-400 shadow-[0_8px_24px_rgba(0,0,0,0.45)]'
          : 'bg-[#082219]/70 ring-1 ring-white/10'
      }`}
    >
      {/* Avatar with fallback */}
      <div
        className={`relative shrink-0 w-10 h-10 sm:w-11 sm:h-11 rounded-full overflow-hidden ring-2 ${
          isActive ? 'ring-amber-400' : 'ring-amber-200/20'
        } bg-[#184435] flex items-center justify-center`}
      >
        {player.avatar && !imgError ? (
          <img
            src={player.avatar}
            alt={player.name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className={`w-full h-full object-cover object-top ${
              player.name === 'Pak Budi' ? 'scale-[1.28]' : 'scale-[1.06]'
            }`}
          />
        ) : (
          <span className="text-xs font-semibold text-amber-100">
            {player.initials}
          </span>
        )}
      </div>

      {/* Name, count & state */}
      <div className={`min-w-0 ${isHorizontalBar ? 'text-left' : 'text-center'}`}>
        <div className="flex items-center gap-1.5 justify-center md:justify-start">
          <span className="text-xs sm:text-sm font-semibold text-[#f7f2e8] truncate max-w-[106px]">
            {player.name}
          </span>
        </div>
        {teamTag && (
          <p className="text-[10px] font-medium text-amber-200/85 mt-0.5 whitespace-nowrap">
            {teamTag}
          </p>
        )}
        <div className="flex items-center gap-1.5 text-[11px] text-emerald-100/75 tabular-nums justify-center md:justify-start">
          <span>{tileCount} kartu</span>
          <span aria-hidden="true">·</span>
          <span>{player.score} poin</span>
        </div>
        {statusNote ? (
          <p className="text-[11px] font-medium text-red-200/90 mt-0.5 whitespace-nowrap">
            {statusNote}
          </p>
        ) : isActive ? (
          <p className="text-[11px] font-semibold text-amber-300 mt-0.5 whitespace-nowrap">
            Sedang jalan
          </p>
        ) : player.lastAction ? (
          <p className="text-[11px] text-emerald-100/65 mt-0.5 truncate max-w-[116px]">
            {player.lastAction}
          </p>
        ) : null}
      </div>

      {/* Mini hidden tiles */}
      <div
        className={`hidden sm:flex items-center ${
          isHorizontalBar ? 'flex-row -space-x-1.5 ml-1' : 'flex-col -space-y-2 mt-0.5'
        }`}
        aria-label={`${tileCount} kartu tersisa`}
      >
        {Array.from({ length: Math.min(tileCount, maxShownBacks) }).map((_, i) => (
          <DominoBack
            key={i}
            orientation={isHorizontalBar ? 'vertical' : 'horizontal'}
            width={isHorizontalBar ? 14 : 26}
            height={isHorizontalBar ? 26 : 14}
          />
        ))}
      </div>
    </div>
  );
}
