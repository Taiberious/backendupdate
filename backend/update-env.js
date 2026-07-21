const fs = require('fs');
const path = require('path');
const envPath = path.join(__dirname, '.env');
let content = fs.readFileSync(envPath, 'utf8').trim();
if (!content.includes('NODE_ENV')) {
  content += '\nNODE_ENV=development\n';
}
content = content.replace(/MONGO_URI=.*/, 'MONGO_URI=mongodb+srv://Taiberious:TheWave12345@cluster0.b6wtonc.mongodb.net/baraton_connect?retryWrites=true&w=majority&appName=Cluster0');
fs.writeFileSync(envPath, content, 'utf8');
console.log('Updated .env');
console.log(content);
