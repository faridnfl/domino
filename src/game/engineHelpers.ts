import type { DominoTile, GameMode, Player } from './types.ts';
import {
  countDoubles,
  createDeck,
  isDouble,
  isSulselMode,
  shuffleDeck,
  sortHand,
  tilePips,
} from './rules.ts';

export { isDouble, sortHand, tilePips };

export function dealRoundWithRules(
  players: Pick<Player, 'id' | 'hand' | 'passedThisRound' | 'lastAction'>[],
  mode: GameMode,
  roundNumber: number,
  lastWinnerId: number | null
): {
  boneyard: DominoTile[];
  starterIndex: number;
  mustPlaySixSix: boolean;
  reshuffledCount: number;
} {
  const tilesPerPlayer = 7;
  const sulsel = isSulselMode(mode);
  const maxAttempts = sulsel ? 12 : 1;

  let boneyard: DominoTile[] = [];
  let reshuffledCount = 0;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const deck = shuffleDeck(createDeck());
    let hasFivePlusBalak = false;

    players.forEach((player, idx) => {
      const start = idx * tilesPerPlayer;
      const hand = sortHand(deck.slice(start, start + tilesPerPlayer));
      if (sulsel && countDoubles(hand) >= 5) {
        hasFivePlusBalak = true;
      }
      player.hand = hand;
      player.passedThisRound = false;
      player.lastAction = undefined;
    });

    boneyard = deck.slice(players.length * tilesPerPlayer);

    if (!hasFivePlusBalak || attempt === maxAttempts - 1) {
      break;
    }
    reshuffledCount += 1;
  }

  let starterIndex = 0;
  let mustPlaySixSix = false;

  // For Gaple 4, Sulsel Solo, and Sulsel Team:
  // Round 1 opens with Balak 6 (6|6); subsequent rounds let previous winner lead freely with any tile!
  if (mode !== 'draw2' && (roundNumber === 1 || lastWinnerId === null)) {
    const holder = players.findIndex((p) =>
      p.hand.some((t) => t.a === 6 && t.b === 6)
    );
    starterIndex = holder >= 0 ? holder : 0;
    mustPlaySixSix = holder >= 0;
  } else if (lastWinnerId !== null) {
    const prevIdx = players.findIndex((p) => p.id === lastWinnerId);
    starterIndex = prevIdx >= 0 ? prevIdx : 0;
    mustPlaySixSix = false;
  } else {
    let bestPlayer = 0;
    let bestScore = -1;
    players.forEach((p, idx) => {
      p.hand.forEach((t) => {
        const s = isDouble(t) ? 100 + tilePips(t) : tilePips(t);
        if (s > bestScore) {
          bestScore = s;
          bestPlayer = idx;
        }
      });
    });
    starterIndex = bestPlayer;
  }

  return { boneyard, starterIndex, mustPlaySixSix, reshuffledCount };
}
