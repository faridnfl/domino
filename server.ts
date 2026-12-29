import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { dealRoundWithRules } from './src/game/engineHelpers.ts';
import {
  computeInitials,
  generateRoomCodeChars,
  sanitizePlayerName,
  sanitizeRoomCode,
  type ClientToServerMessage,
  type OnlinePhase,
  type OnlineRoomSnapshot,
  type ServerToClientMessage,
} from './src/game/roomProtocol.ts';
import {
  applyTileToBoard,
  chooseAIMove,
  classifySulselFinish,
  evaluateRoundResult,
  getTeamIndex,
  getValidMoves,
  isDouble,
  isSulselMode,
  isTeamMode,
  sortHand,
} from './src/game/rules.ts';
import type {
  Difficulty,
  DominoTile,
  GameMode,
  PipValue,
  PlacedTile,
  RoundResult,
  Side,
  WinType,
} from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_ROOMS = 200;
const ROOM_IDLE_MS = 30 * 60 * 1000;
const DISCONNECT_BOT_TAKEOVER_MS = 20 * 1000;
const BOT_NAMES = ['Pak Budi', 'Mas Andi', 'Bu Sari'];

interface ServerSeat {
  seatIndex: number;
  name: string;
  initials: string;
  isBot: boolean;
  isHost: boolean;
  isConnected: boolean;
  sessionToken: string | null;
  ws: WebSocket | null;
  hand: DominoTile[];
  passedThisRound: boolean;
  lastAction?: string;
  score: number;
  roundsWon: number;
  disconnectedAt: number | null;
}

interface ServerRoom {
  code: string;
  mode: GameMode;
  difficulty: Difficulty;
  phase: OnlinePhase;
  roundNumber: number;
  seats: ServerSeat[];
  board: PlacedTile[];
  boneyard: DominoTile[];
  leftEnd: PipValue | null;
  rightEnd: PipValue | null;
  turnSeatIndex: number;
  consecutivePasses: number;
  mustPlaySixSix: boolean;
  moveOrder: number;
  lastPlayedOrder: number | null;
  lastMoverSeatIndex: number | null;
  lastWinnerId: number | null;
  teamScores: [number, number];
  roundResult: RoundResult | null;
  lastActivity: number;
  aiTimer: NodeJS.Timeout | null;
  disconnectTimer: NodeJS.Timeout | null;
}

interface SocketMeta {
  roomCode: string | null;
  seatIndex: number | null;
  msgTimestamps: number[];
}

const rooms = new Map<string, ServerRoom>();
const socketMeta = new WeakMap<WebSocket, SocketMeta>();

function send(ws: WebSocket | null, payload: ServerToClientMessage): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // Ignore transient closed-socket send errors
  }
}

function createUniqueRoomCode(): string {
  for (let attempt = 0; attempt < 40; attempt++) {
    const bytes = crypto.randomBytes(5);
    const code = generateRoomCodeChars((i) => bytes[i], 5);
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function getMaxSeats(mode: GameMode): number {
  return mode === 'draw2' ? 2 : 4;
}

function clearRoomTimers(room: ServerRoom): void {
  if (room.aiTimer) {
    clearTimeout(room.aiTimer);
    room.aiTimer = null;
  }
  if (room.disconnectTimer) {
    clearTimeout(room.disconnectTimer);
    room.disconnectTimer = null;
  }
}

function makeSnapshotForSeat(room: ServerRoom, viewerSeatIndex: number): OnlineRoomSnapshot {
  const viewer = room.seats.find((s) => s.seatIndex === viewerSeatIndex);
  const teamMode = isTeamMode(room.mode);
  return {
    roomCode: room.code,
    mode: room.mode,
    difficulty: room.difficulty,
    phase: room.phase,
    roundNumber: room.roundNumber,
    yourSeatIndex: viewerSeatIndex,
    isHost: viewer?.isHost ?? false,
    seats: room.seats.map((s) => ({
      seatIndex: s.seatIndex,
      name: s.name,
      initials: s.initials,
      isBot: s.isBot,
      isHost: s.isHost,
      isConnected: s.isBot ? true : s.isConnected,
      tileCount: s.hand.length,
      score: s.score,
      roundsWon: s.roundsWon,
      teamIndex: teamMode ? getTeamIndex(s.seatIndex) : undefined,
      lastAction: s.lastAction,
    })),
    // Server-authoritative privacy: only expose the viewer's own tiles!
    yourHand: viewer ? viewer.hand : [],
    board: room.board,
    boneyardCount: room.boneyard.length,
    leftEnd: room.leftEnd,
    rightEnd: room.rightEnd,
    turnSeatIndex: room.turnSeatIndex,
    mustPlaySixSix: room.mustPlaySixSix,
    lastPlayedOrder: room.lastPlayedOrder,
    roundResult: room.roundResult,
    teamScores: teamMode ? room.teamScores : undefined,
  };
}

function broadcastRoomState(room: ServerRoom): void {
  room.lastActivity = Date.now();
  for (const seat of room.seats) {
    if (!seat.isBot && seat.ws && seat.isConnected) {
      send(seat.ws, {
        type: 'room_state',
        snapshot: makeSnapshotForSeat(room, seat.seatIndex),
      });
    }
  }
}

function broadcastToast(
  room: ServerRoom,
  text: string,
  sound?: 'clack' | 'double' | 'knock' | 'draw' | 'deal' | 'win' | 'lose'
): void {
  for (const seat of room.seats) {
    if (!seat.isBot && seat.ws && seat.isConnected) {
      send(seat.ws, { type: 'toast', text, sound });
    }
  }
}

function ensureHostAssigned(room: ServerRoom): void {
  const hasConnectedHost = room.seats.some(
    (s) => !s.isBot && s.isHost && s.isConnected
  );
  if (hasConnectedHost) return;

  const fallback =
    room.seats.find((s) => !s.isBot && s.isConnected) ??
    room.seats.find((s) => !s.isBot);

  if (!fallback) return;
  for (const s of room.seats) {
    s.isHost = s === fallback;
  }
}

function fillEmptySeatsWithBots(room: ServerRoom): void {
  const maxSeats = getMaxSeats(room.mode);
  const usedNames = new Set(room.seats.map((s) => s.name));
  let botIdx = 0;

  while (room.seats.length < maxSeats) {
    let candidate = BOT_NAMES[botIdx % BOT_NAMES.length];
    botIdx++;
    if (usedNames.has(candidate)) {
      candidate = `Bot ${room.seats.length}`;
    }
    usedNames.add(candidate);

    const occupied = new Set(room.seats.map((s) => s.seatIndex));
    let seatIndex = 0;
    while (occupied.has(seatIndex)) seatIndex++;

    room.seats.push({
      seatIndex,
      name: candidate,
      initials: computeInitials(candidate),
      isBot: true,
      isHost: false,
      isConnected: true,
      sessionToken: null,
      ws: null,
      hand: [],
      passedThisRound: false,
      score: 0,
      roundsWon: 0,
      disconnectedAt: null,
    });
  }
  room.seats.sort((a, b) => a.seatIndex - b.seatIndex);
}

function startRoundInRoom(room: ServerRoom, roundNumber: number): void {
  clearRoomTimers(room);
  fillEmptySeatsWithBots(room);

  const playerViews = room.seats.map((s) => ({
    id: s.seatIndex,
    hand: s.hand,
    passedThisRound: s.passedThisRound,
    lastAction: s.lastAction,
  }));

  const deal = dealRoundWithRules(
    playerViews,
    room.mode,
    roundNumber,
    room.lastWinnerId
  );

  room.seats.forEach((seat, idx) => {
    seat.hand = playerViews[idx].hand;
    seat.passedThisRound = false;
    seat.lastAction = undefined;
  });

  room.boneyard = deal.boneyard;
  room.board = [];
  room.leftEnd = null;
  room.rightEnd = null;
  room.roundNumber = roundNumber;
  room.turnSeatIndex = room.seats[deal.starterIndex]?.seatIndex ?? room.seats[0].seatIndex;
  room.consecutivePasses = 0;
  room.mustPlaySixSix = deal.mustPlaySixSix;
  room.moveOrder = 0;
  room.lastPlayedOrder = null;
  room.lastMoverSeatIndex = null;
  room.roundResult = null;
  room.phase = 'PLAYING';

  const starter = room.seats.find((s) => s.seatIndex === room.turnSeatIndex);
  broadcastRoomState(room);

  const reshuffleNote =
    deal.reshuffledCount > 0 ? 'Gocok ulang otomatis (5+ balak). ' : '';

  if (deal.mustPlaySixSix && starter) {
    broadcastToast(
      room,
      `${reshuffleNote}${starter.name} membuka ronde dengan Balak 6 (6 | 6)`,
      'deal'
    );
  } else if (starter) {
    broadcastToast(
      room,
      `${reshuffleNote}Giliran pertama: ${starter.name} (bebas kartu)`,
      'deal'
    );
  }

  scheduleTurnAutomation(room);
}

function finishRoundInRoom(
  room: ServerRoom,
  reason: 'empty' | 'deadlock',
  emptyWinnerSeat?: number,
  sulselFinish?: { winType: WinType; label: string; points: number } | null
): void {
  clearRoomTimers(room);

  const result = evaluateRoundResult(
    room.seats.map((s) => ({
      id: s.seatIndex,
      name: s.name,
      isHuman: !s.isBot,
      hand: s.hand,
    })),
    reason,
    emptyWinnerSeat,
    {
      mode: room.mode,
      lastMoverId: room.lastMoverSeatIndex,
      sulselFinish,
    }
  );

  for (const s of room.seats) {
    if (result.winnerIds.includes(s.seatIndex)) {
      s.roundsWon += 1;
      s.score += result.pointsAwarded;
    }
  }

  if (isTeamMode(room.mode) && result.winningTeam !== null && result.winningTeam !== undefined) {
    room.teamScores[result.winningTeam] += result.pointsAwarded;
  }

  room.roundResult = result;
  room.lastWinnerId =
    result.nextStarterId ??
    (reason === 'empty' && emptyWinnerSeat !== undefined
      ? emptyWinnerSeat
      : (result.winnerIds[0] ?? null));
  room.phase = 'ROUND_SUMMARY';

  broadcastRoomState(room);

  for (const seat of room.seats) {
    if (!seat.isBot && seat.ws && seat.isConnected) {
      const won = result.winnerIds.includes(seat.seatIndex);
      send(seat.ws, {
        type: 'toast',
        text: won ? 'Ronde selesai — Kamu menang!' : 'Ronde selesai!',
        sound: won ? 'win' : 'lose',
      });
    }
  }
}

function executePlayTile(
  room: ServerRoom,
  seat: ServerSeat,
  tile: DominoTile,
  side: Side
): void {
  const prevBoard = room.board;
  const prevLeftEnd = room.leftEnd;
  const prevRightEnd = room.rightEnd;

  const nextOrder = room.moveOrder + 1;
  const { nextBoard, nextLeftEnd, nextRightEnd } = applyTileToBoard(
    prevBoard,
    prevLeftEnd,
    prevRightEnd,
    tile,
    side,
    seat.seatIndex,
    nextOrder
  );

  room.board = nextBoard;
  room.leftEnd = nextLeftEnd;
  room.rightEnd = nextRightEnd;
  room.moveOrder = nextOrder;
  room.lastPlayedOrder = nextOrder;
  room.lastMoverSeatIndex = seat.seatIndex;
  room.mustPlaySixSix = false;
  room.consecutivePasses = 0;

  for (const s of room.seats) {
    if (s.seatIndex === seat.seatIndex) {
      s.hand = s.hand.filter((t) => t.id !== tile.id);
      s.passedThisRound = false;
      s.lastAction = `Buang ${tile.a}|${tile.b}`;
    } else {
      s.passedThisRound = false;
    }
  }

  broadcastToast(
    room,
    `${seat.name} meletakkan ${tile.a} | ${tile.b}`,
    isDouble(tile) ? 'double' : 'clack'
  );

  if (seat.hand.length === 0) {
    const sulselFinish = isSulselMode(room.mode)
      ? classifySulselFinish(prevBoard, prevLeftEnd, prevRightEnd, tile)
      : null;
    finishRoundInRoom(room, 'empty', seat.seatIndex, sulselFinish);
    return;
  }

  const currentIdx = room.seats.findIndex((s) => s.seatIndex === seat.seatIndex);
  const nextSeat = room.seats[(currentIdx + 1) % room.seats.length];
  room.turnSeatIndex = nextSeat.seatIndex;
  broadcastRoomState(room);
  scheduleTurnAutomation(room);
}

function executePass(room: ServerRoom, seat: ServerSeat): void {
  room.consecutivePasses += 1;
  seat.passedThisRound = true;
  seat.lastAction = 'Lewat';

  broadcastToast(room, `${seat.name} lewat`, 'knock');

  if (room.consecutivePasses >= room.seats.length) {
    finishRoundInRoom(room, 'deadlock');
    return;
  }

  const currentIdx = room.seats.findIndex((s) => s.seatIndex === seat.seatIndex);
  const nextSeat = room.seats[(currentIdx + 1) % room.seats.length];
  room.turnSeatIndex = nextSeat.seatIndex;
  broadcastRoomState(room);
  scheduleTurnAutomation(room);
}

function executeDraw(room: ServerRoom, seat: ServerSeat): void {
  if (room.boneyard.length === 0) return;
  const drawn = room.boneyard.shift();
  if (!drawn) return;

  seat.hand = sortHand([...seat.hand, drawn]);
  seat.lastAction = 'Ambil batu';
  room.consecutivePasses = 0;

  if (!seat.isBot && seat.ws && seat.isConnected) {
    send(seat.ws, {
      type: 'toast',
      text: `Kamu mengambil kartu ${drawn.a} | ${drawn.b}`,
      sound: 'draw',
    });
  }
  for (const other of room.seats) {
    if (other.seatIndex !== seat.seatIndex && !other.isBot && other.ws && other.isConnected) {
      send(other.ws, {
        type: 'toast',
        text: `${seat.name} mengambil batu`,
        sound: 'draw',
      });
    }
  }

  broadcastRoomState(room);
  scheduleTurnAutomation(room);
}

function performBotStep(room: ServerRoom, seat: ServerSeat): void {
  if (room.phase !== 'PLAYING' || room.turnSeatIndex !== seat.seatIndex) return;

  const move = chooseAIMove(
    seat.hand,
    room.board,
    room.leftEnd,
    room.rightEnd,
    room.mustPlaySixSix,
    room.difficulty
  );

  if (move) {
    executePlayTile(room, seat, move.tile, move.side);
  } else if (room.mode === 'draw2' && room.boneyard.length > 0) {
    executeDraw(room, seat);
  } else {
    executePass(room, seat);
  }
}

function scheduleTurnAutomation(room: ServerRoom): void {
  clearRoomTimers(room);
  if (room.phase !== 'PLAYING') return;

  const activeSeat = room.seats.find((s) => s.seatIndex === room.turnSeatIndex);
  if (!activeSeat) return;

  if (activeSeat.isBot) {
    const delay = 680 + Math.floor(Math.random() * 260);
    room.aiTimer = setTimeout(() => {
      room.aiTimer = null;
      performBotStep(room, activeSeat);
    }, delay);
  } else if (!activeSeat.isConnected) {
    // Give disconnected friends a grace window before bot plays on their behalf
    room.disconnectTimer = setTimeout(() => {
      room.disconnectTimer = null;
      if (room.phase === 'PLAYING' && room.turnSeatIndex === activeSeat.seatIndex && !activeSeat.isConnected) {
        broadcastToast(room, `Bot membantu langkah ${activeSeat.name}`);
        performBotStep(room, activeSeat);
      }
    }, DISCONNECT_BOT_TAKEOVER_MS);
  }
}

function detachSocketFromRoom(ws: WebSocket, intentionalLeave: boolean): void {
  const meta = socketMeta.get(ws);
  if (!meta || !meta.roomCode) return;

  const room = rooms.get(meta.roomCode);
  const seatIdx = meta.seatIndex;
  meta.roomCode = null;
  meta.seatIndex = null;

  if (!room || seatIdx === null) return;

  const seat = room.seats.find((s) => s.seatIndex === seatIdx);
  if (!seat) return;

  if (seat.ws === ws) {
    seat.ws = null;
    seat.isConnected = false;
    seat.disconnectedAt = Date.now();
  }

  if (intentionalLeave) {
    if (room.phase === 'LOBBY') {
      room.seats = room.seats.filter((s) => s.seatIndex !== seatIdx);
    } else {
      // During active game, turn departed seat into a bot so the table keeps flowing
      seat.isBot = true;
      seat.sessionToken = null;
      seat.isHost = false;
      seat.name = `${seat.name} (Bot)`;
      seat.lastAction = 'Diganti bot';
      broadcastToast(room, `${seat.name} melanjutkan meja.`);
    }
  } else {
    broadcastToast(room, `${seat.name} terputus sementara`);
  }

  const remainingHumans = room.seats.filter((s) => !s.isBot && s.isConnected);
  if (room.phase === 'LOBBY' && room.seats.filter((s) => !s.isBot).length === 0) {
    clearRoomTimers(room);
    rooms.delete(room.code);
    return;
  }

  ensureHostAssigned(room);
  broadcastRoomState(room);

  if (remainingHumans.length > 0 && room.phase === 'PLAYING') {
    scheduleTurnAutomation(room);
  }
}

function isRateLimited(meta: SocketMeta): boolean {
  const now = Date.now();
  meta.msgTimestamps = meta.msgTimestamps.filter((t) => now - t < 2000);
  if (meta.msgTimestamps.length >= 20) {
    return true;
  }
  meta.msgTimestamps.push(now);
  return false;
}

function handleClientMessage(ws: WebSocket, raw: string): void {
  const meta = socketMeta.get(ws);
  if (!meta) return;

  if (isRateLimited(meta)) {
    send(ws, {
      type: 'room_error',
      code: 'RATE_LIMITED',
      message: 'Terlalu banyak aksi sekaligus. Tunggu sebentar.',
    });
    return;
  }

  let msg: ClientToServerMessage;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || !('type' in parsed)) return;
    msg = parsed as ClientToServerMessage;
  } catch {
    return;
  }

  switch (msg.type) {
    case 'ping': {
      send(ws, { type: 'pong' });
      return;
    }

    case 'create_room': {
      detachSocketFromRoom(ws, true);
      if (rooms.size >= MAX_ROOMS) {
        send(ws, {
          type: 'room_error',
          code: 'SERVER_FULL',
          message: 'Server meja sedang penuh. Coba lagi sebentar.',
        });
        return;
      }

      const mode: GameMode = msg.mode === 'sulsel_team' ? 'sulsel_team' : 'sulsel_solo';
      const difficulty: Difficulty =
        msg.difficulty === 'santai' || msg.difficulty === 'jagoan'
          ? msg.difficulty
          : 'standar';
      const playerName = sanitizePlayerName(msg.playerName);
      const code = createUniqueRoomCode();
      const sessionToken = crypto.randomBytes(24).toString('hex');

      const hostSeat: ServerSeat = {
        seatIndex: 0,
        name: playerName,
        initials: computeInitials(playerName),
        isBot: false,
        isHost: true,
        isConnected: true,
        sessionToken,
        ws,
        hand: [],
        passedThisRound: false,
        score: 0,
        roundsWon: 0,
        disconnectedAt: null,
      };

      const room: ServerRoom = {
        code,
        mode,
        difficulty,
        phase: 'LOBBY',
        roundNumber: 0,
        seats: [hostSeat],
        board: [],
        boneyard: [],
        leftEnd: null,
        rightEnd: null,
        turnSeatIndex: 0,
        consecutivePasses: 0,
        mustPlaySixSix: false,
        moveOrder: 0,
        lastPlayedOrder: null,
        lastMoverSeatIndex: null,
        lastWinnerId: null,
        teamScores: [0, 0],
        roundResult: null,
        lastActivity: Date.now(),
        aiTimer: null,
        disconnectTimer: null,
      };

      rooms.set(code, room);
      meta.roomCode = code;
      meta.seatIndex = 0;

      send(ws, {
        type: 'session_joined',
        roomCode: code,
        sessionToken,
        seatIndex: 0,
      });
      broadcastRoomState(room);
      return;
    }

    case 'reconnect': {
      const code = sanitizeRoomCode(msg.roomCode);
      if (!code || typeof msg.sessionToken !== 'string' || msg.sessionToken.length < 16) {
        send(ws, {
          type: 'room_error',
          code: 'ROOM_NOT_FOUND',
          message: 'Sesi meja tidak ditemukan atau sudah berakhir.',
        });
        return;
      }

      const room = rooms.get(code);
      if (!room) {
        send(ws, {
          type: 'room_error',
          code: 'ROOM_NOT_FOUND',
          message: 'Meja sudah tidak aktif.',
        });
        return;
      }

      const seat = room.seats.find(
        (s) => !s.isBot && s.sessionToken === msg.sessionToken
      );
      if (!seat) {
        send(ws, {
          type: 'room_error',
          code: 'INVALID_SESSION',
          message: 'Sesi kamu tidak cocok dengan meja ini.',
        });
        return;
      }

      seat.ws = ws;
      seat.isConnected = true;
      seat.disconnectedAt = null;
      meta.roomCode = code;
      meta.seatIndex = seat.seatIndex;

      send(ws, {
        type: 'session_joined',
        roomCode: code,
        sessionToken: seat.sessionToken!,
        seatIndex: seat.seatIndex,
      });
      broadcastRoomState(room);
      broadcastToast(room, `${seat.name} terhubung kembali`);
      scheduleTurnAutomation(room);
      return;
    }

    case 'join_room': {
      const code = sanitizeRoomCode(msg.roomCode);
      if (!code) {
        send(ws, {
          type: 'room_error',
          code: 'INVALID_CODE',
          message: 'Kode meja tidak valid.',
        });
        return;
      }

      const room = rooms.get(code);
      if (!room) {
        send(ws, {
          type: 'room_error',
          code: 'ROOM_NOT_FOUND',
          message: `Meja ${code} tidak ditemukan. Periksa kembali kodenya.`,
        });
        return;
      }

      // Allow seamless rejoin if token matches
      if (typeof msg.sessionToken === 'string' && msg.sessionToken.length >= 16) {
        const existing = room.seats.find(
          (s) => !s.isBot && s.sessionToken === msg.sessionToken
        );
        if (existing) {
          existing.ws = ws;
          existing.isConnected = true;
          existing.disconnectedAt = null;
          meta.roomCode = code;
          meta.seatIndex = existing.seatIndex;
          send(ws, {
            type: 'session_joined',
            roomCode: code,
            sessionToken: existing.sessionToken!,
            seatIndex: existing.seatIndex,
          });
          broadcastRoomState(room);
          return;
        }
      }

      detachSocketFromRoom(ws, true);

      const maxSeats = getMaxSeats(room.mode);
      const playerName = sanitizePlayerName(msg.playerName);
      const sessionToken = crypto.randomBytes(24).toString('hex');

      if (room.phase === 'LOBBY') {
        if (room.seats.length >= maxSeats) {
          send(ws, {
            type: 'room_error',
            code: 'ROOM_FULL',
            message: `Meja ${code} sudah penuh (${maxSeats}/${maxSeats}).`,
          });
          return;
        }

        const occupied = new Set(room.seats.map((s) => s.seatIndex));
        let seatIndex = 0;
        while (occupied.has(seatIndex)) seatIndex++;

        const newSeat: ServerSeat = {
          seatIndex,
          name: playerName,
          initials: computeInitials(playerName),
          isBot: false,
          isHost: false,
          isConnected: true,
          sessionToken,
          ws,
          hand: [],
          passedThisRound: false,
          score: 0,
          roundsWon: 0,
          disconnectedAt: null,
        };

        room.seats.push(newSeat);
        room.seats.sort((a, b) => a.seatIndex - b.seatIndex);
        ensureHostAssigned(room);
        meta.roomCode = code;
        meta.seatIndex = seatIndex;

        send(ws, {
          type: 'session_joined',
          roomCode: code,
          sessionToken,
          seatIndex,
        });
        broadcastRoomState(room);
        broadcastToast(room, `${playerName} bergabung ke meja`);
        return;
      }

      // If game is already playing, allow friend to take over a bot seat immediately
      const botSeat = room.seats.find((s) => s.isBot);
      if (!botSeat) {
        send(ws, {
          type: 'room_error',
          code: 'GAME_IN_PROGRESS',
          message: `Meja ${code} sedang bermain dan semua kursi terisi pemain.`,
        });
        return;
      }

      botSeat.name = playerName;
      botSeat.initials = computeInitials(playerName);
      botSeat.isBot = false;
      botSeat.isConnected = true;
      botSeat.sessionToken = sessionToken;
      botSeat.ws = ws;
      botSeat.lastAction = 'Baru masuk';
      meta.roomCode = code;
      meta.seatIndex = botSeat.seatIndex;

      send(ws, {
        type: 'session_joined',
        roomCode: code,
        sessionToken,
        seatIndex: botSeat.seatIndex,
      });
      broadcastRoomState(room);
      broadcastToast(room, `${playerName} menggantikan bot di meja`);
      return;
    }

    case 'start_game': {
      if (!meta.roomCode || meta.seatIndex === null) return;
      const room = rooms.get(meta.roomCode);
      if (!room) return;
      const seat = room.seats.find((s) => s.seatIndex === meta.seatIndex);
      if (!seat || !seat.isHost) {
        send(ws, {
          type: 'room_error',
          code: 'NOT_HOST',
          message: 'Hanya host meja yang dapat memulai permainan.',
        });
        return;
      }
      if (room.phase !== 'LOBBY') return;
      startRoundInRoom(room, 1);
      return;
    }

    case 'next_round': {
      if (!meta.roomCode || meta.seatIndex === null) return;
      const room = rooms.get(meta.roomCode);
      if (!room) return;
      const seat = room.seats.find((s) => s.seatIndex === meta.seatIndex);
      if (!seat || !seat.isHost) return;
      if (room.phase !== 'ROUND_SUMMARY') return;
      startRoundInRoom(room, room.roundNumber + 1);
      return;
    }

    case 'return_lobby': {
      if (!meta.roomCode || meta.seatIndex === null) return;
      const room = rooms.get(meta.roomCode);
      if (!room) return;
      const seat = room.seats.find((s) => s.seatIndex === meta.seatIndex);
      if (!seat || !seat.isHost) return;

      clearRoomTimers(room);
      room.phase = 'LOBBY';
      room.board = [];
      room.boneyard = [];
      room.leftEnd = null;
      room.rightEnd = null;
      room.roundResult = null;
      room.seats = room.seats
        .filter((s) => !s.isBot)
        .map((s) => ({
          ...s,
          hand: [],
          passedThisRound: false,
          lastAction: undefined,
        }));
      ensureHostAssigned(room);
      broadcastRoomState(room);
      return;
    }

    case 'play_tile': {
      if (!meta.roomCode || meta.seatIndex === null) return;
      const room = rooms.get(meta.roomCode);
      if (!room || room.phase !== 'PLAYING') return;
      if (room.turnSeatIndex !== meta.seatIndex) return;

      const seat = room.seats.find((s) => s.seatIndex === meta.seatIndex);
      if (!seat) return;

      const side: Side | null =
        msg.side === 'left' || msg.side === 'right' ? msg.side : null;
      if (!side || typeof msg.tileId !== 'string') return;

      const validMoves = getValidMoves(
        seat.hand,
        room.leftEnd,
        room.rightEnd,
        room.mustPlaySixSix
      );
      const match = validMoves.find(
        (m) => m.tile.id === msg.tileId && m.sides.includes(side)
      );
      if (!match) {
        send(ws, {
          type: 'room_error',
          code: 'INVALID_MOVE',
          message: 'Langkah tersebut tidak sesuai dengan aturan ujung kartu.',
        });
        return;
      }

      executePlayTile(room, seat, match.tile, side);
      return;
    }

    case 'pass_turn': {
      if (!meta.roomCode || meta.seatIndex === null) return;
      const room = rooms.get(meta.roomCode);
      if (!room || room.phase !== 'PLAYING') return;
      if (room.turnSeatIndex !== meta.seatIndex) return;

      const seat = room.seats.find((s) => s.seatIndex === meta.seatIndex);
      if (!seat) return;

      const validMoves = getValidMoves(
        seat.hand,
        room.leftEnd,
        room.rightEnd,
        room.mustPlaySixSix
      );
      if (validMoves.length > 0) return;
      if (room.mode === 'draw2' && room.boneyard.length > 0) return;

      executePass(room, seat);
      return;
    }

    case 'draw_tile': {
      if (!meta.roomCode || meta.seatIndex === null) return;
      const room = rooms.get(meta.roomCode);
      if (!room || room.phase !== 'PLAYING' || room.mode !== 'draw2') return;
      if (room.turnSeatIndex !== meta.seatIndex) return;

      const seat = room.seats.find((s) => s.seatIndex === meta.seatIndex);
      if (!seat) return;

      const validMoves = getValidMoves(
        seat.hand,
        room.leftEnd,
        room.rightEnd,
        room.mustPlaySixSix
      );
      if (validMoves.length > 0 || room.boneyard.length === 0) return;

      executeDraw(room, seat);
      return;
    }

    case 'kick_bot_replace': {
      if (!meta.roomCode || meta.seatIndex === null) return;
      const room = rooms.get(meta.roomCode);
      if (!room || room.phase !== 'PLAYING') return;
      const host = room.seats.find((s) => s.seatIndex === meta.seatIndex);
      if (!host || !host.isHost) return;
      const target = room.seats.find((s) => s.seatIndex === msg.seatIndex);
      if (!target || target.isBot || target.isConnected) return;

      target.isBot = true;
      target.sessionToken = null;
      target.name = `${target.name} (Bot)`;
      target.lastAction = 'Diganti bot';
      broadcastRoomState(room);
      scheduleTurnAutomation(room);
      return;
    }

    case 'leave_room': {
      detachSocketFromRoom(ws, true);
      send(ws, { type: 'left_room' });
      return;
    }
  }
}

// Periodically prune idle abandoned rooms
const cleanupInterval = setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    const anyConnected = room.seats.some((s) => !s.isBot && s.isConnected);
    if (!anyConnected && now - room.lastActivity > ROOM_IDLE_MS) {
      clearRoomTimers(room);
      rooms.delete(code);
    }
  }
}, 5 * 60 * 1000);
cleanupInterval.unref();

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  const server = http.createServer(app);

  // WebSocket server mounted on the same HTTP server & port 3000
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 16 * 1024,
    verifyClient: (info, cb) => {
      const origin = info.origin;
      if (!origin) {
        cb(true);
        return;
      }
      try {
        const originHost = new URL(origin).host;
        const reqHost =
          (info.req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim() ||
          info.req.headers.host;
        if (!reqHost || originHost === reqHost) {
          cb(true);
          return;
        }
        // Allow localhost dev differences
        if (
          originHost.startsWith('localhost') ||
          originHost.startsWith('127.0.0.1')
        ) {
          cb(true);
          return;
        }
        cb(false, 403, 'Origin tidak diizinkan');
      } catch {
        cb(false, 400, 'Origin tidak valid');
      }
    },
  });

  wss.on('connection', (ws) => {
    socketMeta.set(ws, {
      roomCode: null,
      seatIndex: null,
      msgTimestamps: [],
    });

    ws.on('message', (data) => {
      handleClientMessage(ws, data.toString());
    });

    ws.on('close', () => {
      detachSocketFromRoom(ws, false);
    });

    ws.on('error', () => {
      detachSocketFromRoom(ws, false);
    });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build belum tersedia.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Gaple Nusantara server berjalan di http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server:', err);
  process.exit(1);
});
