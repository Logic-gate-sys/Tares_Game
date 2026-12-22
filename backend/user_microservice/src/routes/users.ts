import { Router } from 'express';
import { authorize } from '#middlewares/authorize';
import { validateRequestBody } from '#middlewares/validate';
import { getPlayerMatchHistory, getUserDetails, updateUserProfile } from '#controllers/users';
import { UserUpdateSchema } from '#schemas/auth';

const router = Router();
// Read-only competitive profiles and match records expose no private account fields.
router.get('/:id/profile', getUserDetails);
router.get('/:id/matches', getPlayerMatchHistory);
router.patch('/profile', authorize, validateRequestBody(UserUpdateSchema), updateUserProfile);

export default router;
