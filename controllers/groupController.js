import Group from '../models/Group.js';
import User from '../models/User.js';
import Message from '../models/Message.js';
import { uploadFile } from '../utils/helpers.js';

// @desc    Get user groups
// @route   GET /api/groups
// @access  Private
export const getGroups = async (req, res, next) => {
  try {
    const currentUserId = req.user._id;

    // Find all groups where current user is a member
    const groups = await Group.find({ members: currentUserId })
      .populate('members', 'name username email avatar status customStatus isOnline')
      .populate('admins', 'name username avatar')
      .populate({
        path: 'lastMessage',
        populate: {
          path: 'sender',
          select: 'name username',
        },
      })
      .sort({ updatedAt: -1 });

    const formattedGroups = groups.map(group => {
      return {
        _id: group._id,
        chatType: 'group',
        groupName: group.groupName,
        groupImage: group.groupImage,
        description: group.description,
        members: group.members,
        admins: group.admins,
        createdBy: group.createdBy,
        lastMessage: group.lastMessage,
        unreadCount: group.unreadCount.get(currentUserId.toString()) || 0,
        updatedAt: group.updatedAt,
      };
    });

    res.status(200).json({
      success: true,
      groups: formattedGroups,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create a new group
// @route   POST /api/groups
// @access  Private
export const createGroup = async (req, res, next) => {
  try {
    const { groupName, description, members } = req.body;
    const currentUserId = req.user._id;

    if (!groupName) {
      return res.status(400).json({ success: false, message: 'Group name is required' });
    }

    // Parse members from string if sent as form-data
    let membersList = [];
    if (members) {
      membersList = typeof members === 'string' ? JSON.parse(members) : members;
    }

    // Creator is automatically a member and an admin
    const uniqueMembers = Array.from(new Set([currentUserId.toString(), ...membersList]));

    let groupImage = '';
    if (req.file) {
      const uploadRes = await uploadFile(req.file, 'groups');
      if (uploadRes) {
        groupImage = uploadRes.url;
      }
    }

    // Set initial unread counts
    const unreadCount = {};
    uniqueMembers.forEach(memberId => {
      unreadCount[memberId] = 0;
    });

    const group = await Group.create({
      groupName,
      description: description || '',
      groupImage,
      members: uniqueMembers,
      admins: [currentUserId],
      createdBy: currentUserId,
      unreadCount,
    });

    const populatedGroup = await Group.findById(group._id)
      .populate('members', 'name username email avatar status isOnline')
      .populate('admins', 'name username avatar');

    res.status(201).json({
      success: true,
      group: {
        _id: populatedGroup._id,
        chatType: 'group',
        groupName: populatedGroup.groupName,
        groupImage: populatedGroup.groupImage,
        description: populatedGroup.description,
        members: populatedGroup.members,
        admins: populatedGroup.admins,
        createdBy: populatedGroup.createdBy,
        lastMessage: null,
        unreadCount: 0,
        updatedAt: populatedGroup.updatedAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get group details by ID
// @route   GET /api/groups/:id
// @access  Private
export const getGroupById = async (req, res, next) => {
  try {
    const currentUserId = req.user._id;
    const group = await Group.findOne({ _id: req.params.id, members: currentUserId })
      .populate('members', 'name username email avatar status customStatus lastSeen isOnline')
      .populate('admins', 'name username avatar');

    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found or access denied' });
    }

    res.status(200).json({
      success: true,
      group: {
        _id: group._id,
        chatType: 'group',
        groupName: group.groupName,
        groupImage: group.groupImage,
        description: group.description,
        members: group.members,
        admins: group.admins,
        createdBy: group.createdBy,
        lastMessage: group.lastMessage,
        unreadCount: group.unreadCount.get(currentUserId.toString()) || 0,
        updatedAt: group.updatedAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update group details (Admin only)
// @route   PUT /api/groups/:id
// @access  Private
export const updateGroup = async (req, res, next) => {
  try {
    const currentUserId = req.user._id;
    const group = await Group.findById(req.params.id);

    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found' });
    }

    // Verify user is group admin
    if (!group.admins.includes(currentUserId)) {
      return res.status(403).json({ success: false, message: 'Access denied: Group admins only' });
    }

    const { groupName, description } = req.body;
    if (groupName) group.groupName = groupName;
    if (description !== undefined) group.description = description;

    if (req.file) {
      const uploadRes = await uploadFile(req.file, 'groups');
      if (uploadRes) {
        group.groupImage = uploadRes.url;
      }
    }

    await group.save();

    const populatedGroup = await Group.findById(group._id)
      .populate('members', 'name username email avatar status isOnline')
      .populate('admins', 'name username avatar');

    res.status(200).json({
      success: true,
      group: populatedGroup,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Add members to group (Admin only)
// @route   PUT /api/groups/:id/members/add
// @access  Private
export const addMembers = async (req, res, next) => {
  try {
    const { memberIds } = req.body; // Array of user IDs
    const currentUserId = req.user._id;

    if (!memberIds || !Array.isArray(memberIds) || memberIds.length === 0) {
      return res.status(400).json({ success: false, message: 'Please provide user IDs to add' });
    }

    const group = await Group.findById(req.params.id);
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found' });
    }

    // Verify administrator permissions
    if (!group.admins.includes(currentUserId)) {
      return res.status(403).json({ success: false, message: 'Access denied: Group admins only' });
    }

    // Filter out existing members and banned members
    const newMembers = memberIds.filter(
      id => !group.members.includes(id) && !group.bannedMembers.includes(id)
    );

    if (newMembers.length === 0) {
      return res.status(400).json({ success: false, message: 'All selected users are already members or banned' });
    }

    // Add members
    group.members.push(...newMembers);

    // Initialize unread counts
    newMembers.forEach(id => {
      group.unreadCount.set(id.toString(), 0);
    });

    await group.save();

    const populatedGroup = await Group.findById(group._id)
      .populate('members', 'name username email avatar status isOnline')
      .populate('admins', 'name username avatar');

    res.status(200).json({
      success: true,
      group: populatedGroup,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Remove member from group (Admin only)
// @route   PUT /api/groups/:id/members/remove
// @access  Private
export const removeMember = async (req, res, next) => {
  try {
    const { memberId } = req.body;
    const currentUserId = req.user._id;

    if (!memberId) {
      return res.status(400).json({ success: false, message: 'Member ID to remove is required' });
    }

    const group = await Group.findById(req.params.id);
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found' });
    }

    // Verify user is group admin
    if (!group.admins.includes(currentUserId)) {
      return res.status(403).json({ success: false, message: 'Access denied: Group admins only' });
    }

    if (memberId === currentUserId.toString()) {
      return res.status(400).json({ success: false, message: 'You cannot remove yourself. Use Leave Group instead.' });
    }

    // Check if member exists in group
    if (!group.members.includes(memberId)) {
      return res.status(400).json({ success: false, message: 'User is not a member of this group' });
    }

    // Remove from members list
    group.members = group.members.filter(id => id.toString() !== memberId);
    // Remove from admins list
    group.admins = group.admins.filter(id => id.toString() !== memberId);
    // Remove from unread count map
    group.unreadCount.delete(memberId);

    await group.save();

    const populatedGroup = await Group.findById(group._id)
      .populate('members', 'name username email avatar status isOnline')
      .populate('admins', 'name username avatar');

    res.status(200).json({
      success: true,
      group: populatedGroup,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Leave group
// @route   PUT /api/groups/:id/leave
// @access  Private
export const leaveGroup = async (req, res, next) => {
  try {
    const currentUserId = req.user._id;
    const group = await Group.findById(req.params.id);

    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found' });
    }

    if (!group.members.includes(currentUserId)) {
      return res.status(400).json({ success: false, message: 'You are not a member of this group' });
    }

    // Remove user from members list
    group.members = group.members.filter(id => id.toString() !== currentUserId.toString());
    group.admins = group.admins.filter(id => id.toString() !== currentUserId.toString());
    group.unreadCount.delete(currentUserId.toString());

    // If leaving user was the only member, delete the group
    if (group.members.length === 0) {
      await Message.deleteMany({ chatId: group._id });
      await Group.findByIdAndDelete(group._id);
      return res.status(200).json({ success: true, message: 'Group dissolved: no members left' });
    }

    // If leaving user was the only admin, assign another member as admin
    if (group.admins.length === 0 && group.members.length > 0) {
      group.admins.push(group.members[0]);
    }

    await group.save();

    res.status(200).json({
      success: true,
      message: 'You have left the group successfully',
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Assign Admin rights to member (Admin only)
// @route   PUT /api/groups/:id/admin/assign
// @access  Private
export const assignAdmin = async (req, res, next) => {
  try {
    const { memberId } = req.body;
    const currentUserId = req.user._id;

    if (!memberId) {
      return res.status(400).json({ success: false, message: 'Member ID is required' });
    }

    const group = await Group.findById(req.params.id);
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found' });
    }

    // Verify admin privileges
    if (!group.admins.includes(currentUserId)) {
      return res.status(403).json({ success: false, message: 'Access denied: Group admins only' });
    }

    if (!group.members.includes(memberId)) {
      return res.status(400).json({ success: false, message: 'Target user is not a member of this group' });
    }

    if (group.admins.includes(memberId)) {
      return res.status(400).json({ success: false, message: 'Member is already an admin' });
    }

    group.admins.push(memberId);
    await group.save();

    const populatedGroup = await Group.findById(group._id)
      .populate('members', 'name username email avatar status isOnline')
      .populate('admins', 'name username avatar');

    res.status(200).json({
      success: true,
      group: populatedGroup,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Remove Admin rights from member (Admin only)
// @route   PUT /api/groups/:id/admin/remove
// @access  Private
export const removeAdmin = async (req, res, next) => {
  try {
    const { memberId } = req.body;
    const currentUserId = req.user._id;

    if (!memberId) {
      return res.status(400).json({ success: false, message: 'Member ID is required' });
    }

    const group = await Group.findById(req.params.id);
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found' });
    }

    // Verify admin privileges
    if (!group.admins.includes(currentUserId)) {
      return res.status(403).json({ success: false, message: 'Access denied: Group admins only' });
    }

    if (!group.admins.includes(memberId)) {
      return res.status(400).json({ success: false, message: 'User is not an admin' });
    }

    // Cannot demote yourself (must demote through others, or leave group)
    if (memberId === currentUserId.toString()) {
      return res.status(400).json({ success: false, message: 'You cannot demote yourself' });
    }

    group.admins = group.admins.filter(id => id.toString() !== memberId);
    await group.save();

    const populatedGroup = await Group.findById(group._id)
      .populate('members', 'name username email avatar status isOnline')
      .populate('admins', 'name username avatar');

    res.status(200).json({
      success: true,
      group: populatedGroup,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Dissolve/Delete group (Creator only)
// @route   DELETE /api/groups/:id
// @access  Private
export const deleteGroup = async (req, res, next) => {
  try {
    const currentUserId = req.user._id;
    const group = await Group.findById(req.params.id);

    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found' });
    }

    if (group.createdBy.toString() !== currentUserId.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied: Only group creator can dissolve this group' });
    }

    // Delete all messages
    await Message.deleteMany({ chatId: group._id });
    
    // Delete group
    await Group.findByIdAndDelete(group._id);

    res.status(200).json({
      success: true,
      message: 'Group dissolved successfully',
    });
  } catch (error) {
    next(error);
  }
};
