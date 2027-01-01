import Message from '../models/Message.js';
import Chat from '../models/Chat.js';
import Group from '../models/Group.js';
import { uploadFile } from '../utils/helpers.js';

// @desc    Get chat messages (with pagination)
// @route   GET /api/messages/:chatId
// @access  Private
export const getMessages = async (req, res, next) => {
  try {
    const { chatId } = req.params;
    const currentUserId = req.user._id;
    
    // Pagination parameters
    const limit = parseInt(req.query.limit) || 30;
    const page = parseInt(req.query.page) || 1;
    const skip = (page - 1) * limit;

    // Verify chat access and identify type
    let chatType = 'Chat';
    let isParticipant = false;

    const directChat = await Chat.findOne({ _id: chatId, participants: currentUserId });
    if (directChat) {
      isParticipant = true;
      chatType = 'Chat';
    } else {
      const groupChat = await Group.findOne({ _id: chatId, members: currentUserId });
      if (groupChat) {
        isParticipant = true;
        chatType = 'Group';
      }
    }

    if (!isParticipant) {
      return res.status(403).json({ success: false, message: 'Access denied: You are not in this chat' });
    }

    // Query messages that are not deleted for this specific user
    const messagesQuery = {
      chatId,
      deletedFor: { $ne: currentUserId },
    };

    const messages = await Message.find(messagesQuery)
      .populate('sender', 'name username email avatar status isOnline')
      .populate({
        path: 'replyTo',
        populate: {
          path: 'sender',
          select: 'name username avatar',
        }
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    // Messages are sorted descending for retrieval, reverse to chronological order for client
    messages.reverse();

    // Mark messages as read/seen in the background
    if (chatType === 'Chat') {
      // Mark all messages sent by the other participant as seen
      await Message.updateMany(
        { chatId, sender: { $ne: currentUserId }, seen: false },
        { $set: { seen: true } }
      );
      // Clear unread count for current user
      await Chat.findByIdAndUpdate(chatId, {
        $set: { [`unreadCount.${currentUserId.toString()}`]: 0 }
      });
    } else {
      // Group: Add user to seenBy array for messages sent by others
      await Message.updateMany(
        { chatId, sender: { $ne: currentUserId }, seenBy: { $ne: currentUserId } },
        { $addToSet: { seenBy: currentUserId } }
      );
      // Clear unread count for current user
      await Group.findByIdAndUpdate(chatId, {
        $set: { [`unreadCount.${currentUserId.toString()}`]: 0 }
      });
    }

    // Get total messages count
    const totalMessages = await Message.countDocuments(messagesQuery);

    res.status(200).json({
      success: true,
      messages,
      pagination: {
        page,
        limit,
        totalPages: Math.ceil(totalMessages / limit),
        totalMessages,
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Send a message (Text or Media attachment)
// @route   POST /api/messages
// @access  Private
export const sendMessage = async (req, res, next) => {
  try {
    const { chatId, chatType, message, replyTo } = req.body;
    const currentUserId = req.user._id;

    if (!chatId || !chatType) {
      return res.status(400).json({ success: false, message: 'Chat ID and Chat Type are required' });
    }

    let recipientId = null;
    let chat = null;

    // 1. Verify existence of chat and extract participants
    if (chatType === 'Chat') {
      chat = await Chat.findOne({ _id: chatId, participants: currentUserId });
      if (!chat) {
        return res.status(404).json({ success: false, message: 'Direct Chat not found' });
      }
      recipientId = chat.participants.find(id => id.toString() !== currentUserId.toString());
    } else if (chatType === 'Group') {
      chat = await Group.findOne({ _id: chatId, members: currentUserId });
      if (!chat) {
        return res.status(404).json({ success: false, message: 'Group chat not found' });
      }
    } else {
      return res.status(400).json({ success: false, message: 'Invalid chat type' });
    }

    // 2. Handle File Attachment if present
    let mediaUrl = '';
    let messageType = 'text';
    let fileName = '';
    let fileSize = 0;

    if (req.file) {
      const mime = req.file.mimetype;
      if (mime.startsWith('image/')) {
        messageType = 'image';
      } else if (mime.startsWith('video/')) {
        messageType = 'video';
      } else if (mime.startsWith('audio/')) {
        messageType = 'audio';
      } else {
        messageType = 'file';
      }

      const uploadRes = await uploadFile(req.file, 'attachments');
      if (uploadRes) {
        mediaUrl = uploadRes.url;
        fileName = uploadRes.fileName;
        fileSize = uploadRes.fileSize;
      }
    }

    if (!message && !mediaUrl) {
      return res.status(400).json({ success: false, message: 'Message content or media attachment is required' });
    }

    // 3. Create and save message
    const newMessage = new Message({
      sender: currentUserId,
      receiver: recipientId || undefined,
      chatId,
      chatModel: chatType,
      message: message || '',
      messageType,
      mediaUrl,
      fileName,
      fileSize,
      replyTo: replyTo || null,
      seenBy: chatType === 'Group' ? [currentUserId] : [],
    });

    await newMessage.save();

    // 4. Update the chat reference and increase unread counts for recipients
    if (chatType === 'Chat') {
      chat.lastMessage = newMessage._id;
      // Increment other participant unreadCount
      const otherUserStr = recipientId.toString();
      const currentUnread = chat.unreadCount.get(otherUserStr) || 0;
      chat.unreadCount.set(otherUserStr, currentUnread + 1);
      await chat.save();
    } else {
      chat.lastMessage = newMessage._id;
      // Increment unread count for all other members
      chat.members.forEach(memberId => {
        const memberStr = memberId.toString();
        if (memberStr !== currentUserId.toString()) {
          const currentUnread = chat.unreadCount.get(memberStr) || 0;
          chat.unreadCount.set(memberStr, currentUnread + 1);
        }
      });
      await chat.save();
    }

    // Populate response
    const populatedMessage = await Message.findById(newMessage._id)
      .populate('sender', 'name username email avatar status isOnline')
      .populate({
        path: 'replyTo',
        populate: {
          path: 'sender',
          select: 'name username avatar',
        }
      });

    res.status(201).json({
      success: true,
      message: populatedMessage,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Edit a message
// @route   PUT /api/messages/:id
// @access  Private
export const editMessage = async (req, res, next) => {
  try {
    const { message } = req.body;
    const currentUserId = req.user._id;

    if (!message) {
      return res.status(400).json({ success: false, message: 'Message content is required' });
    }

    const msg = await Message.findById(req.params.id);
    if (!msg) {
      return res.status(404).json({ success: false, message: 'Message not found' });
    }

    if (msg.sender.toString() !== currentUserId.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied: You are not the sender of this message' });
    }

    if (msg.deleted) {
      return res.status(400).json({ success: false, message: 'Cannot edit a deleted message' });
    }

    msg.message = message;
    msg.edited = true;
    await msg.save();

    const populatedMessage = await Message.findById(msg._id)
      .populate('sender', 'name username email avatar status')
      .populate({
        path: 'replyTo',
        populate: {
          path: 'sender',
          select: 'name username avatar',
        }
      });

    res.status(200).json({
      success: true,
      message: populatedMessage,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a message
// @route   DELETE /api/messages/:id
// @access  Private
export const deleteMessage = async (req, res, next) => {
  try {
    const currentUserId = req.user._id;
    const type = req.query.type || 'me'; // 'me' or 'everyone'

    const msg = await Message.findById(req.params.id);
    if (!msg) {
      return res.status(404).json({ success: false, message: 'Message not found' });
    }

    if (type === 'everyone') {
      // Must be sender to delete for everyone
      if (msg.sender.toString() !== currentUserId.toString()) {
        return res.status(403).json({ success: false, message: 'Only sender can delete for everyone' });
      }

      msg.deleted = true;
      msg.message = 'This message was deleted';
      msg.mediaUrl = '';
      msg.fileName = '';
      msg.fileSize = 0;
      await msg.save();
    } else {
      // Delete for me: add to deletedFor list
      if (msg.deletedFor.includes(currentUserId)) {
        return res.status(400).json({ success: false, message: 'Already deleted for you' });
      }
      msg.deletedFor.push(currentUserId);
      await msg.save();
    }

    res.status(200).json({
      success: true,
      messageId: msg._id,
      type,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    React to a message
// @route   POST /api/messages/:id/react
// @access  Private
export const toggleReaction = async (req, res, next) => {
  try {
    const { emoji } = req.body;
    const currentUserId = req.user._id;

    if (!emoji) {
      return res.status(400).json({ success: false, message: 'Emoji is required' });
    }

    const msg = await Message.findById(req.params.id);
    if (!msg) {
      return res.status(404).json({ success: false, message: 'Message not found' });
    }

    // Check if user already reacted with this emoji
    const existingIndex = msg.reactions.findIndex(
      r => r.user.toString() === currentUserId.toString()
    );

    if (existingIndex > -1) {
      if (msg.reactions[existingIndex].emoji === emoji) {
        // Toggle off if same emoji clicked again
        msg.reactions.splice(existingIndex, 1);
      } else {
        // Update emoji
        msg.reactions[existingIndex].emoji = emoji;
      }
    } else {
      // Add reaction
      msg.reactions.push({ user: currentUserId, emoji });
    }

    await msg.save();

    const populatedMessage = await Message.findById(msg._id)
      .populate('sender', 'name username avatar')
      .populate('reactions.user', 'name username');

    res.status(200).json({
      success: true,
      reactions: populatedMessage.reactions,
      messageId: msg._id,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Star message
// @route   POST /api/messages/:id/star
// @access  Private
export const toggleStarMessage = async (req, res, next) => {
  try {
    const currentUserId = req.user._id;
    const msg = await Message.findById(req.params.id);

    if (!msg) {
      return res.status(404).json({ success: false, message: 'Message not found' });
    }

    const isStarred = msg.starredBy.includes(currentUserId);
    if (isStarred) {
      msg.starredBy = msg.starredBy.filter(id => id.toString() !== currentUserId.toString());
    } else {
      msg.starredBy.push(currentUserId);
    }

    await msg.save();
    res.status(200).json({
      success: true,
      message: isStarred ? 'Message unstarred' : 'Message starred',
      isStarred: !isStarred,
    });
  } catch (error) {
    next(error);
  }
};
