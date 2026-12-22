import type { Request, Response } from 'express';
import { updateUser } from '#repositories/users';
import {
  findPlayerCompetitiveProfile,
  findPlayerMatchHistory,
} from '#repositories/stats';
import type { UpdateUserInput } from '#schemas/auth';

function parsePositiveInt(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function parseUserId(value: string | string[] | undefined): number | null {
  if (typeof value !== 'string') return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function getUserDetails(request: Request, response: Response): Promise<void> {
  const userId = parseUserId(request.params.id);
  if (userId === null) {
    response.status(400).json({ error: 'A valid player ID is required' });
    return;
  }

  try {
    const profile = await findPlayerCompetitiveProfile(userId);
    if (!profile) {
      response.status(404).json({ error: 'User not found' });
      return;
    }
    response.status(200).json(profile);
  } catch {
    response.status(500).json({ error: 'Unable to load player profile' });
  }
}

export async function getPlayerMatchHistory(request: Request, response: Response): Promise<void> {
  const userId = parseUserId(request.params.id);
  if (userId === null) {
    response.status(400).json({ error: 'A valid player ID is required' });
    return;
  }

  const page = parsePositiveInt(request.query.page, 1);
  const limit = Math.min(parsePositiveInt(request.query.limit, 10), 50);

  try {
    const profile = await findPlayerCompetitiveProfile(userId);
    if (!profile) {
      response.status(404).json({ error: 'User not found' });
      return;
    }

    const history = await findPlayerMatchHistory(userId, page, limit);
    const totalPages = Math.ceil(history.total / limit);
    response.status(200).json({
      matches: history.matches,
      pagination: {
        page,
        limit,
        total: history.total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    });
  } catch {
    response.status(500).json({ error: 'Unable to load player match history' });
  }
}

export async function updateUserProfile(request: Request, response: Response): Promise<void> {
  try {
    if (!request.authUser) {
      response.status(401).json({ error: 'Authentication required' });
      return;
    }
    const { id } = request.authUser;
    const data = request.body as UpdateUserInput;
    const user = await updateUser(id, data);
    if (!user) {
      response.status(404).json({ error: 'User not found' });
      return;
    }

    const { password, ...refinedUser } = user;
    response.status(200).json(refinedUser);
  } catch {
    response.status(500).json({ error: 'Unable to update player profile' });
  }
}
