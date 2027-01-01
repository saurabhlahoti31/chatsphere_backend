import express from 'express';
import {
  getChats,
  createChat,
  getChatById,
  togglePinChat,
  toggleArchiveChat,
  toggleFavoriteChat,
  deleteChat,
} from '../controllers/chatController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

router.use(protect); // Protect all chat routes

router.get('/', getChats);
router.post('/', createChat);
router.get('/:id', getChatById);
router.put('/:id/pin', togglePinChat);
router.put('/:id/archive', toggleArchiveChat);
router.put('/:id/favorite', toggleFavoriteChat);
router.delete('/:id', deleteChat);

export default router;
