const jwt = require('jsonwebtoken');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');

module.exports = (io) => {
  // Authentication middleware for Socket.IO
  io.use((socket, next) => {
    const token = socket.handshake.auth.token || socket.handshake.query.token;
    if (!token) {
      return next(new Error('Authentication error: Token missing'));
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'baraton_university_connect_jwt_secret_key_2026');
      socket.user = decoded;
      next();
    } catch (err) {
      next(new Error('Authentication error: Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`[Socket] User connected: ${socket.user.id} (${socket.id})`);

    // Automatically join own personal user ID room for direct events
    socket.join(socket.user.id);

    // Join a conversation room
    socket.on('join_room', (conversationId) => {
      socket.join(conversationId);
      console.log(`[Socket] User ${socket.user.id} joined conversation: ${conversationId}`);
    });

    // Send a message
    socket.on('send_message', async (data) => {
      const { conversationId, receiverId, text } = data;
      if (!conversationId || !receiverId || !text) {
        return;
      }

      try {
        // Security check: Verify sender is a participant of the conversation
        const conversation = await Conversation.findById(conversationId);
        if (!conversation) {
          console.warn(`[Socket] Conversation not found: ${conversationId}`);
          return;
        }

        if (!conversation.participants.includes(socket.user.id)) {
          console.warn(`[Socket] Access denied: User ${socket.user.id} is not a participant in conversation ${conversationId}`);
          return;
        }

        // 1. Save message to database
        const message = new Message({
          conversationId,
          senderId: socket.user.id,
          receiverId,
          text
        });
        await message.save();

        // 2. Update parent conversation fields (lastMessage and updatedAt)
        await Conversation.findByIdAndUpdate(conversationId, {
          lastMessage: message._id,
          updatedAt: new Date()
        });

        // 3. Broadcast message to all users in the conversation room and target user's personal room
        io.to(conversationId).to(receiverId).emit('receive_message', message);
      } catch (err) {
        console.error('[Socket] Error saving/broadcasting message:', err.message);
      }
    });

    // Handle typing status indicators
    socket.on('typing_status', (data) => {
      const { conversationId, isTyping } = data;
      socket.to(conversationId).emit('typing_status', {
        conversationId,
        userId: socket.user.id,
        isTyping
      });
    });

    // Disconnect event
    socket.on('disconnect', () => {
      console.log(`[Socket] User disconnected: ${socket.user.id}`);
    });
  });
};
