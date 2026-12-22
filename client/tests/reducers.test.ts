import gameReducer, {
  addPlayer,
  removePlayer,
  resetArena,
  addChatMessage,
  addReaction,
  removeReaction,
  setReadyPlayers,
} from '../src/store/slices/arena';
import { describe, it, expect } from 'vitest';
import { rankPlayers } from '../src/components/game/arena/ranking';

describe('Arena membership reducer', () => {
  it('upserts players by stable user ID and allows duplicate display names', () => {
    const first = gameReducer(undefined, addPlayer({ id: 7, name: 'Alex', cumlativeScore: 0 }));
    const duplicateJoin = gameReducer(first, addPlayer({ id: 7, name: 'Alex', cumlativeScore: 12 }));
    const sameNameDifferentUser = gameReducer(duplicateJoin, addPlayer({ id: 8, name: 'Alex', cumlativeScore: 0 }));

    expect(sameNameDifferentUser.playersStats).toHaveLength(2);
    expect(sameNameDifferentUser.playersStats.find((player) => player.id === 7)?.cumlativeScore).toBe(12);
  });

  it('removes only the player matching the stable user ID and is idempotent', () => {
    const populated = gameReducer(
      gameReducer(undefined, addPlayer({ id: 7, name: 'Alex', cumlativeScore: 0 })),
      addPlayer({ id: 8, name: 'Alex', cumlativeScore: 0 }),
    );
    const once = gameReducer(populated, removePlayer(7));
    const twice = gameReducer(once, removePlayer(7));

    expect(once.playersStats.map((player) => player.id)).toEqual([8]);
    expect(twice.playersStats).toEqual(once.playersStats);
  });

  it('clears room and arena state when the player leaves', () => {
    const active = gameReducer(
      gameReducer(undefined, addPlayer({ id: 7, name: 'Alex', cumlativeScore: 20 })),
      { type: 'arena/applyGameState', payload: { status: 'room:in', gameState: 'PLAYING', timer: 30 } },
    );
    const cleared = gameReducer(active, resetArena());

    expect(cleared.status).toBe('idle');
    expect(cleared.playersStats).toEqual([]);
    expect(cleared.gameState).toBeUndefined();
    expect(cleared.timer).toBeUndefined();
  });
});


describe('Arena social state', () => {
  it('initializes new room members as not ready and removes their readiness on leave', () => {
    const joined = gameReducer(undefined, addPlayer({ id: 12, name: 'Nova', cumlativeScore: 0 }));
    expect(joined.readyPlayers['12']).toBe(false);

    const ready = gameReducer(joined, setReadyPlayers({ '12': true }));
    expect(ready.readyPlayers['12']).toBe(true);

    const left = gameReducer(ready, removePlayer(12));
    expect(left.readyPlayers['12']).toBeUndefined();
  });

  it('stores bounded chat history and removes expired reactions by event ID', () => {
    let state = gameReducer(undefined, addChatMessage({
      id: 12,
      name: 'Nova',
      message: 'Good luck!',
      createdAt: '2026-12-22T10:00:00.000Z',
    }));

    const reaction = {
      eventId: '12-2026-12-22T10:00:01.000Z',
      id: 12,
      name: 'Nova',
      reaction: '🔥',
      createdAt: '2026-12-22T10:00:01.000Z',
    };
    state = gameReducer(state, addReaction(reaction));
    expect(state.chatMessages).toHaveLength(1);
    expect(state.reactions).toHaveLength(1);

    state = gameReducer(state, removeReaction(reaction.eventId));
    expect(state.reactions).toHaveLength(0);
  });
});


describe('Competitive ranking', () => {
  it('uses the server tie-break: score descending, then stable user ID ascending', () => {
    const ranked = rankPlayers([
      { id: 30, name: 'Zed', cumlativeScore: 100 },
      { id: 12, name: 'Nova', cumlativeScore: 100 },
      { id: 4, name: 'Ari', cumlativeScore: 120 },
      { id: 7, name: 'Mika', cumlativeScore: 90 },
    ]);

    expect(ranked.map((player) => player.id)).toEqual([4, 12, 30, 7]);
  });
});
