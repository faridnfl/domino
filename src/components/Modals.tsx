import { RotateCcw, X } from 'lucide-react';
import type { PipStyle, RoundResult, StoredStats } from '../game/types';
import { DominoFace } from './DominoTile';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

export function RulesModal({ open, onClose }: RulesModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Aturan Main Gaple"
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-[#0d2e22] border border-amber-200/20 p-6 shadow-2xl animate-modal-rise text-[#f5f0e6]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
          <h2 className="font-display text-2xl font-bold text-[#faf5ea]">
            Aturan Main
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-emerald-100/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Tutup aturan main"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-sm text-emerald-50/85 leading-relaxed">
          <div>
            <h3 className="font-semibold text-amber-300 mb-1">
              1. Pilihan Mode: Sendiri & Partner
            </h3>
            <p>
              <strong className="text-white">Sendiri:</strong> 4 pemain bermain perorangan
              mengejar poin masing-masing. <strong className="text-white">Partner:</strong>{' '}
              berpasangan 2 vs 2 duduk berhadapan (Tim A kursi 1 & 3, Tim B kursi 2 & 4);
              kemenangan dan total mata saat buntu dihitung per tim.
            </p>
          </div>

          <div>
            <h3 className="font-semibold text-amber-300 mb-1">
              2. Pembuka Ronde & Kocok Ulang
            </h3>
            <p>
              Ronde pertama dibuka oleh pemegang{' '}
              <strong className="text-white">Balak 6 (6 | 6)</strong>. Pada ronde berikutnya,
              pemenang ronde sebelumnya jalan duluan dengan kartu bebas. Jika ada pemain mendapat{' '}
              <strong className="text-white">5 balak atau lebih</strong> saat pembagian awal,
              kartu otomatis <strong className="text-white">gocok ulang</strong>.
            </p>
          </div>

          <div>
            <h3 className="font-semibold text-amber-300 mb-1">
              3. Poin Kemenangan & Kandang
            </h3>
            <p>
              <strong className="text-white">Domi Biasa (1)</strong> ·{' '}
              <strong className="text-white">Domi Balak (2)</strong> ·{' '}
              <strong className="text-white">Ceki (3)</strong> ·{' '}
              <strong className="text-white">Ceki Palang (4)</strong> ·{' '}
              <strong className="text-white">Apollo (5)</strong>. Saat permainan buntu
              (palang), hanya sisa mata <strong className="text-white">pemain yang menutup meja</strong>{' '}
              yang dibandingkan langsung dengan tiap lawan (tidak dijumlah dengan partner). Jika
              ada lawan yang matanya lebih kecil, lawan itu <strong className="text-white">menangkap (makan)</strong>,
              menang 2 poin, dan jalan duluan di ronde berikutnya. Jika aman, penutup palang menang
              1 poin. Tanpa batas waktu berpikir.
            </p>
          </div>

          <div className="pt-3 border-t border-white/10 text-xs text-emerald-100/70">
            Pintasan keyboard: tombol <span className="text-white font-semibold">1–9</span>{' '}
            memilih kartu, <span className="text-white font-semibold">Spasi</span> atau{' '}
            <span className="text-white font-semibold">L</span> untuk lewat.
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-amber-400 text-[#1b1408] text-sm font-semibold hover:bg-amber-300 transition-colors cursor-pointer"
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
}

interface StatsModalProps {
  open: boolean;
  stats: StoredStats;
  onReset: () => void;
  onClose: () => void;
}

export function StatsModal({ open, stats, onReset, onClose }: StatsModalProps) {
  if (!open) return null;

  const winRate =
    stats.roundsPlayed > 0
      ? Math.round((stats.roundsWon / stats.roundsPlayed) * 100)
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Statistik Permainan"
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#0d2e22] border border-amber-200/20 p-6 shadow-2xl animate-modal-rise text-[#f5f0e6]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
          <h2 className="font-display text-2xl font-bold text-[#faf5ea]">
            Statistik
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-emerald-100/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Tutup statistik"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-4 tabular-nums">
          <div className="p-4 rounded-xl bg-black/20 border border-white/10">
            <p className="text-xs text-emerald-100/70">Menang / Ronde</p>
            <p className="text-2xl font-bold text-amber-300 mt-1">
              {stats.roundsWon} / {stats.roundsPlayed}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-black/20 border border-white/10">
            <p className="text-xs text-emerald-100/70">Persentase Menang</p>
            <p className="text-2xl font-bold text-[#faf5ea] mt-1">{winRate}%</p>
          </div>
          <div className="p-4 rounded-xl bg-black/20 border border-white/10">
            <p className="text-xs text-emerald-100/70">Total Poin</p>
            <p className="text-2xl font-bold text-[#faf5ea] mt-1">
              {stats.totalScore}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-black/20 border border-white/10">
            <p className="text-xs text-emerald-100/70">Rekor Ronde</p>
            <p className="text-2xl font-bold text-[#faf5ea] mt-1">
              {stats.bestRoundScore}
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between text-xs text-emerald-100/70 tabular-nums pt-3 border-t border-white/10">
          <span>
            Beruntun saat ini: {stats.currentStreak} · Terbaik: {stats.bestStreak}
          </span>
          <span>Seri: {stats.roundsDrawn}</span>
        </div>

        <div className="mt-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-emerald-100/70 hover:text-red-200 hover:bg-red-500/10 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Statistik
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-amber-400 text-[#1b1408] text-sm font-semibold hover:bg-amber-300 transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}

interface RoundSummaryModalProps {
  result: RoundResult | null;
  roundNumber: number;
  pipStyle: PipStyle;
  humanSeatIndex?: number;
  isOnline?: boolean;
  isHost?: boolean;
  onNextRound: () => void;
  onReturnLobby?: () => void;
  onBackToMenu: () => void;
}

export function RoundSummaryModal({
  result,
  roundNumber,
  pipStyle,
  humanSeatIndex = 0,
  isOnline = false,
  isHost = true,
  onNextRound,
  onReturnLobby,
  onBackToMenu,
}: RoundSummaryModalProps) {
  if (!result) return null;

  const humanWon = result.winnerIds.includes(humanSeatIndex);
  const isTeamResult = result.winningTeam !== undefined;
  const isDraw = isTeamResult
    ? result.winningTeam === null
    : result.winnerIds.length > 1 && humanWon;

  const heading = isDraw
    ? 'Hasil Seri'
    : humanWon
      ? isTeamResult
        ? 'Tim Kamu Menang!'
        : 'Kamu Menang!'
      : 'Ronde Selesai';

  const nextStarterName =
    result.nextStarterId !== null && result.nextStarterId !== undefined
      ? result.playerBreakdown.find((p) => p.playerId === result.nextStarterId)?.name
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Ringkasan Ronde"
    >
      <div className="w-full max-w-xl rounded-2xl bg-[#0d2e22] border border-amber-200/25 p-6 shadow-2xl animate-modal-rise text-[#f5f0e6]">
        <div className="text-center pb-4 border-b border-white/10">
          <p className="text-xs font-medium text-amber-300 tabular-nums">
            Ronde {roundNumber} · {result.winTypeLabel ?? (result.reason === 'deadlock' ? 'Permainan Buntu' : 'Kartu Habis')}
          </p>
          <h2 className="font-display text-3xl font-bold text-[#faf5ea] mt-1">
            {heading}
          </h2>
          <p className="text-sm text-emerald-100/80 mt-1.5">{result.summaryText}</p>
          {result.pointsAwarded > 0 && (
            <p className="text-sm font-semibold text-amber-300 mt-1 tabular-nums">
              +{result.pointsAwarded} poin untuk {isTeamResult ? 'tim pemenang' : 'pemenang'}
            </p>
          )}
          {nextStarterName && (
            <p className="text-xs text-emerald-100/70 mt-1">
              Pembuka ronde berikut (bebas kartu):{' '}
              <strong className="text-amber-200">{nextStarterName}</strong>
            </p>
          )}
        </div>

        {/* Breakdown of every player's remaining tiles */}
        <div className="mt-4 divide-y divide-white/10">
          {result.playerBreakdown
            .slice()
            .sort((a, b) => (a.isWinner === b.isWinner ? a.pips - b.pips : a.isWinner ? -1 : 1))
            .map((entry) => (
              <div
                key={entry.playerId}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                  <span
                    className={`text-sm font-semibold ${
                      entry.isWinner ? 'text-amber-300' : 'text-[#f5f0e6]'
                    }`}
                  >
                    {entry.name}
                    {entry.playerId === humanSeatIndex &&
                    entry.name !== 'Kamu' &&
                    !entry.name.includes('(Kamu)')
                      ? ' (Kamu)'
                      : ''}
                  </span>
                  {entry.teamIndex !== undefined && (
                    <span className="text-xs text-emerald-100/65">
                      · {entry.teamIndex === 0 ? 'Tim A' : 'Tim B'}
                    </span>
                  )}
                  {entry.isCatcher && (
                    <span className="text-xs text-amber-200 font-medium">
                      · Menangkap
                    </span>
                  )}
                  {entry.isCloser && !entry.isKandang && (
                    <span className="text-xs text-emerald-200 font-medium">
                      · Penutup Palang
                    </span>
                  )}
                  {entry.isWinner && !entry.isCatcher && (
                    <span className="text-xs text-amber-200/90 font-medium">
                      · Pemenang
                    </span>
                  )}
                  {entry.isKandang && (
                    <span className="text-xs text-red-300 font-medium">
                      · Kena Kandang
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  {entry.tilesLeft.length > 0 ? (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {entry.tilesLeft.map((tile) => (
                        <DominoFace
                          key={tile.id}
                          firstVal={tile.a}
                          secondVal={tile.b}
                          orientation="horizontal"
                          pipStyle={pipStyle}
                          width={38}
                          height={19}
                        />
                      ))}
                    </div>
                  ) : (
                    <span className="text-xs text-emerald-300 font-medium">
                      Habis (0 mata)
                    </span>
                  )}

                  <span className="text-xs font-semibold tabular-nums text-emerald-100/80 min-w-[48px] text-right">
                    {entry.pips} mata
                  </span>
                </div>
              </div>
            ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
          {isOnline && !isHost ? (
            <>
              <span className="text-xs text-amber-200/85 mr-auto">
                Menunggu host memulai ronde berikutnya...
              </span>
              <button
                type="button"
                onClick={onBackToMenu}
                className="px-4 py-2.5 rounded-lg border border-white/15 bg-black/25 text-emerald-50 text-sm font-medium hover:bg-black/40 transition-colors cursor-pointer"
              >
                Keluar Meja
              </button>
            </>
          ) : (
            <>
              {isOnline && onReturnLobby && (
                <button
                  type="button"
                  onClick={onReturnLobby}
                  className="px-4 py-2.5 rounded-lg border border-white/15 bg-black/25 text-emerald-50 text-sm font-medium hover:bg-black/40 transition-colors cursor-pointer"
                >
                  Kembali ke Lobi
                </button>
              )}
              <button
                type="button"
                onClick={onBackToMenu}
                className="px-4 py-2.5 rounded-lg border border-white/15 bg-black/25 text-emerald-50 text-sm font-medium hover:bg-black/40 transition-colors cursor-pointer"
              >
                {isOnline ? 'Keluar Meja' : 'Kembali ke Menu'}
              </button>
              <button
                type="button"
                onClick={onNextRound}
                className="px-6 py-2.5 rounded-lg bg-amber-400 text-[#1b1408] text-sm font-semibold hover:bg-amber-300 transition-colors cursor-pointer"
              >
                Ronde Berikutnya
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
