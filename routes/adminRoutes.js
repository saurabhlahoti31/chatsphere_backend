import express from 'express';
import {
  banUser,
  unbanUser,
  getReports,
  resolveReport,
  deleteInappropriateMessage,
  getAnalytics,
} from '../controllers/adminController.js';
import { protect, adminOnly } from '../middleware/auth.js';

const router = express.Router();

router.use(protect);    // Must be logged in
router.use(adminOnly);  // Must be an admin

router.put('/users/:id/ban', banUser);
router.put('/users/:id/unban', unbanUser);
router.get('/reports', getReports);
router.put('/reports/:id/resolve', resolveReport);
router.delete('/messages/:id', deleteInappropriateMessage);
router.get('/analytics', getAnalytics);

export default router;
