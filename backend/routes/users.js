const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Notification = require('../models/Notification');
const auth = require('../middleware/auth');
const upload = require('../middleware/upload');
const { uploadToCloudinary } = require('../utils/cloudinary');

// @route   GET /api/v1/users/alumni
// @desc    Get/Search alumni directory
// @access  Private (Both student and alumni can search)
router.get('/alumni', auth, async (req, res) => {
  try {
    const { course, graduationYear, company, industry, skills, search } = req.query;
    
    // Base query: only active alumni
    let query = { role: 'alumni' };
    
    // Filter by verification status (typically we want only verified alumni in the directory)
    query['alumniDetails.verifiedStatus'] = 'verified';

    if (course) {
      query['alumniDetails.degreeProgram'] = new RegExp(course, 'i');
    }
    if (graduationYear) {
      query['alumniDetails.graduationYear'] = parseInt(graduationYear);
    }
    if (company) {
      query['alumniDetails.company'] = new RegExp(company, 'i');
    }
    if (industry) {
      query['alumniDetails.industry'] = new RegExp(industry, 'i');
    }
    if (skills) {
      const skillsArray = skills.split(',').map(s => s.trim());
      query['studentDetails.skills'] = { $in: skillsArray }; // skills search fallback
    }
    if (search) {
      const searchRegex = new RegExp(search, 'i');
      query.$or = [
        { firstName: searchRegex },
        { lastName: searchRegex },
        { 'alumniDetails.company': searchRegex },
        { 'alumniDetails.occupation': searchRegex },
        { 'alumniDetails.degreeProgram': searchRegex }
      ];
    }

    const alumni = await User.find(query)
      .select('-password')
      .sort({ 'alumniDetails.graduationYear': -1 });
      
    res.json(alumni);
  } catch (err) {
    console.error('Alumni search error:', err.message);
    res.status(500).json({ message: 'Server error retrieving alumni directory' });
  }
});

// @route   PUT /api/v1/users/profile
// @desc    Update own profile details (and upload files)
// @access  Private
router.put('/profile', auth, upload.fields([
  { name: 'profilePicture', maxCount: 1 },
  { name: 'resume', maxCount: 1 },
  { name: 'cv', maxCount: 1 },
  { name: 'transcript', maxCount: 1 }
]), async (req, res) => {
  try {
    const { 
      firstName, 
      lastName, 
      bio,
      // Student details
      registrationNumber,
      school,
      department,
      yearOfStudy,
      skills,
      portfolioUrl,
      // Alumni details
      graduationYear,
      degreeProgram,
      occupation,
      company,
      industry
    } = req.body;

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Update general fields
    if (firstName) user.firstName = firstName;
    if (lastName) user.lastName = lastName;
    if (bio !== undefined) user.bio = bio;

    // Handle Profile Picture
    if (req.files && req.files['profilePicture']) {
      const localPath = req.files['profilePicture'][0].path;
      const filename = req.files['profilePicture'][0].filename;
      const cloudUrl = await uploadToCloudinary(localPath, 'baraton_connect/profiles');
      user.profilePicture = cloudUrl || `/uploads/${filename}`;
    }

    // Update Role-Specific Details
    if (user.role === 'student') {
      if (!user.studentDetails) user.studentDetails = {};
      
      if (registrationNumber) user.studentDetails.registrationNumber = registrationNumber;
      if (school) user.studentDetails.school = school;
      if (department) user.studentDetails.department = department;
      if (yearOfStudy) user.studentDetails.yearOfStudy = parseInt(yearOfStudy);
      if (portfolioUrl !== undefined) user.studentDetails.portfolioUrl = portfolioUrl;
      
      if (skills) {
        user.studentDetails.skills = Array.isArray(skills) 
          ? skills 
          : skills.split(',').map(s => s.trim());
      }

      // Handle Student Resume
      if (req.files && req.files['resume']) {
        const localPath = req.files['resume'][0].path;
        const filename = req.files['resume'][0].filename;
        const cloudUrl = await uploadToCloudinary(localPath, 'baraton_connect/resumes');
        user.studentDetails.resumeUrl = cloudUrl || `/uploads/${filename}`;
      }

      // Handle Student CV
      if (req.files && req.files['cv']) {
        const localPath = req.files['cv'][0].path;
        const filename = req.files['cv'][0].filename;
        const cloudUrl = await uploadToCloudinary(localPath, 'baraton_connect/cvs');
        user.studentDetails.cvUrl = cloudUrl || `/uploads/${filename}`;
      }

      // Handle Student Transcript
      if (req.files && req.files['transcript']) {
        const localPath = req.files['transcript'][0].path;
        const filename = req.files['transcript'][0].filename;
        const cloudUrl = await uploadToCloudinary(localPath, 'baraton_connect/transcripts');
        user.studentDetails.transcriptUrl = cloudUrl || `/uploads/${filename}`;
      }
    } else if (user.role === 'alumni') {
      if (!user.alumniDetails) user.alumniDetails = {};
      
      if (graduationYear) user.alumniDetails.graduationYear = parseInt(graduationYear);
      if (degreeProgram) user.alumniDetails.degreeProgram = degreeProgram;
      if (school) user.alumniDetails.school = school;
      if (department) user.alumniDetails.department = department;
      if (occupation) user.alumniDetails.occupation = occupation;
      if (company) user.alumniDetails.company = company;
      if (industry) user.alumniDetails.industry = industry;
    }

    await user.save();
    
    // Return updated user (excluding password)
    const updatedUser = await User.findById(req.user.id).select('-password');
    res.json(updatedUser);
  } catch (err) {
    console.error('Profile update error:', err.message);
    res.status(500).json({ message: 'Server error updating profile', error: err.message });
  }
});

// @route   POST /api/v1/users/connect/:id
// @desc    Connect with a user (Mutual add to connections array)
// @access  Private
router.post('/connect/:id', auth, async (req, res) => {
  try {
    const targetUserId = req.params.id;
    const currentUserId = req.user.id;

    if (targetUserId === currentUserId) {
      return res.status(400).json({ message: 'You cannot connect with yourself' });
    }

    const targetUser = await User.findById(targetUserId);
    const currentUser = await User.findById(currentUserId);

    if (!targetUser || !currentUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    // If already connected, do nothing or disconnect
    if (currentUser.connections.includes(targetUserId)) {
      return res.status(400).json({ message: 'You are already connected with this user' });
    }

    // Connect them mutually
    currentUser.connections.push(targetUserId);
    targetUser.connections.push(currentUserId);

    await currentUser.save();
    await targetUser.save();

    try {
      const notificationToTarget = new Notification({
        recipient: targetUserId,
        sender: currentUserId,
        type: 'connection_accepted',
        title: 'New Connection',
        message: `${currentUser.firstName} ${currentUser.lastName} has connected with you. You can now chat!`,
        relatedId: currentUser._id
      });
      const notificationToCurrent = new Notification({
        recipient: currentUserId,
        sender: targetUserId,
        type: 'connection_accepted',
        title: 'Connection Established',
        message: `You are now connected with ${targetUser.firstName} ${targetUser.lastName}.`,
        relatedId: targetUser._id
      });
      await Promise.all([notificationToTarget.save(), notificationToCurrent.save()]);
    } catch (notifErr) {
      console.error('[Notification Trigger Failed]', notifErr.message);
    }

    res.json({ message: 'Successfully connected with user', connections: currentUser.connections });
  } catch (err) {
    console.error('Connection request error:', err.message);
    res.status(500).json({ message: 'Server error establishing connection' });
  }
});

// @route   GET /api/v1/users/students
// @desc    Get/Search student directory
// @access  Private
router.get('/students', auth, async (req, res) => {
  try {
    const { school, department, yearOfStudy, skills, search } = req.query;
    
    let query = { role: 'student' };
    
    if (school) {
      query['studentDetails.school'] = school;
    }
    if (department) {
      query['studentDetails.department'] = department;
    }
    if (yearOfStudy) {
      // Allow yearOfStudy to be number or string representation e.g. "3rd Year" or 3
      if (isNaN(yearOfStudy)) {
        const match = yearOfStudy.match(/\d+/);
        if (match) {
          query['studentDetails.yearOfStudy'] = parseInt(match[0]);
        } else {
          query['studentDetails.yearOfStudy'] = yearOfStudy;
        }
      } else {
        query['studentDetails.yearOfStudy'] = parseInt(yearOfStudy);
      }
    }
    if (skills) {
      const skillsArray = skills.split(',').map(s => s.trim());
      query['studentDetails.skills'] = { $in: skillsArray };
    }
    if (search) {
      const searchRegex = new RegExp(search, 'i');
      query.$or = [
        { firstName: searchRegex },
        { lastName: searchRegex },
        { email: searchRegex },
        { 'studentDetails.registrationNumber': searchRegex },
        { 'studentDetails.department': searchRegex }
      ];
    }

    const students = await User.find(query)
      .select('-password')
      .sort({ createdAt: -1 });
      
    res.json(students);
  } catch (err) {
    console.error('Student search error:', err.message);
    res.status(500).json({ message: 'Server error retrieving student directory' });
  }
});

// @route   GET /api/v1/users/:id
// @desc    Get a user by ID
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-password');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    res.json(user);
  } catch (err) {
    console.error('Fetch user by ID error:', err.message);
    if (err.kind === 'ObjectId') {
      return res.status(404).json({ message: 'User not found' });
    }
    res.status(500).json({ message: 'Server error retrieving user' });
  }
});

module.exports = router;
