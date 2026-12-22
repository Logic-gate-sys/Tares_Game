import { baseApi } from "./baseApi";
import type {
  GlobalStatsResponse,
  HallOfFameResponse,
  PlayerCompetitiveProfile,
  PlayerMatchHistoryResponse,
} from "#types/entities";


export type RankingPeriod = "weekly" | "all-time";

export interface GetRankingsArgs {
  period: RankingPeriod;
  page?: number;
  limit?: number;
}

export interface GetPlayerMatchHistoryArgs {
  userId: number;
  page?: number;
  limit?: number;
}

export const statsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getHallOfFame: builder.query<HallOfFameResponse, void>({
      query: () => ({
        url: "/stats/global/champions",
        method: "GET",
      }),
    }),

    getGlobalRankings: builder.query<GlobalStatsResponse, GetRankingsArgs>({
      query: ({ period, page = 1, limit = 50 }) => ({
        url: "/stats/leaderboard",
        method: "GET",
        params: { period, page, limit },
      }),
    }),

    getPlayerProfile: builder.query<PlayerCompetitiveProfile, number>({
      query: (userId) => ({
        url: `/users/${userId}/profile`,
        method: "GET",
      }),
    }),

    getPlayerMatchHistory: builder.query<PlayerMatchHistoryResponse, GetPlayerMatchHistoryArgs>({
      query: ({ userId, page = 1, limit = 10 }) => ({
        url: `/users/${userId}/matches`,
        method: "GET",
        params: { page, limit },
      }),
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetHallOfFameQuery,
  useGetGlobalRankingsQuery,
  useGetPlayerProfileQuery,
  useGetPlayerMatchHistoryQuery,
} = statsApi;