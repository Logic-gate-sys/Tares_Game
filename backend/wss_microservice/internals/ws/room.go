package ws

import (
	"context"
	"fmt"
	"log"
	"strconv"
	"time"

	"github.com/google/uuid"
	"github.com/logic-gate-sys/wss_service/internals/events"
	"github.com/logic-gate-sys/wss_service/internals/game_engine"
	usergrpc "github.com/logic-gate-sys/wss_service/internals/grpc"
	"github.com/logic-gate-sys/wss_service/internals/store"
	"github.com/logic-gate-sys/wss_service/internals/timer"
	engine "github.com/logic-gate-sys/wss_service/internals/word_engine"
	pb "github.com/logic-gate-sys/wss_service/pkg/userpb/user/v1"
)

const (
	countdownSeconds = 15
	roundSeconds     = 60
	totalRounds      = 3
)

type RoomOption func(*GameRoom)
type Status string

const (
	Waiting  Status = "waiting"
	Playing  Status = "playing"
	Finished Status = "finished"
)

type GameRoom struct {
	Room           store.CreateRoom `json:"room"`
	Timer          timer.GameClock  `json:"timer"`
	Clients        map[*client]bool `json:"clients"`
	inboundEvents  chan events.IngameUserAction
	outBoundEvents chan events.GameStateBroadcast
	scrambledWord  string // current scramble
	wordCounts     map[string]int
	join           chan *client
	leave          chan *client
	gameEngine     *game_engine.Game
	startGame      chan bool
	stopGame       chan bool
	pauseGame      chan bool

	status     events.Status
	round      int
	timeLeft   int
	started    bool
	pausedFrom events.Status
	matchID    string
	persisted  bool
	userClient *usergrpc.UserGRPCClient
	readyPlayers map[int32]bool
	lastChatAt map[int32]time.Time
}

func (gr *GameRoom) currentGameData() events.GameStateData {
	data := gr.gameEngine.CurrentGameData(gr.Room.Id, gr.round, gr.status, gr.timeLeft)
	data.ReadyPlayers = serializeReadyPlayers(gr.readyPlayers)
	return data
}

func (gr *GameRoom) broadcastRoomEvent(event events.GameStateBroadcast) {
	for client := range gr.Clients {
		gr.broadCastGameStateToClientNB(client, event)
	}
}

func (gr *GameRoom) broadcastReadyState() {
	gr.broadcastRoomEvent(events.GameStateBroadcast{
		Which: events.PlayerReady,
		Data: map[string]any{
			"readyPlayers": serializeReadyPlayers(gr.readyPlayers),
			"readyCount": readyCount(gr.readyPlayers),
			"totalPlayers": len(gr.Clients),
		},
		Message: "Player readiness updated",
	})
}

func (gr *GameRoom) sendInteractionError(userID string, message string) {
	for client := range gr.Clients {
		if strconv.Itoa(int(client.UserId)) == userID {
			select {
			case client.errorToClient <- events.ErrorStateBroadcast{Message: message}:
			default:
			}
			return
		}
	}
}

func (gr *GameRoom) findRoomClient(userID string) *client {
	for client := range gr.Clients {
		if strconv.Itoa(int(client.UserId)) == userID {
			return client
		}
	}
	return nil
}

func (gr *GameRoom) persistCompletedMatch() {
	if gr.persisted || gr.userClient == nil {
		return
	}

	scores := gr.gameEngine.CurrentGameData(gr.Room.Id, gr.round, gr.status, gr.timeLeft).Scores.([]game_engine.Score)
	wordCounts := gr.gameEngine.CompletedMatchWordCounts()
	winnerID := 0
	var winnerScore float32
	for _, score := range scores {
		if winnerID == 0 || score.CumlativeScore > winnerScore ||
			(score.CumlativeScore == winnerScore && score.Id < winnerID) {
			winnerID = score.Id
			winnerScore = score.CumlativeScore
		}
	}

	players := make([]*pb.MatchPlayerResult, 0, len(scores))
	for _, score := range scores {
		players = append(players, &pb.MatchPlayerResult{
			UserId:           int32(score.Id),
			Score:            int32(score.CumlativeScore),
			WordsUnscrambled: int32(wordCounts[strconv.Itoa(score.Id)]),
			Won:              score.Id == winnerID,
		})
	}
	if len(players) == 0 {
		log.Printf("Skipping completed match %s with no players", gr.matchID)
		gr.persisted = true
		return
	}

	request := &pb.RecordCompletedMatchRequest{MatchId: gr.matchID, Players: players}
	for attempt := 1; attempt <= 3; attempt++ {
		if _, err := gr.userClient.RecordCompletedMatch(context.Background(), request); err == nil {
			gr.persisted = true
			return
		} else {
			log.Printf("Failed to persist completed match %s (attempt %d/3): %v", gr.matchID, attempt, err)
		}
		time.Sleep(500 * time.Millisecond)
	}
}

// This runs the game logic. Integrated with game logic, scoring and ingame broadcasting capabilities,
// handles the life cycle of a game until game is over.
func (gr *GameRoom) Run() {
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	for {
		select {
		// client joins room inform other room members
		case c := <-gr.join:
			gr.Clients[c] = true
			if gr.readyPlayers == nil {
				gr.readyPlayers = make(map[int32]bool)
			}
			if gr.lastChatAt == nil {
				gr.lastChatAt = make(map[int32]time.Time)
			}
			gr.readyPlayers[c.UserId] = false
			c.room = gr
			if gr.status == "" {
				gr.status = events.Waiting
			}
			// trigger game engine to account for this player
			gr.gameEngine.AddPlayer(int(c.UserId), c.name)
			log.Printf("Client: %s joined Game-Room: %s", c.name, gr.Room.Name)

			gr.broadCastGameStateToClientNB(c, events.GameStateBroadcast{
				Which:   events.ToJoinedClient,
				Data:    gr.currentGameData(),
				Message: "Welcome to Arena",
			})
			for client := range gr.Clients {
				if client.UserId != c.UserId {
					gr.broadCastGameStateToClientNB(client, events.GameStateBroadcast{
						Which:   events.NewClientJoined,
						Data:    map[string]any{"id": int(c.UserId), "name": c.name, "cumlativeScore": 0},
						Message: "New client joined room",
					})
				}
			}

		// when a client leaves arena put then in lobby
		case c := <-gr.leave:
			for client := range gr.Clients {
				if client.UserId != c.UserId {
					event := events.GameStateBroadcast{
						Which:   events.ClientLeft,
						Data:    map[string]any{"id": int(c.UserId), "name": c.name},
						Message: "Client left room",
					}
					gr.broadCastGameStateToClientNB(client, event)
				}
			}
			delete(gr.Clients, c)
			delete(gr.readyPlayers, c.UserId)
			delete(gr.lastChatAt, c.UserId)
			c.room = nil
			gr.broadcastReadyState()
			log.Printf("Client left Game-Room: %s", gr.Room.Name)

		// client interactions: sending events into game room
		case action := <-gr.inboundEvents:
			switch action.Action {
			case events.StartGame:
				// if starter is not owner, deny
				if action.User == nil || action.User.Id != strconv.Itoa(gr.Room.OwnerId) {
					if action.User != nil {
						for client := range gr.Clients {
							if strconv.Itoa(int(client.UserId)) == action.User.Id {
								event := events.GameStateBroadcast{
									Which:   events.ToJoinedClient,
									Data:    gr.currentGameData(),
									Message: "Only the room owner can start the game",
								}
								gr.broadCastGameStateToClientNB(client, event)
							}
						}
					}
					break
				}
				// if game has already started, pass
				if gr.started {
					for client := range gr.Clients {
						if strconv.Itoa(int(client.UserId)) == action.User.Id {
							event := events.GameStateBroadcast{
								Which:   events.ToJoinedClient,
								Data:    gr.currentGameData(),
								Message: "The game has already started",
							}
							gr.broadCastGameStateToClientNB(client, event)
						}
					}
					break
				}
				// start game
				gr.started = true
				gr.readyPlayers = make(map[int32]bool)
				gr.round = 1
				gr.status = events.Countdown
				gr.timeLeft = countdownSeconds
				_, err := gr.gameEngine.StartRound()
				if err != nil {
					log.Printf("Failed to start round %s: %v", gr.Room.Id, err)
					gr.started = false
					continue
				}
				// broadcast state to all connected clients
				for client := range gr.Clients {
					event := events.GameStateBroadcast{
						Which:   events.GameStarted,
						Data:    gr.currentGameData(),
						Message: "Game starting",
					}
					gr.broadCastGameStateToClientNB(client, event)
				}

			case events.PauseGame, events.ResumeGame:
				if action.User == nil || action.User.Id != strconv.Itoa(gr.Room.OwnerId) {
					continue
				}
				if action.Action == events.PauseGame && gr.started &&
					gr.status != events.Finished && gr.status != events.Pause {
					gr.pausedFrom = gr.status
					gr.status = events.Pause
				} else if action.Action == events.ResumeGame && gr.status == events.Pause {
					gr.status = gr.pausedFrom
				}
				for client := range gr.Clients {
					event := events.GameStateBroadcast{
						Which:   events.ToJoinedClient,
						Data:    gr.currentGameData(),
						Message: "Game state updated",
					}
					gr.broadCastGameStateToClientNB(client, event)
				}

			case events.RestartGame:
				if action.User == nil || action.User.Id != strconv.Itoa(gr.Room.OwnerId) ||
					gr.status != events.Finished {
					continue
				}
				gr.gameEngine.Reset()
				gr.readyPlayers = make(map[int32]bool)
				gr.matchID = uuid.NewString()
				gr.persisted = false
				gr.started = false
				gr.round = 0
				gr.timeLeft = 0
				gr.status = events.Waiting
				for client := range gr.Clients {
					event := events.GameStateBroadcast{
						Which:   events.ToJoinedClient,
						Data:    gr.currentGameData(),
						Message: "New match ready. The room owner can start the game.",
					}
					gr.broadCastGameStateToClientNB(client, event)
				}

			case events.LeaveGame:
				if action.User == nil {
					continue
				}
				for client := range gr.Clients {
					if strconv.Itoa(int(client.UserId)) == action.User.Id {
						for otherClient := range gr.Clients {
							if otherClient.UserId != client.UserId {
								event := events.GameStateBroadcast{
									Which:   events.ClientLeft,
									Data:    map[string]any{"id": int(client.UserId), "name": client.name},
									Message: "Client left room",
								}
								gr.broadCastGameStateToClientNB(otherClient, event)
							}
						}
						delete(gr.Clients, client)
						delete(gr.readyPlayers, client.UserId)
						delete(gr.lastChatAt, client.UserId)
						client.room = nil
						gr.broadcastReadyState()
						client.manager.lobbyJoin <- client
						break
					}
				}

			case events.SendWord:
				if gr.status == events.Playing && action.User != nil {
					// extract word from action
					word, ok := action.Value["word"].(string)
					if !ok {
						continue
					}
					//increating order of difficulty peer round
					difficulty := engine.Easy
					switch gr.round {
					case 2:
						difficulty = engine.Medium
					case 3:
						difficulty = engine.Hard
					}
					// retrieve user id from action
					id, err := strconv.Atoi(action.User.Id)
					if err != nil {
						log.Printf("Failed to score word in room %s: %v", gr.Room.Id, err)
						continue
					}
					score, err := gr.gameEngine.ScoreSubmission(id, word, difficulty)
					if err != nil {
						log.Printf("Failed to score word in room %s: %v", gr.Room.Id, err)
						continue
					}
					log.Printf("Score: %f\n", score)
					// send score updates to room clients
					for client := range gr.Clients {
						event := events.GameStateBroadcast{
							Which: events.WordSubmitted,
							Data: struct {
								Id    string `json:"id"`
								Name  string `json:"name"`
								Word  string `json:"word"`
								Score int    `json:"score"`
								State any    `json:"state"`
							}{
								Id:    action.User.Id,
								Name:  action.User.Username,
								Word:  word,
								Score: int(score),
								State: gr.currentGameData(),
							},
							Message: fmt.Sprintf("%s unscrambled %s", action.User.Username, word),
						}
						gr.broadCastGameStateToClientNB(client, event)
					}
				}

			case events.SendChat:
				if action.User == nil {
					continue
				}
				sender := gr.findRoomClient(action.User.Id)
				if sender == nil {
					continue
				}
				rawMessage, ok := action.Value["message"].(string)
				if !ok {
					gr.sendInteractionError(action.User.Id, "A chat message is required")
					continue
				}
				message, err := normalizeChatMessage(rawMessage)
				if err != nil {
					gr.sendInteractionError(action.User.Id, err.Error())
					continue
				}
				now := time.Now()
				if !canSendChat(gr.lastChatAt[sender.UserId], now) {
					gr.sendInteractionError(action.User.Id, "Please wait a moment before sending another message")
					continue
				}
				gr.lastChatAt[sender.UserId] = now
				gr.broadcastRoomEvent(events.GameStateBroadcast{
					Which: events.ChatMessage,
					Data: map[string]any{
						"id": int(sender.UserId),
						"name": sender.name,
						"message": message,
						"createdAt": now.UTC().Format(time.RFC3339Nano),
					},
					Message: "New room message",
				})

			case events.SendReaction:
				if action.User == nil {
					continue
				}
				sender := gr.findRoomClient(action.User.Id)
				if sender == nil {
					continue
				}
				reaction, ok := action.Value["reaction"].(string)
				if !ok || !isAllowedReaction(reaction) {
					gr.sendInteractionError(action.User.Id, "Choose one of the available quick reactions")
					continue
				}
				now := time.Now()
				gr.broadcastRoomEvent(events.GameStateBroadcast{
					Which: events.PlayerReaction,
					Data: map[string]any{
						"id": int(sender.UserId),
						"name": sender.name,
						"reaction": reaction,
						"createdAt": now.UTC().Format(time.RFC3339Nano),
					},
					Message: "Player reaction",
				})

			case events.SetReady:
				if action.User == nil || gr.status != events.Waiting || gr.started {
					continue
				}
				sender := gr.findRoomClient(action.User.Id)
				if sender == nil {
					continue
				}
				ready, ok := action.Value["ready"].(bool)
				if !ok {
					gr.sendInteractionError(action.User.Id, "Ready state must be true or false")
					continue
				}
				gr.readyPlayers[sender.UserId] = ready
				gr.broadcastReadyState()

			case events.StopGame:
				return
			}

		// when a time arrives via the ticker channel
		case <-ticker.C:
			if !gr.started || gr.status == events.Finished || gr.status == events.Pause {
				continue
			}
			if gr.timeLeft > 0 {
				gr.timeLeft--
			}
			if gr.timeLeft == 0 {
				switch gr.status {
				case events.Countdown:
					gr.status = events.Playing
					gr.timeLeft = roundSeconds

				case events.Playing:
					if gr.round == totalRounds {
						gr.status = events.Finished
						gr.persistCompletedMatch()

					} else {
						gr.status = events.RoundOver
						gr.timeLeft = countdownSeconds
					}

				case events.RoundOver:
					gr.round++
					gr.status = events.Countdown
					gr.timeLeft = countdownSeconds
					if _, err := gr.gameEngine.StartRound(); err != nil {
						log.Printf("Failed to start a new round for room")
						gr.status = events.Waiting
					}
				}
			}
			// broadcast all ticks to clients connected
			for client := range gr.Clients {
				gr.broadCastGameStateToClientNB(client, events.GameStateBroadcast{
					Which:   events.ToJoinedClient,
					Data:    gr.currentGameData(),
					Message: "Game state updated",
				})
			}
		}
	}
}

// Broadcasts game state to a connected client non-blockingly.
// Tries to send the event immediately. If inGameToClientEvent chan is full (or if no receiver is
// listening on the unbuffered channel),
// Go jumps straight to the default block without pausing execution
func (gr *GameRoom) broadCastGameStateToClientNB(c *client, event events.GameStateBroadcast) {
	select {
	case c.inGameToClientEvent <- event:

	default:
		log.Printf("Dropping game event for client %s", c.name)
	}
}
