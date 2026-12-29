import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Check,
  Copy,
  Layers,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import feltBg from '/src/assets/images/gaple_table_felt_1798526834735.jpg';
import {
  applyTileToBoard,
  chooseAIMove,
  classifySulselFinish,
  dealRound,
  evaluateRoundResult,
  getBotAvatarByName,
  getTeamIndex,
  getValidMoves,
  handPips,
  isDouble,
  isSulselMode,
  isTeamMode,
  sortHand,
} from './game/engine';
import { OnlineGameClient, type ConnectionStatus } from './game/onlineClient';
import type { OnlineRoomSnapshot } from './game/roomProtocol';
import { soundEngine } from './game/sound';
import { loadStats, saveStats } from './game/storage';
import type {
  Difficulty,
  DominoTile,
  GameMode,
  GamePhase,
  PipValue,
  PlacedTile,
  Player,
  RoundResult,
  Side,
  StoredStats,
} from './game/types';
import { BoardChain } from './components/BoardChain';
import { DominoBack, DominoFace } from './components/DominoTile';
import { OnlineLobby } from './components/OnlineLobby';
import { PlayerSeat } from './components/PlayerSeat';
import { RoundSummaryModal } from './components/Modals';
import { TitleScreen } from './components/TitleScreen';

function mapSeatPosition(
  seatIndex: number,
  yourSeatIndex: number,
  totalSeats: number
): 'bottom' | 'left' | 'top' | 'right' {
  if (totalSeats === 2) {
    return seatIndex === yourSeatIndex ? 'bottom' : 'top';
  }
  const rel = (seatIndex - yourSeatIndex + totalSeats) % totalSeats;
  if (rel === 0) return 'bottom';
  if (rel === 1) return 'left';
  if (rel === 2) return 'top';
  return 'right';
}

export default function App() {
  const initialRoomParam = useMemo(() => {
    try {
      const p = new URLSearchParams(window.location.search).get('room') ?? '';
      return p.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    } catch {
      return '';
    }
  }, []);

  const [stats, setStats] = useState<StoredStats>(() => loadStats());
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [mode, setMode] = useState<GameMode>('sulsel_solo');
  const [difficulty, setDifficulty] = useState<Difficulty>('standar');

  // Offline / Solo states
  const [roundNumber, setRoundNumber] = useState(1);
  const [players, setPlayers] = useState<Player[]>([]);
  const [board, setBoard] = useState<PlacedTile[]>([]);
  const [boneyard, setBoneyard] = useState<DominoTile[]>([]);
  const [leftEnd, setLeftEnd] = useState<PipValue | null>(null);
  const [rightEnd, setRightEnd] = useState<PipValue | null>(null);
  const [turnIndex, setTurnIndex] = useState(0);
  const [consecutivePasses, setConsecutivePasses] = useState(0);
  const [mustPlaySixSix, setMustPlaySixSix] = useState(false);
  const [moveOrder, setMoveOrder] = useState(0);
  const [lastPlayedOrder, setLastPlayedOrder] = useState<number | null>(null);
  const [lastMoverId, setLastMoverId] = useState<number | null>(null);
  const [teamScores, setTeamScores] = useState<[number, number]>([0, 0]);
  const [lastWinnerId, setLastWinnerId] = useState<number | null>(null);
  const [roundResult, setRoundResult] = useState<RoundResult | null>(null);

  // Online multiplayer states
  const [isOnline, setIsOnline] = useState(false);
  const [onlineSnapshot, setOnlineSnapshot] = useState<OnlineRoomSnapshot | null>(null);
  const [onlineStatus, setOnlineStatus] = useState<ConnectionStatus>('idle');
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [onlineConnecting, setOnlineConnecting] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const lastRecordedOnlineRoundRef = useRef<string | null>(null);

  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [handOrder, setHandOrder] = useState<string[]>([]);
  const [sortPreset, setSortPreset] = useState<'none' | 'asc' | 'desc' | 'balak'>('none');
  const [draggingTileId, setDraggingTileId] = useState<string | null>(null);
  const [dragStartIndex, setDragStartIndex] = useState<number | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<number | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);

  const aiTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const onlineClientRef = useRef<OnlineGameClient | null>(null);
  const tileRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const dragStateRef = useRef<{
    tileId: string;
    startIndex: number;
    pointerId: number;
    startX: number;
    startY: number;
    isDragging: boolean;
    slot: number;
  } | null>(null);
  const lastDragEndAtRef = useRef<number>(0);

  useEffect(() => {
    soundEngine.setMuted(stats.muted);
  }, [stats.muted]);

  const clearTimers = useCallback(() => {
    if (aiTimerRef.current !== null) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearTimers();
      onlineClientRef.current?.disconnect();
    };
  }, [clearTimers]);

  const showToast = useCallback((msg: string, duration = 2200) => {
    setToastText(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastText(null);
      toastTimerRef.current = null;
    }, duration);
  }, []);

  const persistPrefs = useCallback((updater: (prev: StoredStats) => StoredStats) => {
    setStats((prev) => {
      const next = updater(prev);
      saveStats(next);
      return next;
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    persistPrefs((s) => ({ ...s, muted: !s.muted }));
  }, [persistPrefs]);

  // Initialize / reuse WebSocket client
  const ensureOnlineClient = useCallback(() => {
    if (onlineClientRef.current) return onlineClientRef.current;

    const client = new OnlineGameClient({
      onStatus: (status) => {
        setOnlineStatus(status);
      },
      onMessage: (msg) => {
        if (msg.type === 'room_state') {
          const snap = msg.snapshot;
          setOnlineConnecting(false);
          setOnlineError(null);
          setIsOnline(true);
          setOnlineSnapshot(snap);
          setSelectedTileId(null);

          if (snap.phase === 'ROUND_SUMMARY' && snap.roundResult) {
            const key = `${snap.roomCode}-${snap.roundNumber}`;
            if (lastRecordedOnlineRoundRef.current !== key) {
              lastRecordedOnlineRoundRef.current = key;
              const humanWon = snap.roundResult.winnerIds.includes(snap.yourSeatIndex);
              const isDraw =
                snap.roundResult.winningTeam !== undefined
                  ? snap.roundResult.winningTeam === null
                  : snap.roundResult.winnerIds.length > 1 && humanWon;
              const awarded = humanWon ? snap.roundResult.pointsAwarded : 0;
              persistPrefs((prev) => {
                const nextStreak = humanWon && !isDraw ? prev.currentStreak + 1 : 0;
                return {
                  ...prev,
                  roundsPlayed: prev.roundsPlayed + 1,
                  roundsWon: prev.roundsWon + (humanWon && !isDraw ? 1 : 0),
                  roundsLost: prev.roundsLost + (!humanWon ? 1 : 0),
                  roundsDrawn: prev.roundsDrawn + (isDraw ? 1 : 0),
                  totalScore: prev.totalScore + awarded,
                  bestRoundScore: Math.max(prev.bestRoundScore, awarded),
                  currentStreak: nextStreak,
                  bestStreak: Math.max(prev.bestStreak, nextStreak),
                };
              });
            }
          }
        } else if (msg.type === 'toast') {
          showToast(msg.text, 2000);
          if (msg.sound === 'clack') soundEngine.playClack(false);
          else if (msg.sound === 'double') soundEngine.playClack(true);
          else if (msg.sound === 'knock') soundEngine.playKnock();
          else if (msg.sound === 'draw') soundEngine.playDraw();
          else if (msg.sound === 'deal') soundEngine.playDeal();
          else if (msg.sound === 'win') soundEngine.playWin();
          else if (msg.sound === 'lose') soundEngine.playLose();
        } else if (msg.type === 'room_error') {
          setOnlineConnecting(false);
          setOnlineError(msg.message);
          showToast(msg.message, 2600);
        } else if (msg.type === 'left_room') {
          setIsOnline(false);
          setOnlineSnapshot(null);
          setPhase('TITLE_MENU');
        }
      },
    });

    onlineClientRef.current = client;
    return client;
  }, [persistPrefs, showToast]);

  const handleCreateOnline = useCallback(
    async (playerName: string) => {
      clearTimers();
      setOnlineError(null);
      setOnlineConnecting(true);
      try {
        const client = ensureOnlineClient();
        await client.send({
          type: 'create_room',
          playerName,
          mode,
          difficulty,
        });
      } catch {
        setOnlineConnecting(false);
        setOnlineError('Tidak bisa terhubung ke server meja online. Coba lagi.');
      }
    },
    [clearTimers, difficulty, ensureOnlineClient, mode]
  );

  const handleJoinOnline = useCallback(
    async (playerName: string, code: string) => {
      clearTimers();
      setOnlineError(null);
      setOnlineConnecting(true);
      try {
        const client = ensureOnlineClient();
        await client.send({
          type: 'join_room',
          roomCode: code,
          playerName,
        });
      } catch {
        setOnlineConnecting(false);
        setOnlineError('Tidak bisa terhubung ke server meja online. Coba lagi.');
      }
    },
    [clearTimers, ensureOnlineClient]
  );

  const handleLeaveOnline = useCallback(() => {
    clearTimers();
    const client = onlineClientRef.current;
    if (client) {
      client.send({ type: 'leave_room' }).catch(() => {});
      client.disconnect();
    }
    setIsOnline(false);
    setOnlineSnapshot(null);
    setOnlineError(null);
    setSelectedTileId(null);
    setPhase('TITLE_MENU');
    if (window.location.search.includes('room=')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [clearTimers]);

  const handleCopyInviteLink = useCallback(async () => {
    if (!onlineSnapshot) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(
      onlineSnapshot.roomCode
    )}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Fallback ignored gracefully
    }
    setCopiedCode(true);
    showToast(`Link meja ${onlineSnapshot.roomCode} disalin`, 1800);
    window.setTimeout(() => setCopiedCode(false), 1800);
  }, [onlineSnapshot, showToast]);

  // --- Offline solo game handlers ---
  const startRound = useCallback(
    (
      targetMode: GameMode,
      nextRoundNum: number,
      prevWinner: number | null,
      prevPlayers?: Player[]
    ) => {
      clearTimers();
      setIsOnline(false);
      setOnlineSnapshot(null);
      const deal = dealRound(targetMode, nextRoundNum, prevWinner, prevPlayers);
      setPlayers(deal.players);
      setBoneyard(deal.boneyard);
      setBoard([]);
      setLeftEnd(null);
      setRightEnd(null);
      setTurnIndex(deal.starterIndex);
      setConsecutivePasses(0);
      setMustPlaySixSix(deal.mustPlaySixSix);
      setMoveOrder(0);
      setLastPlayedOrder(null);
      setLastMoverId(null);
      setSelectedTileId(null);
      setRoundResult(null);
      setRoundNumber(nextRoundNum);
      setPhase('PLAYING');
      soundEngine.playDeal();

      const starter = deal.players[deal.starterIndex];
      const reshuffleNote =
        deal.reshuffledCount > 0 ? 'Gocok ulang otomatis (5+ balak). ' : '';
      if (deal.mustPlaySixSix) {
        showToast(
          `${reshuffleNote}${starter.name} membuka ronde dengan Balak 6 (6 | 6)`,
          2900
        );
      } else {
        showToast(
          `${reshuffleNote}Giliran pertama: ${starter.name} (bebas kartu)`,
          2400
        );
      }
    },
    [clearTimers, showToast]
  );

  const handleStartNewMatch = useCallback(() => {
    setLastWinnerId(null);
    setTeamScores([0, 0]);
    startRound(mode, 1, null, undefined);
  }, [mode, startRound]);

  const handleNextRoundSolo = useCallback(() => {
    startRound(mode, roundNumber + 1, lastWinnerId, players);
  }, [mode, roundNumber, lastWinnerId, players, startRound]);

  const handleRestartCurrentMatch = useCallback(() => {
    setLastWinnerId(null);
    setTeamScores([0, 0]);
    startRound(mode, 1, null, undefined);
  }, [mode, startRound]);

  const handleBackToMenu = useCallback(() => {
    if (isOnline) {
      handleLeaveOnline();
      return;
    }
    clearTimers();
    setPhase('TITLE_MENU');
    setRoundResult(null);
    setSelectedTileId(null);
  }, [clearTimers, handleLeaveOnline, isOnline]);

  const finishRound = useCallback(
    (
      currentPlayers: Player[],
      reason: 'empty' | 'deadlock',
      emptyWinnerId?: number,
      sulselFinish?: ReturnType<typeof classifySulselFinish> | null,
      closingMoverId?: number | null
    ) => {
      clearTimers();
      const result = evaluateRoundResult(currentPlayers, reason, emptyWinnerId, {
        mode,
        lastMoverId: closingMoverId ?? lastMoverId,
        sulselFinish,
      });

      const updatedPlayers = currentPlayers.map((p) => {
        if (result.winnerIds.includes(p.id)) {
          return {
            ...p,
            roundsWon: p.roundsWon + 1,
            score: p.score + result.pointsAwarded,
          };
        }
        return p;
      });
      if (isTeamMode(mode) && result.winningTeam !== null && result.winningTeam !== undefined) {
        const winTeam = result.winningTeam;
        setTeamScores((prev) => {
          const next: [number, number] = [prev[0], prev[1]];
          next[winTeam] += result.pointsAwarded;
          return next;
        });
      }
      setPlayers(updatedPlayers);
      setRoundResult(result);
      setLastWinnerId(
        result.nextStarterId ??
          (reason === 'empty' && emptyWinnerId !== undefined
            ? emptyWinnerId
            : (result.winnerIds[0] ?? null))
      );
      setSelectedTileId(null);
      setPhase('ROUND_SUMMARY');

      const humanWon = result.winnerIds.includes(0);
      const isDraw =
        result.winningTeam !== undefined
          ? result.winningTeam === null
          : result.winnerIds.length > 1 && humanWon;

      if (humanWon) soundEngine.playWin();
      else soundEngine.playLose();

      persistPrefs((prev) => {
        const nextStreak = humanWon && !isDraw ? prev.currentStreak + 1 : 0;
        const awarded = humanWon ? result.pointsAwarded : 0;
        return {
          ...prev,
          roundsPlayed: prev.roundsPlayed + 1,
          roundsWon: prev.roundsWon + (humanWon && !isDraw ? 1 : 0),
          roundsLost: prev.roundsLost + (!humanWon ? 1 : 0),
          roundsDrawn: prev.roundsDrawn + (isDraw ? 1 : 0),
          totalScore: prev.totalScore + awarded,
          bestRoundScore: Math.max(prev.bestRoundScore, awarded),
          currentStreak: nextStreak,
          bestStreak: Math.max(prev.bestStreak, nextStreak),
        };
      });
    },
    [clearTimers, lastMoverId, mode, persistPrefs]
  );

  const commitPlayTileSolo = useCallback(
    (playerIdx: number, tile: DominoTile, side: Side) => {
      const player = players[playerIdx];
      if (!player) return;

      const prevBoard = board;
      const prevLeftEnd = leftEnd;
      const prevRightEnd = rightEnd;

      const nextOrder = moveOrder + 1;
      const { nextBoard, nextLeftEnd, nextRightEnd } = applyTileToBoard(
        prevBoard,
        prevLeftEnd,
        prevRightEnd,
        tile,
        side,
        player.id,
        nextOrder
      );

      const nextPlayers = players.map((p, idx) => {
        if (idx !== playerIdx) {
          return { ...p, passedThisRound: false };
        }
        return {
          ...p,
          hand: p.hand.filter((t) => t.id !== tile.id),
          passedThisRound: false,
          lastAction: `Buang ${tile.a}|${tile.b}`,
        };
      });

      soundEngine.playClack(isDouble(tile));
      setBoard(nextBoard);
      setLeftEnd(nextLeftEnd);
      setRightEnd(nextRightEnd);
      setPlayers(nextPlayers);
      setMoveOrder(nextOrder);
      setLastPlayedOrder(nextOrder);
      setLastMoverId(player.id);
      setMustPlaySixSix(false);
      setConsecutivePasses(0);
      setSelectedTileId(null);

      if (!player.isHuman) {
        showToast(`${player.name} meletakkan ${tile.a} | ${tile.b}`, 1800);
      }

      if (nextPlayers[playerIdx].hand.length === 0) {
        const sulselFinish = isSulselMode(mode)
          ? classifySulselFinish(prevBoard, prevLeftEnd, prevRightEnd, tile)
          : null;
        finishRound(nextPlayers, 'empty', player.id, sulselFinish, player.id);
        return;
      }

      setTurnIndex((playerIdx + 1) % nextPlayers.length);
    },
    [board, finishRound, leftEnd, mode, moveOrder, players, rightEnd, showToast]
  );

  const commitPassSolo = useCallback(
    (playerIdx: number) => {
      const player = players[playerIdx];
      if (!player) return;

      soundEngine.playKnock();
      const nextPasses = consecutivePasses + 1;
      const nextPlayers = players.map((p, idx) =>
        idx === playerIdx
          ? { ...p, passedThisRound: true, lastAction: 'Lewat' }
          : p
      );
      setPlayers(nextPlayers);
      setConsecutivePasses(nextPasses);
      setSelectedTileId(null);
      showToast(`${player.name} lewat`, 1600);

      if (nextPasses >= nextPlayers.length) {
        finishRound(nextPlayers, 'deadlock');
        return;
      }

      setTurnIndex((playerIdx + 1) % nextPlayers.length);
    },
    [consecutivePasses, finishRound, players, showToast]
  );

  const commitDrawSolo = useCallback(
    (playerIdx: number) => {
      const player = players[playerIdx];
      if (!player || boneyard.length === 0) return;

      const drawn = boneyard[0];
      const rest = boneyard.slice(1);
      soundEngine.playDraw();

      const nextPlayers = players.map((p, idx) =>
        idx === playerIdx
          ? {
              ...p,
              hand: sortHand([...p.hand, drawn]),
              lastAction: 'Ambil batu',
            }
          : p
      );
      setPlayers(nextPlayers);
      setBoneyard(rest);
      setConsecutivePasses(0);

      if (player.isHuman) {
        showToast(`Kamu mengambil kartu ${drawn.a} | ${drawn.b}`, 1800);
      } else {
        showToast(`${player.name} mengambil batu`, 1500);
      }
    },
    [boneyard, players, showToast]
  );

  // Offline AI Loop
  const currentSoloPlayer = players[turnIndex];
  useEffect(() => {
    if (isOnline || phase !== 'PLAYING' || !currentSoloPlayer || currentSoloPlayer.isHuman) {
      return;
    }

    const delay = 680 + Math.floor(Math.random() * 240);
    aiTimerRef.current = window.setTimeout(() => {
      aiTimerRef.current = null;
      const move = chooseAIMove(
        currentSoloPlayer.hand,
        board,
        leftEnd,
        rightEnd,
        mustPlaySixSix,
        difficulty
      );

      if (move) {
        commitPlayTileSolo(turnIndex, move.tile, move.side);
      } else if (mode === 'draw2' && boneyard.length > 0) {
        commitDrawSolo(turnIndex);
      } else {
        commitPassSolo(turnIndex);
      }
    }, delay);

    return () => {
      if (aiTimerRef.current !== null) {
        window.clearTimeout(aiTimerRef.current);
        aiTimerRef.current = null;
      }
    };
  }, [
    isOnline,
    phase,
    currentSoloPlayer,
    board,
    leftEnd,
    rightEnd,
    mustPlaySixSix,
    difficulty,
    mode,
    boneyard.length,
    turnIndex,
    commitPlayTileSolo,
    commitDrawSolo,
    commitPassSolo,
  ]);

  // Derived active view state (unifies Offline & Online seamlessly!)
  const activeMode = isOnline && onlineSnapshot ? onlineSnapshot.mode : mode;
  const activeRoundNumber =
    isOnline && onlineSnapshot ? onlineSnapshot.roundNumber : roundNumber;
  const activeBoard = isOnline && onlineSnapshot ? onlineSnapshot.board : board;
  const activeLeftEnd = isOnline && onlineSnapshot ? onlineSnapshot.leftEnd : leftEnd;
  const activeRightEnd = isOnline && onlineSnapshot ? onlineSnapshot.rightEnd : rightEnd;
  const activeMustPlaySixSix =
    isOnline && onlineSnapshot ? onlineSnapshot.mustPlaySixSix : mustPlaySixSix;
  const activeLastPlayedOrder =
    isOnline && onlineSnapshot ? onlineSnapshot.lastPlayedOrder : lastPlayedOrder;
  const activeBoneyardCount =
    isOnline && onlineSnapshot ? onlineSnapshot.boneyardCount : boneyard.length;
  const activePhase: GamePhase =
    isOnline && onlineSnapshot
      ? onlineSnapshot.phase === 'ROUND_SUMMARY'
        ? 'ROUND_SUMMARY'
        : 'PLAYING'
      : phase;
  const activeRoundResult =
    isOnline && onlineSnapshot ? onlineSnapshot.roundResult : roundResult;

  const activeTeamScores: [number, number] | undefined = isTeamMode(activeMode)
    ? isOnline && onlineSnapshot?.teamScores
      ? onlineSnapshot.teamScores
      : teamScores
    : undefined;

  const humanSeatIndex = isOnline && onlineSnapshot ? onlineSnapshot.yourSeatIndex : 0;
  const humanTeamIdx = getTeamIndex(humanSeatIndex);

  const viewPlayers: (Player & {
    tileCountOverride?: number;
    statusNote?: string;
    teamTag?: string;
  })[] = useMemo(() => {
    const teamMode = isTeamMode(activeMode);
    if (isOnline && onlineSnapshot) {
      const total = onlineSnapshot.mode === 'draw2' ? 2 : 4;
      return onlineSnapshot.seats.map((s) => {
        const isYou = s.seatIndex === onlineSnapshot.yourSeatIndex;
        const tIdx = s.teamIndex ?? getTeamIndex(s.seatIndex);
        const tag = teamMode
          ? isYou
            ? `Tim ${tIdx === 0 ? 'A' : 'B'}`
            : tIdx === humanTeamIdx
              ? `Tim ${tIdx === 0 ? 'A' : 'B'} · Pasangan`
              : `Tim ${tIdx === 0 ? 'A' : 'B'} · Lawan`
          : undefined;
        return {
          id: s.seatIndex,
          name: isYou ? `${s.name} (Kamu)` : s.name,
          isHuman: isYou,
          avatar: s.isBot ? getBotAvatarByName(s.name) : undefined,
          initials: s.initials,
          hand: isYou ? onlineSnapshot.yourHand : [],
          seat: mapSeatPosition(s.seatIndex, onlineSnapshot.yourSeatIndex, total),
          passedThisRound: s.lastAction === 'Lewat',
          lastAction: s.lastAction,
          roundsWon: s.roundsWon,
          score: s.score,
          tileCountOverride: isYou ? undefined : s.tileCount,
          statusNote: !s.isBot && !s.isConnected ? 'Terputus' : undefined,
          teamTag: tag,
        };
      });
    }
    if (!teamMode) return players;
    return players.map((p) => {
      const tIdx = getTeamIndex(p.id);
      return {
        ...p,
        teamTag: p.isHuman
          ? `Tim ${tIdx === 0 ? 'A' : 'B'}`
          : tIdx === humanTeamIdx
            ? `Tim ${tIdx === 0 ? 'A' : 'B'} · Pasangan`
            : `Tim ${tIdx === 0 ? 'A' : 'B'} · Lawan`,
      };
    });
  }, [activeMode, humanTeamIdx, isOnline, onlineSnapshot, players]);
  const humanPlayer = viewPlayers.find((p) => p.isHuman);
  const activeRoundKey = `${isOnline ? onlineSnapshot?.roomCode ?? 'online' : 'solo'}-${activeRoundNumber}`;

  useEffect(() => {
    setHandOrder([]);
    setSortPreset('none');
    setDraggingTileId(null);
    setDragStartIndex(null);
    setDragOverSlot(null);
    dragStateRef.current = null;
  }, [activeRoundKey]);

  const orderedHand = useMemo(() => {
    const raw = humanPlayer?.hand ?? [];
    if (raw.length <= 1 || handOrder.length === 0) return raw;
    const byId = new Map(raw.map((t) => [t.id, t]));
    const result: DominoTile[] = [];
    const seen = new Set<string>();
    for (const id of handOrder) {
      const tile = byId.get(id);
      if (tile && !seen.has(id)) {
        result.push(tile);
        seen.add(id);
      }
    }
    for (const tile of raw) {
      if (!seen.has(tile.id)) {
        result.push(tile);
      }
    }
    return result;
  }, [humanPlayer?.hand, handOrder]);

  const handleCycleSort = useCallback(() => {
    const nextPreset: 'asc' | 'desc' | 'balak' =
      sortPreset === 'none'
        ? 'asc'
        : sortPreset === 'asc'
          ? 'desc'
          : sortPreset === 'desc'
            ? 'balak'
            : 'asc';
    const sorted = [...orderedHand].sort((x, y) => {
      const px = x.a + x.b;
      const py = y.a + y.b;
      if (nextPreset === 'asc') {
        return px - py || Math.min(x.a, x.b) - Math.min(y.a, y.b) || x.a - y.a;
      }
      if (nextPreset === 'desc') {
        return py - px || Math.max(y.a, y.b) - Math.max(x.a, x.b) || y.a - x.a;
      }
      const dx = isDouble(x) ? 1 : 0;
      const dy = isDouble(y) ? 1 : 0;
      return dy - dx || py - px || Math.max(y.a, y.b) - Math.max(x.a, x.b);
    });
    setHandOrder(sorted.map((t) => t.id));
    setSortPreset(nextPreset);
  }, [orderedHand, sortPreset]);

  const resetDraggedElementStyle = useCallback((index: number | null) => {
    if (index === null) return;
    const el = tileRefs.current[index];
    if (el) {
      el.style.transform = '';
      el.style.zIndex = '';
      el.style.transition = '';
    }
  }, []);

  const handleTilePointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>, tileId: string, index: number) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (orderedHand.length <= 1) return;
      dragStateRef.current = {
        tileId,
        startIndex: index,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        isDragging: false,
        slot: index,
      };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported
      }
    },
    [orderedHand.length]
  );

  const handleTilePointerMove = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const st = dragStateRef.current;
      if (!st || st.pointerId !== e.pointerId) return;

      const dx = e.clientX - st.startX;
      const dy = e.clientY - st.startY;
      if (!st.isDragging) {
        if (Math.hypot(dx, dy) < 8) return;
        st.isDragging = true;
        setDraggingTileId(st.tileId);
        setDragStartIndex(st.startIndex);
        const el = tileRefs.current[st.startIndex];
        if (el) {
          el.style.transition = 'none';
          el.style.zIndex = '30';
        }
      }

      const el = tileRefs.current[st.startIndex];
      if (el) {
        el.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(1.06)`;
      }

      const count = orderedHand.length;
      let nextSlot = count;
      for (let i = 0; i < count; i++) {
        const tileEl = tileRefs.current[i];
        if (!tileEl) continue;
        const rect = tileEl.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        if (e.clientX < centerX) {
          nextSlot = i;
          break;
        }
      }
      if (nextSlot !== st.slot) {
        st.slot = nextSlot;
        setDragOverSlot(nextSlot);
      }
    },
    [orderedHand.length]
  );

  const finishTileDrag = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>, commit: boolean) => {
      const st = dragStateRef.current;
      if (!st || st.pointerId !== e.pointerId) return;

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release errors
      }

      resetDraggedElementStyle(st.startIndex);
      dragStateRef.current = null;
      setDraggingTileId(null);
      setDragStartIndex(null);
      setDragOverSlot(null);

      if (st.isDragging) {
        lastDragEndAtRef.current = Date.now();
        if (commit) {
          const insertIdx = st.startIndex < st.slot ? st.slot - 1 : st.slot;
          if (insertIdx !== st.startIndex && insertIdx >= 0 && insertIdx < orderedHand.length) {
            const nextOrder = orderedHand.map((t) => t.id);
            const [moved] = nextOrder.splice(st.startIndex, 1);
            nextOrder.splice(insertIdx, 0, moved);
            setHandOrder(nextOrder);
            setSortPreset('none');
          }
        }
      }
    },
    [orderedHand, resetDraggedElementStyle]
  );

  const currentTurnPlayer =
    isOnline && onlineSnapshot
      ? viewPlayers.find((p) => p.id === onlineSnapshot.turnSeatIndex)
      : currentSoloPlayer;

  const isHumanTurn =
    activePhase === 'PLAYING' &&
    currentTurnPlayer !== undefined &&
    currentTurnPlayer.isHuman;

  const humanValidMoves = useMemo(() => {
    if (!humanPlayer || !isHumanTurn) return [];
    return getValidMoves(
      humanPlayer.hand,
      activeLeftEnd,
      activeRightEnd,
      activeMustPlaySixSix
    );
  }, [humanPlayer, isHumanTurn, activeLeftEnd, activeRightEnd, activeMustPlaySixSix]);

  const validMoveMap = useMemo(() => {
    const map = new Map<string, Side[]>();
    humanValidMoves.forEach((m) => map.set(m.tile.id, m.sides));
    return map;
  }, [humanValidMoves]);

  const selectedSides: Side[] = useMemo(() => {
    if (!selectedTileId) return [];
    return validMoveMap.get(selectedTileId) ?? [];
  }, [selectedTileId, validMoveMap]);

  const dispatchPlayTile = useCallback(
    (tile: DominoTile, side: Side) => {
      if (isOnline) {
        setSelectedTileId(null);
        onlineClientRef.current
          ?.send({ type: 'play_tile', tileId: tile.id, side })
          .catch(() => showToast('Gagal mengirim langkah ke server'));
      } else {
        commitPlayTileSolo(turnIndex, tile, side);
      }
    },
    [commitPlayTileSolo, isOnline, showToast, turnIndex]
  );

  const dispatchPass = useCallback(() => {
    if (isOnline) {
      setSelectedTileId(null);
      onlineClientRef.current
        ?.send({ type: 'pass_turn' })
        .catch(() => showToast('Gagal mengirim lewat'));
    } else {
      commitPassSolo(turnIndex);
    }
  }, [commitPassSolo, isOnline, showToast, turnIndex]);

  const dispatchDraw = useCallback(() => {
    if (isOnline) {
      setSelectedTileId(null);
      onlineClientRef.current
        ?.send({ type: 'draw_tile' })
        .catch(() => showToast('Gagal mengambil batu'));
    } else {
      commitDrawSolo(turnIndex);
    }
  }, [commitDrawSolo, isOnline, showToast, turnIndex]);

  const handleHumanTileClick = useCallback(
    (tile: DominoTile) => {
      if (!isHumanTurn) return;
      const sides = validMoveMap.get(tile.id);
      if (!sides || sides.length === 0) return;

      if (
        sides.length === 1 ||
        activeLeftEnd === null ||
        activeRightEnd === null ||
        activeLeftEnd === activeRightEnd
      ) {
        dispatchPlayTile(tile, sides[0]);
        return;
      }

      setSelectedTileId((prev) => (prev === tile.id ? null : tile.id));
    },
    [activeLeftEnd, activeRightEnd, dispatchPlayTile, isHumanTurn, validMoveMap]
  );

  const handlePlaceSelectedOnSide = useCallback(
    (side: Side) => {
      if (!isHumanTurn || !selectedTileId || !humanPlayer) return;
      const tile = humanPlayer.hand.find((t) => t.id === selectedTileId);
      if (!tile) return;
      const sides = validMoveMap.get(tile.id);
      if (!sides || !sides.includes(side)) return;
      dispatchPlayTile(tile, side);
    },
    [dispatchPlayTile, humanPlayer, isHumanTurn, selectedTileId, validMoveMap]
  );

  const canHumanPass =
    isHumanTurn &&
    humanValidMoves.length === 0 &&
    (activeMode === 'gaple4' || activeBoneyardCount === 0);

  const canHumanDraw =
    isHumanTurn &&
    humanValidMoves.length === 0 &&
    activeMode === 'draw2' &&
    activeBoneyardCount > 0;

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedTileId) setSelectedTileId(null);
        return;
      }

      if (activePhase !== 'PLAYING' || !isHumanTurn) return;

      if (e.key === ' ' || e.key.toLowerCase() === 'l') {
        if (canHumanPass) {
          e.preventDefault();
          dispatchPass();
        } else if (canHumanDraw) {
          e.preventDefault();
          dispatchDraw();
        }
        return;
      }

      if (e.key >= '1' && e.key <= '9' && orderedHand.length > 0) {
        const idx = Number(e.key) - 1;
        const tile = orderedHand[idx];
        if (tile) {
          handleHumanTileClick(tile);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activePhase,
    canHumanDraw,
    canHumanPass,
    dispatchDraw,
    dispatchPass,
    handleHumanTileClick,
    isHumanTurn,
    orderedHand,
    selectedTileId,
  ]);

  // View routing: Online Lobby
  if (isOnline && onlineSnapshot && onlineSnapshot.phase === 'LOBBY') {
    return (
      <OnlineLobby
        snapshot={onlineSnapshot}
        muted={stats.muted}
        connectionStatus={onlineStatus}
        onToggleMute={handleToggleMute}
        onStartGame={() => {
          onlineClientRef.current?.send({ type: 'start_game' }).catch(() => {});
        }}
        onLeave={handleLeaveOnline}
      />
    );
  }

  // View routing: Title Menu
  if (!isOnline && phase === 'TITLE_MENU') {
    return (
      <TitleScreen
        mode={mode}
        difficulty={difficulty}
        muted={stats.muted}
        initialRoomCode={initialRoomParam}
        onlineError={onlineError}
        connecting={onlineConnecting}
        onModeChange={setMode}
        onDifficultyChange={setDifficulty}
        onToggleMute={handleToggleMute}
        onStartSolo={handleStartNewMatch}
        onCreateOnline={handleCreateOnline}
        onJoinOnline={handleJoinOnline}
        onClearError={() => setOnlineError(null)}
      />
    );
  }

  const leftPlayer = viewPlayers.find((p) => p.seat === 'left');
  const topPlayer = viewPlayers.find((p) => p.seat === 'top');
  const rightPlayer = viewPlayers.find((p) => p.seat === 'right');
  const humanPips = humanPlayer ? handPips(humanPlayer.hand) : 0;

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-[#071f17] text-[#f5f0e6] overflow-hidden">
      {/* Compact Game Top Bar */}
      <header className="shrink-0 h-14 px-3 sm:px-5 flex items-center justify-between gap-4 border-b border-amber-100/10 bg-[#071c15]/95">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleBackToMenu}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium text-emerald-100/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            aria-label={isOnline ? 'Keluar meja' : 'Kembali ke menu'}
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">{isOnline ? 'Keluar' : 'Menu'}</span>
          </button>
          <span className="font-display text-base sm:text-lg font-bold text-[#faf5ea] whitespace-nowrap shrink-0">
            Domino
          </span>
          <span className="hidden md:inline text-xs text-emerald-100/65 tabular-nums whitespace-nowrap">
            Ronde {activeRoundNumber} · {activeMode === 'sulsel_team' ? 'Partner' : 'Sendiri'}
            {activeTeamScores
              ? ` · Tim A ${activeTeamScores[0]} – Tim B ${activeTeamScores[1]}`
              : ''}
            {onlineStatus === 'reconnecting' ? ' · Menyambung ulang...' : ''}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {isOnline && onlineSnapshot && (
            <button
              type="button"
              onClick={handleCopyInviteLink}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/35 text-xs font-mono font-semibold tracking-wider text-amber-200 transition-colors cursor-pointer whitespace-nowrap"
              title="Salin link undangan meja"
            >
              {copiedCode ? (
                <Check className="w-3.5 h-3.5 text-emerald-300" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{onlineSnapshot.roomCode}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleToggleMute}
            className="p-2 rounded-lg text-emerald-100/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label={stats.muted ? 'Nyalakan suara' : 'Bisukan suara'}
            title={stats.muted ? 'Nyalakan suara' : 'Bisukan suara'}
          >
            {stats.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          {!isOnline && (
            <button
              type="button"
              onClick={handleRestartCurrentMatch}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs sm:text-sm font-medium text-[#faf5ea] transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Acak Ulang</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Arena: Teak wood frame + Emerald Felt */}
      <main className="flex-1 min-h-0 p-2 sm:p-3.5 flex flex-col gap-2 sm:gap-2.5">
        <div className="flex-1 min-h-0 rounded-2xl table-wood-frame p-2 sm:p-2.5 flex flex-col">
          <div
            className="relative flex-1 min-h-0 rounded-xl table-felt-inner overflow-hidden grid grid-rows-[auto_1fr] p-2 sm:p-3"
            style={{
              backgroundImage: `url(${feltBg})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            {/* Top Opponent Row */}
            <div className="flex items-center justify-center relative z-10 pb-1">
              {topPlayer && (
                <PlayerSeat
                  player={topPlayer}
                  isActive={activePhase === 'PLAYING' && currentTurnPlayer?.id === topPlayer.id}
                  layout="top"
                  tileCountOverride={topPlayer.tileCountOverride}
                  statusNote={topPlayer.statusNote}
                  teamTag={topPlayer.teamTag}
                />
              )}

              {activeMode === 'draw2' && (
                <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#082219]/80 border border-amber-200/20 text-xs text-amber-100 tabular-nums">
                  <DominoBack width={14} height={24} />
                  <span>{activeBoneyardCount} batu sisa</span>
                </div>
              )}

              {activeLeftEnd !== null && activeRightEnd !== null && (
                <div className="hidden sm:flex items-center gap-2 absolute left-1 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg bg-[#082219]/75 border border-white/10 text-xs text-emerald-100/85 tabular-nums">
                  <span>Ujung:</span>
                  <strong className="text-amber-300">{activeLeftEnd}</strong>
                  <span aria-hidden="true">/</span>
                  <strong className="text-amber-300">{activeRightEnd}</strong>
                </div>
              )}
            </div>

            {/* Middle Row: Left Seat | Domino Board | Right Seat */}
            <div className="min-h-0 flex items-stretch gap-1.5 sm:gap-3">
              {leftPlayer && (
                <div className="hidden md:flex items-center shrink-0 z-10">
                  <PlayerSeat
                    player={leftPlayer}
                    isActive={activePhase === 'PLAYING' && currentTurnPlayer?.id === leftPlayer.id}
                    layout="left"
                    tileCountOverride={leftPlayer.tileCountOverride}
                    statusNote={leftPlayer.statusNote}
                    teamTag={leftPlayer.teamTag}
                  />
                </div>
              )}

              <div className="relative flex-1 min-w-0 min-h-0">
                <BoardChain
                  board={activeBoard}
                  leftEnd={activeLeftEnd}
                  rightEnd={activeRightEnd}
                  pipStyle="merah"
                  lastPlayedOrder={activeLastPlayedOrder}
                  activeTargetSides={selectedSides}
                  onPlaceOnSide={handlePlaceSelectedOnSide}
                  showEmptyHint={isHumanTurn && activeBoard.length === 0}
                  mustPlaySixSix={activeMustPlaySixSix}
                  isHumanTurn={isHumanTurn}
                />

                {selectedTileId && selectedSides.length === 2 && (
                  <div className="animate-toast absolute bottom-2 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-2 rounded-xl bg-[#072017]/95 border border-amber-300/60 shadow-xl">
                    <span className="text-xs font-medium text-amber-100 whitespace-nowrap">
                      Pilih ujung:
                    </span>
                    <button
                      type="button"
                      onClick={() => handlePlaceSelectedOnSide('left')}
                      className="px-3 py-1 rounded-md bg-amber-400 text-[#1b1408] text-xs font-semibold hover:bg-amber-300 cursor-pointer whitespace-nowrap tabular-nums"
                    >
                      Kiri ({activeLeftEnd})
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePlaceSelectedOnSide('right')}
                      className="px-3 py-1 rounded-md bg-amber-400 text-[#1b1408] text-xs font-semibold hover:bg-amber-300 cursor-pointer whitespace-nowrap tabular-nums"
                    >
                      Kanan ({activeRightEnd})
                    </button>
                  </div>
                )}

                {toastText && !selectedTileId && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="animate-toast pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-lg bg-[#071f17]/90 border border-white/15 text-xs sm:text-sm font-medium text-amber-100 shadow-lg whitespace-nowrap"
                  >
                    {toastText}
                  </div>
                )}
              </div>

              {rightPlayer && (
                <div className="hidden md:flex items-center shrink-0 z-10">
                  <PlayerSeat
                    player={rightPlayer}
                    isActive={activePhase === 'PLAYING' && currentTurnPlayer?.id === rightPlayer.id}
                    layout="right"
                    tileCountOverride={rightPlayer.tileCountOverride}
                    statusNote={rightPlayer.statusNote}
                    teamTag={rightPlayer.teamTag}
                  />
                </div>
              )}
            </div>

            {(leftPlayer || rightPlayer) && (
              <div className="flex md:hidden items-center justify-between gap-2 pt-1 text-[11px] text-emerald-100/80 tabular-nums">
                {leftPlayer && (
                  <span
                    className={
                      currentTurnPlayer?.id === leftPlayer.id
                        ? 'text-amber-300 font-semibold'
                        : ''
                    }
                  >
                    {leftPlayer.name}: {leftPlayer.tileCountOverride ?? leftPlayer.hand.length}{' '}
                    kartu · {leftPlayer.score}p
                  </span>
                )}
                {rightPlayer && (
                  <span
                    className={
                      currentTurnPlayer?.id === rightPlayer.id
                        ? 'text-amber-300 font-semibold'
                        : ''
                    }
                  >
                    {rightPlayer.name}: {rightPlayer.tileCountOverride ?? rightPlayer.hand.length}{' '}
                    kartu · {rightPlayer.score}p
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Player Hand Dock */}
        <section
          className={`shrink-0 rounded-xl px-3 sm:px-5 py-2.5 sm:py-3 transition-colors duration-200 ${
            isHumanTurn
              ? 'bg-[#0b2e22] ring-2 ring-amber-400/75'
              : 'bg-[#082219] ring-1 ring-white/10'
          }`}
          aria-label="Kartu di tanganmu"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center justify-between sm:flex-col sm:items-start gap-1 shrink-0 min-w-[140px]">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-[#faf5ea]">
                  {isHumanTurn ? 'Giliran Kamu' : `Giliran ${currentTurnPlayer?.name ?? '...'}`}
                </span>
              </div>
              <p className="text-xs text-emerald-100/75 tabular-nums">
                {orderedHand.length} kartu · {humanPips} mata · {humanPlayer?.score ?? 0} poin
              </p>
              <div className="flex items-center gap-2">
                {isHumanTurn && !canHumanPass && !canHumanDraw && (
                  <p className="hidden sm:block text-[11px] text-emerald-300 font-medium">
                    {selectedTileId
                      ? 'Pilih ujung kiri atau kanan'
                      : `${humanValidMoves.length} kartu bisa dimainkan`}
                  </p>
                )}
                {orderedHand.length > 1 && (
                  <button
                    type="button"
                    onClick={handleCycleSort}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/15 text-[11px] font-medium text-emerald-100/90 transition-colors cursor-pointer"
                    title="Ubah urutan kartu otomatis"
                  >
                    <ArrowUpDown className="w-3 h-3" />
                    {sortPreset === 'asc'
                      ? 'Kecil→Besar'
                      : sortPreset === 'desc'
                        ? 'Besar→Kecil'
                        : sortPreset === 'balak'
                          ? 'Balak Dulu'
                          : 'Urutkan'}
                  </button>
                )}
              </div>
            </div>

            <div
              className={`flex-1 flex items-center sm:justify-center gap-1.5 sm:gap-2.5 pb-1 sm:pb-0 pt-2 select-none ${
                draggingTileId ? 'overflow-visible' : 'overflow-x-auto'
              }`}
            >
              {orderedHand.map((tile, idx) => {
                const sides = validMoveMap.get(tile.id);
                const playable = isHumanTurn && sides !== undefined && sides.length > 0;
                const isSelected = selectedTileId === tile.id;
                const isDragging = draggingTileId === tile.id;
                const dim = isHumanTurn && !playable;
                const showDropBefore =
                  draggingTileId !== null &&
                  dragStartIndex !== null &&
                  dragOverSlot === idx &&
                  dragOverSlot !== dragStartIndex &&
                  dragOverSlot !== dragStartIndex + 1;
                const showDropAfter =
                  draggingTileId !== null &&
                  dragStartIndex !== null &&
                  idx === orderedHand.length - 1 &&
                  dragOverSlot === orderedHand.length &&
                  dragStartIndex !== orderedHand.length - 1;

                return (
                  <button
                    key={tile.id}
                    ref={(el) => {
                      tileRefs.current[idx] = el;
                    }}
                    type="button"
                    onPointerDown={(e) => handleTilePointerDown(e, tile.id, idx)}
                    onPointerMove={handleTilePointerMove}
                    onPointerUp={(e) => finishTileDrag(e, true)}
                    onPointerCancel={(e) => finishTileDrag(e, false)}
                    onClick={() => {
                      if (Date.now() - lastDragEndAtRef.current < 150) {
                        return;
                      }
                      if (playable) {
                        handleHumanTileClick(tile);
                      }
                    }}
                    aria-disabled={!playable}
                    className={`group relative shrink-0 touch-none select-none transition-transform duration-150 focus-visible:outline-none ${
                      isDragging
                        ? 'opacity-90 cursor-grabbing ring-2 ring-amber-400 rounded-md shadow-2xl'
                        : playable
                          ? isSelected
                            ? '-translate-y-2.5 cursor-pointer'
                            : 'hover:-translate-y-2 cursor-pointer'
                          : orderedHand.length > 1
                            ? 'cursor-grab active:cursor-grabbing'
                            : 'cursor-default'
                    }`}
                    aria-label={`Kartu ${tile.a} dan ${tile.b}${playable ? ', bisa dimainkan' : ', tidak cocok'}. Geser untuk atur urutan.`}
                  >
                    {showDropBefore && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -left-1.5 top-0 bottom-0 w-1 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]"
                      />
                    )}
                    {showDropAfter && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-1.5 top-0 bottom-0 w-1 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]"
                      />
                    )}
                    <DominoFace
                      firstVal={tile.a}
                      secondVal={tile.b}
                      orientation="vertical"
                      pipStyle="merah"
                      width={44}
                      height={88}
                      highlighted={playable && !isSelected}
                      selected={isSelected}
                      dimmed={dim && !isDragging}
                    />
                    <span
                      className={`hidden sm:block absolute -top-2 -right-1.5 text-[10px] font-semibold tabular-nums px-1 rounded ${
                        playable
                          ? 'bg-emerald-500 text-[#041d14]'
                          : 'bg-black/60 text-emerald-100/60'
                      }`}
                    >
                      {idx + 1}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-end shrink-0 sm:min-w-[140px]">
              {canHumanDraw ? (
                <button
                  type="button"
                  onClick={dispatchDraw}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-400 text-[#1b1408] text-sm font-semibold hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap shadow-md"
                >
                  <Layers className="w-4 h-4" />
                  Ambil Batu
                </button>
              ) : canHumanPass ? (
                <button
                  type="button"
                  onClick={dispatchPass}
                  className="px-5 py-2.5 rounded-lg bg-amber-400 text-[#1b1408] text-sm font-semibold hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap shadow-md"
                >
                  Lewat
                </button>
              ) : (
                <span className="hidden sm:inline text-xs text-emerald-100/55 whitespace-nowrap">
                  {isHumanTurn ? 'Klik atau geser kartu' : 'Geser kartu untuk urutkan'}
                </span>
              )}
            </div>
          </div>
        </section>
      </main>

      <RoundSummaryModal
        result={activePhase === 'ROUND_SUMMARY' ? activeRoundResult : null}
        roundNumber={activeRoundNumber}
        pipStyle="merah"
        humanSeatIndex={humanSeatIndex}
        isOnline={isOnline}
        isHost={isOnline && onlineSnapshot ? onlineSnapshot.isHost : true}
        onNextRound={() => {
          if (isOnline) {
            onlineClientRef.current?.send({ type: 'next_round' }).catch(() => {});
          } else {
            handleNextRoundSolo();
          }
        }}
        onReturnLobby={
          isOnline
            ? () => {
                onlineClientRef.current?.send({ type: 'return_lobby' }).catch(() => {});
              }
            : undefined
        }
        onBackToMenu={handleBackToMenu}
      />
    </div>
  );
}
