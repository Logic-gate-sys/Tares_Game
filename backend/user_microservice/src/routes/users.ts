import { Router } from 'express';
import { authorize } from '#middlewares/authorize';
import { validateRequestBody } from '#middlewares/validate';
import { getPlayerMatchHistory, getUserDetails, updateUserProfile } from '#controllers/users';
import { UserUpdateSchema } from '#schemas/auth';

const router = Router();
router.get('/:id/profile', authorize, getUserDetails);
router.get('/:id/matches', authorize, getPlayerMatchHistory);
router.patch('/profile', authorize, validateRequestBody(UserUpdateSchema), updateUserProfile);

export default router;
