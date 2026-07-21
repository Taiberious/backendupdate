// Observability / Access Logs middleware
module.exports = (req, res, next) => {
  const start = Date.now();
  
  // Hook the response finish event to capture duration and status
  res.on('finish', () => {
    const duration = Date.now() - start;
    const { method, originalUrl, ip } = req;
    const status = res.statusCode;
    
    // Colored console logging for request details and latency tracking
    let color = '\x1b[32m'; // Green for 2xx
    if (status >= 300 && status < 400) color = '\x1b[36m'; // Cyan for 3xx
    if (status >= 400 && status < 500) color = '\x1b[33m'; // Yellow for 4xx
    if (status >= 500) color = '\x1b[31m'; // Red for 5xx
    
    console.log(
      `[Observability] ${color}${method}\x1b[0m ${originalUrl} ${color}${status}\x1b[0m - ${duration}ms (IP: ${ip})`
    );
  });

  next();
};
