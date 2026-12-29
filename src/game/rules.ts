import type {
  Difficulty,
  DominoTile,
  GameMode,
  PipValue,
  PlacedTile,
  Player,
  RoundResult,
  Side,
  WinType,
} from './types.ts';

export function isSulselMode(mode: GameMode): boolean {
  return mode === 'sulsel_solo' || mode === 'sulsel_team';
}

export function isTeamMode(mode: GameMode): boolean {
  return mode === 'sulsel_team';
}

/** Opposite seats partner together: (0,2) = Tim A (0), (1,3) = Tim B (1) */
export function getTeamIndex(seatId: number): 0 | 1 {
  return seatId % 2 === 0 ? 0 : 1;
}

export function getTeamLabel(teamIndex: 0 | 1): string {
  return teamIndex === 0 ? 'Tim A' : 'Tim B';
}

export function createDeck(): DominoTile[] {
  const deck: DominoTile[] = [];
  for (let a = 0; a <= 6; a++) {
    for (let b = a; b <= 6; b++) {
      deck.push({
        id: `${a}-${b}`,
        a: a as PipValue,
        b: b as PipValue,
      });
    }
  }
  return deck;
}

export function shuffleDeck(deck: DominoTile[]): DominoTile[] {
  const arr = [...deck];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function isDouble(tile: DominoTile): boolean {
  return tile.a === tile.b;
}

export function countDoubles(hand: DominoTile[]): number {
  return hand.reduce((count, t) => count + (isDouble(t) ? 1 : 0), 0);
}

export function tilePips(tile: DominoTile): number {
  return tile.a + tile.b;
}

export function handPips(hand: DominoTile[]): number {
  return hand.reduce((sum, t) => sum + tilePips(t), 0);
}

export function sortHand(hand: DominoTile[]): DominoTile[] {
  return [...hand].sort((x, y) => {
    const dx = isDouble(x) ? 1 : 0;
    const dy = isDouble(y) ? 1 : 0;
    if (dx !== dy) return dy - dx;
    const px = tilePips(x);
    const py = tilePips(y);
    if (px !== py) return py - px;
    return y.b - x.b || y.a - x.a;
  });
}

export function canPlayTileOnSide(
  tile: DominoTile,
  sideVal: PipValue
): boolean {
  return tile.a === sideVal || tile.b === sideVal;
}

export interface ValidMoveOption {
  tile: DominoTile;
  sides: Side[];
}

export function getValidMoves(
  hand: DominoTile[],
  leftEnd: PipValue | null,
  rightEnd: PipValue | null,
  mustPlaySixSix: boolean
): ValidMoveOption[] {
  if (leftEnd === null || rightEnd === null) {
    if (mustPlaySixSix) {
      const sixSix = hand.find((t) => t.a === 6 && t.b === 6);
      return sixSix ? [{ tile: sixSix, sides: ['right'] }] : [];
    }
    return hand.map((tile) => ({ tile, sides: ['right'] }));
  }

  const options: ValidMoveOption[] = [];
  for (const tile of hand) {
    const sides: Side[] = [];
    if (canPlayTileOnSide(tile, leftEnd)) sides.push('left');
    if (canPlayTileOnSide(tile, rightEnd)) sides.push('right');
    if (sides.length > 0) {
      options.push({ tile, sides });
    }
  }
  return options;
}

export function applyTileToBoard(
  board: PlacedTile[],
  leftEnd: PipValue | null,
  rightEnd: PipValue | null,
  tile: DominoTile,
  side: Side,
  playedBy: number,
  order: number
): {
  nextBoard: PlacedTile[];
  nextLeftEnd: PipValue;
  nextRightEnd: PipValue;
  placed: PlacedTile;
} {
  if (board.length === 0 || leftEnd === null || rightEnd === null) {
    const placed: PlacedTile = {
      tile,
      matchVal: tile.a,
      openVal: tile.b,
      branch: 'anchor',
      playedBy,
      order,
    };
    return {
      nextBoard: [placed],
      nextLeftEnd: tile.a,
      nextRightEnd: tile.b,
      placed,
    };
  }

  if (side === 'left') {
    const matchVal = leftEnd;
    const openVal = tile.a === leftEnd ? tile.b : tile.a;
    const placed: PlacedTile = {
      tile,
      matchVal,
      openVal,
      branch: 'left',
      playedBy,
      order,
    };
    return {
      nextBoard: [...board, placed],
      nextLeftEnd: openVal,
      nextRightEnd: rightEnd,
      placed,
    };
  }

  const matchVal = rightEnd;
  const openVal = tile.a === rightEnd ? tile.b : tile.a;
  const placed: PlacedTile = {
    tile,
    matchVal,
    openVal,
    branch: 'right',
    playedBy,
    order,
  };
  return {
    nextBoard: [...board, placed],
    nextLeftEnd: leftEnd,
    nextRightEnd: openVal,
    placed,
  };
}

/**
 * Classify a winning empty-hand finish under South Sulawesi (PORDI) rules:
 * - Apollo (5 pts): Double closes two identical open ends when all 7 tiles of that number are on the board
 * - Ceki Palang (4 pts): Double closes two identical open ends
 * - Ceki (3 pts): Non-double matches both distinct open ends simultaneously
 * - Domi Balak (2 pts): Winning last tile is a double
 * - Domi Biasa (1 pt): Standard empty-hand finish
 */
export function classifySulselFinish(
  prevBoard: PlacedTile[],
  prevLeftEnd: PipValue | null,
  prevRightEnd: PipValue | null,
  lastTile: DominoTile
): { winType: WinType; label: string; points: number } {
  const dbl = isDouble(lastTile);

  if (prevLeftEnd !== null && prevRightEnd !== null) {
    if (prevLeftEnd === prevRightEnd && dbl && lastTile.a === prevLeftEnd) {
      const targetVal = prevLeftEnd;
      const onBoardBefore = prevBoard.filter(
        (pt) => pt.tile.a === targetVal || pt.tile.b === targetVal
      ).length;
      if (onBoardBefore >= 6) {
        return {
          winType: 'apollo',
          label: 'Apollo (Palang Buntu)',
          points: 5,
        };
      }
      return {
        winType: 'palang',
        label: 'Ceki Palang',
        points: 4,
      };
    }

    if (
      prevLeftEnd !== prevRightEnd &&
      ((lastTile.a === prevLeftEnd && lastTile.b === prevRightEnd) ||
        (lastTile.a === prevRightEnd && lastTile.b === prevLeftEnd))
    ) {
      return {
        winType: 'ceki',
        label: 'Ceki',
        points: 3,
      };
    }
  }

  if (dbl) {
    return {
      winType: 'balak',
      label: 'Domi Balak',
      points: 2,
    };
  }

  return {
    winType: 'biasa',
    label: 'Domi Biasa',
    points: 1,
  };
}

export interface EvaluateOptions {
  mode?: GameMode;
  lastMoverId?: number | null;
  sulselFinish?: { winType: WinType; label: string; points: number } | null;
}

export function evaluateRoundResult(
  players: Pick<Player, 'id' | 'name' | 'isHuman' | 'hand'>[],
  reason: 'empty' | 'deadlock',
  emptyWinnerId?: number,
  options?: EvaluateOptions
): RoundResult {
  const mode = options?.mode ?? 'gaple4';
  const sulsel = isSulselMode(mode);
  const teamMode = isTeamMode(mode);
  const lastMoverId = options?.lastMoverId ?? null;

  const pipsList = players.map((p) => ({
    player: p,
    pips: handPips(p.hand),
    count: p.hand.length,
    teamIndex: teamMode ? getTeamIndex(p.id) : undefined,
  }));

  let winnerIds: number[] = [];
  let winningTeam: 0 | 1 | null = null;
  let teamPips: [number, number] | undefined = undefined;
  let kandangPlayerId: number | null = null;
  let closerPlayerId: number | null = reason === 'deadlock' ? lastMoverId : null;
  let catcherPlayerId: number | null = null;
  let nextStarterId: number | null = null;
  let winType: WinType = reason === 'deadlock' ? 'kandang' : 'gaple';
  let winTypeLabel = reason === 'deadlock' ? 'Buntu' : 'Kartu Habis';
  let pointsAwarded = 0;

  if (teamMode) {
    if (reason === 'empty' && emptyWinnerId !== undefined) {
      winningTeam = getTeamIndex(emptyWinnerId);
      winnerIds = players
        .filter((p) => getTeamIndex(p.id) === winningTeam)
        .map((p) => p.id);
      nextStarterId = emptyWinnerId;
      const finish = options?.sulselFinish ?? {
        winType: 'biasa' as WinType,
        label: 'Domi Biasa',
        points: 1,
      };
      winType = finish.winType;
      winTypeLabel = finish.label;
      pointsAwarded = finish.points;
    } else {
      // South Sulawesi Palang / Kandang rule:
      // Compare ONLY the player who closed the table ("yang kasih palang")
      // against each opponent's individual pip total (NOT summed with partner!).
      const closerEntry =
        (lastMoverId !== null
          ? pipsList.find((x) => x.player.id === lastMoverId)
          : undefined) ?? pipsList[0];
      closerPlayerId = closerEntry.player.id;
      const closerTeam = getTeamIndex(closerEntry.player.id);

      const opponents = pipsList
        .filter((x) => getTeamIndex(x.player.id) !== closerTeam)
        .sort((a, b) => a.pips - b.pips || a.count - b.count);

      const bestOpponent = opponents[0];

      if (bestOpponent && bestOpponent.pips < closerEntry.pips) {
        // Opponent catches/eats the closer ("tangkap kandang")!
        catcherPlayerId = bestOpponent.player.id;
        kandangPlayerId = closerEntry.player.id;
        winningTeam = getTeamIndex(bestOpponent.player.id);
        winnerIds = players
          .filter((p) => getTeamIndex(p.id) === winningTeam)
          .map((p) => p.id);
        nextStarterId = bestOpponent.player.id;
        winType = 'kandang';
        winTypeLabel = 'Kena Kandang';
        pointsAwarded = 2;
      } else if (bestOpponent && bestOpponent.pips === closerEntry.pips) {
        // Exact tie between closer and lowest opponent
        winningTeam = null;
        winnerIds = [closerEntry.player.id, bestOpponent.player.id];
        nextStarterId = closerEntry.player.id;
        winType = 'kandang';
        winTypeLabel = 'Palang Seri';
        pointsAwarded = 0;
      } else {
        // Neither opponent beat the closer -> closer's team wins the palang!
        winningTeam = closerTeam;
        winnerIds = players
          .filter((p) => getTeamIndex(p.id) === winningTeam)
          .map((p) => p.id);
        nextStarterId = closerEntry.player.id;
        winType = 'kandang';
        winTypeLabel = 'Palang Menang';
        pointsAwarded = 1;
      }
    }
  } else {
    // Individual scoring (gaple4, draw2, sulsel_solo)
    if (reason === 'empty' && emptyWinnerId !== undefined) {
      winnerIds = [emptyWinnerId];
      nextStarterId = emptyWinnerId;
      if (sulsel) {
        const finish = options?.sulselFinish ?? {
          winType: 'biasa' as WinType,
          label: 'Domi Biasa',
          points: 1,
        };
        winType = finish.winType;
        winTypeLabel = finish.label;
        pointsAwarded = finish.points;
      } else {
        const othersPips = pipsList
          .filter((x) => !winnerIds.includes(x.player.id))
          .reduce((sum, x) => sum + x.pips, 0);
        pointsAwarded = Math.max(0, othersPips);
      }
    } else if (sulsel) {
      // Compare ONLY the closer ("yang kasih palang") against each other player individually
      const closerEntry =
        (lastMoverId !== null
          ? pipsList.find((x) => x.player.id === lastMoverId)
          : undefined) ?? pipsList[0];
      closerPlayerId = closerEntry.player.id;

      const others = pipsList
        .filter((x) => x.player.id !== closerEntry.player.id)
        .sort((a, b) => a.pips - b.pips || a.count - b.count);

      const bestOther = others[0];

      if (bestOther && bestOther.pips < closerEntry.pips) {
        catcherPlayerId = bestOther.player.id;
        kandangPlayerId = closerEntry.player.id;
        const tiedOthers = others.filter((o) => o.pips === bestOther.pips && o.count === bestOther.count);
        winnerIds = tiedOthers.map((o) => o.player.id);
        nextStarterId = bestOther.player.id;
        winType = 'kandang';
        winTypeLabel = 'Kena Kandang';
        pointsAwarded = 2;
      } else if (bestOther && bestOther.pips === closerEntry.pips) {
        const tiedOthers = others.filter((o) => o.pips === bestOther.pips);
        winnerIds = [closerEntry.player.id, ...tiedOthers.map((o) => o.player.id)];
        nextStarterId = closerEntry.player.id;
        winType = 'kandang';
        winTypeLabel = 'Palang Seri';
        pointsAwarded = 0;
      } else {
        winnerIds = [closerEntry.player.id];
        nextStarterId = closerEntry.player.id;
        winType = 'kandang';
        winTypeLabel = 'Palang Menang';
        pointsAwarded = 1;
      }
    } else {
      const minPips = Math.min(...pipsList.map((x) => x.pips));
      const tiedPips = pipsList.filter((x) => x.pips === minPips);
      const minCount = Math.min(...tiedPips.map((x) => x.count));
      const tiedCount = tiedPips.filter((x) => x.count === minCount);
      winnerIds = tiedCount.map((x) => x.player.id);
      nextStarterId = winnerIds[0] ?? null;
      const othersPips = pipsList
        .filter((x) => !winnerIds.includes(x.player.id))
        .reduce((sum, x) => sum + x.pips, 0);
      pointsAwarded =
        winnerIds.length > 0 ? Math.max(0, Math.round(othersPips / winnerIds.length)) : 0;
    }
  }

  const getPlayerName = (id: number | null) =>
    id === null ? 'Pemain' : (players.find((p) => p.id === id)?.name ?? 'Pemain');
  const getPlayerPips = (id: number | null) =>
    id === null ? 0 : (pipsList.find((x) => x.player.id === id)?.pips ?? 0);

  const winnerNames = players
    .filter((p) => winnerIds.includes(p.id))
    .map((p) => p.name)
    .join(' & ');

  let summaryText = '';
  if (teamMode && reason === 'empty' && winningTeam !== null) {
    const tName = getTeamLabel(winningTeam);
    summaryText = `${tName} (${winnerNames}) menang dengan ${winTypeLabel}!`;
  } else if (teamMode && reason === 'deadlock' && winningTeam !== null) {
    const tName = getTeamLabel(winningTeam);
    if (catcherPlayerId !== null && kandangPlayerId !== null) {
      summaryText = `${getPlayerName(kandangPlayerId)} palang (${getPlayerPips(kandangPlayerId)} mata) ditangkap ${getPlayerName(catcherPlayerId)} (${getPlayerPips(catcherPlayerId)} mata) — ${tName} menang!`;
    } else {
      summaryText = `${getPlayerName(closerPlayerId)} palang (${getPlayerPips(closerPlayerId)} mata) aman dari lawan — ${tName} menang!`;
    }
  } else if (teamMode && winningTeam === null) {
    summaryText = `Palang seri! ${getPlayerName(closerPlayerId)} dan lawan sama-sama ${getPlayerPips(closerPlayerId)} mata.`;
  } else if (reason === 'empty') {
    summaryText = sulsel
      ? `${winnerNames} menghabiskan kartu dengan ${winTypeLabel}!`
      : `${winnerNames} menghabiskan kartu lebih dulu!`;
  } else if (catcherPlayerId !== null && kandangPlayerId !== null) {
    summaryText = `${getPlayerName(kandangPlayerId)} palang (${getPlayerPips(kandangPlayerId)} mata) ditangkap ${getPlayerName(catcherPlayerId)} (${getPlayerPips(catcherPlayerId)} mata) — ${winnerNames} menang!`;
  } else if (sulsel && winnerIds.length === 1) {
    summaryText = `${getPlayerName(closerPlayerId)} palang (${getPlayerPips(closerPlayerId)} mata) aman — tidak ada lawan yang lebih kecil!`;
  } else {
    summaryText =
      winnerIds.length > 1
        ? `Palang seri antara ${winnerNames} (${getPlayerPips(closerPlayerId)} mata).`
        : `Permainan buntu! ${winnerNames} menang dengan jumlah mata terkecil.`;
  }

  return {
    reason,
    winnerIds,
    pointsAwarded,
    winType,
    winTypeLabel,
    winningTeam,
    teamPips,
    closerPlayerId,
    catcherPlayerId,
    nextStarterId,
    kandangPlayerId,
    playerBreakdown: pipsList.map((x) => ({
      playerId: x.player.id,
      name: x.player.name,
      isHuman: x.player.isHuman,
      pips: x.pips,
      tilesLeft: x.player.hand,
      isWinner: winnerIds.includes(x.player.id),
      teamIndex: x.teamIndex,
      isKandang: kandangPlayerId !== null && x.player.id === kandangPlayerId,
      isCloser: closerPlayerId !== null && x.player.id === closerPlayerId,
      isCatcher: catcherPlayerId !== null && x.player.id === catcherPlayerId,
    })),
    summaryText,
  };
}

/**
 * Pick an AI move according to difficulty level
 */
export function chooseAIMove(
  hand: DominoTile[],
  board: PlacedTile[],
  leftEnd: PipValue | null,
  rightEnd: PipValue | null,
  mustPlaySixSix: boolean,
  difficulty: Difficulty
): { tile: DominoTile; side: Side } | null {
  const options = getValidMoves(hand, leftEnd, rightEnd, mustPlaySixSix);
  if (options.length === 0) return null;

  const candidates: { tile: DominoTile; side: Side; score: number }[] = [];

  const suitCount = new Array<number>(7).fill(0);
  hand.forEach((t) => {
    suitCount[t.a]++;
    if (t.b !== t.a) suitCount[t.b]++;
  });

  const boardCount = new Array<number>(7).fill(0);
  board.forEach((pt) => {
    boardCount[pt.tile.a]++;
    if (pt.tile.b !== pt.tile.a) boardCount[pt.tile.b]++;
  });

  for (const opt of options) {
    for (const side of opt.sides) {
      let score = Math.random() * 2;

      if (difficulty === 'santai') {
        score += Math.random() * 14 + (isDouble(opt.tile) ? 3 : 0);
      } else if (difficulty === 'standar') {
        score += tilePips(opt.tile) * 1.6;
        if (isDouble(opt.tile)) score += 6.5;
        if (leftEnd !== null && rightEnd !== null) {
          const matchEnd = side === 'left' ? leftEnd : rightEnd;
          const newOpen = opt.tile.a === matchEnd ? opt.tile.b : opt.tile.a;
          score +=
            (suitCount[newOpen] - (opt.tile.a === newOpen || opt.tile.b === newOpen ? 1 : 0)) * 3;
        }
      } else {
        const boardMaturity = board.length / 20;
        score += tilePips(opt.tile) * (1.8 + boardMaturity * 1.4);
        if (isDouble(opt.tile)) {
          score += 9 + opt.tile.a * 1.2;
        }

        if (leftEnd !== null && rightEnd !== null) {
          const matchEnd = side === 'left' ? leftEnd : rightEnd;
          const otherEnd = side === 'left' ? rightEnd : leftEnd;
          const newOpen = opt.tile.a === matchEnd ? opt.tile.b : opt.tile.a;

          const remainingMatchesForNew = suitCount[newOpen] - 1;
          const totalSeenNew = boardCount[newOpen] + suitCount[newOpen];

          score += remainingMatchesForNew * 5.2;

          if (totalSeenNew >= 6 && remainingMatchesForNew >= 1) {
            score += 7.5;
          }

          if (newOpen === otherEnd && remainingMatchesForNew >= 1) {
            score += 5.5;
          }

          if (remainingMatchesForNew === 0 && suitCount[otherEnd] === 0) {
            score -= 6;
          }
        }
      }

      candidates.push({ tile: opt.tile, side, score });
    }
  }

  candidates.sort((x, y) => y.score - x.score);
  return { tile: candidates[0].tile, side: candidates[0].side };
}
