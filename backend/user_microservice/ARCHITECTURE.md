# User service API reference

This document describes the HTTP routes mounted by `src/app.ts`. The service base path is `/api/v1`. The interactive Swagger UI is served at `/api/v1/docs`.

## Authentication

### Register

`POST /api/v1/auth/register`  
The `/api/v1/auth/signup` route is an alias.

The route accepts the registration fields defined by `signupSchema`. It supports an optional avatar upload as multipart form data. The exact validation rules are maintained in `src/schemas/auth.ts`.

### Login

`POST /api/v1/auth/login`

Accepts the credentials defined by `signinSchema`. The response shape and token lifecycle are implemented by the authentication controller and should be treated as the source of truth.

### Request a password reset

`POST /api/v1/auth/forgot-password`

Accepts an email address validated by `passwordResetRequestSchema`.

### Confirm a password reset

`POST /api/v1/auth/reset-password`

Accepts the reset token and new password validated by `passwordResetConfirmSchema`.

## User profiles

These routes are mounted under `/api/v1/users` and use the `authorize` middleware.

### Get a user profile

`GET /api/v1/users/:id/profile`

The path parameter is the user ID. The response is produced by `getUserDetails`.

### Update the authenticated user's profile

`PATCH /api/v1/users/profile`

The request body is validated by `UserUpdateSchema`. The controller updates the profile belonging to the authenticated user.

## Statistics

These routes are mounted under `/api/v1/stats`. No route-level `authorize` middleware is attached in the current router.

### Leaderboard

`GET /api/v1/stats/leaderboard`

Returns leaderboard data using the query and response behaviour implemented by `getLeaderboard`.

### Global champions

`GET /api/v1/stats/global/champions`

Returns champion data using the behaviour implemented by `getChampions`.

## Authentication details

Protected profile routes use the `authorize` middleware. Consult `src/middlewares/authorize.ts` and the authentication controller for the exact token format, expiry, and validation behaviour. Do not rely on older examples that describe access and refresh tokens unless they match the current implementation.

## Source of truth

- Route registration: `src/app.ts`
- Route definitions: `src/routes/`
- Request validation: `src/schemas/`
- Authentication and profile behaviour: `src/controllers/`
- Database schema: `src/db/schema.ts`
- Interactive documentation: `GET /api/v1/docs`

Update this document and the Swagger specification whenever a route, payload, authentication requirement, or response contract changes.
