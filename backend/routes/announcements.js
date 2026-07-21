const express = require('express');
const router = express.Router();
const Announcement = require('../models/Announcement');
const User = require('../models/User');
const auth = require('../middleware/auth');
const roles = require('../middleware/roles');
const upload = require('../middleware/upload');
const { uploadToCloudinary } = require('../utils/cloudinary');

// @route   GET /api/v1/announcements
// @desc    Get all announcements & events
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const announcements = await Announcement.find()
      .populate('createdBy', 'firstName lastName profilePicture')
      .sort({ createdAt: -1 });
    res.json(announcements);
  } catch (err) {
    console.error('Fetch announcements error:', err.message);
    res.status(500).json({ message: 'Server error fetching announcements' });
  }
});

// @route   POST /api/v1/announcements
// @desc    Create a new announcement or event
// @access  Private (Admin or Verified Alumni only)
router.post('/', auth, roles('admin', 'alumni'), upload.single('flyer'), async (req, res) => {
  try {
    const { title, content, category, date } = req.body;

    if (!title || !content) {
      return res.status(400).json({ message: 'Title and content are required' });
    }

    // Verify alumni is verified
    if (req.user.role === 'alumni') {
      const user = await User.findById(req.user.id);
      if (!user || user.alumniDetails.verifiedStatus !== 'verified') {
        return res.status(403).json({ message: 'Only verified alumni can post events' });
      }
    }

    const announcement = new Announcement({
      title,
      content,
      category: category || 'announcement',
      date: date ? new Date(date) : undefined,
      createdBy: req.user.id
    });

    // Handle flyer upload
    if (req.file) {
      const localPath = req.file.path;
      const filename = req.file.filename;
      const cloudUrl = await uploadToCloudinary(localPath, 'baraton_connect/announcements');
      announcement.flyerUrl = cloudUrl || `/uploads/${filename}`;
    }

    await announcement.save();
    res.status(201).json({ message: 'Announcement created successfully', announcement });
  } catch (err) {
    console.error('Post announcement error:', err.message);
    res.status(500).json({ message: 'Server error posting announcement' });
  }
});

module.exports = router;
