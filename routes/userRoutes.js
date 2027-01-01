import express from 'express';
import {
  getUsers,
  getUserById,
  blockUser,
  unblockUser,
  reportUser,
} from '../controllers/userController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

router.use(protect); // Protect all user routes

router.get('/', getUsers);
router.get('/:id', getUserById);
router.post('/:id/block', blockUser);
router.post('/:id/unblock', unblockUser);
router.post('/:id/report', reportUser);

export default router;
