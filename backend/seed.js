require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('./models/User');
const Opportunity = require('./models/Opportunity');
const Announcement = require('./models/Announcement');

async function seed() {
  console.log('[Seed] Connecting to MongoDB...');
  await mongoose.connect(process.env.MONGO_URI);
  console.log('[Seed] Connected.');

  // Clear existing data (DEV ONLY)
  const resetDb = String(process.env.RESET_DB || '').toLowerCase() === 'true';

  if (resetDb) {
    console.log('[Seed] RESET_DB=true -> clearing database collections...');
    await User.deleteMany({});
    await Opportunity.deleteMany({});
    await Announcement.deleteMany({});
    console.log('[Seed] Collections cleared.');
  } else {
    console.log('[Seed] RESET_DB!=true -> NOT deleting users (keeps permanent logins).');
    // We still allow re-seeding opportunities/announcements safely below.
  }

  // Hash password
  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash('UEABConnect2026!', salt);

  const upsertUser = async (userDoc, { overwritePassword = false } = {}) => {
    const existing = await User.findOne({ email: userDoc.email });
    if (!existing) {
      const created = new User(userDoc);
      await created.save();
      return created;
    }

    // Never overwrite password unless explicitly resetting DB
    if (overwritePassword) {
      existing.password = userDoc.password;
    }

    // Keep existing verification status / details unless resetDb
    existing.firstName = userDoc.firstName;
    existing.lastName = userDoc.lastName;
    existing.role = userDoc.role;
    existing.profilePicture = userDoc.profilePicture;
    existing.bio = userDoc.bio;

    if (resetDb) {
      existing.studentDetails = userDoc.studentDetails;
      existing.alumniDetails = userDoc.alumniDetails;
    }

    await existing.save();
    return existing;
  };

  console.log('[Seed] Creating/upserting users...');

  // 0. Admin User (idempotent; never overwrites if already exists)
  const admin = await upsertUser({
    email: 'admin@ueab.ac.ke',
    password: passwordHash,
    role: 'admin',
    firstName: 'System',
    lastName: 'Administrator',
    profilePicture: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=100&h=100&fit=crop&auto=format',
    bio: 'System administrator for UEAB Baraton Connect.'
  }, { overwritePassword: resetDb });

  // 1. Alumni Users
  const grace = await upsertUser({
    email: 'grace@knh.or.ke',
    password: passwordHash,
    role: 'alumni',
    firstName: 'Grace',
    lastName: 'Mwangi',
    profilePicture: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=100&h=100&fit=crop&auto=format',
    bio: '15+ years in cardiology. Passionate about mentoring the next generation of health professionals. Specialises in clinical research and patient care excellence.',
    alumniDetails: {
      graduationYear: 2008,
      degreeProgram: 'BSc. Public Health',
      school: 'School of Nursing & Health Sciences',
      department: 'Department of Public Health',
      occupation: 'Cardiologist',
      company: 'Kenyatta National Hospital',
      industry: 'Healthcare',
      verifiedStatus: 'verified'
    }
  }, { overwritePassword: resetDb });

  const samuel = await upsertUser({
    email: 'samuel@safaricom.co.ke',
    password: passwordHash,
    role: 'alumni',
    firstName: 'Samuel',
    lastName: 'Odhiambo',
    profilePicture: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop&auto=format',
    bio: 'Senior Full-stack Developer with expertise in cloud infrastructure and mobile payments. Mentors students in computer science and software engineering.',
    alumniDetails: {
      graduationYear: 2015,
      degreeProgram: 'BSc. Computer Science',
      school: 'School of Science & Technology',
      department: 'Department of Information Systems & Computing',
      occupation: 'Senior Software Engineer',
      company: 'Safaricom PLC',
      industry: 'Telecommunications',
      verifiedStatus: 'verified'
    }
  }, { overwritePassword: resetDb });

  const faith = await upsertUser({
    email: 'faith@kcb.co.ke',
    password: passwordHash,
    role: 'alumni',
    firstName: 'Faith',
    lastName: 'Chebet',
    profilePicture: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=100&h=100&fit=crop&auto=format',
    bio: 'CPA(K) with 12 years in banking and corporate finance. Guides students in accounting, financial planning, and career development.',
    alumniDetails: {
      graduationYear: 2012,
      degreeProgram: 'BBA. Finance',
      school: 'School of Business',
      department: 'Department of Management',
      occupation: 'Finance Director',
      company: 'KCB Group',
      industry: 'Banking',
      verifiedStatus: 'verified'
    }
  }, { overwritePassword: resetDb });

  // 2. Student Users
  const john = await upsertUser({
    email: 'john@ueab.ac.ke',
    password: passwordHash,
    role: 'student',
    firstName: 'John',
    lastName: 'Kamau',
    profilePicture: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=100&h=100&fit=crop&auto=format',
    bio: '3rd year computer science student interested in full-stack web development and data analytics.',
    studentDetails: {
      registrationNumber: 'BCS/2022/047',
      school: 'School of Science & Technology',
      department: 'Department of Information Systems & Computing',
      yearOfStudy: 3,
      skills: ['Python', 'React', 'Data Analysis']
    }
  }, { overwritePassword: resetDb });

  const amina = await upsertUser({
    email: 'amina@ueab.ac.ke',
    password: passwordHash,
    role: 'student',
    firstName: 'Amina',
    lastName: 'Wanjiru',
    profilePicture: 'https://images.unsplash.com/photo-1567532939604-b6b5b0db2604?w=100&h=100&fit=crop&auto=format',
    bio: 'Nursing student passionate about pediatric care and healthcare research.',
    studentDetails: {
      registrationNumber: 'BNS/2023/012',
      school: 'School of Nursing & Health Sciences',
      department: 'Department of Nursing',
      yearOfStudy: 2,
      skills: ['Patient Care', 'Research']
    }
  }, { overwritePassword: resetDb });

  const peter = await upsertUser({
    email: 'peter@ueab.ac.ke',
    password: passwordHash,
    role: 'student',
    firstName: 'Peter',
    lastName: 'Kibet',
    profilePicture: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=100&h=100&fit=crop&auto=format',
    bio: 'Accounting student preparing for CPA exams. Experienced in corporate audit preparation.',
    studentDetails: {
      registrationNumber: 'BBC/2021/033',
      school: 'School of Business',
      department: 'Department of Accounting',
      yearOfStudy: 4,
      skills: ['Accounting', 'Excel', 'SAP']
    }
  }, { overwritePassword: resetDb });

  console.log('[Seed] Users upserted successfully.');
  console.log('[Seed] Creating opportunities...');


  // Create Opportunities
  const opps = [
    {
      title: 'UEAB Presidential Scholarship',
      description: 'Full academic scholarship for top-performing students with a minimum KCSE grade of A and demonstrated financial need. Covers tuition, accommodation and meals.',
      type: 'scholarship',
      company: 'University of Eastern Africa, Baraton',
      location: 'Baraton Campus',
      deadline: new Date('2025-08-31'),
      requirements: ['KCSE Grade A or A-', 'Financial need assessment', 'Two academic referees', 'Personal statement (500 words)'],
      createdBy: grace._id,
      approved: true
    },
    {
      title: 'Adventist Education Fund',
      description: 'For Seventh-day Adventist students pursuing undergraduate studies. Applicants must demonstrate active church membership and community involvement.',
      type: 'scholarship',
      company: 'General Conference of SDA',
      location: 'Remote',
      deadline: new Date('2025-09-15'),
      requirements: ['SDA church membership', 'CGPA >= 3.0', 'Pastor\'s recommendation', 'Community service record'],
      createdBy: grace._id,
      approved: true
    },
    {
      title: 'Dr. Grace Mwangi Mentorship Program',
      description: '15+ years in cardiology. Passionate about mentoring the next generation of health professionals. Specialises in clinical research and patient care excellence.',
      type: 'mentorship',
      company: 'Kenyatta National Hospital',
      location: 'Remote & In-person',
      deadline: new Date('2025-12-31'),
      requirements: ['Health Sciences students', 'Commitment to 4 sessions/month', 'Research interest preferred'],
      createdBy: grace._id,
      approved: true
    },
    {
      title: 'Software Engineer Mentorship',
      description: 'Full-stack developer with expertise in cloud infrastructure and mobile payments. Mentors students in computer science, software engineering and fintech.',
      type: 'mentorship',
      company: 'Safaricom PLC',
      location: 'Remote',
      deadline: new Date('2025-12-31'),
      requirements: ['CS / IT students', 'Basic programming knowledge', 'Monthly check-ins'],
      createdBy: samuel._id,
      approved: true
    },
    {
      title: 'Finance & Career Guidance',
      description: 'CPA(K) with 12 years in banking and corporate finance. Guides students in accounting, financial planning, and career development in the financial sector.',
      type: 'mentorship',
      company: 'KCB Group',
      location: 'Hybrid',
      deadline: new Date('2025-12-31'),
      requirements: ['Business / Accounting students', 'Minimum 2nd year', 'Two sessions/month'],
      createdBy: faith._id,
      approved: true
    },
    {
      title: 'Safaricom Foundation STEM Grant',
      description: 'Supports STEM projects and clubs at Kenyan universities. Covers lab equipment, travel for competitions and project materials.',
      type: 'sponsorship',
      company: 'Safaricom PLC',
      location: 'Nairobi',
      deadline: new Date('2025-09-30'),
      requirements: ['STEM department clubs', 'Project proposal', 'Faculty advisor required', 'Mid-year progress report'],
      createdBy: samuel._id,
      approved: true
    },
    {
      title: 'Junior Software Developer Intern',
      description: '6-month attachment in the Engineering division. Work on mobile payment systems, APIs and internal tools under senior engineering mentorship.',
      type: 'attachment',
      company: 'Safaricom PLC',
      location: 'Nairobi',
      deadline: new Date('2025-08-15'),
      requirements: ['CS / Software Engineering', 'React or Python knowledge', '3rd year or above', 'Cover letter + CV'],
      createdBy: samuel._id,
      approved: true
    },
    {
      title: 'Finance & Audit Trainee',
      description: '3-month finance and audit attachment in the Eldoret regional office. Exposure to retail banking, credit analysis and financial reporting.',
      type: 'attachment',
      company: 'KCB Bank Kenya',
      location: 'Eldoret',
      deadline: new Date('2025-09-05'),
      requirements: ['Accounting / Finance students', '3rd year or above', 'Proficiency in Excel', 'Two referees'],
      createdBy: faith._id,
      approved: true
    }
  ];

  await Opportunity.insertMany(opps);
  console.log('[Seed] Opportunities created.');
  console.log('[Seed] Creating announcements...');

  // Create Announcements
  const announcements = [
    {
      title: 'UEAB Open Day – July 20',
      content: 'Join us for the annual UEAB Open Day. Alumni are invited to showcase their career achievements and speak to students.',
      category: 'event',
      date: new Date('2026-07-20'),
      createdBy: grace._id
    },
    {
      title: 'New Engineering Block Opens',
      content: 'The university administration is proud to announce the official opening of the state-of-the-art Engineering and IT complex.',
      category: 'announcement',
      date: new Date('2026-07-15'),
      createdBy: grace._id
    },
    {
      title: 'Chapel Revival Week: Aug 5–9',
      content: 'Weekly chapel worship events organized by the School of Theology.',
      category: 'event',
      date: new Date('2026-08-05'),
      createdBy: grace._id
    }
  ];

  await Announcement.insertMany(announcements);
  console.log('[Seed] Announcements created.');
  console.log('[Seed] Database Seeding Completed Successfully!');
  await mongoose.disconnect();
}

seed().catch(err => {
  console.error('[Seed] Failed:', err.message);
  process.exit(1);
});
