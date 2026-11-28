const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('[TEST] Running test suite for SKN AI Workbench...');

// Test 1: Verify wrangler.jsonc syntax
const wranglerPath = path.join(__dirname, 'wrangler.jsonc');
assert(fs.existsSync(wranglerPath), 'wrangler.jsonc must exist');
const wranglerContent = fs.readFileSync(wranglerPath, 'utf8');
assert(wranglerContent.includes('skn-carplay-workbench'), 'Worker name must match');
assert(wranglerContent.includes('"directory": "./dist"'), 'Assets directory must point to ./dist');

// Test 2: Verify dist/index.html features
const indexPath = path.join(__dirname, 'dist', 'index.html');
assert(fs.existsSync(indexPath), 'dist/index.html must exist');
const htmlContent = fs.readFileSync(indexPath, 'utf8');

// Key features check
assert(htmlContent.includes('Shenzhen SKN Electronic Co., Ltd'), 'Brand must be present');
assert(htmlContent.includes('James Miller'), 'Preset customer James Miller must be present');
assert(htmlContent.includes('Autoteile Schmidt GmbH'), 'Preset German customer must be present');
assert(htmlContent.includes('CarPlay'), 'CarPlay product line must be present');
assert(htmlContent.includes('车载专用框'), 'Fascia Frame product line must be present');
assert(htmlContent.includes('CE/RoHS/FCC'), 'Compliance certificates must be present');

console.log('✓ All 6 feature checks passed!');
