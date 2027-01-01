import Chat from '../models/Chat.js';
import User from '../models/User.js';
import Message from '../models/Message.js';

// @desc    Get user chats
// @route   GET /api/chats
// @access  Private
export const getChats = async (req, res, next) => {
  try {
    const currentUserId = req.user._id;

    // Fetch all chats where current user is a participant
    const chats = await Chat.find({ participants: currentUserId })
      .populate('participants', 'name username email avatar status customStatus lastSeen isOnline')
      .populate({
        path: 'lastMessage',
        populate: {
          path: 'sender',
          select: 'name username',
        },
      })
      .sort({ updatedAt: -1 });

    // Format chat list for client
    const formattedChats = chats.map(chat => {
      const otherParticipant = chat.participants.find(
        p => p._id.toString() !== currentUserId.toString()
      );

      return {
        _id: chat._id,
        chatType: 'direct',
        participants: chat.participants,
        recipient: otherParticipant || null,
        lastMessage: chat.lastMessage,
        unreadCount: chat.unreadCount.get(currentUserId.toString()) || 0,
        isPinned: chat.pinnedBy.includes(currentUserId),
        isArchived: chat.archivedBy.includes(currentUserId),
        isFavorite: chat.favorites.includes(currentUserId),
        updatedAt: chat.updatedAt,
      };
    });

    res.status(200).json({
      success: true,
      chats: formattedChats,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create or return existing chat
// @route   POST /api/chats
// @access  Private
export const createChat = async (req, res, next) => {
  try {
    const { recipientId } = req.body;
    const currentUserId = req.user._id;

    if (!recipientId) {
      return res.status(400).json({ success: false, message: 'Recipient ID is required' });
    }

    if (recipientId === currentUserId.toString()) {
      return res.status(400).json({ success: false, message: 'You cannot create a chat with yourself' });
    }

    // Check if recipient exists
    const recipient = await User.findById(recipientId);
    if (!recipient) {
      return res.status(404).json({ success: false, message: 'Recipient not found' });
    }

    // Check if current user is blocked by recipient or vice versa
    const currentUser = await User.findById(currentUserId);
    if (recipient.blockedUsers.includes(currentUserId) || currentUser.blockedUsers.includes(recipientId)) {
      return res.status(403).json({ success: false, message: 'Action not allowed (User blocked)' });
    }

    // Check if chat already exists
    let chat = await Chat.findOne({
      participants: { $all: [currentUserId, recipientId] },
    });

    if (chat) {
      // Re-populate and return
      chat = await Chat.findById(chat._id)
        .populate('participants', 'name username email avatar status customStatus lastSeen isOnline')
        .populate('lastMessage');
      
      const unreadVal = chat.unreadCount.get(currentUserId.toString()) || 0;

      return res.status(200).json({
        success: true,
        chat: {
          _id: chat._id,
          chatType: 'direct',
          participants: chat.participants,
          recipient: chat.participants.find(p => p._id.toString() !== currentUserId.toString()),
          lastMessage: chat.lastMessage,
          unreadCount: unreadVal,
          isPinned: chat.pinnedBy.includes(currentUserId),
          isArchived: chat.archivedBy.includes(currentUserId),
          isFavorite: chat.favorites.includes(currentUserId),
          updatedAt: chat.updatedAt,
        },
      });
    }

    // Create new chat
    chat = await Chat.create({
      participants: [currentUserId, recipientId],
      unreadCount: {
        [currentUserId.toString()]: 0,
        [recipientId.toString()]: 0,
      },
    });

    const populatedChat = await Chat.findById(chat._id)
      .populate('participants', 'name username email avatar status customStatus lastSeen isOnline');

    res.status(201).json({
      success: true,
      chat: {
        _id: populatedChat._id,
        chatType: 'direct',
        participants: populatedChat.participants,
        recipient: populatedChat.participants.find(p => p._id.toString() !== currentUserId.toString()),
        lastMessage: null,
        unreadCount: 0,
        isPinned: false,
        isArchived: false,
        isFavorite: false,
        updatedAt: populatedChat.updatedAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get chat details
// @route   GET /api/chats/:id
// @access  Private
export const getChatById = async (req, res, next) => {
  try {
    const currentUserId = req.user._id;
    const chat = await Chat.findOne({
      _id: req.params.id,
      participants: currentUserId,
    }).populate('participants', 'name username email avatar status customStatus lastSeen isOnline');

    if (!chat) {
      return res.status(404).json({ success: false, message: 'Chat not found or access denied' });
    }

    const otherParticipant = chat.participants.find(
      p => p._id.toString() !== currentUserId.toString()
    );

    res.status(200).json({
      success: true,
      chat: {
        _id: chat._id,
        chatType: 'direct',
        participants: chat.participants,
        recipient: otherParticipant,
        lastMessage: chat.lastMessage,
        unreadCount: chat.unreadCount.get(currentUserId.toString()) || 0,
        isPinned: chat.pinnedBy.includes(currentUserId),
        isArchived: chat.archivedBy.includes(currentUserId),
        isFavorite: chat.favorites.includes(currentUserId),
        updatedAt: chat.updatedAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Toggle pin chat
// @route   PUT /api/chats/:id/pin
// @access  Private
export const togglePinChat = async (req, res, next) => {
  try {
    const currentUserId = req.user._id;
    const chat = await Chat.findOne({ _id: req.params.id, participants: currentUserId });

    if (!chat) {
      return res.status(404).json({ success: false, message: 'Chat not found' });
    }

    const isPinned = chat.pinnedBy.includes(currentUserId);
    if (isPinned) {
      chat.pinnedBy = chat.pinnedBy.filter(id => id.toString() !== currentUserId.toString());
    } else {
      chat.pinnedBy.push(currentUserId);
    }

    await chat.save();
    res.status(200).json({
      success: true,
      message: isPinned ? 'Chat unpinned' : 'Chat pinned',
      isPinned: !isPinned,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Toggle archive chat
// @route   PUT /api/chats/:id/archive
// @access  Private
export const toggleArchiveChat = async (req, res, next) => {
  try {
    const currentUserId = req.user._id;
    const chat = await Chat.findOne({ _id: req.params.id, participants: currentUserId });

    if (!chat) {
      return res.status(404).json({ success: false, message: 'Chat not found' });
    }

    const isArchived = chat.archivedBy.includes(currentUserId);
    if (isArchived) {
      chat.archivedBy = chat.archivedBy.filter(id => id.toString() !== currentUserId.toString());
    } else {
      chat.archivedBy.push(currentUserId);
    }

    await chat.save();
    res.status(200).json({
      success: true,
      message: isArchived ? 'Chat unarchived' : 'Chat archived',
      isArchived: !isArchived,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Toggle favorite chat
// @route   PUT /api/chats/:id/favorite
// @access  Private
export const toggleFavoriteChat = async (req, res, next) => {
  try {
    const currentUserId = req.user._id;
    const chat = await Chat.findOne({ _id: req.params.id, participants: currentUserId });

    if (!chat) {
      return res.status(404).json({ success: false, message: 'Chat not found' });
    }

    const isFavorite = chat.favorites.includes(currentUserId);
    if (isFavorite) {
      chat.favorites = chat.favorites.filter(id => id.toString() !== currentUserId.toString());
    } else {
      chat.favorites.push(currentUserId);
    }

    await chat.save();
    res.status(200).json({
      success: true,
      message: isFavorite ? 'Chat removed from favorites' : 'Chat added to favorites',
      isFavorite: !isFavorite,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete chat
// @route   DELETE /api/chats/:id
// @access  Private
export const deleteChat = async (req, res, next) => {
  try {
    const currentUserId = req.user._id;
    
    // Find chat and verify participation
    const chat = await Chat.findOne({ _id: req.params.id, participants: currentUserId });
    if (!chat) {
      return res.status(404).json({ success: false, message: 'Chat not found' });
    }

    // Delete all messages associated with the chat
    await Message.deleteMany({ chatId: chat._id });
    
    // Delete the chat itself
    await Chat.findByIdAndDelete(chat._id);

    res.status(200).json({
      success: true,
      message: 'Chat and messages deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};
