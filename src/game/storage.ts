import type { StoredStats } from './types';

const STORAGE_KEY = 'gaple_nusantara_stats_v1';

export const DEFAULT_STATS: StoredStats = {
  roundsPlayed: 0,
  roundsWon: 0,
  roundsLost: 0,
  roundsDrawn: 0,
  totalScore: 0,
  bestRoundScore: 0,
  currentStreak: 0,
  bestStreak: 0,
  pipStyle: 'merah',
  muted: false,
};

export function loadStats(): StoredStats {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATS };
    const parsed = JSON.parse(raw) as Partial<StoredStats>;
    return {
      ...DEFAULT_STATS,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function saveStats(stats: StoredStats): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetStats(preservePrefs: StoredStats): StoredStats {
  const next: StoredStats = {
    ...DEFAULT_STATS,
    pipStyle: preservePrefs.pipStyle,
    muted: preservePrefs.muted,
  };
  saveStats(next);
  return next;
}
