// All messages format of communication: client ---> go server
// Messages format reflects how communications are supposed to be initiated and carry on
import type { Room, Request } from "./entities"

export type GameStatePayload = {
  scores: { id: number, cumlativeScore: number, name: string }[];
  wordCounts: Record<string, number>;
  scrambledWord: string;
  roomId: string;
  round: number;
  status: "WAITING" | "COUNTDOWN" | "PLAYING" | "ROUND_OVER" | "FINISHED" | "PAUSED";
  timeLeft: number;
  readyPlayers?: Record<string, boolean>;
}

export interface RoomChatMessage {
  id: number;
  name: string;
  message: string;
  createdAt: string;
}

export interface RoomReaction {
  eventId: string;
  id: number;
  name: string;
  reaction: string;
  createdAt: string;
}

// Client --> Server Message format
export type ClientMessage =
  | {
    type: `in:lobby`, payload:
    | { action: 'room:create', value: { name: string } } // sends message to socket
    | { action: 'room:update', value: { name: string } }
    | { action: 'room:delete' }
    | { action: 'request:room:join', value: { roomId?: string } }
    | { action: 'room:join:resolve', value: { requestId: string, accepted: boolean } } // for owner to resolve join request
    | { action: 'room:leave', value: { roomId: string } }
  }
  // in game messages
  | {
    type: 'in:game', payload:
    | {
      action: 'START_GAME' | 'PAUSE_GAME' | 'RESUME_GAME' | 'RESTART_GAME' | 'LEAVE_GAME',
      value: { userId: number }
    }
      | { action: 'SEND_WORD', value: { word: string } }
      | { action: 'SEND_CHAT', value: { message: string } }
      | { action: 'SEND_REACTION', value: { reaction: string } }
      | { action: 'SET_READY', value: { ready: boolean } }
  }

// Server --> Client Message format
export type ServerMessage =
  | {
    type: 'in:lobby', payload:
    | { which: 'available:rooms', data: Room[], message?: string }
    | { which: 'rooms:new', data: Room }
    | { which: 'rooms:update', data: Room }
    | { which: 'rooms:join:response', data: { accepted: boolean; room?: Room; message?: string } }
    | { which: 'incoming:join:request', data: Request, message: string } // notification for room owner
    | { which: 'rooms:off-line', data: { id: string } }
  }
  | {
    type: 'in:game', payload:
    | { which: 'room:new:client-joined', data: { id: number, name: string, cumlativeScore: number } }
    | { which: 'room:to:joined-client', data: GameStatePayload, message?: string }
    | {
      which: 'room:word-submitted',
      data: { id:number, name: string, word: string, score: number, state: GameStatePayload }, message?: string
    }
    | { which: 'room:client:left', data: { id: number, name: string }, message?: string }
    | { which: 'owner:starts:game', data: GameStatePayload, message?: string }
    | { which: 'room:chat:message', data: RoomChatMessage, message?: string }
    | { which: 'room:player:reaction', data: Omit<RoomReaction, 'eventId'>, message?: string }
    | { which: 'room:player:ready', data: { readyPlayers: Record<string, boolean>; readyCount: number; totalPlayers: number }, message?: string }
  }
  | {type:'error', payload:{error: unknown, message:string}}
