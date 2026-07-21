require('dotenv').config();
const mongoose = require('mongoose');

console.log('MONGO_URI:', process.env.MONGO_URI ? 'SET: ' + process.env.MONGO_URI.substring(0, 30) + '...' : 'NOT SET');
console.log('JWT_SECRET:', process.env.JWT_SECRET ? 'SET: ' + process.env.JWT_SECRET : 'NOT SET');

mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 })
  .then(() => {
    console.log('CONNECTED SUCCESS');
    process.exit(0);
  })
  .catch(e => {
    console.error('CONNECT ERROR:', e.message);
    process.exit(1);
  });

