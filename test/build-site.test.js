import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stampHtml, stampModule, buildSite } from '../scripts/build-site.mjs';

test('stampHtml versions local scripts and stylesheets only', () => {
  const html = '<link rel="stylesheet" href="assets/css/a.css"><link rel="icon" href="assets/icon.png">'
    + '<script src="assets/js/x.min.js"></script><script type="module" src="assets/js/app/main.js"></script>'
    + '<meta property="og:url" content="https://example.com/a.js"><script src="https://cdn.example.com/b.js"></script>';
  assert.equal(stampHtml(html, 'abc'),
    '<link rel="stylesheet" href="assets/css/a.css?v=abc"><link rel="icon" href="assets/icon.png">'
    + '<script src="assets/js/x.min.js?v=abc"></script><script type="module" src="assets/js/app/main.js?v=abc"></script>'
    + '<meta property="og:url" content="https://example.com/a.js"><script src="https://cdn.example.com/b.js"></script>');
});

test('stampModule versions relative imports and re-exports', () => {
  const code = "import { a } from './helpers.js';\nimport {\n  b,\n} from \"../x.js\";\nexport { c } from './c.js';\nconst m = import('./lazy.js');\nimport 'node:fs';\nconst s = 'from ./not-an-import.js';";
  assert.equal(stampModule(code, 'v1'),
    "import { a } from './helpers.js?v=v1';\nimport {\n  b,\n} from \"../x.js?v=v1\";\nexport { c } from './c.js?v=v1';\nconst m = import('./lazy.js?v=v1');\nimport 'node:fs';\nconst s = 'from ./not-an-import.js';");
});

test('buildSite copies only the served files and versions every app import', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'site-')), '_site');
  try {
    buildSite(out, 'test123');
    assert.deepEqual(readdirSync(out).sort(), ['assets', 'index.html']);
    assert.ok(!existsSync(join(out, 'assets/css/tailwind.input.css')));
    assert.ok(existsSync(join(out, 'assets/icon.png')));
    const html = readFileSync(join(out, 'index.html'), 'utf8');
    assert.match(html, /src="assets\/js\/app\/main\.js\?v=test123"/);
    assert.match(html, /href="assets\/css\/tailwind\.min\.css\?v=test123"/);
    const appDir = join(out, 'assets/js/app');
    for (const name of readdirSync(appDir)) {
      const code = readFileSync(join(appDir, name), 'utf8');
      const relative = [...code.matchAll(/from\s*['"](\.{1,2}\/[^'"]+)['"]/g)].map((m) => m[1]);
      for (const spec of relative) assert.ok(spec.endsWith('.js?v=test123'), `${name}: ${spec}`);
    }
  } finally {
    rmSync(join(out, '..'), { recursive: true, force: true });
  }
});

test('buildSite refuses a version that is not a plain token', () => {
  assert.throws(() => buildSite(join(tmpdir(), 'never'), 'a"b'), /Bad version/);
});
