package ws

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"strconv"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/gorilla/websocket"
	"github.com/logic-gate-sys/wss_service/internals/events"
	"github.com/logic-gate-sys/wss_service/internals/game_engine"
	"github.com/logic-gate-sys/wss_service/internals/grpc"
	"github.com/logic-gate-sys/wss_service/internals/middleware"
	"github.com/logic-gate-sys/wss_service/internals/store"
	"github.com/logic-gate-sys/wss_service/internals/timer"
)

type LobbyAction struct {
	Client *client
	Action events.InlobbyUserAction
}

type pendingJoin struct {
	requester *client
	roomID    string
	ownerID   int
}

type roomManager struct {
	sync.RWMutex
	grpcClient     *grpc.UserGRPCClient
	rooms          map[string]*GameRoom // All available rooms online
	disconnectedRooms map[int32]string // room affinity retained across unexpected socket loss
	lobbyClients   map[*client]bool     // all clients with no rooms yet
	roomStore      *store.PostGresRoomStore
	pendingJoins   map[string]*pendingJoin
	userServiceURL string

	lobbyLeave   chan *client
	lobbyJoin    chan *client // client with no room joins room manaer through this
	lobbyInbound chan LobbyAction
	runOnce      sync.Once
}

func NewRoomManager(roomStore *store.PostGresRoomStore, grpcClient *grpc.UserGRPCClient) *roomManager {
	return &roomManager{
		grpcClient:     grpcClient,
		rooms:          make(map[string]*GameRoom),
		disconnectedRooms: make(map[int32]string),
		lobbyClients:   make(map[*client]bool),
		lobbyJoin:      make(chan *client),
		lobbyLeave:     make(chan *client),
		lobbyInbound:   make(chan LobbyAction),
		roomStore:      roomStore,
		pendingJoins:   make(map[string]*pendingJoin),
		userServiceURL: os.Getenv("USER_SERVICE_URL"),
	}
}

// Manages all lobby interactions of client. First handle client's room room search and subsequent join.
// This function also handles room join requests and response cycle between users.
func (rm *roomManager) Run() {
	for {
		select {
		// when client joins lobby channel
		case client := <-rm.lobbyJoin:
			rm.lobbyClients[client] = true
			ctx := context.Background()
			rooms, err := rm.roomStore.GetAllRooms(ctx)
			if err != nil {
				return
			}
			event := events.LobbyStateBroadcast{
				Which:   events.AvailableRooms,
				Data:    rooms,
				Message: "Current online rooms available",
			}
			rm.broadCastLobbyEventToClientNB(client, event)
			log.Printf("Client: %s joined lobby", client.name)

			// Restore a recently disconnected player directly to their previous room.
			if roomID, ok := rm.takeDisconnectedRoom(client.UserId); ok {
				room, roomErr := rm.roomStore.GetRoomById(ctx, roomID)
				if roomErr == nil {
					if joinErr, playerRoom := rm.joinRoom(client, room); joinErr == nil {
						delete(rm.lobbyClients, client)
						playerRoom.join <- client
						log.Printf("Restored %s to room %s after reconnect", client.name, roomID)
					} else {
						rm.broadCastLobbyEventToClientNB(client, events.LobbyStateBroadcast{
							Which: events.JoinResponse,
							Data: map[string]any{"accepted": false, "message": joinErr.Error()},
						})
					}
				}
			}

		// INFO: Find a way to ensure room owner client is last to leave lobby(
		// this client need to accepts others into his room/ start , initial game)
		case client := <-rm.lobbyLeave:
			delete(rm.lobbyClients, client)
			close(client.inLobbyToClientEvent)
			log.Printf("Client: %s left lobby", client.name)

		// Lobby inbound events that arrive from clients
		// All lobby inbound incoming events are handled here: Room request cycle etc
		case action := <-rm.lobbyInbound:
			switch action.Action.Action {
			//create/update/
			case events.CreateRoom:
				var payload struct {
					Name string `json:"name"`
				}
				if err := json.Unmarshal(action.Action.Value, &payload); err != nil {
					log.Printf("Failed unmarshall payload. Error: %v", err)
					break
				}
				room, err := rm.roomStore.GetRoomByName(context.Background(), payload.Name)
				if err != nil {
					log.Println(err.Error())
					break
				}
				// broadcast to all connected clients
				for client := range rm.lobbyClients {
					rm.broadCastLobbyEventToClientNB(client, events.LobbyStateBroadcast{
						Which: events.NewRoom, Data: room, Message: "New Room created"})
				}
				// Room updates and notifications to all connected clients
			case events.UpdateRoom:
				var payload struct {
					Name string `json:"name"`
				}
				if err := json.Unmarshal(action.Action.Value, &payload); err != nil {
					log.Printf("Failed unmarshall payload. Error: %v", err)
					break
				}
				room, err := rm.roomStore.GetRoomByName(context.Background(), payload.Name)
				if err != nil {
					log.Println(err.Error())
					break
				}
				// broadcast to all connected clients
				for client := range rm.lobbyClients {
					rm.broadCastLobbyEventToClientNB(client, events.LobbyStateBroadcast{
						Which: events.UpdatedRoom, Data: room, Message: "New Room created"})
				}
			case events.DeleteRoom:
				// fetch current rooms and broadcast to all lobbyClients
				rooms, err := rm.roomStore.GetAllRooms(context.Background())
				if err != nil {
					log.Println(err.Error())
					break
				}
				for client := range rm.lobbyClients {
					rm.broadCastLobbyEventToClientNB(client, events.LobbyStateBroadcast{
						Which:   events.AvailableRooms,
						Data:    rooms,
						Message: "A room is deleted!, Current available rooms",
					})
				}

			case events.JoinRoom:
				var payload struct {
					RoomId string `json:"roomId"`
				}
				if err := json.Unmarshal(action.Action.Value, &payload); err != nil {
					log.Printf("Failed unmarshall payload. Error: %v", err)
					break
				}
				room, err := rm.roomStore.GetRoomById(context.Background(), payload.RoomId)
				if err != nil {
					log.Println(err.Error())
					break
				}
				ownerID, parseErr := strconv.Atoi(room.OwnerId)
				if parseErr != nil {
					break
				}
				// join room-owner into his room without further approval
				if action.Client.UserId == int32(ownerID) {
					err, playerRoom := rm.joinRoom(action.Client, room)
					if err != nil {
						log.Println("Owner failed to join room:", err)
						event := events.LobbyStateBroadcast{
							Which: events.JoinResponse,
							Data:  map[string]any{"accepted": false, "message": err.Error()},
						}
						rm.broadCastLobbyEventToClientNB(action.Client, event)
						break
					}
					// put owner on gameRoom's join channel;
					playerRoom.join <- action.Client
					break
				}
				// When requester is not room owner, fetch user stats to send to room owner client
				stats, err := rm.grpcClient.GetUserStats(context.Background(), action.Client.UserId)
				if err != nil {
					log.Println("Failed to load requester stats:", err)
					event := events.LobbyStateBroadcast{
						Which: events.JoinResponse,
						Data:  map[string]any{"accepted": false, "reason": "Invalid request parameters"},
					}
					rm.broadCastLobbyEventToClientNB(action.Client, event)
					break
				}

				petition := events.PetitionRequest{
					ID:             uuid.New().String(),
					RoomID:         payload.RoomId,
					RequesterID:    int(action.Client.UserId),
					PetitionNumber: fmt.Sprintf("Req:%s", uuid.New()),
					CreatedAt:      time.Now(),
					PlayerName:     stats.Name,
					PlayerLevel:    stats.Level,
					Stats: &events.PetitionStats{
						Wins:     int(stats.Stats.Wins),
						Accuracy: stats.Stats.Accuracy,
						Ping:     action.Client.Ping(),
					},
				}
				rm.pendingJoins[petition.ID] = &pendingJoin{
					requester: action.Client,
					roomID:    payload.RoomId,
					ownerID:   ownerID,
				}
				for client := range rm.lobbyClients {
					if client.UserId == int32(ownerID) {
						event := events.LobbyStateBroadcast{
							Which:   events.IncomingJoinRequest,
							Data:    petition,
							Message: "A player is requesting to join your game room",
						}
						rm.broadCastLobbyEventToClientNB(client, event)
						break
					}
				}
				// When a players join request is resolved/cancelled
			case events.ResolveJoin:
				var payload struct {
					RequestID string `json:"requestId"`
					Accepted  bool   `json:"accepted"`
				}
				if err := json.Unmarshal(action.Action.Value, &payload); err != nil {
					break
				}
				pending, ok := rm.pendingJoins[payload.RequestID]
				if !ok {
					break
				}
				delete(rm.pendingJoins, payload.RequestID)
				if !payload.Accepted {
					event := events.LobbyStateBroadcast{
						Which: events.JoinResponse,
						Data:  map[string]any{"accepted": false, "message": "Room owner rejected the request"},
					}
					rm.broadCastLobbyEventToClientNB(pending.requester, event)
					break
				}
				room, err := rm.roomStore.GetRoomById(context.Background(), pending.roomID)
				if err != nil {
					break
				}
				err, playerRoom := rm.joinRoom(pending.requester, room)
				if err != nil {
					event := events.LobbyStateBroadcast{
						Which: events.JoinResponse,
						Data:  map[string]any{"accepted": false, "message": err.Error()},
					}
					rm.broadCastLobbyEventToClientNB(pending.requester, event)
					break
				}
				// remove requester from lobby and put him on playerRoom join channel.
				delete(rm.lobbyClients, pending.requester)
				playerRoom.join <- pending.requester
			}
		}
	}
}

// rememberRoom records a player's room before a disconnected client is removed.
func (rm *roomManager) rememberRoom(userID int32, roomID string) {
	rm.Lock()
	rm.disconnectedRooms[userID] = roomID
	rm.Unlock()
}

// takeDisconnectedRoom consumes the previous room association exactly once.
func (rm *roomManager) takeDisconnectedRoom(userID int32) (string, bool) {
	rm.Lock()
	defer rm.Unlock()
	roomID, ok := rm.disconnectedRooms[userID]
	if ok {
		delete(rm.disconnectedRooms, userID)
	}
	return roomID, ok
}

// This function joins a client to an active game-room. Client may be room owner.
// Make sure to only execute a room's Run function once.
func (rm *roomManager) joinRoom(c *client, room store.RoomViewModel) (error, *GameRoom) {
	//  When room is full or client already in room
	if room.Capacity > 0 && rm.rooms[room.ID] != nil && len(rm.rooms[room.ID].Clients) >= room.Capacity {
		return fmt.Errorf("Can't join room, please try again later"), nil
	}
	playerRoom := rm.rooms[room.ID]
	if playerRoom == nil {
		ownerID, err := strconv.Atoi(room.OwnerId)
		if err != nil {
			return err, nil
		}
		playerRoom = &GameRoom{
			Room: store.CreateRoom{
				Id:                 room.ID,
				OwnerId:            ownerID,
				Name:               room.Name,
				Capacity:           room.Capacity,
				Status:             store.Status(room.Status),
				Icon:               room.Icon,
				IconBgClass:        room.IconBgClass,
				IconTextColorClass: room.IconTextColorClass,
			},
			Timer:          timer.GameClock{},
			Clients:        make(map[*client]bool),
			inboundEvents:  make(chan events.IngameUserAction),
			outBoundEvents: make(chan events.GameStateBroadcast),
			join:           make(chan *client),
			leave:          make(chan *client),
			gameEngine:     game_engine.NewGame(room.ID),
			matchID:        uuid.NewString(),
			userClient:     rm.grpcClient,
			startGame:      make(chan bool),
			stopGame:       make(chan bool),
			pauseGame:      make(chan bool),
		}
		rm.rooms[room.ID] = playerRoom
		go playerRoom.Run()
	}

	c.room = playerRoom
	rm.broadCastLobbyEventToClientNB(c, events.LobbyStateBroadcast{
		Which: events.JoinResponse,
		Data: map[string]any{
			"accepted": true,
			"room":     room,
			"message":  fmt.Sprintf("Success!, welcome to game room: %s", room.Name)},
	})
	return nil, playerRoom
}

var (
	socketBufferSize  = 1024 // 1kb
	messageBufferSize = 1024 // 1kb
)
var upgrader = &websocket.Upgrader{
	ReadBufferSize:  socketBufferSize,
	WriteBufferSize: socketBufferSize,
	CheckOrigin:     func(r *http.Request) bool { return true }, // CORS
}

// Broadcasts lobby event to a connected client non-blockingly.
// Tries to send the event immediately. If inLobbyToClientEvent chan is full (or if no receiver is listening on the unbuffered channel),
// Go jumps straight to the default block without pausing execution
func (rm *roomManager) broadCastLobbyEventToClientNB(c *client, event events.LobbyStateBroadcast) {
	select {
	case c.inLobbyToClientEvent <- event:
	default:
		log.Printf("Unable to broadcast to this client: %s", c.name)
	}
}

// Upgrades http request into a websocket connection, join client to lobby and start the lobby run
// and client's pump functions
func (rm *roomManager) HandleWS(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r)
	socket, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		panic("Socket upgrade failed ")
	}
	client := &client{
		name:                 user.Username,
		UserId:               int32(user.ID),
		socket:               socket,
		inLobbyToClientEvent: make(chan events.LobbyStateBroadcast, 10),
		inGameToClientEvent:  make(chan events.GameStateBroadcast, 10),
		errorToClient:        make(chan events.ErrorStateBroadcast, 10),
		manager:              rm,
		writeMux:             sync.Mutex{},
	}
	rm.runOnce.Do(func() { go rm.Run() })
	rm.lobbyJoin <- client
	go client.writeToClientPump()
	go client.readFromClientPump()
}
