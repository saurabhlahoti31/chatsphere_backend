import User from '../models/User.js';
import Report from '../models/Report.js';

// @desc    Get all users (with search and excluding blocked)
// @route   GET /api/users
// @access  Private
export const getUsers = async (req, res, next) => {
  try {
    const search = req.query.search || '';
    const currentUserId = req.user._id;

    // Retrieve active user to filter out blocked users
    const currentUser = await User.findById(currentUserId);
    const blockedList = currentUser?.blockedUsers || [];

    // Query builder
    const query = {
      _id: { $ne: currentUserId, $nin: blockedList },
      isBanned: false,
    };

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { username: { $regex: search, $options: 'i' } },
      ];
    }

    const users = await User.find(query)
      .select('name username email avatar bio status customStatus lastSeen isOnline')
      .limit(50);

    res.status(200).json({
      success: true,
      users,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single user details
// @route   GET /api/users/:id
// @access  Private
export const getUserById = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id)
      .select('name username email avatar bio status customStatus lastSeen isOnline');
      
    if (!user || user.isBanned) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    res.status(200).json({
      success: true,
      user,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Block user
// @route   POST /api/users/:id/block
// @access  Private
export const blockUser = async (req, res, next) => {
  try {
    const targetUserId = req.params.id;
    const currentUserId = req.user._id;

    if (targetUserId === currentUserId.toString()) {
      return res.status(400).json({ success: false, message: 'You cannot block yourself' });
    }

    const user = await User.findById(currentUserId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (user.blockedUsers.includes(targetUserId)) {
      return res.status(400).json({ success: false, message: 'User is already blocked' });
    }

    user.blockedUsers.push(targetUserId);
    await user.save();

    res.status(200).json({
      success: true,
      message: 'User blocked successfully',
      blockedUsers: user.blockedUsers,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Unblock user
// @route   POST /api/users/:id/unblock
// @access  Private
export const unblockUser = async (req, res, next) => {
  try {
    const targetUserId = req.params.id;
    const currentUserId = req.user._id;

    const user = await User.findById(currentUserId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (!user.blockedUsers.includes(targetUserId)) {
      return res.status(400).json({ success: false, message: 'User is not blocked' });
    }

    user.blockedUsers = user.blockedUsers.filter(id => id.toString() !== targetUserId);
    await user.save();

    res.status(200).json({
      success: true,
      message: 'User unblocked successfully',
      blockedUsers: user.blockedUsers,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Report user
// @route   POST /api/users/:id/report
// @access  Private
export const reportUser = async (req, res, next) => {
  try {
    const targetUserId = req.params.id;
    const currentUserId = req.user._id;
    const { reason, messageRef } = req.body;

    if (!reason) {
      return res.status(400).json({ success: false, message: 'Please provide a reason for the report' });
    }

    const targetUser = await User.findById(targetUserId);
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'User to report not found' });
    }

    // Save report
    const report = await Report.create({
      reportedBy: currentUserId,
      reportedUser: targetUserId,
      reason,
      messageRef: messageRef || null,
    });

    // Link report in reporter's history
    await User.findByIdAndUpdate(currentUserId, {
      $addToSet: { reportedUsers: targetUserId }
    });

    res.status(201).json({
      success: true,
      message: 'User reported successfully. Admins will review this report.',
      report,
    });
  } catch (error) {
    next(error);
  }
};
