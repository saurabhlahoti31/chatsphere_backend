import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import Message from '../models/Message.js';
import Chat from '../models/Chat.js';
import Group from '../models/Group.js';

// Map of userId -> socketId to keep track of active sockets for direct signals (e.g. notifications, calls)
const activeUsers = new Map();

const socketHandler = (io) => {
  // Middleware to authenticate socket connections
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.split(' ')[1];
      
      if (!token) {
        return next(new Error('Authentication error: Token missing'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'chatsphere_jwt_secret_key_123456');
      const user = await User.findById(decoded.id).select('-password');

      if (!user) {
        return next(new Error('Authentication error: User not found'));
      }

      if (user.isBanned) {
        return next(new Error('Authentication error: User is banned'));
      }

      socket.user = user;
      next();
    } catch (error) {
      console.error('Socket authentication error:', error.message);
      next(new Error('Authentication error: Invalid token'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = socket.user._id.toString();
    console.log(`User connected: ${socket.user.name} (${userId}) | Socket: ${socket.id}`);
    
    // Register socket
    activeUsers.set(userId, socket.id);

    // Update user status in database to Online
    try {
      await User.findByIdAndUpdate(userId, { isOnline: true, status: 'online' });
      // Broadcast online status to everyone
      socket.broadcast.emit('userOnline', { userId, status: 'online' });
    } catch (err) {
      console.error('Error updating user status on connect:', err.message);
    }

    // Share list of active user IDs with the newly connected user
    socket.emit('activeUsersList', Array.from(activeUsers.keys()));

    // 1. Join Room (Direct Chat or Group Chat)
    socket.on('joinRoom', (roomId) => {
      socket.join(roomId);
      console.log(`Socket ${socket.id} joined room ${roomId}`);
    });

    // 2. Leave Room
    socket.on('leaveRoom', (roomId) => {
      socket.leave(roomId);
      console.log(`Socket ${socket.id} left room ${roomId}`);
    });

    // 3. Typing Indicators
    socket.on('typing', ({ roomId, username }) => {
      socket.to(roomId).emit('typing', { roomId, username, userId });
    });

    socket.on('stopTyping', ({ roomId }) => {
      socket.to(roomId).emit('stopTyping', { roomId, userId, username: socket.user.username });
    });

    // 4. Send Message (via Socket) - relays the already-saved message to other users in the room
    socket.on('sendMessage', async (messageData) => {
      try {
        const { chatId, chatType } = messageData;
        
        let recipientId = null;
        let chat = null;

        // Retrieve current chat/group to get updated unread counts
        if (chatType === 'Chat') {
          chat = await Chat.findById(chatId);
          if (!chat) return;
          recipientId = chat.participants.find(id => id.toString() !== userId);
        } else {
          chat = await Group.findById(chatId);
          if (!chat) return;
        }

        // Emit message to everyone in the room (including sender)
        io.to(chatId).emit('receiveMessage', messageData);

        // If direct chat and recipient is online, send unread notification count
        if (chatType === 'Chat' && recipientId) {
          const recipientSocketId = activeUsers.get(recipientId.toString());
          if (recipientSocketId) {
            io.to(recipientSocketId).emit('newMessageNotification', {
              chatId,
              chatType,
              message: messageData,
              unreadCount: chat.unreadCount.get(recipientId.toString()) || 1
            });
          }
        } else if (chatType === 'Group') {
          // Send group notification to online group members
          chat.members.forEach(memberId => {
            const memberStr = memberId.toString();
            if (memberStr !== userId) {
              const memberSocketId = activeUsers.get(memberStr);
              if (memberSocketId) {
                io.to(memberSocketId).emit('newMessageNotification', {
                  chatId,
                  chatType,
                  message: messageData,
                  unreadCount: chat.unreadCount.get(memberStr) || 1
                });
              }
            }
          });
        }
      } catch (err) {
        console.error('Error handling socket sendMessage:', err.message);
      }
    });

    // 5. Message Seen (Read Receipts)
    socket.on('messageSeen', async ({ chatId, chatType }) => {
      try {
        if (chatType === 'Chat') {
          // Update direct messages as seen
          await Message.updateMany(
            { chatId, sender: { $ne: userId }, seen: false },
            { $set: { seen: true } }
          );
          // Reset unread count
          await Chat.findByIdAndUpdate(chatId, {
            $set: { [`unreadCount.${userId}`]: 0 }
          });
          
          // Alert other participant
          const chat = await Chat.findById(chatId);
          if (chat) {
            const otherId = chat.participants.find(p => p.toString() !== userId);
            if (otherId) {
              const otherSocketId = activeUsers.get(otherId.toString());
              if (otherSocketId) {
                io.to(otherSocketId).emit('messageSeenUpdate', { chatId, userId });
              }
            }
          }
        } else {
          // Group: Add user to seenBy array
          await Message.updateMany(
            { chatId, sender: { $ne: userId }, seenBy: { $ne: userId } },
            { $addToSet: { seenBy: userId } }
          );
          // Reset unread count
          await Group.findByIdAndUpdate(chatId, {
            $set: { [`unreadCount.${userId}`]: 0 }
          });

          // Alert other members in the room
          socket.to(chatId).emit('messageSeenUpdateGroup', { chatId, userId });
        }
      } catch (err) {
        console.error('Error marking messages as seen:', err.message);
      }
    });

    // 6. Edit Message
    socket.on('editMessage', async ({ messageId, chatId, newMessage }) => {
      socket.to(chatId).emit('messageEditUpdate', { messageId, chatId, message: newMessage });
    });

    // 7. Delete Message
    socket.on('deleteMessage', async ({ messageId, chatId, type }) => {
      socket.to(chatId).emit('messageDeleteUpdate', { messageId, chatId, type });
    });

    // 8. Reaction Updates
    socket.on('messageReaction', async ({ messageId, chatId, reactions }) => {
      socket.to(chatId).emit('messageReactionUpdate', { messageId, chatId, reactions });
    });

    // ==========================================
    // WebRTC Voice/Video Calling Signaling
    // ==========================================

    // Initiate Call: caller -> server -> callee
    socket.on('callUser', ({ userToCall, signalData, from, name, type }) => {
      const recipientSocketId = activeUsers.get(userToCall);
      if (recipientSocketId) {
        io.to(recipientSocketId).emit('incomingCall', {
          signal: signalData,
          from,
          name,
          type // 'voice' or 'video'
        });
        console.log(`Relaying call request from ${from} to ${userToCall}`);
      } else {
        socket.emit('callFailed', 'User is offline');
      }
    });

    // Answer Call: callee -> server -> caller
    socket.on('answerCall', ({ to, signal }) => {
      const callerSocketId = activeUsers.get(to);
      if (callerSocketId) {
        io.to(callerSocketId).emit('callAccepted', signal);
        console.log(`Relaying call acceptance to caller ${to}`);
      }
    });

    // ICE Candidate exchange
    socket.on('iceCandidate', ({ to, candidate }) => {
      const targetSocketId = activeUsers.get(to);
      if (targetSocketId) {
        io.to(targetSocketId).emit('iceCandidate', candidate);
      }
    });

    // End Call
    socket.on('endCall', ({ to }) => {
      const targetSocketId = activeUsers.get(to);
      if (targetSocketId) {
        io.to(targetSocketId).emit('callEnded');
        console.log(`Relaying call termination to user ${to}`);
      }
    });

    // On Disconnect
    socket.on('disconnect', async () => {
      console.log(`User disconnected: ${socket.user.name} (${userId})`);
      activeUsers.delete(userId);

      try {
        // Update DB status to Offline
        await User.findByIdAndUpdate(userId, {
          isOnline: false,
          status: 'offline',
          lastSeen: Date.now(),
        });
        
        // Broadcast offline status to everyone
        io.emit('userOffline', { userId, lastSeen: Date.now() });
      } catch (err) {
        console.error('Error updating status on disconnect:', err.message);
      }
    });
  });
};

export default socketHandler;
