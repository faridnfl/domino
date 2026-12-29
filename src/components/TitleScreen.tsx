import { useState } from 'react';
import { Play, Users, Volume2, VolumeX } from 'lucide-react';
import heroImage from '/src/assets/images/hero_domino_showcase_1798526836318.jpg';
import feltBg from '/src/assets/images/gaple_table_felt_1798526834735.jpg';
import type { Difficulty, GameMode } from '../game/types';

export type PlayTab = 'solo' | 'create' | 'join';

interface TitleScreenProps {
  mode: GameMode;
  difficulty: Difficulty;
  muted: boolean;
  initialTab?: PlayTab;
  initialRoomCode?: string;
  initialName?: string;
  onlineError?: string | null;
  connecting?: boolean;
  onModeChange: (mode: GameMode) => void;
  onDifficultyChange: (diff: Difficulty) => void;
  onToggleMute: () => void;
  onStartSolo: () => void;
  onCreateOnline: (playerName: string) => void;
  onJoinOnline: (playerName: string, roomCode: string) => void;
  onClearError: () => void;
}

export function TitleScreen({
  mode,
  difficulty,
  muted,
  initialTab = 'solo',
  initialRoomCode = '',
  initialName = '',
  onlineError = null,
  connecting = false,
  onModeChange,
  onDifficultyChange,
  onToggleMute,
  onStartSolo,
  onCreateOnline,
  onJoinOnline,
  onClearError,
}: TitleScreenProps) {
  const [heroError, setHeroError] = useState(false);
  const [tab, setTab] = useState<PlayTab>(initialRoomCode ? 'join' : initialTab);
  const [playerName, setPlayerName] = useState(initialName);
  const [roomCode, setRoomCode] = useState(initialRoomCode);

  const handleTabChange = (next: PlayTab) => {
    setTab(next);
    onClearError();
  };

  const handleSubmit = () => {
    if (tab === 'solo') {
      onStartSolo();
    } else if (tab === 'create') {
      onCreateOnline(playerName.trim() || 'Host');
    } else {
      onJoinOnline(playerName.trim() || 'Teman', roomCode.trim().toUpperCase());
    }
  };

  return (
    <div
      className="min-h-screen w-full flex flex-col relative overflow-x-hidden"
      style={{
        backgroundImage: `linear-gradient(180deg, rgba(7,26,19,0.88) 0%, rgba(7,26,19,0.78) 55%, rgba(5,19,14,0.95) 100%), url(${feltBg})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      {/* Top Bar Contract: Brand | Nav links | Primary Action */}
      <header className="w-full max-w-6xl mx-auto flex items-center justify-between gap-6 px-6 py-5 border-b border-amber-100/10">
        <span className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#f7f2e8] whitespace-nowrap shrink-0">
          Domino
        </span>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-emerald-100/80">
          <button
            type="button"
            onClick={onToggleMute}
            className="hover:text-amber-200 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>{muted ? 'Suara Mati' : 'Suara Hidup'}</span>
          </button>
        </nav>

        <button
          type="button"
          onClick={onStartSolo}
          className="px-4 py-2 text-sm font-semibold rounded-lg bg-amber-400 text-[#1b1408] hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
        >
          Main Sekarang
        </button>
      </header>

      {/* Main Hero Split */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-8 lg:py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
        {/* Left: Title & Controls */}
        <div className="lg:col-span-6 flex flex-col justify-center">
          <p className="text-xs sm:text-sm font-medium text-amber-300/90 mb-3">
            Offline &amp; Online
          </p>

          <h1
            className="font-display text-4xl sm:text-5xl font-bold leading-[1.1] tracking-tight text-[#faf5ea]"
            style={{ textWrap: 'balance' }}
          >
            Main Domino
          </h1>

          <p className="mt-3.5 text-base text-emerald-50/80 leading-relaxed max-w-xl">
            Main lawan AI atau mabar bareng teman lewat kode meja.
          </p>

          {/* Play Type Switcher */}
          <div className="mt-6">
            <div className="inline-flex flex-wrap p-1 rounded-lg bg-black/35 border border-white/10 gap-1">
              <button
                type="button"
                onClick={() => handleTabChange('solo')}
                className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'solo'
                    ? 'bg-amber-400 text-[#1b1408] shadow-sm'
                    : 'text-emerald-50/80 hover:text-white'
                }`}
              >
                Main Sendiri
              </button>
              <button
                type="button"
                onClick={() => handleTabChange('create')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'create'
                    ? 'bg-amber-400 text-[#1b1408] shadow-sm'
                    : 'text-emerald-50/80 hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Buat Meja Online
              </button>
              <button
                type="button"
                onClick={() => handleTabChange('join')}
                className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'join'
                    ? 'bg-amber-400 text-[#1b1408] shadow-sm'
                    : 'text-emerald-50/80 hover:text-white'
                }`}
              >
                Gabung Meja
              </button>
            </div>
          </div>

          {/* Online Name / Room Code Fields */}
          {tab !== 'solo' && (
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg">
              <div>
                <label
                  htmlFor="online-name"
                  className="block text-xs font-semibold text-emerald-100/80 mb-1.5"
                >
                  Nama Panggilan
                </label>
                <input
                  id="online-name"
                  type="text"
                  maxLength={18}
                  value={playerName}
                  onChange={(e) => {
                    setPlayerName(e.target.value);
                    if (onlineError) onClearError();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSubmit();
                  }}
                  placeholder="Misal: Budi"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-black/35 border border-white/15 text-sm text-[#faf5ea] placeholder:text-emerald-100/40 focus:outline-none focus:border-amber-300"
                />
              </div>

              {tab === 'join' && (
                <div>
                  <label
                    htmlFor="online-code"
                    className="block text-xs font-semibold text-emerald-100/80 mb-1.5"
                  >
                    Kode Meja
                  </label>
                  <input
                    id="online-code"
                    type="text"
                    maxLength={8}
                    value={roomCode}
                    onChange={(e) => {
                      setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                      if (onlineError) onClearError();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSubmit();
                    }}
                    placeholder="Contoh: AB47K"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-black/35 border border-white/15 text-sm font-mono uppercase tracking-[0.18em] text-amber-200 placeholder:text-emerald-100/40 placeholder:tracking-normal placeholder:font-sans focus:outline-none focus:border-amber-300"
                  />
                </div>
              )}
            </div>
          )}

          {/* Mode / Difficulty / Pip Settings (always visible for solo & create) */}
          <div className="mt-5 space-y-4">
            {tab !== 'join' && (
              <div>
                <label className="block text-xs font-semibold text-emerald-100/75 mb-1.5">
                  Mode Permainan
                </label>
                <div className="inline-flex p-1 rounded-lg bg-black/30 border border-white/10">
                  {(
                    [
                      { id: 'sulsel_solo', label: 'Sendiri' },
                      { id: 'sulsel_team', label: 'Partner' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onModeChange(item.id)}
                      className={`px-4 py-1.5 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        mode === item.id
                          ? 'bg-[#f5eedf] text-[#1a221e]'
                          : 'text-emerald-50/75 hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-5">
              {tab !== 'join' && (
                <div>
                  <label className="block text-xs font-semibold text-emerald-100/75 mb-1.5">
                    {tab === 'create' ? 'Tingkat Bot Pengisi' : 'Tingkat Lawan'}
                  </label>
                  <div className="inline-flex p-1 rounded-lg bg-black/30 border border-white/10">
                    {(
                      [
                        { id: 'santai', label: 'Santai' },
                        { id: 'standar', label: 'Standar' },
                        { id: 'jagoan', label: 'Jagoan' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onDifficultyChange(item.id)}
                        className={`px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          difficulty === item.id
                            ? 'bg-[#f5eedf] text-[#1a221e]'
                            : 'text-emerald-50/75 hover:text-white'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

            </div>
          </div>

          {onlineError && (
            <p
              role="alert"
              className="mt-4 text-xs sm:text-sm text-red-200 bg-red-950/55 border border-red-400/35 px-3.5 py-2 rounded-lg max-w-lg"
            >
              {onlineError}
            </p>
          )}

          {/* Primary Actions */}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleSubmit}
              disabled={connecting || (tab === 'join' && roomCode.trim().length < 4)}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-amber-400 text-[#1b1408] font-semibold text-sm sm:text-base hover:bg-amber-300 disabled:opacity-55 disabled:cursor-not-allowed transition-colors shadow-[0_10px_28px_rgba(245,158,11,0.28)] cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
            >
              <Play className="w-4 h-4 fill-current" />
              {connecting
                ? 'Menghubungkan...'
                : tab === 'solo'
                  ? 'Mulai Bermain'
                  : tab === 'create'
                    ? 'Buat Ruang Meja'
                    : 'Masuk Meja'}
            </button>
          </div>
        </div>

        {/* Right: Atmospheric Showcase Photo */}
        <div className="lg:col-span-6 flex items-stretch">
          <div className="relative w-full min-h-[260px] lg:min-h-[420px] rounded-2xl overflow-hidden table-wood-frame p-2.5">
            <div className="relative w-full h-full rounded-xl overflow-hidden bg-[#0c3527]">
              {!heroError ? (
                <img
                  src={heroImage}
                  alt="Kartu domino gaple gading dengan mata merah di atas meja kain hijau dan bingkai kayu jati"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#0f4c3a] to-[#08241a]">
                  <span className="font-display text-3xl text-amber-200/80">
                    Domino
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
