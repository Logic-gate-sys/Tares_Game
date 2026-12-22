// src/repositories/stats.repository.ts
import { and, asc, desc, eq, isNotNull, sql } from 'drizzle-orm';
import { db } from '#config/database';
import { CompletedMatchResults, PlayerStats, Seasons, Users } from '#db/schema';
import { ALL_TIME_START, currentWeekStart } from '#utils/period';

export type StatPeriod = 'weekly' | 'all_time';

export function findChampions(limit: number) {
  return db
    .select({
      id: Users.id,
      name: Users.username,
      avatarUrl: Users.avatarUrl,
      season: Seasons.number,
      winRate: Seasons.championWinRate,
      words: Seasons.championWords,
    })
    .from(Seasons)
    .innerJoin(Users, eq(Users.id, Seasons.championId))
    .where(isNotNull(Seasons.closedAt))
    .orderBy(desc(Seasons.number))
    .limit(limit);
}

export function findLeaderboard(params: {
  period: StatPeriod;
  periodStart: Date;
  page: number;
  limit: number;
}) {
  return db
    .select({
      id: Users.id,
      name: Users.username,
      avatarUrl: Users.avatarUrl,
      words: PlayerStats.wordsUnscrambled,
      gamesPlayed: PlayerStats.gamesPlayed,
      gamesWon: PlayerStats.gamesWon,
    })
    .from(PlayerStats)
    .innerJoin(Users, eq(Users.id, PlayerStats.userId))
    .where(and(
      eq(PlayerStats.period, params.period),
      eq(PlayerStats.periodStart, params.periodStart),
    ))
    .orderBy(
      desc(PlayerStats.wordsUnscrambled),
      desc(PlayerStats.gamesWon),
      asc(PlayerStats.userId),
    )
    .limit(params.limit)
    .offset((params.page - 1) * params.limit);
}

export async function findPlayerCompetitiveProfile(userId: number) {
  const [user] = await db
    .select({
      id: Users.id,
      username: Users.username,
      bio: Users.bio,
      avatarUrl: Users.avatarUrl,
      playerLevel: Users.playerLevel,
      rank: Users.rank,
      totalScore: Users.totalScore,
      wins: Users.wins,
      accuracy: Users.accuracy,
      createdAt: Users.createdAt,
    })
    .from(Users)
    .where(eq(Users.id, userId))
    .limit(1);

  if (!user) return undefined;

  const [stats] = await db
    .select({
      wordsUnscrambled: PlayerStats.wordsUnscrambled,
      gamesPlayed: PlayerStats.gamesPlayed,
      gamesWon: PlayerStats.gamesWon,
    })
    .from(PlayerStats)
    .where(and(
      eq(PlayerStats.userId, userId),
      eq(PlayerStats.period, 'all_time'),
      eq(PlayerStats.periodStart, ALL_TIME_START),
    ))
    .limit(1);

  const gamesPlayed = stats?.gamesPlayed ?? 0;
  const gamesWon = stats?.gamesWon ?? 0;

  return {
    ...user,
    wordsUnscrambled: stats?.wordsUnscrambled ?? 0,
    gamesPlayed,
    gamesWon,
    winRate: gamesPlayed > 0 ? (gamesWon / gamesPlayed) * 100 : 0,
  };
}

export async function findPlayerMatchHistory(userId: number, page: number, limit: number) {
  const where = eq(CompletedMatchResults.userId, userId);
  const [countRow] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(CompletedMatchResults)
    .where(where);

  const rows = await db
    .select({
      id: CompletedMatchResults.id,
      matchId: CompletedMatchResults.matchId,
      score: CompletedMatchResults.score,
      wordsUnscrambled: CompletedMatchResults.wordsUnscrambled,
      won: CompletedMatchResults.won,
      recordedAt: CompletedMatchResults.recordedAt,
    })
    .from(CompletedMatchResults)
    .where(where)
    .orderBy(desc(CompletedMatchResults.recordedAt), desc(CompletedMatchResults.id))
    .limit(limit)
    .offset((page - 1) * limit);

  return {
    matches: rows.map((row) => ({ ...row, won: row.won === 1 })),
    total: Number(countRow?.total ?? 0),
  };
}

// Called when a game finishes. Updates the weekly and all-time rows in one transaction.
export async function recordGameResult(input: {
  userId: number;
  wordsUnscrambled: number;
  won: boolean;
}) {
  const won = input.won ? 1 : 0;
  const periods: { period: StatPeriod; periodStart: Date }[] = [
    { period: 'weekly', periodStart: currentWeekStart() },
    { period: 'all_time', periodStart: ALL_TIME_START },
  ];

  await db.transaction(async (tx) => {
    for (const p of periods) {
      await tx
        .insert(PlayerStats)
        .values({
          userId: input.userId,
          period: p.period,
          periodStart: p.periodStart,
          wordsUnscrambled: input.wordsUnscrambled,
          gamesPlayed: 1,
          gamesWon: won,
        })
        .onConflictDoUpdate({
          target: [PlayerStats.userId, PlayerStats.period, PlayerStats.periodStart],
          set: {
            wordsUnscrambled: sql`${PlayerStats.wordsUnscrambled} + ${input.wordsUnscrambled}`,
            gamesPlayed: sql`${PlayerStats.gamesPlayed} + 1`,
            gamesWon: sql`${PlayerStats.gamesWon} + ${won}`,
            updatedAt: new Date(),
          },
        });
    }
  });
}

export async function recordCompletedMatch(input: {
  matchId: string;
  players: Array<{
    userId: number;
    score: number;
    wordsUnscrambled: number;
    won: boolean;
  }>;
}) {
  if (!input.matchId || input.players.length === 0) {
    throw new Error('A match ID and at least one player are required');
  }

  const periods: { period: StatPeriod; periodStart: Date }[] = [
    { period: 'weekly', periodStart: currentWeekStart() },
    { period: 'all_time', periodStart: ALL_TIME_START },
  ];

  return db.transaction(async (tx) => {
    let recorded = false;
    for (const player of input.players) {
      const inserted = await tx
        .insert(CompletedMatchResults)
        .values({
          matchId: input.matchId,
          userId: player.userId,
          score: player.score,
          wordsUnscrambled: player.wordsUnscrambled,
          won: player.won ? 1 : 0,
        })
        .onConflictDoNothing({
          target: [CompletedMatchResults.matchId, CompletedMatchResults.userId],
        })
        .returning({ id: CompletedMatchResults.id });

      if (inserted.length === 0) continue;
      recorded = true;

      await tx
        .update(Users)
        .set({
          totalScore: sql`${Users.totalScore} + ${player.score}`,
          wins: sql`${Users.wins} + ${player.won ? 1 : 0}`,
        })
        .where(eq(Users.id, player.userId));

      for (const period of periods) {
        await tx
          .insert(PlayerStats)
          .values({
            userId: player.userId,
            period: period.period,
            periodStart: period.periodStart,
            wordsUnscrambled: player.wordsUnscrambled,
            gamesPlayed: 1,
            gamesWon: player.won ? 1 : 0,
          })
          .onConflictDoUpdate({
            target: [PlayerStats.userId, PlayerStats.period, PlayerStats.periodStart],
            set: {
              wordsUnscrambled: sql`${PlayerStats.wordsUnscrambled} + ${player.wordsUnscrambled}`,
              gamesPlayed: sql`${PlayerStats.gamesPlayed} + 1`,
              gamesWon: sql`${PlayerStats.gamesWon} + ${player.won ? 1 : 0}`,
              updatedAt: new Date(),
            },
          });
      }
    }
    return { recorded };
  });
}