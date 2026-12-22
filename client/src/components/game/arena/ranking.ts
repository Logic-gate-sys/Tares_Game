export interface RankedPlayer {
  id: number;
  name: string;
  cumlativeScore: number;
}

/**
 * Match ranking must use the same deterministic tie-break as the Go service:
 * highest cumulative score first, then lowest stable user ID.
 */
export function rankPlayers<T extends RankedPlayer>(players: readonly T[]): T[] {
  return [...players].sort(
    (a, b) => b.cumlativeScore - a.cumlativeScore || a.id - b.id
  );
}
