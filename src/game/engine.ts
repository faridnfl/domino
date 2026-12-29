import type { GameMode, Player } from './types';
import { dealRoundWithRules, isDouble, sortHand, tilePips } from './engineHelpers';

export {
  applyTileToBoard,
  canPlayTileOnSide,
  chooseAIMove,
  classifySulselFinish,
  countDoubles,
  createDeck,
  evaluateRoundResult,
  getTeamIndex,
  getTeamLabel,
  getValidMoves,
  handPips,
  isDouble,
  isSulselMode,
  isTeamMode,
  shuffleDeck,
  sortHand,
  tilePips,
} from './rules';
export type { ValidMoveOption } from './rules';

import budiAvatar from '/src/assets/images/avatar_budi_1798526833625.jpg';
import andiAvatar from '/src/assets/images/avatar_andi_1798526834585.jpg';
import sariAvatar from '/src/assets/images/avatar_sari_1798526835476.jpg';

export function getBotAvatarByName(name: string): string | undefined {
  if (name === 'Pak Budi') return budiAvatar;
  if (name === 'Mas Andi') return andiAvatar;
  if (name === 'Bu Sari') return sariAvatar;
  return undefined;
}

export function createPlayers(mode: GameMode, previous?: Player[]): Player[] {
  const prevById = new Map<number, Player>();
  previous?.forEach((p) => prevById.set(p.id, p));

  if (mode === 'draw2') {
    return [
      {
        id: 0,
        name: 'Kamu',
        isHuman: true,
        initials: 'KM',
        hand: [],
        seat: 'bottom',
        passedThisRound: false,
        roundsWon: prevById.get(0)?.roundsWon ?? 0,
        score: prevById.get(0)?.score ?? 0,
      },
      {
        id: 2,
        name: 'Pak Budi',
        isHuman: false,
        avatar: budiAvatar,
        initials: 'PB',
        hand: [],
        seat: 'top',
        passedThisRound: false,
        roundsWon: prevById.get(2)?.roundsWon ?? 0,
        score: prevById.get(2)?.score ?? 0,
      },
    ];
  }

  return [
    {
      id: 0,
      name: 'Kamu',
      isHuman: true,
      initials: 'KM',
      hand: [],
      seat: 'bottom',
      passedThisRound: false,
      roundsWon: prevById.get(0)?.roundsWon ?? 0,
      score: prevById.get(0)?.score ?? 0,
    },
    {
      id: 1,
      name: 'Pak Budi',
      isHuman: false,
      avatar: budiAvatar,
      initials: 'PB',
      hand: [],
      seat: 'left',
      passedThisRound: false,
      roundsWon: prevById.get(1)?.roundsWon ?? 0,
      score: prevById.get(1)?.score ?? 0,
    },
    {
      id: 2,
      name: 'Mas Andi',
      isHuman: false,
      avatar: andiAvatar,
      initials: 'MA',
      hand: [],
      seat: 'top',
      passedThisRound: false,
      roundsWon: prevById.get(2)?.roundsWon ?? 0,
      score: prevById.get(2)?.score ?? 0,
    },
    {
      id: 3,
      name: 'Bu Sari',
      isHuman: false,
      avatar: sariAvatar,
      initials: 'BS',
      hand: [],
      seat: 'right',
      passedThisRound: false,
      roundsWon: prevById.get(3)?.roundsWon ?? 0,
      score: prevById.get(3)?.score ?? 0,
    },
  ];
}

export interface DealSetup {
  players: Player[];
  boneyard: import('./types').DominoTile[];
  starterIndex: number;
  mustPlaySixSix: boolean;
  reshuffledCount: number;
}

export function dealRound(
  mode: GameMode,
  roundNumber: number,
  lastWinnerId: number | null,
  previousPlayers?: Player[]
): DealSetup {
  const players = createPlayers(mode, previousPlayers);
  const { boneyard, starterIndex, mustPlaySixSix, reshuffledCount } = dealRoundWithRules(
    players,
    mode,
    roundNumber,
    lastWinnerId
  );
  void isDouble;
  void sortHand;
  void tilePips;
  return { players, boneyard, starterIndex, mustPlaySixSix, reshuffledCount };
}
