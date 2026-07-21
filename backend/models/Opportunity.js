const mongoose = require('mongoose');

const OpportunitySchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    required: true
  },
  type: {
    type: String,
    enum: ['job', 'internship', 'attachment', 'scholarship', 'graduate_program', 'competition', 'mentorship', 'sponsorship', 'other'],
    required: true
  },
  company: {
    type: String,
    required: true,
    trim: true
  },
  location: {
    type: String,
    default: 'Remote',
    trim: true
  },
  deadline: {
    type: Date,
    required: true
  },
  requirements: [{
    type: String,
    trim: true
  }],
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  approved: {
    type: Boolean,
    default: false
  },
  moderationStatus: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'hidden', 'archived'],
    default: 'pending'
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Indexes for opportunities directory filters, sorting, and management query optimization
OpportunitySchema.index({ type: 1 });
OpportunitySchema.index({ deadline: 1 });
OpportunitySchema.index({ createdBy: 1 });

module.exports = mongoose.model('Opportunity', OpportunitySchema);
