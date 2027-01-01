import express from 'express';
import {
  register,
  login,
  googleLogin,
  getProfile,
  updateProfile,
  forgotPassword,
  resetPassword,
  logout,
  verifyOtp,
  resendOtp,
} from '../controllers/authController.js';
import { protect } from '../middleware/auth.js';
import upload from '../middleware/upload.js';
import { getIceServers } from '../config/iceServers.js';

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.post('/google', googleLogin);
router.post('/verify-otp', verifyOtp);
router.post('/resend-otp', resendOtp);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password/:resetToken', resetPassword);

// Protected routes
router.get('/ice-servers', protect, (req, res) => {
  res.set('Cache-Control', 'no-store').json({ iceServers: getIceServers(req.user._id) });
});
router.get('/profile', protect, getProfile);
router.put('/profile', protect, upload.single('avatar'), updateProfile);
router.post('/logout', protect, logout);

export default router;
