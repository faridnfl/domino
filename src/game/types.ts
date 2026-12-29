export type PipValue = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface DominoTile {
  id: string;
  a: PipValue;
  b: PipValue;
}

export type Side = 'left' | 'right';

export interface PlacedTile {
  tile: DominoTile;
  /** The side connected toward the anchor (or left half if anchor) */
  matchVal: PipValue;
  /** The side pointing outward toward the open tip (or right half if anchor) */
  openVal: PipValue;
  branch: 'anchor' | 'left' | 'right';
  playedBy: number;
  order: number;
}

export type GameMode = 'gaple4' | 'sulsel_solo' | 'sulsel_team' | 'draw2';
export type Difficulty = 'santai' | 'standar' | 'jagoan';
export type PipStyle = 'merah' | 'klasik';
export type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'ROUND_SUMMARY';

export type WinType =
  | 'biasa'
  | 'balak'
  | 'ceki'
  | 'palang'
  | 'apollo'
  | 'kandang'
  | 'gaple';

export interface Player {
  id: number;
  name: string;
  isHuman: boolean;
  avatar?: string;
  initials: string;
  hand: DominoTile[];
  seat: 'bottom' | 'left' | 'top' | 'right';
  passedThisRound: boolean;
  lastAction?: string;
  roundsWon: number;
  score: number;
}

export interface MoveRecord {
  order: number;
  playerId: number;
  playerName: string;
  type: 'play' | 'pass' | 'draw';
  tile?: DominoTile;
  side?: Side;
  targetVal?: PipValue;
}

export interface RoundResult {
  reason: 'empty' | 'deadlock';
  winnerIds: number[];
  pointsAwarded: number;
  winType?: WinType;
  winTypeLabel?: string;
  /** Winning team index for sulsel_team (0 = Tim A [0,2], 1 = Tim B [1,3]) */
  winningTeam?: 0 | 1 | null;
  teamPips?: [number, number];
  /** Player who locked the board (last to play) */
  closerPlayerId?: number | null;
  /** Player who caught the closer in a deadlock ("makan" / starts next round) */
  catcherPlayerId?: number | null;
  /** Player who gets free opening turn in the next round */
  nextStarterId?: number | null;
  /** Player who locked the board (last to play) but lost the deadlock count */
  kandangPlayerId?: number | null;
  playerBreakdown: {
    playerId: number;
    name: string;
    isHuman: boolean;
    pips: number;
    tilesLeft: DominoTile[];
    isWinner: boolean;
    teamIndex?: 0 | 1;
    isKandang?: boolean;
    isCloser?: boolean;
    isCatcher?: boolean;
  }[];
  summaryText: string;
}

export interface StoredStats {
  roundsPlayed: number;
  roundsWon: number;
  roundsLost: number;
  roundsDrawn: number;
  totalScore: number;
  bestRoundScore: number;
  currentStreak: number;
  bestStreak: number;
  pipStyle: PipStyle;
  muted: boolean;
}
