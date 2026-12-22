# User service

The Tares user service is a Node.js and TypeScript Express application. It provides account registration and login, password-reset endpoints, authenticated profile operations, leaderboard and champion statistics, and a gRPC interface used by the game service.

## Requirements

- Node.js 24 or later
- npm
- PostgreSQL
- Docker is used by the repository's standard local development workflow

## Install

From this directory:

```bash
npm ci --legacy-peer-deps
```

## Environment

The service loads environment variables from a file in the service working directory:

- `.env` when `NODE_ENV=development`
- `.env.test` when `NODE_ENV=test`

In Docker, Compose supplies the environment variables. Create local files as needed; do not commit real credentials.

Required variables:

```dotenv
SERVER_PORT=3000
DATABASE_URL=postgresql://username:password@localhost:5432/tares_users
AUTH_SECRET=replace-with-a-random-secret-at-least-32-characters-long
```

Optional variables:

```dotenv
JWT_EXPIRES_IN=7d
ALLOWED_ORIGINS=http://localhost:5173
CLOUDINARY_URL=cloudinary://...
```

`ALLOWED_ORIGINS` is a comma-separated list. The service validates the environment at startup and exits if required values are missing or invalid.

## Run

Start the service directly:

```bash
NODE_ENV=development npm run dev
```

The HTTP server listens on `SERVER_PORT` and the gRPC server listens on port `50051`. The server applies Drizzle migrations during startup.

For the complete application, use the repository-root workflow:

```bash
make install
make dev
```

## HTTP routes

The service is mounted under `/api/v1`.

| Method | Route | Authentication | Purpose |
| --- | --- | --- | --- |
| POST | `/api/v1/auth/register` | No | Register an account |
| POST | `/api/v1/auth/signup` | No | Registration alias |
| POST | `/api/v1/auth/login` | No | Sign in |
| POST | `/api/v1/auth/forgot-password` | No | Request password reset |
| POST | `/api/v1/auth/reset-password` | No | Confirm password reset |
| GET | `/api/v1/users/:id/profile` | Yes | Read a user profile |
| PATCH | `/api/v1/users/profile` | Yes | Update the authenticated user's profile |
| GET | `/api/v1/stats/leaderboard` | No route-level auth middleware | Read leaderboard data |
| GET | `/api/v1/stats/global/champions` | No route-level auth middleware | Read global champion data |
| GET | `/api/v1/docs` | No | Swagger UI |

Authentication routes and request validation are implemented in `src/routes`. See `ARCHITECTURE.md` for request and response details. The live Swagger UI is the interactive API reference.

## Database

PostgreSQL access is configured through `DATABASE_URL`. Drizzle schema definitions are in `src/db/schema.ts`; migration files are in `drizzle/`. The service applies migrations during startup.

The user database includes account and profile data, token records, player statistics, seasons, and completed match results. The game service communicates with the user service over gRPC for user-related operations.

## Tests and type checking

Run the one-shot test commands:

```bash
npm run test:unit
npm run test:integration
npm run typecheck
```

The package's `npm test` script starts Vitest in watch mode with coverage. Integration tests require a dedicated test PostgreSQL database. Configure `.env.test` to point to that database; never use a development or production database for tests.

## Project structure

```text
src/
├── config/       # Database configuration
├── controllers/  # HTTP request handlers
├── db/           # Drizzle schema and migration setup
├── middlewares/  # Authentication, validation and error handling
├── repositories/# Database access
├── routes/       # Express route definitions
├── schemas/      # Zod request schemas
├── services/     # Application services
└── server.ts     # HTTP and gRPC startup
tests/
├── unit/
└── integration/
```
