import User from '../models/User.js';
import { generateToken, uploadFile, verifyFirebaseToken } from '../utils/helpers.js';
import crypto from 'crypto';
import { sendEmail } from '../utils/sendEmail.js';
import { getOtpEmailTemplate } from '../utils/emailTemplates.js';

// @desc    Register a new user
// @route   POST /api/auth/register
// @access  Public
export const register = async (req, res, next) => {
  try {
    const { name, username, email, password } = req.body;

    if (!name || !username || !email || !password) {
      return res.status(400).json({ success: false, message: 'All fields are required' });
    }

    // Check if user exists
    const emailExists = await User.findOne({ email: email.toLowerCase() });
    if (emailExists) {
      return res.status(400).json({ success: false, message: 'Email is already registered' });
    }

    const usernameExists = await User.findOne({ username: username.toLowerCase() });
    if (usernameExists) {
      return res.status(400).json({ success: false, message: 'Username is already taken' });
    }

    // Generate OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpExpire = Date.now() + 10 * 60 * 1000; // 10 minutes

    // Create user
    const user = await User.create({
      name,
      username: username.toLowerCase(),
      email: email.toLowerCase(),
      password,
      isVerified: false,
      otp,
      otpExpire,
      isOnline: false,
      status: 'offline',
    });

    const message = `Welcome to ChatSphere! Your email verification OTP is: ${otp}. This OTP is valid for 10 minutes.`;
    const html = getOtpEmailTemplate(name, otp, `Welcome to ChatSphere, ${name}!`);

    let otpSent = false;
    try {
      await sendEmail({
        email: user.email,
        subject: 'Verify your ChatSphere Account',
        message,
        html,
      });
      otpSent = true;
    } catch (err) {
      console.error('Error sending verification email:', err);
    }

    res.status(201).json({
      success: true,
      message: otpSent ? 'Registration successful! Verification OTP sent to your email.' : 'Account created. Verification email could not be sent.',
      otpSent,
      email: user.email,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }

    // Find user
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    // Check if banned
    if (user.isBanned) {
      return res.status(403).json({ success: false, message: 'Your account has been banned' });
    }

    // Match password
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    // Check if email verified
    if (!user.isVerified) {
      // Send a new OTP
      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      user.otp = otp;
      user.otpExpire = Date.now() + 10 * 60 * 1000;
      await user.save();

      const message = `Your ChatSphere verification OTP is: ${otp}. This OTP is valid for 10 minutes.`;
      const html = getOtpEmailTemplate(user.name, otp, 'Verify your ChatSphere Account');

      let otpSent = false;
      try {
        await sendEmail({
          email: user.email,
          subject: 'Verify your ChatSphere Account',
          message,
          html,
        });
        otpSent = true;
      } catch (err) {
        console.error('Error sending login verification email:', err);
      }

      return res.status(403).json({
        success: false,
        message: otpSent ? 'Please verify your email to log in. A new OTP was sent.' : 'Verification email could not be sent.',
        otpSent,
        requiresVerification: true,
        email: user.email,
      });
    }

    // Update status to online
    user.isOnline = true;
    user.status = 'online';
    await user.save();

    const token = generateToken(user._id);

    res.status(200).json({
      success: true,
      token,
      user: {
        _id: user._id,
        name: user.name,
        username: user.username,
        email: user.email,
        avatar: user.avatar,
        bio: user.bio,
        status: user.status,
        customStatus: user.customStatus,
        role: user.role,
        isOnline: user.isOnline,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Google authentication via idToken from client
// @route   POST /api/auth/google
// @access  Public
export const googleLogin = async (req, res, next) => {
  try {
    const { idToken, profile } = req.body;
    let googleId, email, name, avatar;

    if (idToken) {
      let isFirebase = false;
      try {
        const parts = idToken.split('.');
        if (parts.length === 3) {
          const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf8'));
          if (payload.iss && payload.iss.includes('securetoken.google.com')) {
            isFirebase = true;
          }
        }
      } catch (err) {
        console.error('Error parsing token parts:', err);
      }

      if (isFirebase) {
        const payload = await verifyFirebaseToken(idToken);
        googleId = payload.sub;
        email = payload.email;
        name = payload.name;
        avatar = payload.picture;
      } else {
        // Fetch details from Google tokeninfo API
        const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${idToken}`);
        const data = await response.json();

        if (data.error_description) {
          return res.status(400).json({ success: false, message: 'Invalid Google token' });
        }

        googleId = data.sub;
        email = data.email;
        name = data.name;
        avatar = data.picture;
      }
    } else if (profile) {
      // Direct profile payload (e.g. from frontend dev/mocking or direct client library)
      googleId = profile.googleId;
      email = profile.email;
      name = profile.name;
      avatar = profile.avatar;
    }

    if (!googleId || !email) {
      return res.status(400).json({ success: false, message: 'Google Authentication failed: incomplete profile' });
    }

    // 1. Find user by googleId
    let user = await User.findOne({ googleId });

    if (!user) {
      // 2. Link account if user already registered with email
      user = await User.findOne({ email: email.toLowerCase() });
      if (user) {
        user.googleId = googleId;
        user.isVerified = true; // Auto-verify since Google verified the email
        if (!user.avatar) {
          user.avatar = avatar;
        }
        user.isOnline = true;
        user.status = 'online';
        await user.save();
      } else {
        // 3. Create new user account
        const randomStr = Math.floor(1000 + Math.random() * 9000);
        const username = email.split('@')[0].replace(/[^a-zA-Z0-9]/g, '') + randomStr;

        user = await User.create({
          name: name || 'Google User',
          username,
          email: email.toLowerCase(),
          googleId,
          avatar: avatar || '',
          isVerified: true, // Google account is pre-verified
          isOnline: true,
          status: 'online',
        });
      }
    } else {
      // Update status to online
      user.isOnline = true;
      user.status = 'online';
      // Ensure Google users are marked verified
      if (!user.isVerified) {
        user.isVerified = true;
      }
      await user.save();
    }

    // Check if banned
    if (user.isBanned) {
      return res.status(403).json({ success: false, message: 'Your account has been banned' });
    }

    const token = generateToken(user._id);

    res.status(200).json({
      success: true,
      token,
      user: {
        _id: user._id,
        name: user.name,
        username: user.username,
        email: user.email,
        avatar: user.avatar,
        bio: user.bio,
        status: user.status,
        customStatus: user.customStatus,
        role: user.role,
        isOnline: user.isOnline,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get current user profile
// @route   GET /api/auth/profile
// @access  Private
export const getProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    res.status(200).json({
      success: true,
      user: {
        _id: user._id,
        name: user.name,
        username: user.username,
        email: user.email,
        avatar: user.avatar,
        bio: user.bio,
        status: user.status,
        customStatus: user.customStatus,
        role: user.role,
        isOnline: user.isOnline,
        blockedUsers: user.blockedUsers,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update user profile
// @route   PUT /api/auth/profile
// @access  Private
export const updateProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const { name, bio, status, customStatus } = req.body;

    if (name) user.name = name;
    if (bio !== undefined) user.bio = bio;
    if (status) {
      user.status = status;
      if (status === 'offline') {
        user.isOnline = false;
        user.lastSeen = Date.now();
      } else {
        user.isOnline = true;
      }
    }
    if (customStatus !== undefined) user.customStatus = customStatus;

    // Handle avatar upload
    if (req.file) {
      const uploadRes = await uploadFile(req.file, 'avatars');
      if (uploadRes) {
        user.avatar = uploadRes.url;
      }
    }

    await user.save();

    res.status(200).json({
      success: true,
      user: {
        _id: user._id,
        name: user.name,
        username: user.username,
        email: user.email,
        avatar: user.avatar,
        bio: user.bio,
        status: user.status,
        customStatus: user.customStatus,
        role: user.role,
        isOnline: user.isOnline,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Forgot Password
// @route   POST /api/auth/forgot-password
// @access  Public
export const forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(404).json({ success: false, message: 'There is no user with that email' });
    }

    // Generate reset token
    const resetToken = crypto.randomBytes(20).toString('hex');

    // Hash token and set reset fields
    user.resetPasswordToken = crypto.createHash('sha256').update(resetToken).digest('hex');
    user.resetPasswordExpire = Date.now() + 10 * 60 * 1000; // 10 minutes

    await user.save();

    // Since sending emails is not fully configured, we'll return the token to the frontend
    // to facilitate testing. In a real-world scenario, we'd email a link.
    res.status(200).json({
      success: true,
      message: 'Password reset token generated successfully. In production this would be sent via email.',
      resetToken, // Return the plain text token for debugging/demonstration
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Reset Password
// @route   POST /api/auth/reset-password/:resetToken
// @access  Public
export const resetPassword = async (req, res, next) => {
  try {
    // Get hashed token
    const resetPasswordToken = crypto.createHash('sha256').update(req.params.resetToken).digest('hex');

    const user = await User.findOne({
      resetPasswordToken,
      resetPasswordExpire: { $gt: Date.now() },
    });

    if (!user) {
      return res.status(400).json({ success: false, message: 'Invalid or expired password reset token' });
    }

    // Set new password
    user.password = req.body.password;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;
    await user.save();

    res.status(200).json({
      success: true,
      message: 'Password reset successful! You can now log in.',
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Logout user
// @route   POST /api/auth/logout
// @access  Private
export const logout = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (user) {
      user.isOnline = false;
      user.status = 'offline';
      user.lastSeen = Date.now();
      await user.save();
    }

    res.status(200).json({
      success: true,
      message: 'Logged out successfully',
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Verify email verification OTP
// @route   POST /api/auth/verify-otp
// @access  Public
export const verifyOtp = async (req, res, next) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({ success: false, message: 'Email and OTP are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (user.isVerified) {
      return res.status(400).json({ success: false, message: 'Email is already verified' });
    }

    // Check if OTP matches and has not expired
    if (!user.otp || user.otp !== otp || !user.otpExpire || user.otpExpire < Date.now()) {
      return res.status(400).json({ success: false, message: 'Invalid or expired OTP' });
    }

    // Verify user
    user.isVerified = true;
    user.otp = undefined;
    user.otpExpire = undefined;
    user.isOnline = true;
    user.status = 'online';
    await user.save();

    const token = generateToken(user._id);

    res.status(200).json({
      success: true,
      message: 'Email verified successfully!',
      token,
      user: {
        _id: user._id,
        name: user.name,
        username: user.username,
        email: user.email,
        avatar: user.avatar,
        bio: user.bio,
        status: user.status,
        customStatus: user.customStatus,
        role: user.role,
        isOnline: user.isOnline,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Resend verification OTP
// @route   POST /api/auth/resend-otp
// @access  Public
export const resendOtp = async (req, res, next) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ success: false, message: 'Email is required' });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (user.isVerified) {
      return res.status(400).json({ success: false, message: 'Email is already verified' });
    }

    // Generate new OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    user.otp = otp;
    user.otpExpire = Date.now() + 10 * 60 * 1000; // 10 minutes
    await user.save();

    const message = `Your new ChatSphere verification OTP is: ${otp}. This OTP is valid for 10 minutes.`;
    const html = getOtpEmailTemplate(user.name, otp, 'New Verification OTP Request');

    try {
      await sendEmail({
        email: user.email,
        subject: 'Verify your ChatSphere Account',
        message,
        html,
      });
    } catch (err) {
      console.error('Error sending resend OTP email:', err);
      return res.status(503).json({ success: false, message: 'Could not send the verification email. Please try again later.' });
    }

    res.status(200).json({
      success: true,
      message: 'New OTP has been sent to your email.',
    });
  } catch (error) {
    next(error);
  }
};
