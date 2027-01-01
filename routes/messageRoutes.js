import express from 'express';
import {
  getMessages,
  sendMessage,
  editMessage,
  deleteMessage,
  toggleReaction,
  toggleStarMessage,
} from '../controllers/messageController.js';
import { protect } from '../middleware/auth.js';
import upload from '../middleware/upload.js';

const router = express.Router();

router.use(protect); // Protect all message routes

router.get('/:chatId', getMessages);
router.post('/', upload.single('attachment'), sendMessage);
router.put('/:id', editMessage);
router.delete('/:id', deleteMessage);
router.post('/:id/react', toggleReaction);
router.post('/:id/star', toggleStarMessage);

export default router;
