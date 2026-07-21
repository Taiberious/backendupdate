const express = require('express');
const router = express.Router();
const Opportunity = require('../models/Opportunity');
const Application = require('../models/Application');
const User = require('../models/User');
const Notification = require('../models/Notification');
const auth = require('../middleware/auth');
const roles = require('../middleware/roles');
const upload = require('../middleware/upload');
const { uploadToCloudinary } = require('../utils/cloudinary');

// @route   POST /api/v1/opportunities
// @desc    Post a new opportunity
// @access  Private (Alumni or Admin only)
router.post('/', auth, roles('alumni', 'admin'), async (req, res) => {
  try {
    const { title, description, type, company, location, deadline, requirements } = req.body;
    
    if (!title || !description || !type || !company || !deadline) {
      return res.status(400).json({ message: 'Please provide all required fields' });
    }

    const isAdmin = req.user.role === 'admin';
    const opportunity = new Opportunity({
      title,
      description,
      type,
      company,
      location: location || 'Remote',
      deadline: new Date(deadline),
      requirements: requirements ? (Array.isArray(requirements) ? requirements : requirements.split(',').map(r => r.trim())) : [],
      createdBy: req.user.id,
      // Only admin posts are auto-approved; alumni posts require moderation
      approved: isAdmin,
      moderationStatus: isAdmin ? 'approved' : 'pending'
    });

    await opportunity.save();

    // Trigger notification to all students
    if (opportunity.approved) {
      try {
        const students = await User.find({ role: 'student' });
        const notifications = students.map(student => ({
          recipient: student._id,
          sender: req.user.id,
          type: 'general',
          title: `New ${opportunity.type.charAt(0).toUpperCase() + opportunity.type.slice(1)} Posted`,
          message: `${req.user.firstName} ${req.user.lastName} has posted a new ${opportunity.type}: "${opportunity.title}" at ${opportunity.company}.`,
          relatedId: opportunity._id
        }));
        if (notifications.length > 0) {
          await Notification.insertMany(notifications);
          console.log(`[Notification] Dispatched opportunity post to ${students.length} students.`);
        }
      } catch (notifErr) {
        console.error('[Notification Trigger Failed]', notifErr.message);
      }
    }
    
    // Invalidate cached opportunity feeds
    const cache = require('../utils/cache');
    cache.clear();

    res.status(201).json({
      message: req.user.role === 'admin' 
        ? 'Opportunity posted and published successfully' 
        : 'Opportunity submitted successfully, pending admin review',
      opportunity
    });
  } catch (err) {
    console.error('Post opportunity error:', err.message);
    res.status(500).json({ message: 'Server error posting opportunity' });
  }
});

// @route   GET /api/v1/opportunities
// @desc    Get all opportunities (with filters)
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const { type, search, myPosts } = req.query;
    const cache = require('../utils/cache');
    const cacheKey = `opps_${type || 'all'}_${myPosts || 'false'}_${search || ''}_${myPosts === 'true' ? req.user.id : ''}`;
    
    const cachedOpps = cache.get(cacheKey);
    if (cachedOpps) {
      return res.json(cachedOpps);
    }

    let query = {};

    // Filter by type
    if (type && type !== 'all') {
      query.type = type;
    }

    // Filter by myPosts (created by the current alumni)
    if (myPosts === 'true') {
      query.createdBy = req.user.id;
    } else {
      // Normal feed: only show approved listings
      query.approved = true;
      // Filter out passed deadlines
      query.deadline = { $gte: new Date() };
    }

    // Keyword search
    if (search) {
      const searchRegex = new RegExp(search, 'i');
      query.$or = [
        { title: searchRegex },
        { company: searchRegex },
        { description: searchRegex }
      ];
    }

    const opportunities = await Opportunity.find(query)
      .populate('createdBy', 'firstName lastName profilePicture')
      .sort({ createdAt: -1 });

    cache.set(cacheKey, opportunities, 10000); // 10s TTL
    res.json(opportunities);
  } catch (err) {
    console.error('Fetch opportunities error:', err.message);
    res.status(500).json({ message: 'Server error fetching opportunities' });
  }
});

// @route   POST /api/v1/opportunities/:id/apply
// @desc    Apply to an opportunity
// @access  Private (Student only)
router.post('/:id/apply', auth, roles('student'), upload.single('resume'), async (req, res) => {
  try {
    const opportunityId = req.params.id;
    const studentId = req.user.id;
    const { coverLetter } = req.body;

    // Check if opportunity exists and is approved
    const opportunity = await Opportunity.findById(opportunityId);
    if (!opportunity || (!opportunity.approved && opportunity.createdBy.toString() !== studentId)) {
      return res.status(404).json({ message: 'Opportunity not found or inactive' });
    }

    // Check if student already applied
    const existingApplication = await Application.findOne({ opportunityId, studentId });
    if (existingApplication) {
      return res.status(400).json({ message: 'You have already applied to this opportunity' });
    }

    // Get student details to check for default resume
    const student = await User.findById(studentId);
    let resumeUrl = '';

    // Handle resume upload or use default
    if (req.file) {
      const localPath = req.file.path;
      const filename = req.file.filename;
      const cloudUrl = await uploadToCloudinary(localPath, 'baraton_connect/applications');
      resumeUrl = cloudUrl || `/uploads/${filename}`;
    } else if (student.studentDetails && student.studentDetails.resumeUrl) {
      resumeUrl = student.studentDetails.resumeUrl;
    } else {
      return res.status(400).json({ message: 'Please upload a resume or set a default resume in your profile first' });
    }

    const application = new Application({
      opportunityId,
      studentId,
      coverLetter,
      resumeUrl
    });

    await application.save();

    try {
      const applicant = await User.findById(studentId);
      const appNotification = new Notification({
        recipient: opportunity.createdBy,
        sender: studentId,
        type: 'application_received',
        title: 'New Application Received',
        message: `${applicant.firstName} ${applicant.lastName} applied for your opportunity "${opportunity.title}"`,
        relatedId: opportunity._id
      });
      await appNotification.save();
    } catch (notifErr) {
      console.error('[Application Notification Failed]', notifErr.message);
    }

    res.status(201).json({ message: 'Application submitted successfully', application });
  } catch (err) {
    console.error('Application error:', err.message);
    res.status(500).json({ message: 'Server error submitting application', error: err.message });
  }
});

// @route   GET /api/v1/opportunities/:id/applications
// @desc    View students who applied to this opportunity
// @access  Private (Alumni owner of opportunity, or Admin)
router.get('/:id/applications', auth, async (req, res) => {
  try {
    const opportunityId = req.params.id;
    const opportunity = await Opportunity.findById(opportunityId);

    if (!opportunity) {
      return res.status(404).json({ message: 'Opportunity not found' });
    }

    // Check if current user is owner or admin
    if (opportunity.createdBy.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Access denied: You are not authorized to view these applications' });
    }

    const applications = await Application.find({ opportunityId })
      .populate('studentId', 'firstName lastName email profilePicture studentDetails bio')
      .sort({ createdAt: -1 });

    res.json(applications);
  } catch (err) {
    console.error('Fetch applications error:', err.message);
    res.status(500).json({ message: 'Server error retrieving applications' });
  }
});

// @route   PATCH /api/v1/opportunities/applications/:appId
// @desc    Update application status
// @access  Private (Alumni owner of parent opportunity, or Admin)
router.patch('/applications/:appId', auth, async (req, res) => {
  try {
    const { status } = req.body;
    if (!status || !['reviewed', 'accepted', 'rejected'].includes(status)) {
      return res.status(400).json({ message: 'Please specify a valid status' });
    }

    const application = await Application.findById(req.params.appId).populate('opportunityId');
    if (!application) {
      return res.status(404).json({ message: 'Application not found' });
    }

    // Check permissions (creator of opportunity or admin)
    if (application.opportunityId.createdBy.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Access denied: You are not authorized to update this application status' });
    }

    application.status = status;
    await application.save();

    try {
      const statusNotification = new Notification({
        recipient: application.studentId,
        sender: req.user.id,
        type: 'general',
        title: 'Application Status Update',
        message: `Your application status for "${application.opportunityId.title}" was updated to ${status}.`,
        relatedId: application.opportunityId._id
      });
      await statusNotification.save();
    } catch (notifErr) {
      console.error('[Status Update Notification Failed]', notifErr.message);
    }

    res.json({ message: `Application status updated to ${status}`, application });
  } catch (err) {
    console.error('Update status error:', err.message);
    res.status(500).json({ message: 'Server error updating application status' });
  }
});

// @route   POST /api/v1/opportunities/:id/bookmark
// @desc    Bookmark or unbookmark an opportunity
// @access  Private (Student only)
router.post('/:id/bookmark', auth, roles('student'), async (req, res) => {
  try {
    const opportunityId = req.params.id;
    const user = await User.findById(req.user.id);
    
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const index = user.savedOpportunities.indexOf(opportunityId);
    let bookmarked = false;

    if (index >= 0) {
      // Remove bookmark
      user.savedOpportunities.splice(index, 1);
    } else {
      // Add bookmark
      user.savedOpportunities.push(opportunityId);
      bookmarked = true;
    }

    await user.save();
    res.json({ 
      message: bookmarked ? 'Opportunity bookmarked' : 'Bookmark removed', 
      bookmarked,
      savedOpportunities: user.savedOpportunities 
    });
  } catch (err) {
    console.error('Bookmark error:', err.message);
    res.status(500).json({ message: 'Server error toggling bookmark' });
  }
});

// @route   GET /api/v1/opportunities/saved
// @desc    Get bookmarked opportunities
// @access  Private (Student only)
router.get('/saved', auth, roles('student'), async (req, res) => {
  try {
    const user = await User.findById(req.user.id).populate({
      path: 'savedOpportunities',
      populate: { path: 'createdBy', select: 'firstName lastName profilePicture' }
    });
    
    res.json(user.savedOpportunities);
  } catch (err) {
    console.error('Fetch saved opportunities error:', err.message);
    res.status(500).json({ message: 'Server error retrieving bookmarked list' });
  }
});

// @route   GET /api/v1/opportunities/applications/me
// @desc    Get all applications submitted by the current student
// @access  Private (Student only)
router.get('/applications/me', auth, roles('student'), async (req, res) => {
  try {
    const applications = await Application.find({ studentId: req.user.id })
      .populate({
        path: 'opportunityId',
        populate: { path: 'createdBy', select: 'firstName lastName profilePicture' }
      })
      .sort({ createdAt: -1 });
    res.json(applications);
  } catch (err) {
    console.error('Fetch my applications error:', err.message);
    res.status(500).json({ message: 'Server error retrieving applications' });
  }
});

module.exports = router;
