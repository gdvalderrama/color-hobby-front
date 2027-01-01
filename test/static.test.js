// Checks on the files themselves. The page flows are in e2e/page.spec.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { API_BASE } from '../assets/js/app/api.js';

const ROOT = path.join(import.meta.dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');

test('the Content-Security-Policy allows requests to the API host in api.js', () => {
  const csp = read('index.html').match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  const connectSrc = csp.split(';').map(d => d.trim()).find(d => d.startsWith('connect-src'));
  assert.ok(connectSrc.split(/\s+/).includes(new URL(API_BASE).origin), connectSrc);
  assert.match(csp, /script-src 'self'(;|$)/);
});

test('the vendored vanilla-picker matches the version in package.json', () => {
  const installed = fs.readFileSync(fileURLToPath(import.meta.resolve('vanilla-picker/dist/vanilla-picker.min.js')), 'utf8');
  const vendored = read('assets/js/vanilla-picker.min.js');
  assert.ok(installed === vendored, 'run npm run vendor:picker and commit the result');
});
