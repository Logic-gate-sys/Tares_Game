import { test, expect, describe } from 'vitest';
import request from 'supertest';
import { app } from '../../src/app'
import { createTestUser } from '../helpers/testHelpers';
import { createToken } from '#utils/crypto';
import { recordCompletedMatch } from '../../src/repositories/stats';


describe("User Management & Stats", () => {
  describe("GET: /users/me/:id", () => {
    test("Returns user profile upon authorisation", async () => {
      const { id, email, username } = await createTestUser();
      const token = createToken({ id, email, username })

      //use authenticated token to view profile of users
      const profileRes = await request(app)
        .get(`/api/v1/users/${id}/profile`)
        .set('authorization', `Bearer ${token}`)
        .expect(200)

      expect(profileRes.body).not.toBeUndefined();
      expect(profileRes.body).toHaveProperty("username"); 
      expect(profileRes.body).toHaveProperty("wins");
    });

    test("Invalid URL should return 404", async () => {
      const { email, rawPassword } = await createTestUser();
      //login
      await request(app)
        .post("/api/v1/auth/login/create")
        .send({ email, password: rawPassword })
        .expect(404)

    })
  });

  describe("PATCH: /users/profile", () => {
    test("Updates user with valid details", async () => {
      const { id, email, username } = await createTestUser();
      const token = createToken({ id, email, username })
      // update user's username
      const res = await request(app)
        .patch("/api/v1/users/profile")
        .set('authorization', `Bearer ${token}`)
        .send({ username: 'newUsername' })
        .expect(200)

      expect(res.body).toBeDefined();
      expect(res.body.username).toBe("newUsername")
    });


    test("Must not try to update with invalid request body", async () => {
      const { id, email, username } = await createTestUser();
      const token = createToken({ id, email, username })
      // update user's username
      const res = await request(app)
        .patch("/api/v1/users/profile")
        .set('authorization', `Bearer ${token}`)
        .send({ email: '' })
        .expect(400)

      expect(res.body).toBeDefined();
    });

    test("Must not allow unauthorised user to update", async () => {
      await createTestUser();
      // update user's username
      const res = await request(app)
        .patch("/api/v1/users/profile")
        .set('Content-Type', 'application/json')
        .send({ email: '' })
        .expect(401)

      expect(res.body).toBeDefined();
    })
  })
})


describe("Player competitive profile and match history", () => {
  test("Returns persisted all-time statistics without exposing private account fields", async () => {
    const user = await createTestUser();
    await recordCompletedMatch({
      matchId: `profile-match-${user.id}`,
      players: [{ userId: user.id, score: 420, wordsUnscrambled: 6, won: true }],
    });
    const token = createToken({ id: user.id, email: user.email, username: user.username });

    const response = await request(app)
      .get(`/api/v1/users/${user.id}/profile`)
      .set('authorization', `Bearer ${token}`)
      .expect(200);

    expect(response.body.username).toBe(user.username);
    expect(response.body.totalScore).toBe(420);
    expect(response.body.wordsUnscrambled).toBe(6);
    expect(response.body.gamesPlayed).toBe(1);
    expect(response.body.gamesWon).toBe(1);
    expect(response.body.winRate).toBe(100);
    expect(response.body).not.toHaveProperty('email');
    expect(response.body).not.toHaveProperty('password');
  });

  test("Returns paginated match history from completed match records", async () => {
    const user = await createTestUser();
    const token = createToken({ id: user.id, email: user.email, username: user.username });

    for (let index = 0; index < 3; index += 1) {
      await recordCompletedMatch({
        matchId: `history-${user.id}-${index}`,
        players: [{
          userId: user.id,
          score: 100 + index,
          wordsUnscrambled: index + 1,
          won: index === 2,
        }],
      });
    }

    const firstPage = await request(app)
      .get(`/api/v1/users/${user.id}/matches`)
      .query({ page: 1, limit: 2 })
      .set('authorization', `Bearer ${token}`)
      .expect(200);

    expect(firstPage.body.matches).toHaveLength(2);
    expect(firstPage.body.pagination).toMatchObject({
      page: 1,
      limit: 2,
      total: 3,
      totalPages: 2,
      hasNextPage: true,
      hasPreviousPage: false,
    });

    const secondPage = await request(app)
      .get(`/api/v1/users/${user.id}/matches`)
      .query({ page: 2, limit: 2 })
      .set('authorization', `Bearer ${token}`)
      .expect(200);

    expect(secondPage.body.matches).toHaveLength(1);
    expect(secondPage.body.pagination.hasPreviousPage).toBe(true);
    expect(secondPage.body.pagination.hasNextPage).toBe(false);
  });

  test("Requires authentication and rejects invalid player IDs", async () => {
    await request(app).get('/api/v1/users/1/matches').expect(401);
    const user = await createTestUser();
    const token = createToken({ id: user.id, email: user.email, username: user.username });

    await request(app)
      .get('/api/v1/users/not-a-number/matches')
      .set('authorization', `Bearer ${token}`)
      .expect(400);
  });
});
