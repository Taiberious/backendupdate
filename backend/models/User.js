const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: true
  },
  role: {
    type: String,
    enum: ['student', 'alumni', 'admin'],
    default: 'student'
  },
  firstName: {
    type: String,
    required: true,
    trim: true
  },
  lastName: {
    type: String,
    required: true,
    trim: true
  },
  profilePicture: {
    type: String,
    default: ''
  },
  bio: {
    type: String,
    default: ''
  },
  
  // Student Profile details (only populated if role === 'student')
  studentDetails: {
    registrationNumber: { type: String, trim: true },
    school: { type: String, trim: true },
    department: { type: String, trim: true },
    yearOfStudy: { type: Number },
    skills: [{ type: String, trim: true }],
    resumeUrl: { type: String, default: '' },
    cvUrl: { type: String, default: '' },
    transcriptUrl: { type: String, default: '' },
    portfolioUrl: { type: String, default: '' }
  },

  // Alumni Profile details (only populated if role === 'alumni')
  alumniDetails: {
    graduationYear: { type: Number },
    degreeProgram: { type: String, trim: true },
    school: { type: String, trim: true },
    department: { type: String, trim: true },
    occupation: { type: String, trim: true },
    company: { type: String, trim: true },
    industry: { type: String, trim: true },
    verifiedStatus: {
      type: String,
      enum: ['pending', 'verified', 'rejected'],
      default: 'pending'
    },
    verificationProofUrl: { type: String, default: '' }
  },

  // List of connected user IDs
  connections: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],

  // Saved/Bookmarked opportunities
  savedOpportunities: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Opportunity'
  }],

  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Indexes for directory query and connections search performance optimization
UserSchema.index({ role: 1 });
UserSchema.index({ connections: 1 });

module.exports = mongoose.model('User', UserSchema);
