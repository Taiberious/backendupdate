const http = require('http');

const data = JSON.stringify({
  email: 'john@ueab.ac.ke',
  password: 'UEABConnect2026!'
});

const options = {
  hostname: 'localhost',
  port: 5000,
  path: '/api/v1/auth/login',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': data.length
  }
};

const req = http.request(options, res => {
  let body = '';
  res.on('data', chunk => body += chunk);
  res.on('end', () => {
    console.log('Status:', res.statusCode);
    console.log('Response:', body);
    try {
      const parsed = JSON.parse(body);
      if (parsed.token) {
        console.log('SUCCESS: Token received!');
        console.log('User:', JSON.stringify(parsed.user, null, 2));
      }
    } catch(e) {
      console.log('Raw response');
    }
  });
});

req.on('error', e => {
  console.error('Error:', e.message);
});

req.write(data);
req.end();
