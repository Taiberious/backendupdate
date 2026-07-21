require('dotenv').config();
const mongoose = require('mongoose');

const MONGO_URI = process.env.MONGO_URI;

console.log('[Test-DB] Testing MongoDB connection to Atlas...');
console.log('[Test-DB] Connection URI:', MONGO_URI.replace(/:([^@]+)@/, ':****@')); // Hide password in logs

mongoose.connect(MONGO_URI)
  .then(() => {
    console.log('[Test-DB] SUCCESS: Connected to MongoDB Atlas successfully!');
    process.exit(0);
  })
  .catch(err => {
    console.error('[Test-DB] ERROR: Connection failed!');
    console.error('[Test-DB] Error details:', err.message);
    process.exit(1);
  });
