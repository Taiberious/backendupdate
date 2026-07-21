require('dotenv').config();
const express = require('express');
const http = require('http');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');
const fs = require('fs');

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const opportunityRoutes = require('./routes/opportunities');
const chatRoutes = require('./routes/chat');
const adminRoutes = require('./routes/admin');
const announcementsRoutes = require('./routes/announcements');
const notificationsRoutes = require('./routes/notifications');

const app = express();

// Middleware Configuration
const rateLimiter = require('./middleware/rateLimiter');
const observability = require('./middleware/observability');

app.use(cors());
app.use(helmet({
  crossOriginResourcePolicy: false // Allow images to be loaded by React Native image elements
}));
app.use(morgan('dev'));
app.use(observability); // Observability access logs
app.use('/api', rateLimiter); // Apply rate limiter to all API endpoints
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Ensure upload directory exists and serve files statically
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
app.use('/uploads', express.static(uploadDir));

// Route Mounts
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/opportunities', opportunityRoutes);
app.use('/api/v1/chat', chatRoutes);
app.use('/api/v1/admin', adminRoutes);
app.use('/api/v1/announcements', announcementsRoutes);
app.use('/api/v1/notifications', notificationsRoutes);

// Health Check Route
app.get('/health', async (req, res) => {
  const os = require('os');
  const dbStart = Date.now();
  let dbStatus = 'DISCONNECTED';
  let dbPing = 0;
  
  if (mongoose.connection.readyState === 1) {
    try {
      await mongoose.connection.db.admin().ping();
      dbStatus = 'CONNECTED';
      dbPing = Date.now() - dbStart;
    } catch (err) {
      dbStatus = 'ERROR';
    }
  }

  res.status(200).json({ 
    status: 'UP', 
    database: dbStatus,
    dbLatencyMs: dbPing,
    system: {
      uptimeSeconds: Math.floor(process.uptime()),
      freeMemoryMb: Math.round(os.freemem() / (1024 * 1024)),
      totalMemoryMb: Math.round(os.totalmem() / (1024 * 1024)),
      cpuLoad: os.loadavg()
    },
    timestamp: new Date()
  });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('[Error Handler]', err.stack);
  res.status(500).json({ 
    message: 'An unexpected server error occurred', 
    error: process.env.NODE_ENV === 'development' ? err.message : {}
  });
});

// Database connection helper for Vercel serverless
let cachedDb = null;

async function connectDB() {
  if (cachedDb && mongoose.connection.readyState === 1) {
    return cachedDb;
  }
  const MONGO_URI = process.env.MONGO_URI;
  if (!MONGO_URI) {
    console.error('[Database] MONGO_URI is not set.');
    return null;
  }
  try {
    const db = await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    cachedDb = db;
    console.log('[Database] MongoDB Connected Successfully.');
    return db;
  } catch (err) {
    console.error('[Database] Connection Failed:', err.message);
    return null;
  }
}

// Serverless-friendly handler: connect to DB on each invocation (cached)
// For Vercel, the connectDB will be called lazily per request via middleware if needed

// Start server locally (non-Vercel environment)
if (!process.env.VERCEL) {
  const socketio = require('socket.io');
  const registerSocketGateway = require('./sockets/chatSocket');
  
  const server = http.createServer(app);
  const io = socketio(server, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST']
    }
  });
  
  registerSocketGateway(io);

  const PORT = process.env.PORT || 5000;
  const MONGO_URI = process.env.MONGO_URI;

  if (!MONGO_URI) {
    console.error('[Database] MONGO_URI is not set. Please add it to backend/.env');
    process.exit(1);
  }

  console.log('[Database] Connecting to MongoDB...');
  mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 10000 })
    .then(() => {
      console.log('[Database] MongoDB Connected Successfully.');
      server.listen(PORT, () => {
        console.log(`[Server] running on port ${PORT}`);
      });
    })
    .catch(err => {
      console.error('[Database] Connection Failed:', err.message);
      process.exit(1);
    });
}

// Export the Express app for Vercel
module.exports = app;
