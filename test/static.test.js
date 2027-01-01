// Checks on the files themselves. The page flows are in e2e/page.spec.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');

test('the Content-Security-Policy allows requests to the API host that app.js uses', () => {
  const apiUrl = read('assets/js/app.js').match(/const API_BASE = '([^']+)'/)[1];
  const csp = read('index.html').match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  const connectSrc = csp.split(';').map(d => d.trim()).find(d => d.startsWith('connect-src'));
  assert.ok(connectSrc.split(/\s+/).includes(new URL(apiUrl).origin), connectSrc);
  assert.match(csp, /script-src 'self'(;|$)/);
});

test('the vendored vanilla-picker matches the version in package.json', () => {
  const installed = fs.readFileSync(require.resolve('vanilla-picker/dist/vanilla-picker.min.js'), 'utf8');
  const vendored = read('assets/js/vanilla-picker.min.js');
  assert.ok(installed === vendored, 'run npm run vendor:picker and commit the result');
});
