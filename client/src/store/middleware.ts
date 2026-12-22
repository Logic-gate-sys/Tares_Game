import { type Middleware } from "@reduxjs/toolkit";
import { addMessage, addRequest, addRoom, updateRoom, changeSocketStatus, lobbySlice, removeRoom, setAvailableRooms } from "./slices/lobby"
import { applyGameState, gameSlice, addPlayer, removePlayer, resetArena, addLiveFeed } from "./slices/arena";
import type { ServerMessage } from "#types/messages";
import type { Room, Request } from "#types/entities";


// socket connection middleware
export const socketMiddleware = (): Middleware => {
  let socket: WebSocket | null = null;

  return (store) => (next) => (action) => {
    if (lobbySlice.actions.connectSocket.match(action)) {
      // close existing socket
      if (socket) socket.close();
      store.dispatch(changeSocketStatus("connecting"));
      socket = new WebSocket(action.payload?.url ?? "");
      socket.addEventListener("error", () => store.dispatch(changeSocketStatus('error')));

      if (!socket) return;
      socket.addEventListener("open", () => { store.dispatch(changeSocketStatus("connected")) });
      // messages from server socket --> client
      socket.addEventListener("message", (event) => {
        const res = JSON.parse(event.data) as ServerMessage;
        switch (res.type) {
          case 'in:lobby': {
            if (res.payload.which === "available:rooms") {
              store.dispatch(setAvailableRooms(res.payload.data as Room[]));
              break;
            }
            if (res.payload.which === "rooms:new") {
              store.dispatch(addRoom(res.payload.data));
              break;
            }
            if (res.payload.which === "rooms:update") {
              const room = res.payload.data as Room;
              store.dispatch(updateRoom({ updatedRoom: room }));
              break;
            }
            // when join request comes in
            if (res.payload.which === "incoming:join:request") {
              store.dispatch(addRequest(res.payload.data as Request));
              store.dispatch(addMessage(res.payload.message))
              break;
            }
            // join response could produce a rejection/acceptance
            if (res.payload.which === "rooms:join:response") {
              const { accepted, message, room } = res.payload.data;
              if (accepted && room) {
                store.dispatch(resetArena());
                store.dispatch(applyGameState({ room, status: "room:in" }));
                store.dispatch(applyGameState({ gameState: "WAITING", message: "Waiting for the room owner to start the game" }));
              } else {
                store.dispatch(resetArena());
                store.dispatch(applyGameState({ status: "room:out" }));
                store.dispatch(addMessage(message ?? "Room join request rejected"));
              }
              break;
            }
            // when room goes offline
            if (res.payload.which === "rooms:off-line") {
              store.dispatch(removeRoom(res.payload.data));
              break;
            }
            break;
          };
          // handling ingame events
          case "in:game": {
            switch (res.payload.which) {
              case "room:new:client-joined":
                store.dispatch(addPlayer(res.payload.data));
                break;

              // joined client should have overall room stat
              case "room:to:joined-client":
                store.dispatch(applyGameState({
                  gameState: res.payload.data.status,
                  timer: res.payload.data.timeLeft,
                  round: { roundNo: res.payload.data.round },
                  scramble: res.payload.data.scrambledWord ?? "",
                  playersStats: res.payload.data.scores,
                  wordCounts: res.payload.data.wordCounts,
                  playersStats: res.payload.data.scores,
                  message: res.payload.message,
                }));
                break;

              case "owner:starts:game":
                store.dispatch(applyGameState({
                  gameState: res.payload.data.status,
                  timer: res.payload.data.timeLeft,
                  round: { roundNo: res.payload.data.round },
                  scramble: res.payload.data.scrambledWord ?? "",
                  playersStats: res.payload.data.scores,
                  wordCounts: res.payload.data.wordCounts,
                  message: res.payload.message,
                }));
                break;

              // when client left room notify players and update player records in real-time
              case "room:client:left":
                store.dispatch(removePlayer(res.payload.data.id));
                break;

              case "room:word-submitted": {
                const { data} = res.payload;
                console.log("WORD SUBMIT RESPONSE: ", data)
                store.dispatch(addLiveFeed({ ...data, user: data["name"] }));
                if (data.state) {
                  store.dispatch(applyGameState({
                    playersStats: data.state.scores,
                    wordCounts: data.state.wordCounts,
                  }));
                }
                break;
              }
            }
            break;
          };

          case "error":
            console.log("Error: ", res.payload);
            break;
        }
      });
      // closing socket
      socket.addEventListener("close", () => { store.dispatch(changeSocketStatus('disconnected')) });
    };

    // outbound lobby messages
    if (lobbySlice.actions.pushToLobby.match(action)) {
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify(action.payload))
      };
      //  in-game client messages
    } else if (gameSlice.actions.pushToGameRoom.match(action)) {
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify(action.payload));
      }
      if (action.payload.payload.action === "LEAVE_GAME") {
        store.dispatch(resetArena());
      }
    };
    
    return next(action);
  }
}
