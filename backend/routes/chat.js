const express = require('express');
const router = express.Router();
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const auth = require('../middleware/auth');

// @route   POST /api/v1/chat/conversations
// @desc    Create or get a conversation with a recipient
// @access  Private
const handleCreateConversation = async (req, res) => {
  const { recipientId } = req.body;
  
  if (!recipientId) {
    return res.status(400).json({ message: 'Recipient ID is required' });
  }

  if (recipientId === req.user.id) {
    return res.status(400).json({ message: 'You cannot start a chat conversation with yourself' });
  }

  try {
    // Check if conversation already exists between these two
    let conversation = await Conversation.findOne({
      participants: { $all: [req.user.id, recipientId] }
    });

    if (conversation) {
      await conversation.populate('participants', 'firstName lastName profilePicture role studentDetails alumniDetails');
      return res.json(conversation);
    }

    // Create a new conversation
    conversation = new Conversation({
      participants: [req.user.id, recipientId]
    });

    await conversation.save();
    await conversation.populate('participants', 'firstName lastName profilePicture role studentDetails alumniDetails');
    res.status(201).json(conversation);
  } catch (err) {
    console.error('Conversation creation error:', err.message);
    res.status(500).json({ message: 'Server error creating conversation' });
  }
};

router.post('/conversations', auth, handleCreateConversation);
router.post('/conversation', auth, handleCreateConversation);

// @route   GET /api/v1/chat/conversations
// @desc    Get all conversations of current user
// @access  Private
router.get('/conversations', auth, async (req, res) => {
  try {
    const conversations = await Conversation.find({
      participants: req.user.id
    })
    .populate('participants', 'firstName lastName profilePicture role studentDetails alumniDetails')
    .populate({
      path: 'lastMessage',
      select: 'text senderId createdAt read'
    })
    .sort({ updatedAt: -1 });

    res.json(conversations);
  } catch (err) {
    console.error('Fetch conversations error:', err.message);
    res.status(500).json({ message: 'Server error retrieving conversation list' });
  }
});

// @route   GET /api/v1/chat/messages/:conversationId
// @desc    Get message history in a conversation
// @access  Private
router.get('/messages/:conversationId', auth, async (req, res) => {
  try {
    const { conversationId } = req.params;
    
    // Confirm user is a participant of the conversation
    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found' });
    }

    if (!conversation.participants.includes(req.user.id)) {
      return res.status(403).json({ message: 'Access denied: You are not a participant in this conversation' });
    }

    const messages = await Message.find({ conversationId })
      .sort({ createdAt: 1 });

    // Mark messages sent by the other user as read
    await Message.updateMany(
      { conversationId, receiverId: req.user.id, read: false },
      { $set: { read: true } }
    );

    res.json(messages);
  } catch (err) {
    console.error('Fetch messages error:', err.message);
    res.status(500).json({ message: 'Server error retrieving message history' });
  }
});

module.exports = router;
