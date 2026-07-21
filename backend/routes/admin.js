const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Opportunity = require('../models/Opportunity');
const Application = require('../models/Application');
const AuditLog = require('../models/AuditLog');
const Notification = require('../models/Notification');
const auth = require('../middleware/auth');
const roles = require('../middleware/roles');

// Apply admin protection to all routes in this router
router.use(auth, roles('admin'));

const writeAudit = async ({ action, actor, actorRole, targetType = '', targetId = '', metadata = {} }) => {
  try {
    await AuditLog.create({
      action,
      actor,
      actorRole: actorRole || '',
      targetType,
      targetId,
      metadata
    });
  } catch (e) {
    // Audit logs must never break the main request
    console.error('[AuditLog] writeAudit failed:', e.message);
  }
};

// @route   GET /api/v1/admin/alumni/pending
// @desc    Get all alumni pending verification
// @access  Private (Admin only)
router.get('/alumni/pending', async (req, res) => {
  try {
    const pendingAlumni = await User.find({
      role: 'alumni',
      'alumniDetails.verifiedStatus': 'pending'
    }).select('-password');
    
    res.json(pendingAlumni);
  } catch (err) {
    console.error('Fetch pending alumni error:', err.message);
    res.status(500).json({ message: 'Server error retrieving pending verification lists' });
  }
});

// @route   PATCH /api/v1/admin/alumni/verify/:id
// @desc    Verify or reject an alumnus account
// @access  Private (Admin only)
router.patch('/alumni/verify/:id', async (req, res) => {
  const { status } = req.body; // 'verified' or 'rejected'
  
  if (!status || !['verified', 'rejected'].includes(status)) {
    return res.status(400).json({ message: 'Please specify a valid status: verified or rejected' });
  }

  // Validate ObjectId format
  if (!req.params.id || !req.params.id.match(/^[0-9a-fA-F]{24}$/)) {
    return res.status(400).json({ message: 'Invalid ID format' });
  }

  try {
    const alumni = await User.findById(req.params.id);
    if (!alumni || alumni.role !== 'alumni') {
      return res.status(404).json({ message: 'Alumni record not found' });
    }

    alumni.alumniDetails.verifiedStatus = status;
    await alumni.save();

    await writeAudit({
      action: status === 'verified' ? 'ADMIN_ALUMNI_VERIFICATION_APPROVED' : 'ADMIN_ALUMNI_VERIFICATION_REJECTED',
      actor: req.user.id,
      actorRole: req.user.role,
      targetType: 'User',
      targetId: alumni._id.toString(),
      metadata: {
        newStatus: status
      }
    });

    res.json({ 
      message: `Alumni account verification updated to ${status}`, 
      user: {
        id: alumni.id,
        email: alumni.email,
        firstName: alumni.firstName,
        lastName: alumni.lastName,
        alumniDetails: alumni.alumniDetails
      }
    });
  } catch (err) {
    console.error('Verify alumni error:', err.message);
    res.status(500).json({ message: 'Server error verifying alumni account' });
  }
});

// @route   GET /api/v1/admin/opportunities/pending
// @desc    Get all opportunities pending moderation
// @access  Private (Admin only)
router.get('/opportunities/pending', async (req, res) => {
  try {
    const pendingOpps = await Opportunity.find({ approved: false })
      .populate('createdBy', 'firstName lastName email profilePicture')
      .sort({ createdAt: -1 });

    res.json(pendingOpps);
  } catch (err) {
    console.error('Fetch pending opportunities error:', err.message);
    res.status(500).json({ message: 'Server error retrieving pending opportunities' });
  }
});

// @route   PATCH /api/v1/admin/opportunities/approve/:id
// @desc    Approve or reject a posted opportunity
// @access  Private (Admin only)
router.patch('/opportunities/approve/:id', async (req, res) => {
  const { approved } = req.body; // true or false
  
  if (approved === undefined) {
    return res.status(400).json({ message: 'Please specify approved field status (true or false)' });
  }

  // Validate ObjectId format
  if (!req.params.id || !req.params.id.match(/^[0-9a-fA-F]{24}$/)) {
    return res.status(400).json({ message: 'Invalid ID format' });
  }

  try {
    const opportunity = await Opportunity.findById(req.params.id);
    if (!opportunity) {
      return res.status(404).json({ message: 'Opportunity not found' });
    }

    if (approved) {
      opportunity.approved = true;
      opportunity.moderationStatus = 'approved';
      await opportunity.save();

      await writeAudit({
        action: 'ADMIN_OPPORTUNITY_APPROVED',
        actor: req.user.id,
        actorRole: req.user.role,
        targetType: 'Opportunity',
        targetId: opportunity._id.toString(),
        metadata: {
          opportunityType: opportunity.type,
          newStatus: 'approved'
        }
      });

      // Trigger notification to all students
      try {
        const creator = await User.findById(opportunity.createdBy);
        const students = await User.find({ role: 'student' });
        const notifications = students.map(student => ({
          recipient: student._id,
          sender: opportunity.createdBy,
          type: 'general',
          title: `New ${opportunity.type.charAt(0).toUpperCase() + opportunity.type.slice(1)} Published`,
          message: `${creator ? `${creator.firstName} ${creator.lastName}` : 'An alumnus'} has posted a new ${opportunity.type}: "${opportunity.title}" at ${opportunity.company}.`,
          relatedId: opportunity._id
        }));
        if (notifications.length > 0) {
          await Notification.insertMany(notifications);
          console.log(`[Admin Notification] Dispatched approved opportunity to ${students.length} students.`);
        }
      } catch (notifErr) {
        console.error('[Admin Notification Trigger Failed]', notifErr.message);
      }

      res.json({ message: 'Opportunity approved and published successfully', opportunity });
    } else {
      await writeAudit({
        action: 'ADMIN_OPPORTUNITY_REJECTED',
        actor: req.user.id,
        actorRole: req.user.role,
        targetType: 'Opportunity',
        targetId: opportunity._id.toString(),
        metadata: {
          opportunityType: opportunity.type,
          newStatus: 'rejected'
        }
      });

      // Set rejected status instead of deleting, so alumni can see feedback
      opportunity.approved = false;
      opportunity.moderationStatus = 'rejected';
      await opportunity.save();
      res.json({ message: 'Opportunity rejected successfully', opportunity });
    }
  } catch (err) {
    console.error('Approve opportunity error:', err.message);
    res.status(500).json({ message: 'Server error moderating opportunity' });
  }
});

// @route   GET /api/v1/admin/analytics
// @desc    Get aggregate statistics
// @access  Private (Admin only)
router.get('/analytics', async (req, res) => {
  try {
    const totalStudents = await User.countDocuments({ role: 'student' });
    const totalAlumni = await User.countDocuments({ role: 'alumni' });
    const totalVerifiedAlumni = await User.countDocuments({ role: 'alumni', 'alumniDetails.verifiedStatus': 'verified' });
    const pendingAlumniVerifications = await User.countDocuments({ role: 'alumni', 'alumniDetails.verifiedStatus': 'pending' });

    // Opportunity-related analytics
    const activeMentorships = await Opportunity.countDocuments({ approved: true, type: 'mentorship' });
    const activeScholarships = await Opportunity.countDocuments({ approved: true, type: 'scholarship' });
    const activeSponsorships = await Opportunity.countDocuments({ approved: true, type: 'sponsorship' });
    const activeAttachments = await Opportunity.countDocuments({ approved: true, type: 'attachment' });
    const industrialAttachmentOpportunities = activeAttachments;

    const pendingApplications = await Application.countDocuments({ status: 'submitted' });

    // System notifications
    let systemNotifications = 0;
    try {
      systemNotifications = await Notification.countDocuments({});
    } catch (e) {
      systemNotifications = 0;
    }

    const byType = await Opportunity.aggregate([
      { $match: { approved: true } },
      { $group: { _id: '$type', count: { $sum: 1 } } }
    ]);

    res.json({
      totalStudents,
      totalAlumni,
      verifiedAlumni: totalVerifiedAlumni,
      activeMentorships,
      activeScholarships,
      activeSponsorships,
      activeAttachments,
      industrialAttachmentOpportunities,
      pendingApplications,
      pendingAlumniVerifications,
      systemNotifications,
      byType
    });
  } catch (err) {
    console.error('Fetch analytics error:', err.message);
    res.status(500).json({ message: 'Server error fetching system analytics' });
  }
});

module.exports = router;
