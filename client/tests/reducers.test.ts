import gameReducer, { addPlayer, removePlayer, resetArena } from '../src/store/slices/arena';
import { describe, it, expect } from 'vitest';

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
