import express from 'express';
import {
  getGroups,
  createGroup,
  getGroupById,
  updateGroup,
  addMembers,
  removeMember,
  leaveGroup,
  assignAdmin,
  removeAdmin,
  deleteGroup,
} from '../controllers/groupController.js';
import { protect } from '../middleware/auth.js';
import upload from '../middleware/upload.js';

const router = express.Router();

router.use(protect); // Protect all group routes

router.get('/', getGroups);
router.post('/', upload.single('groupImage'), createGroup);
router.get('/:id', getGroupById);
router.put('/:id', upload.single('groupImage'), updateGroup);
router.put('/:id/members/add', addMembers);
router.put('/:id/members/remove', removeMember);
router.put('/:id/leave', leaveGroup);
router.put('/:id/admin/assign', assignAdmin);
router.put('/:id/admin/remove', removeAdmin);
router.delete('/:id', deleteGroup);

export default router;
