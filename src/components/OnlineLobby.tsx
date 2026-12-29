import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Link2,
  Play,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import feltBg from '/src/assets/images/gaple_table_felt_1798526834735.jpg';
import type { OnlineRoomSnapshot } from '../game/roomProtocol';

interface OnlineLobbyProps {
  snapshot: OnlineRoomSnapshot;
  muted: boolean;
  connectionStatus: 'idle' | 'connecting' | 'connected' | 'reconnecting';
  onToggleMute: () => void;
  onStartGame: () => void;
  onLeave: () => void;
}

export function OnlineLobby({
  snapshot,
  muted,
  connectionStatus,
  onToggleMute,
  onStartGame,
  onLeave,
}: OnlineLobbyProps) {
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const maxSeats = snapshot.mode === 'draw2' ? 2 : 4;

  const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(
    snapshot.roomCode
  )}`;

  const copyText = async (text: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      window.setTimeout(() => setCopiedType(null), 1800);
    } catch {
      setCopiedType(type);
      window.setTimeout(() => setCopiedType(null), 1800);
    }
  };

  const occupiedMap = new Map(snapshot.seats.map((s) => [s.seatIndex, s]));
  const seatSlots = Array.from({ length: maxSeats }, (_, idx) => occupiedMap.get(idx) ?? null);
  const humanCount = snapshot.seats.filter((s) => !s.isBot).length;

  return (
    <div
      className="min-h-screen w-full flex flex-col"
      style={{
        backgroundImage: `linear-gradient(180deg, rgba(7,26,19,0.9) 0%, rgba(7,26,19,0.82) 55%, rgba(5,19,14,0.96) 100%), url(${feltBg})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <header className="w-full max-w-5xl mx-auto flex items-center justify-between gap-4 px-6 py-4 border-b border-amber-100/10">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onLeave}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-medium text-emerald-100/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Keluar</span>
          </button>
          <span className="font-display text-lg sm:text-xl font-bold text-[#faf5ea] whitespace-nowrap">
            Domino
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-emerald-100/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
          aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          <span className="hidden sm:inline">{muted ? 'Suara Mati' : 'Suara Hidup'}</span>
        </button>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-6 py-8 sm:py-12 flex flex-col justify-center">
        <div className="rounded-2xl table-wood-frame p-2.5">
          <div className="rounded-xl bg-[#0b2b20]/95 border border-amber-200/15 p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-5 pb-6 border-b border-white/10">
              <div>
                <p className="text-xs font-medium text-amber-300/90 tabular-nums">
                  Ruang Tunggu Online · {snapshot.mode === 'sulsel_team' ? 'Partner' : 'Sendiri'} · Bot{' '}
                  {snapshot.difficulty}
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#faf5ea] mt-1.5">
                  Ajak teman masuk meja
                </h1>
                <p className="text-sm text-emerald-100/75 mt-2">
                  {snapshot.mode === 'sulsel_team'
                    ? 'Kursi 1 & 3 berpasangan (Tim A), Kursi 2 & 4 berpasangan (Tim B). Kursi kosong diisi bot saat mulai.'
                    : 'Bagikan kode meja atau link undangan ke temanmu lewat WhatsApp atau browser. Kursi kosong otomatis diisi bot saat mulai.'}
                </p>
              </div>

              <div className="shrink-0 text-left sm:text-right">
                <p className="text-xs text-emerald-100/65 mb-1">Kode Meja</p>
                <p className="font-mono text-3xl sm:text-4xl font-bold tracking-[0.2em] text-amber-300 tabular-nums">
                  {snapshot.roomCode}
                </p>
                <div className="mt-2.5 flex items-center sm:justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => copyText(snapshot.roomCode, 'code')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-[#faf5ea] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {copiedType === 'code' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-300" />
                        Tersalin
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Salin Kode
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(inviteUrl, 'link')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/35 text-xs font-semibold text-amber-200 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {copiedType === 'link' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-300" />
                        Link Tersalin
                      </>
                    ) : (
                      <>
                        <Link2 className="w-3.5 h-3.5" />
                        Salin Link
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Seats Grid */}
            <div className="mt-6">
              <div className="flex items-center justify-between text-xs text-emerald-100/75 mb-3 tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  {humanCount} dari {maxSeats} pemain bergabung
                </span>
                {connectionStatus === 'reconnecting' && (
                  <span className="text-amber-300 font-medium">Menyambung ulang...</span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {seatSlots.map((seat, idx) => {
                  const isYou = seat?.seatIndex === snapshot.yourSeatIndex;
                  const teamLabel =
                    snapshot.mode === 'sulsel_team'
                      ? idx % 2 === 0
                        ? 'Tim A'
                        : 'Tim B'
                      : null;
                  return (
                    <div
                      key={idx}
                      className={`p-4 rounded-xl flex items-center gap-3.5 ${
                        seat
                          ? isYou
                            ? 'bg-emerald-900/45 border border-amber-300/50'
                            : 'bg-black/25 border border-white/15'
                          : 'bg-black/15 border border-dashed border-white/15'
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                          seat
                            ? 'bg-amber-400/20 text-amber-200 border border-amber-300/40'
                            : 'bg-white/5 text-emerald-100/40 border border-white/10'
                        }`}
                      >
                        {seat ? seat.initials : idx + 1}
                      </div>

                      <div className="min-w-0 flex-1">
                        {seat ? (
                          <>
                            <p className="text-sm font-semibold text-[#faf5ea] truncate">
                              {seat.name}
                              {isYou ? ' (Kamu)' : ''}
                            </p>
                            <p className="text-xs text-emerald-100/70">
                              {teamLabel ? `${teamLabel} · ` : ''}
                              {seat.isHost ? 'Host meja' : 'Pemain'} ·{' '}
                              {seat.isConnected ? 'Siap' : 'Terputus'}
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="text-sm font-medium text-emerald-100/55">
                              Kursi {idx + 1} kosong{teamLabel ? ` · ${teamLabel}` : ''}
                            </p>
                            <p className="text-xs text-emerald-100/40">
                              Diisi Bot AI saat mulai
                            </p>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="mt-7 pt-5 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {snapshot.isHost ? (
                <>
                  <p className="text-xs text-emerald-100/70">
                    Bisa langsung mulai sekarang atau tunggu teman lain bergabung.
                  </p>
                  <button
                    type="button"
                    onClick={onStartGame}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-amber-400 text-[#1b1408] text-sm font-semibold hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap shadow-md"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Mulai Permainan
                  </button>
                </>
              ) : (
                <p className="text-sm text-amber-200/90 font-medium">
                  Menunggu host memulai permainan...
                </p>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
