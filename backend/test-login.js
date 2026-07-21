require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('./models/User');

async function testLogin() {
  try {
    console.log('MONGO_URI:', process.env.MONGO_URI ? 'SET' : 'NOT SET');
    console.log('JWT_SECRET:', process.env.JWT_SECRET ? 'SET' : 'NOT SET');
    
    await mongoose.connect(process.env.MONGO_URI);
    console.log('DB Connected');
    
    const user = await User.findOne({ email: 'john@ueab.ac.ke' });
    if (!user) {
      console.log('User not found');
      process.exit(1);
    }
    console.log('User found:', user.email);
    
    const isMatch = await bcrypt.compare('UEABConnect2026!', user.password);
    console.log('Password match:', isMatch);
    
    const payload = { id: user.id, role: user.role };
    const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '7d' });
    console.log('Token generated successfully:', token.substring(0, 20) + '...');
    
    console.log('Login test SUCCESS');
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('Login test ERROR:', err.message);
    console.error(err.stack);
    process.exit(1);
  }
}

testLogin();

