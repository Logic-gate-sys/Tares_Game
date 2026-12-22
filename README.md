# Tares

Tares is a real-time, competitive multiplayer word game. Players join rooms, solve server-generated scrambled-word challenges, and compete for the highest score across a timed match.

The repository contains a React web client, a Go game/WebSocket service, a TypeScript user service, and the infrastructure that connects them.

## Product and gameplay

A match currently has three rounds:

| Stage | Duration / rule |
| --- | --- |
| Start countdown | 15 seconds |
| Each playing round | 60 seconds |
| Total rounds | 3 |
| Difficulty | Easy in round 1, medium in round 2, hard in round 3 |
| Match controls | The room owner can start, pause, resume, and restart a finished match |

The game service is authoritative for round state, word validation, scoring, and live game broadcasts. The client displays the state received from the server; it should not independently advance the game timer or calculate competitive scores.

### Typical player flow

1. Register or sign in through the user service.
2. Open the game lobby and browse available rooms.
3. Create a room or request to join an available room.
4. The room owner accepts or rejects a join request.
5. Accepted players enter the room and wait for the owner to start.
6. The server broadcasts the countdown and then the current scrambled word.
7. Players submit words while the round is active. The server validates submissions and broadcasts score updates.
8. After three rounds, the server finishes the match and asks the user service to record the completed match results.

Only the room owner can start, pause, or resume the match. A finished match can be restarted by the owner.

### Live room experience

The multiplayer arena includes:
- A responsive arcade-style layout with a live player roster, cumulative leaderboard, server-driven scramble and countdown.
- Ready/unready state before a match starts; readiness is informational and the owner remains responsible for starting the match.
- Room chat (180-character limit and server-side per-player cooldown) and six allowlisted quick reactions.
- A live accepted-word feed, per-player performance summary, match results and room-link sharing.
- Event-driven GSAP feedback for round transitions, new scrambles, score changes, player changes and match results. The interface respects the operating system's reduced-motion preference.
- Automatic WebSocket retry with capped backoff and best-effort restoration to the same room after an unexpected disconnect while the game service process remains alive.

Player competitive profiles are available at `/players/:id`, with total score, wins, accuracy, all-time words, match count, win rate and paginated completed-match history. Global rankings and the Hall of Fame are available at `/global-stats`.

## Architecture

```mermaid
flowchart TB
  Browser[React web client]
  Gateway[Nginx gateway]
  User[User service - Node.js / Express / TypeScript]
  Game[Game service - Go / WebSocket]
  UserDB[(User PostgreSQL database)]
  GameDB[(Game PostgreSQL database)]
  Redis[(Redis)]

  Browser -->|HTTP API| Gateway
  Browser <-->|WebSocket| Gateway
  Gateway --> User
  Gateway --> Game
  User <--> UserDB
  Game <--> GameDB
  Game -->|gRPC user and match operations| User
  User -.-> Redis
  Game -.-> Redis
```

### Components

| Component | Responsibility | Main location |
| --- | --- | --- |
| Web client | Screens, navigation, client state, room and game interactions | `client/` |
| User service | Registration, authentication, profiles, player statistics and completed-match records | `backend/user_microservice/` |
| Game service | Room lifecycle, WebSocket sessions, word engine, scoring and match lifecycle | `backend/wss_microservice/` |
| Gateway | Routes HTTP requests and upgrades WebSocket connections | `nginx.conf` |
| Databases | Separate persistence for user and game-service data | Docker Compose |
| Redis | Supporting infrastructure used by the services | Docker Compose |

The browser reaches the services through Nginx. The gateway exposes the user-service routes under `/api/v1` and the game-service room and WebSocket routes under `/api/v1`. The game service calls the user service over gRPC for user-related operations, including recording completed matches.

## Repository layout

```text
.
├── client/                         # React + TypeScript + Vite application
│   ├── src/components/             # Shared and feature UI components
│   ├── src/pages/                  # Route-level screens
│   ├── src/store/                  # Redux state, API services and WebSocket middleware
│   └── tests/                      # Client tests
├── backend/
│   ├── user_microservice/          # Express user and statistics API
│   ├── wss_microservice/           # Go rooms, WebSocket and game engine
│   └── proto/                      # Shared gRPC protocol definitions
├── nginx.conf                      # Local gateway configuration
├── docker-compose.yaml             # Development, production and test services
└── Makefile                        # Common development and test commands
```

## Requirements

For the standard development workflow:

- Docker with the Docker Compose plugin
- Node.js 24 or later and npm
- A modern browser

Go 1.26.3 is required to run or test the Go service directly on the host. The Go service is built in its Docker image for the normal Compose workflow.

## Run locally

From the repository root:

```bash
make install
```

This installs the user-service and client npm dependencies and downloads Go modules for the game service.

Start the development environment:

```bash
make dev
```

The client npm development script starts the Vite client and the Compose backend services concurrently. The client is served by Vite; the local Nginx gateway listens on port 80.

To stop the Compose services:

```bash
make down
```

To follow service logs:

```bash
make logs
```

To see the available Make targets:

```bash
make help
```

### Local service endpoints

| Service | Local address |
| --- | --- |
| Vite client | `http://localhost:5173` (unless Vite selects another port) |
| Nginx gateway health check | `http://localhost/health` |
| User-service API documentation | `http://localhost/api/v1/docs` |
| Game-service WebSocket | `ws://localhost/api/v1/ws` |
| User service direct HTTP port | `http://localhost:3000` |
| Game service direct HTTP port | `http://localhost:8082` |

The WebSocket handshake accepts the authentication token as documented in the game service OpenAPI specification. Prefer the authorization header where the client supports it; browser WebSocket clients may need the documented query-token option.

## Tests and checks

Run the repository test targets:

```bash
make test
```

This runs the user-service tests, Go service tests, and client tests. The user-service package's default `npm test` script runs Vitest in watch mode; the Makefile delegates to that script, so use the explicit one-shot commands below in CI or non-interactive environments.

Run focused checks:

```bash
cd client && npm test -- --run
cd backend/user_microservice && npm run test:unit
cd backend/user_microservice && npm run test:integration
cd backend/user_microservice && npm run typecheck
cd backend/wss_microservice && go test ./...
```

The user-service integration tests require a PostgreSQL test database configured through its test environment. Do not point test configuration at a development or production database.

## API and protocol documentation

- User-service HTTP API: `backend/user_microservice/ARCHITECTURE.md` and the running Swagger UI at `/api/v1/docs`.
- Game-service HTTP and WebSocket contract: `backend/wss_microservice/internals/docs/openapi.yaml`.
- Client game-state overview: `client/src/store/state-machine.md`.

The OpenAPI document describes the game service's HTTP routes and WebSocket message shapes. It does not replace the implementation as the source of truth for runtime behaviour.

## Current scope and known limitations

- The merchandise service shown in the original architecture concept is not implemented.
- The current game flow is room-based; this README does not claim that automated matchmaking, ranked queues, tournaments, or a complete competitive season system are implemented.
- Automated matchmaking, ranked queues, tournaments, and a complete competitive season system are not implemented; room creation and owner-approved room joins are the current multiplayer flow.
- Room affinity during WebSocket recovery is held in memory. A game-service process restart does not restore a disconnected player's previous room.
- Chat and reactions are room-session interactions, not a persistent direct-message or social-feed system. Chat history is held in bounded client memory and is not stored as a durable conversation.
- The current arena does not yet include a sound-effects/audio settings system.
- The merchandise service shown in the original architecture concept is not implemented.
- Deployment workflows are configured, but production health and browser-level experience still require operational monitoring and real-device smoke testing.

## Contributing

Use an issue to describe a proposed change before implementation. Work on a dedicated branch, keep the change focused, run the relevant checks, and submit a pull request against `main`. Link the pull request to its issue so the issue can be closed automatically when the pull request is merged.

Prefer small, reviewable changes over unrelated refactors. Update the relevant documentation whenever behaviour, configuration, or developer workflows change.
