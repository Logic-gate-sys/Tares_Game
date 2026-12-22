
export type Room = {
  id: string;
  ownerId?: number;
  name: string;
  capacity: number; 
  status?: 'online'|'offline'|'playing'|'waiting'
  icon: string; // icon url return from server 
  iconBgClass: string;
  iconTextColorClass: string;
  playersText?: string;
  timeLeftText?: string;
  avatars?: PlayerAvatar[];
  extraPlayersCount?: number; 
}

// join request 
export type Request = {
  id?: string;
  roomId?: string;
  requesterId?: number;
  petitionNumber?: string;
  timeAgo?: string;
  expiresIn?: string;
  playerName?: string;
  playerLevel?: number;
  playerRank?: 'BEGINNER' | 'INTERMEDIATE' | "PROFESSIONAL" |"EXPERT"|"GENIUS" | string;
  stats?: PetitionStats;
  targetRoom?: string;
  hostBypass?: 'YES' | 'NO';
  status: 'pending'|'resolved' | 'error' | 'rejected';
}

interface PetitionStats {
  wins: number;
  accuracy: number;
  ping: number;
}


interface PetitionStats {
  wins: number;
  accuracy: number;
  ping: number;
}

export type  PlayerAvatar= {
  src: string;
  alt: string;
  bgClass: string;
}


export type Requestor = {
  id?: number;
  name: string;
  }

export type RoomCreateType = {
  name: string;
  capacity: number;
  icon: string;
  iconBgClass: string;
  iconTextColorClass: string;
}


export interface HallOfFameChampion {
  id: number;
  name: string;
  season: number;
  winRate: number;
  words: number;
  avatarUrl: string;
  avatarAlt: string;
}

export interface GlobalRankingEntry {
  id: number;
  rank: number;
  name: string;
  avatarUrl: string | null;
  avatarAlt: string | null;
  words: number;
  winRate: number;
  isCurrentUser: boolean;
}

export type HallOfFameResponse = {
  error?: unknown;
  message?: string;
  champions: HallOfFameChampion[];
};

export type GlobalStatsResponse = {
  error?: unknown;
  message?: string;
  globalRanks: GlobalRankingEntry[];
}

export interface PlayerCompetitiveProfile {
  id: number;
  username: string;
  bio: string;
  avatarUrl: string;
  playerLevel: string;
  rank: string;
  totalScore: number;
  wins: number;
  accuracy: number;
  wordsUnscrambled: number;
  gamesPlayed: number;
  gamesWon: number;
  winRate: number;
  createdAt: string;
}

export interface PlayerMatchHistoryEntry {
  id: number;
  matchId: string;
  score: number;
  wordsUnscrambled: number;
  won: boolean;
  recordedAt: string;
}

export interface PlayerMatchHistoryResponse {
  matches: PlayerMatchHistoryEntry[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}
