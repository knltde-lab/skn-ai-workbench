const fs = require('fs');
const path = require('path');

const distDir = path.join(__dirname, 'dist');
const indexPath = path.join(distDir, 'index.html');

console.log('[BUILD] Checking build outputs...');

if (!fs.existsSync(distDir)) {
  fs.mkdirSync(distDir, { recursive: true });
}

if (!fs.existsSync(indexPath)) {
  console.error('[ERROR] dist/index.html is missing!');
  process.exit(1);
}

const stats = fs.statSync(indexPath);
console.log(`[SUCCESS] dist/index.html verified (${(stats.size / 1024).toFixed(2)} KB).`);
console.log('[SUCCESS] Ready for Cloudflare Workers Static Assets deployment.');
