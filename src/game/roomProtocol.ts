import type {
  Difficulty,
  DominoTile,
  GameMode,
  PipValue,
  PlacedTile,
  RoundResult,
  Side,
} from './types.ts';

export type OnlinePhase = 'LOBBY' | 'PLAYING' | 'ROUND_SUMMARY';

export interface OnlineSeatSummary {
  seatIndex: number;
  name: string;
  initials: string;
  isBot: boolean;
  isHost: boolean;
  isConnected: boolean;
  tileCount: number;
  score: number;
  roundsWon: number;
  teamIndex?: 0 | 1;
  lastAction?: string;
}

export interface OnlineRoomSnapshot {
  roomCode: string;
  mode: GameMode;
  difficulty: Difficulty;
  phase: OnlinePhase;
  roundNumber: number;
  yourSeatIndex: number;
  isHost: boolean;
  seats: OnlineSeatSummary[];
  yourHand: DominoTile[];
  board: PlacedTile[];
  boneyardCount: number;
  leftEnd: PipValue | null;
  rightEnd: PipValue | null;
  turnSeatIndex: number;
  mustPlaySixSix: boolean;
  lastPlayedOrder: number | null;
  roundResult: RoundResult | null;
  teamScores?: [number, number];
  notice?: string | null;
}

export type ClientToServerMessage =
  | {
      type: 'create_room';
      playerName: string;
      mode: GameMode;
      difficulty: Difficulty;
    }
  | {
      type: 'join_room';
      roomCode: string;
      playerName: string;
      sessionToken?: string;
    }
  | {
      type: 'reconnect';
      roomCode: string;
      sessionToken: string;
    }
  | { type: 'start_game' }
  | { type: 'next_round' }
  | { type: 'return_lobby' }
  | { type: 'play_tile'; tileId: string; side: Side }
  | { type: 'pass_turn' }
  | { type: 'draw_tile' }
  | { type: 'kick_bot_replace'; seatIndex: number }
  | { type: 'leave_room' }
  | { type: 'ping' };

export type ServerToClientMessage =
  | {
      type: 'session_joined';
      roomCode: string;
      sessionToken: string;
      seatIndex: number;
    }
  | {
      type: 'room_state';
      snapshot: OnlineRoomSnapshot;
    }
  | {
      type: 'toast';
      text: string;
      sound?: 'clack' | 'double' | 'knock' | 'draw' | 'deal' | 'win' | 'lose';
    }
  | {
      type: 'room_error';
      code: string;
      message: string;
    }
  | { type: 'left_room' }
  | { type: 'pong' };

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function sanitizePlayerName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Pemain';
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 18);
  return cleaned.length > 0 ? cleaned : 'Pemain';
}

export function sanitizeRoomCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.length < 4 || cleaned.length > 8) return null;
  return cleaned;
}

export function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'PM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function generateRoomCodeChars(randomByte: (i: number) => number, length = 5): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ROOM_CODE_ALPHABET[randomByte(i) % ROOM_CODE_ALPHABET.length];
  }
  return code;
}
