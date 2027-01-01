import User from '../models/User.js';
import Report from '../models/Report.js';
import Message from '../models/Message.js';
import Group from '../models/Group.js';

// @desc    Ban a user
// @route   PUT /api/admin/users/:id/ban
// @access  Private/Admin
export const banUser = async (req, res, next) => {
  try {
    const targetUserId = req.params.id;

    if (targetUserId === req.user._id.toString()) {
      return res.status(400).json({ success: false, message: 'You cannot ban yourself' });
    }

    const user = await User.findById(targetUserId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    user.isBanned = true;
    user.isOnline = false;
    user.status = 'offline';
    await user.save();

    res.status(200).json({
      success: true,
      message: 'User banned successfully',
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Unban a user
// @route   PUT /api/admin/users/:id/unban
// @access  Private/Admin
export const unbanUser = async (req, res, next) => {
  try {
    const targetUserId = req.params.id;

    const user = await User.findById(targetUserId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    user.isBanned = false;
    await user.save();

    res.status(200).json({
      success: true,
      message: 'User unbanned successfully',
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get user reports list
// @route   GET /api/admin/reports
// @access  Private/Admin
export const getReports = async (req, res, next) => {
  try {
    const reports = await Report.find({})
      .populate('reportedBy', 'name username email avatar')
      .populate('reportedUser', 'name username email avatar isBanned')
      .populate({
        path: 'messageRef',
        select: 'message messageType mediaUrl sender chatId'
      })
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      reports,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Resolve report
// @route   PUT /api/admin/reports/:id/resolve
// @access  Private/Admin
export const resolveReport = async (req, res, next) => {
  try {
    const report = await Report.findById(req.params.id);
    if (!report) {
      return res.status(404).json({ success: false, message: 'Report not found' });
    }

    report.status = 'resolved';
    await report.save();

    res.status(200).json({
      success: true,
      message: 'Report resolved successfully',
      report,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Admin: Force Delete a message
// @route   DELETE /api/admin/messages/:id
// @access  Private/Admin
export const deleteInappropriateMessage = async (req, res, next) => {
  try {
    const msg = await Message.findById(req.params.id);
    if (!msg) {
      return res.status(404).json({ success: false, message: 'Message not found' });
    }

    msg.deleted = true;
    msg.message = 'This message was removed by moderator';
    msg.mediaUrl = '';
    msg.fileName = '';
    msg.fileSize = 0;
    await msg.save();

    res.status(200).json({
      success: true,
      message: 'Message removed by administrator',
      messageId: msg._id,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get dashboard analytics
// @route   GET /api/admin/analytics
// @access  Private/Admin
export const getAnalytics = async (req, res, next) => {
  try {
    const totalUsers = await User.countDocuments({});
    const onlineUsers = await User.countDocuments({ isOnline: true });
    const totalMessages = await Message.countDocuments({});
    const totalGroups = await Group.countDocuments({});
    const pendingReports = await Report.countDocuments({ status: 'pending' });

    res.status(200).json({
      success: true,
      analytics: {
        totalUsers,
        onlineUsers,
        totalMessages,
        totalGroups,
        pendingReports,
      },
    });
  } catch (error) {
    next(error);
  }
};
