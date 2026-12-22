import type { Room } from "#types/entities";
import type { ClientMessage, RoomChatMessage, RoomReaction } from "#types/messages";
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";


export type GameState = {
  status: "room:out" | "room:in" | "idle"; // socket connection status
  gameState?:  "WAITING" | "COUNTDOWN" | "PLAYING" | "ROUND_OVER" | "FINISHED" | "PAUSED" | "error";
  room?: Room; // users active room
  playersStats: { id:number, name: string, scramble?: string, cumlativeScore: number}[]// participants active stats 
  activeUserStats?: { score?: number, rank?: string, accuracy?:string, words?: string , scrambles?: string[]};
  scramble: string; // scramble all players are to answer
  round?: { roundNo?: number, winner?: string, totalRound?:number, scramble?:string};
  timer?: number;// how much time transpired
  wordCounts?: Record<string, number>;
  message?: string;
  // current words submitted by user and it's associated score 
  liveFeed: { id?: number, user: string, word: string, score: number}[];
  chatMessages: RoomChatMessage[];
  reactions: RoomReaction[];
  readyPlayers: Record<string, boolean>;
  interactionNotice?: string;
}
// {roomId, round, scores, scrambleWord, status, timeLeft, wordCount, message, which }

const initGameState: GameState = {
  status: "idle",
  playersStats: [],
  activeUserStats: {score:0, rank:"unkown"},
  scramble: '',
  liveFeed: [],
  chatMessages: [],
  reactions: [],
  readyPlayers: {},
  round: {roundNo:0, winner:"", totalRound:5}
}


export const gameSlice = createSlice({
  // state
  name: 'arena',
  initialState: initGameState,
  reducers: {
    // Membership is keyed by authenticated user ID, never display name.
    addPlayer: (state, action: PayloadAction<{ id:number, name: string, cumlativeScore: number }>) => {
      const existing = state.playersStats.findIndex((player) => player.id === action.payload.id);
      if (existing === -1) {
        state.playersStats.push({ ...action.payload, scramble: '' });
      }
      if (state.readyPlayers[String(action.payload.id)] === undefined) {
        state.readyPlayers[String(action.payload.id)] = false;
      }
      if (existing !== -1) {
        state.playersStats[existing] = { ...state.playersStats[existing], ...action.payload };
      }
    },
    removePlayer: (state, action: PayloadAction<number>) => {
      state.playersStats = state.playersStats.filter((player) => player.id !== action.payload);
      delete state.readyPlayers[String(action.payload)];
    },
    resetArena: () => initGameState,
    // all set changes are carried by this
    applyGameState: (state, action: PayloadAction<Partial<GameState>>) => {
      // Object.assign apply changes by comparing state versus action.payload 
      Object.assign(state, action.payload);
    },
    addLiveFeed: (state, action: PayloadAction<{id?: number, user: string, word: string, score: number}>) => {
      state.liveFeed.push({ ...action.payload });
      if (state.liveFeed.length > 60) state.liveFeed.shift();
    },
    addChatMessage: (state, action: PayloadAction<RoomChatMessage>) => {
      state.chatMessages.push(action.payload);
      if (state.chatMessages.length > 50) state.chatMessages.shift();
    },
    addReaction: (state, action: PayloadAction<RoomReaction>) => {
      state.reactions.push(action.payload);
      if (state.reactions.length > 8) state.reactions.shift();
    },
    removeReaction: (state, action: PayloadAction<string>) => {
      state.reactions = state.reactions.filter((reaction) => reaction.eventId !== action.payload);
    },
    setReadyPlayers: (state, action: PayloadAction<Record<string, boolean>>) => {
      state.readyPlayers = action.payload;
    },
    setInteractionNotice: (state, action: PayloadAction<string | undefined>) => {
      state.interactionNotice = action.payload;
    },
    // handles all clinet --> server messages sending
    pushToGameRoom: (_state, _action: PayloadAction<ClientMessage>) => { }, 
  }
})

export const {
  addPlayer,
  removePlayer,
  resetArena,
  applyGameState,
  pushToGameRoom,
  addLiveFeed,
  addChatMessage,
  addReaction,
  removeReaction,
  setReadyPlayers,
  setInteractionNotice,
} = gameSlice.actions;
export default gameSlice.reducer;
