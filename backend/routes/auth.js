const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const upload = require('../middleware/upload');
const { uploadToCloudinary } = require('../utils/cloudinary');
const auth = require('../middleware/auth');

// @route   POST /api/v1/auth/register
// @desc    Register a new user (Student or Alumni)
// @access  Public
router.post('/register', upload.fields([
  { name: 'verificationProof', maxCount: 1 },
  { name: 'resume', maxCount: 1 }
]), async (req, res) => {
  try {
    const { 
      email, 
      password, 
      role, 
      firstName, 
      lastName, 
      bio,
      // Student specific fields (sent as stringified JSON or plain fields)
      registrationNumber,
      school,
      department,
      yearOfStudy,
      skills,
      portfolioUrl,
      // Alumni specific fields
      graduationYear,
      degreeProgram,
      occupation,
      company,
      industry
    } = req.body;

    // Check if user already exists
    let user = await User.findOne({ email });
    if (user) {
      return res.status(400).json({ message: 'User already exists with this email' });
    }

    // Strong password validation
    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
    if (!password || !passwordRegex.test(password)) {
      return res.status(400).json({ message: 'Password must be at least 8 characters long, contain at least one uppercase letter, one lowercase letter, one number, and one special character' });
    }

    // Graduate graduation year check
    if (role === 'alumni') {
      const currentYear = new Date().getFullYear();
      const gYear = parseInt(graduationYear);
      if (!gYear || isNaN(gYear) || gYear >= currentYear || gYear < 1980) {
        return res.status(400).json({ message: `Graduation year must be previous to the current year (${currentYear})` });
      }
    }

    // Create user instance
    user = new User({
      email,
      password,
      role,
      firstName,
      lastName,
      bio
    });

    // Hash password
    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(password, salt);

    // Setup role specific fields
    if (role === 'student') {
      user.studentDetails = {
        registrationNumber,
        school,
        department,
        yearOfStudy: yearOfStudy ? parseInt(yearOfStudy) : undefined,
        skills: skills ? (Array.isArray(skills) ? skills : skills.split(',').map(s => s.trim())) : [],
        portfolioUrl,
        resumeUrl: '/uploads/dummy_resume.pdf'
      };

      // Handle resume file if uploaded
      if (req.files && req.files['resume']) {
        const localPath = req.files['resume'][0].path;
        const filename = req.files['resume'][0].filename;
        const cloudUrl = await uploadToCloudinary(localPath, 'baraton_connect/resumes');
        
        // If Cloudinary succeeded, use it; otherwise use local fallback URL
        user.studentDetails.resumeUrl = cloudUrl || `/uploads/${filename}`;
      }
    } else if (role === 'alumni') {
      user.alumniDetails = {
        graduationYear: graduationYear ? parseInt(graduationYear) : undefined,
        degreeProgram,
        school,
        department,
        occupation,
        company,
        industry,
        verifiedStatus: 'pending' // Alumni start as pending, admin must verify
      };

      // Handle verification proof file if uploaded
      if (req.files && req.files['verificationProof']) {
        const localPath = req.files['verificationProof'][0].path;
        const filename = req.files['verificationProof'][0].filename;
        const cloudUrl = await uploadToCloudinary(localPath, 'baraton_connect/verifications');
        
        user.alumniDetails.verificationProofUrl = cloudUrl || `/uploads/${filename}`;
      }
    }

    await user.save();

    // Create JWT token
    const payload = {
      id: user.id,
      role: user.role
    };

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      return res.status(500).json({ message: 'Server configuration error: JWT secret missing' });
    }

    // Use sync sign to avoid unhandled errors in callback outside try/catch
    const token = jwt.sign(payload, jwtSecret, { expiresIn: '7d' });
    res.status(201).json({
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        firstName: user.firstName,
        lastName: user.lastName,
        profilePicture: user.profilePicture,
        bio: user.bio,
        studentDetails: user.studentDetails,
        alumniDetails: user.alumniDetails
      }
    });

  } catch (err) {
    console.error('Registration error:', err.message);
    res.status(500).json({ message: 'Server error during registration', error: err.message });
  }
});

// @route   POST /api/v1/auth/login
// @desc    Authenticate user & get token
// @access  Public
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  
  if (!email || !password) {
    return res.status(400).json({ message: 'Please provide email and password' });
  }

  try {
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    const payload = {
      id: user.id,
      role: user.role
    };

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      return res.status(500).json({ message: 'Server configuration error: JWT secret missing' });
    }

    // Use sync sign to avoid unhandled errors in callback outside try/catch
    const token = jwt.sign(payload, jwtSecret, { expiresIn: '7d' });
    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        firstName: user.firstName,
        lastName: user.lastName,
        profilePicture: user.profilePicture,
        bio: user.bio,
        studentDetails: user.studentDetails,
        alumniDetails: user.alumniDetails
      }
    });
  } catch (err) {
    console.error('Login error:', err.message);
    res.status(500).json({ message: 'Server error during login', error: err.message });
  }
});

// @route   GET /api/v1/auth/me
// @desc    Get current user details
// @access  Private
router.get('/me', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    res.json(user);
  } catch (err) {
    console.error('Auth check error:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
