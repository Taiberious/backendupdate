// In-memory rate limiting middleware
const rateLimits = new Map();

// Configuration
const WINDOW_MS = 60 * 1000; // 1 minute window
const MAX_REQUESTS = 60; // Max 60 requests per minute from a single IP

module.exports = (req, res, next) => {
  const ip = req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress;
  const now = Date.now();

  if (!rateLimits.has(ip)) {
    rateLimits.set(ip, []);
  }

  const requestTimes = rateLimits.get(ip);

  // Filter out requests older than the sliding window
  const activeRequests = requestTimes.filter(time => now - time < WINDOW_MS);
  activeRequests.push(now);
  rateLimits.set(ip, activeRequests);

  // Check rate limit threshold
  if (activeRequests.length > MAX_REQUESTS) {
    console.warn(`[Rate Limit] Throttled request from IP: ${ip} (requests: ${activeRequests.length}/${MAX_REQUESTS})`);
    return res.status(429).json({
      message: 'Too many requests. Please try again in a minute.',
      retryAfterSeconds: Math.ceil((WINDOW_MS - (now - activeRequests[0])) / 1000)
    });
  }

  next();
};
