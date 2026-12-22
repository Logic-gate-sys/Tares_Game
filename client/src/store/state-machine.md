# Client game-state reference

This document describes the game lifecycle currently implemented by the Go WebSocket service and the state the React client receives. The server is authoritative: clients render server-provided state and must not run an independent game timer or calculate competitive scores.

## Match lifecycle

The game service currently uses these states:

```text
WAITING
   |
   | room owner starts the match
   v
COUNTDOWN (15 seconds)
   |
   v
PLAYING (60 seconds)
   |
   +---- rounds 1 and 2 ----> ROUND_OVER (15-second inter-round countdown)
   |                              |
   |                              v
   |                         COUNTDOWN
   |                              |
   +------------------------------+
   |
   | after round 3
   v
FINISHED
```

A match contains three rounds. The server chooses the word difficulty by round: easy, medium, then hard. The initial countdown and inter-round countdown are both 15 seconds in the current Go implementation.

The room owner can pause an active match and resume it. The server remembers the state from which the match was paused. After the match reaches `FINISHED`, the owner can restart it; the server resets the game engine and creates a new match identifier.

## Responsibilities

### Server

The Go game service is responsible for:

- Validating that the room owner is allowed to start, pause, resume, or restart the match.
- Managing the countdown, playing, round-over, paused, and finished states.
- Generating and distributing the scrambled word for each round.
- Validating submitted words and calculating scores.
- Broadcasting game state and submission updates to connected room members.
- Sending completed match results to the user service for persistence.

### Client

The React client is responsible for:

- Sending player actions over the WebSocket connection.
- Rendering the latest state received from the server.
- Showing the current round, timer, scramble, player scores, and live submissions.
- Disabling or hiding actions that are not available in the current state or to the current player.
- Handling connection and server error feedback.

The client must not assume that a message was accepted merely because it sent the action. It should update competitive state from server broadcasts.

## WebSocket message envelope

Messages use an envelope with a top-level `type` and `payload`:

```json
{
  "type": "in:game",
  "payload": {
    "action": "START_GAME",
    "value": {}
  }
}
```

The current client-to-server game actions documented by the service include:

| Action | Purpose | Permission / condition |
| --- | --- | --- |
| `START_GAME` | Start a match | Room owner; match not already started |
| `PAUSE_GAME` | Pause a running match | Room owner |
| `RESUME_GAME` | Resume a paused match | Room owner |
| `SEND_WORD` | Submit a word | Match state must be `PLAYING` |
| `RESTART_GAME` | Reset a finished match | Room owner; match must be finished |
| `LEAVE_GAME` | Leave the room and return to the lobby | Authenticated room member |

Lobby actions, server event names, payload schemas, and authentication details are specified in `backend/wss_microservice/internals/docs/openapi.yaml`.

## Client state notes

The Redux arena slice stores the current room, game state, round, timer, scramble, player scores, word counts, and live feed. The WebSocket middleware translates server events into Redux actions.

When changing this flow:

1. Update the server event contract and its OpenAPI documentation.
2. Update the TypeScript message types.
3. Update the WebSocket middleware and Redux state handling.
4. Update the UI to render the authoritative state.
5. Add focused tests for the changed transition or message behaviour.

## Important implementation distinction

The server's Go constants currently define a 15-second countdown, a 60-second playing window, and three rounds. Keep this document aligned with those constants and the actual broadcast payloads. Do not infer game timing from UI defaults or stale comments.


## Room membership and reconnect snapshots

The Go service includes the authenticated numeric user ID in both
`room:new:client-joined` and `room:client:left` events. The client uses that ID
for idempotent player insertion and removal; display names are not unique
identifiers. A newly admitted or reconnected room member receives
`room:to:joined-client` with the authoritative current scores, word counts,
round, status, scramble, and remaining time. The client replaces its current
arena snapshot from that event rather than reconstructing state from prior
broadcasts.

Leaving a room clears the local arena snapshot immediately. A rejected join
also clears any previous room state. A transient socket close does not itself
erase the room state; a subsequent successful room admission must be followed
by the authoritative joined-client snapshot.


## Automatic socket recovery

The browser retries an unexpected WebSocket close with capped exponential backoff
(starting at one second and capped at fifteen seconds). The Go room manager
temporarily records the authenticated user's room when a socket disconnects.
When that user reconnects to the same running service, the manager restores
their membership without a second owner approval and sends a fresh
`room:to:joined-client` snapshot. The client clears its old arena snapshot on
the new socket's open event and rebuilds it from the accepted-room response and
authoritative game snapshot.

This recovery association is in memory: it survives a transient socket loss
while the game service process remains running, but not a game-service restart.
