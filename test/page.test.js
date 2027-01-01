// Runs index.html with its scripts in jsdom and checks the main flows.
// fetch is replaced by a stub, so no test reaches the real API.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
  .replace(/<script src="[^"]+"><\/script>/g, '');
const scripts = ['vanilla-picker.min.js', 'helpers.js', 'app.js']
  .map(f => fs.readFileSync(path.join(ROOT, 'assets/js', f), 'utf8'));

const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));

function jsonResponse(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

// paintRanges answers GET /paint_ranges. By default it fails, so the page keeps
// the options in index.html.
function loadPage({ url = 'https://example.test/', respond, saved, paintRanges }) {
  const dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  if (saved) window.localStorage.setItem('color-approximator:last', JSON.stringify(saved));
  const requests = [];
  window.fetch = async (fetchUrl, init) => {
    if (!init) return paintRanges ? paintRanges() : jsonResponse(503, {});
    const body = JSON.parse(init.body);
    requests.push(body);
    return respond(body);
  };
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.console.error = () => {};
  for (const code of scripts) window.eval(code);
  const $ = id => window.document.getElementById(id);
  return { window, $, requests };
}

const MATCHES = [
  { name: 'Guilliman Blue', paint_type: 'Glaze', paint_color: '#007ac3', difference: 4.01 },
  { name: 'Ahriman Blue', paint_type: 'Layer', paint_color: '#1f8c9c', difference: 9.2 },
];

test('submitting an empty form shows the field errors and sends no request', async () => {
  const { $, requests } = loadPage({ respond: () => jsonResponse(200, MATCHES) });
  $('color-form').requestSubmit();
  await tick();
  assert.equal(requests.length, 0);
  assert.equal($('paint_range_id-feedback').classList.contains('hidden'), false);
  assert.equal($('color-feedback').classList.contains('hidden'), false);
  assert.match($('form-warning').textContent, /Check the form/);
  assert.equal($('form-warning').classList.contains('hidden'), false);
  assert.equal($('result').textContent.trim(), '');
});

test('the form warning goes away once both fields are valid', async () => {
  const { window, $ } = loadPage({ respond: () => jsonResponse(200, MATCHES) });
  $('color-form').requestSubmit();
  await tick();
  $('paint_range_id').value = 'CPS';
  $('paint_range_id').dispatchEvent(new window.Event('change'));
  assert.equal($('form-warning').classList.contains('hidden'), false);
  $('color').value = '#0370b1';
  $('color').dispatchEvent(new window.Event('input'));
  assert.equal($('form-warning').classList.contains('hidden'), true);
});

test('a valid search sends the limit, shows the matches and saves the state', async () => {
  const { window, $, requests } = loadPage({ respond: () => jsonResponse(200, MATCHES) });
  $('paint_range_id').value = 'CPS';
  $('color').value = '0370B1';
  $('color-form').requestSubmit();
  await tick(10);
  assert.deepEqual(requests, [{ paint_range_id: 'CPS', color: '#0370b1', limit: 3 }]);
  assert.match($('result').textContent, /Closest matches/);
  assert.match($('result').textContent, /Guilliman Blue/);
  assert.match($('result').textContent, /Best match/);
  assert.equal(new URL(window.location.href).searchParams.get('color'), '#0370b1');
  assert.deepEqual(JSON.parse(window.localStorage.getItem('color-approximator:last')),
    { range: 'CPS', color: '#0370b1' });
});

test('the copy button keeps its label for the full delay after a second click', async () => {
  const { window, $ } = loadPage({ respond: () => jsonResponse(200, MATCHES) });
  const copied = [];
  Object.defineProperty(window.navigator, 'clipboard', {
    value: { writeText: async text => { copied.push(text); } },
  });
  $('paint_range_id').value = 'CPS';
  $('color').value = '#0370b1';
  $('color-form').requestSubmit();
  await tick(10);
  const button = $('result').querySelector('button[data-copy]');
  button.click();
  await tick(1000);
  button.click();
  await tick(700);
  assert.deepEqual(copied, ['#007ac3', '#007ac3']);
  assert.equal(button.textContent, 'Copied!');
  await tick(900);
  assert.equal(button.textContent, 'Copy');
});

test('an API error message is shown to the user', async () => {
  const { $ } = loadPage({ respond: () => jsonResponse(404, { error: "Unknown paint range 'CPS'" }) });
  $('paint_range_id').value = 'CPS';
  $('color').value = '#0370b1';
  $('color-form').requestSubmit();
  await tick(10);
  assert.match($('result').textContent, /Unknown paint range 'CPS'/);
  assert.equal($('color-form').querySelector('button[type="submit"]').disabled, false);
});

test('a shared link fills the form and runs the search', async () => {
  const { $, requests } = loadPage({
    url: 'https://example.test/?range=VGC&color=%23ff0000',
    respond: () => jsonResponse(200, MATCHES[0]),
  });
  await tick(10);
  assert.equal($('paint_range_id').value, 'VGC');
  assert.equal($('color').value, '#ff0000');
  assert.equal(requests.length, 1);
  assert.match($('result').textContent, /Closest match:/);
});

test('choosing a paint you own fills in its color', async () => {
  const paints = [{ name: 'Abaddon Black', paint_type: 'Base', paint_color: '#231f20' }];
  const { $, requests } = loadPage({ respond: body => jsonResponse(200, body.list_paints ? paints : MATCHES) });
  const source = $('source_range_id');
  assert.ok(source.querySelector('option[value="CPS"]'), 'the source list copies the ranges');
  source.value = 'CPS';
  source.dispatchEvent(new source.ownerDocument.defaultView.Event('change'));
  await tick(10);
  assert.deepEqual(requests[0], { paint_range_id: 'CPS', list_paints: true });
  assert.equal($('source_paint').disabled, false);
  assert.equal($('source_paint_list').querySelector('option').value, 'Abaddon Black (Base)');
  $('source_paint').value = 'abaddon black (base)';
  $('source_paint').dispatchEvent(new source.ownerDocument.defaultView.Event('input'));
  assert.equal($('color').value, '#231f20');
});

test('paint lookup shows the API error message', async () => {
  const { $ } = loadPage({
    respond: () => jsonResponse(400, { error: 'Invalid paint_range_id: expected 2 to 5 uppercase letters or digits' }),
  });
  const source = $('source_range_id');
  source.value = 'CPS';
  source.dispatchEvent(new source.ownerDocument.defaultView.Event('change'));
  await tick(10);
  assert.match($('source-paint-status').textContent, /Could not load the paints: Invalid paint_range_id/);
  assert.equal($('source_paint').disabled, true);
});

test('the paint name hint matches the state of the field', async () => {
  const paints = [{ name: 'Abaddon Black', paint_type: 'Base', paint_color: '#231f20' }];
  const { window, $ } = loadPage({
    respond: body => (body.paint_range_id === 'CPS'
      ? jsonResponse(200, paints)
      : jsonResponse(502, { error: 'Could not fetch paints from the paint provider' })),
  });
  const source = $('source_range_id');
  const input = $('source_paint');
  const pick = async range => {
    source.value = range;
    source.dispatchEvent(new window.Event('change'));
    await tick(10);
  };
  await pick('CPS');
  assert.equal(input.placeholder, 'Start typing a paint name');
  await pick('VGC');
  assert.equal(input.disabled, true);
  assert.equal(input.placeholder, '');
  await pick('');
  assert.equal(input.placeholder, 'Choose a range first');
});

test('picking ranges quickly never fills the paint list twice', async () => {
  const paints = [{ name: 'Abaddon Black', paint_type: 'Base', paint_color: '#231f20' }];
  const { window, $ } = loadPage({
    respond: async () => { await tick(20); return jsonResponse(200, paints); },
  });
  const source = $('source_range_id');
  for (const range of ['CPS', 'VGC', 'CPS']) {
    source.value = range;
    source.dispatchEvent(new window.Event('change'));
  }
  await tick(80);
  assert.equal($('source_paint_list').children.length, 1);
});

test('the lookup status stops naming a paint once the name changes', async () => {
  const paints = [{ name: 'Abaddon Black', paint_type: 'Base', paint_color: '#231f20' }];
  const { window, $ } = loadPage({ respond: () => jsonResponse(200, paints) });
  const source = $('source_range_id');
  source.value = 'CPS';
  source.dispatchEvent(new window.Event('change'));
  await tick(10);
  const input = $('source_paint');
  input.value = 'Abaddon Black';
  input.dispatchEvent(new window.Event('input'));
  assert.match($('source-paint-status').textContent, /Using Abaddon Black \(Base\)/);
  input.value = 'Abaddon Bl';
  input.dispatchEvent(new window.Event('input'));
  assert.equal($('source-paint-status').textContent, '1 paint loaded.');
});

test('a link with only a color keeps the range from the last search', async () => {
  const { $, requests } = loadPage({
    url: 'https://example.test/?color=%23ff0000',
    saved: { range: 'VGC', color: '#000000' },
    respond: () => jsonResponse(200, MATCHES),
  });
  await tick(10);
  assert.equal($('paint_range_id').value, 'VGC');
  assert.equal($('color').value, '#ff0000');
  assert.equal(requests.length, 0, 'only a link with both values runs the search');
});

test('without a link the last search is restored but not run', async () => {
  const { $, requests } = loadPage({
    saved: { range: 'CPS', color: '#0370b1' },
    respond: () => jsonResponse(200, MATCHES),
  });
  await tick(10);
  assert.equal($('paint_range_id').value, 'CPS');
  assert.equal($('color').value, '#0370b1');
  assert.equal(requests.length, 0);
});

test('the Content-Security-Policy allows requests to the API host that app.js uses', () => {
  const appJs = fs.readFileSync(path.join(ROOT, 'assets/js/app.js'), 'utf8');
  const apiUrl = appJs.match(/const API_BASE = '([^']+)'/)[1];
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  const connectSrc = csp.split(';').map(d => d.trim()).find(d => d.startsWith('connect-src'));
  assert.ok(connectSrc.split(/\s+/).includes(new URL(apiUrl).origin), connectSrc);
  assert.match(csp, /script-src 'self'(;|$)/);
});

const RANGES = {
  paint_ranges: [
    { id: 'CPS', brand: 'Citadel', name: 'Citadel Painting System' },
    { id: 'NEW', brand: 'New Brand', name: 'New <b>Range</b>' },
  ],
};

test('the range list from the API replaces the built-in options in both selects', async () => {
  const { window, $ } = loadPage({
    respond: () => jsonResponse(200, MATCHES),
    paintRanges: () => jsonResponse(200, RANGES),
    url: 'https://example.test/?range=CPS&color=%23112233',
  });
  await tick(10);
  for (const id of ['paint_range_id', 'source_range_id']) {
    const labels = [...$(id).querySelectorAll('optgroup')].map(g => g.label);
    assert.deepEqual(labels, ['Citadel', 'New Brand'], id);
    assert.equal($(id).querySelector('option[value=""]').textContent, 'Choose a paint range...');
  }
  assert.equal($('paint_range_id').value, 'CPS');
  const option = $('paint_range_id').querySelector('option[value="NEW"]');
  assert.equal(option.textContent, 'New <b>Range</b>');
  assert.equal(window.document.querySelector('b'), null);
});

test('a range that the API list does not have is not swapped for another range', async () => {
  for (const url of ['https://example.test/', 'https://example.test/?range=VGC']) {
    const { $ } = loadPage({
      respond: () => jsonResponse(200, MATCHES),
      paintRanges: () => jsonResponse(200, RANGES),
      url,
    });
    await tick(10);
    assert.equal($('paint_range_id').value, '', url);
  }
});

test('a failed range request keeps the built-in options', async () => {
  const { $ } = loadPage({ respond: () => jsonResponse(200, MATCHES) });
  await tick(10);
  assert.equal($('paint_range_id').querySelectorAll('option').length, 63);
  assert.equal($('source_range_id').querySelectorAll('option').length, 63);
});

test('a search in several ranges sends one request per range and shows a section for each', async () => {
  const { window, $, requests } = loadPage({
    respond: body => (body.paint_range_id === 'VGC'
      ? jsonResponse(502, { error: 'Could not fetch paints from the paint provider' })
      : jsonResponse(200, MATCHES)),
  });
  $('paint_range_id').value = 'CPS';
  $('add-range').click();
  const extra = $('extra-ranges').querySelector('select');
  assert.equal(window.document.activeElement, extra, 'the new select gets the focus');
  extra.value = 'VGC';
  $('color').value = '#0370b1';
  $('color-form').requestSubmit();
  await tick(10);
  assert.deepEqual(requests.map(r => r.paint_range_id), ['CPS', 'VGC']);
  const headings = [...$('result').querySelectorAll('section h2')].map(h => h.textContent);
  assert.deepEqual(headings, ['Citadel Painting System', 'Game Color']);
  assert.match($('result').textContent, /Could not fetch paints from the paint provider/);
  assert.equal(new URL(window.location.href).searchParams.get('range'), 'CPS,VGC');
});

test('the same range picked twice is searched once', async () => {
  const { $, requests } = loadPage({ respond: () => jsonResponse(200, MATCHES) });
  $('paint_range_id').value = 'CPS';
  $('add-range').click();
  $('extra-ranges').querySelector('select').value = 'CPS';
  $('color').value = '#0370b1';
  $('color-form').requestSubmit();
  await tick(10);
  assert.equal(requests.length, 1);
  assert.match($('result').textContent, /Closest matches:/);
});

test('at most two extra ranges can be added, and removing one shows the button again', () => {
  const { $ } = loadPage({ respond: () => jsonResponse(200, MATCHES) });
  $('add-range').click();
  assert.equal($('add-range').hidden, false);
  const first = $('extra-ranges').querySelector('select');
  assert.ok(first.classList.contains('appearance-none'), 'the extra select looks like the main one');
  assert.ok(first.parentElement.querySelector('svg'), 'the extra select has the same arrow icon');
  $('add-range').click();
  assert.equal($('add-range').hidden, true);
  assert.equal($('extra-ranges').querySelectorAll('select').length, 2);
  $('extra-ranges').querySelector('button').click();
  assert.equal($('extra-ranges').querySelectorAll('select').length, 1);
  assert.equal($('add-range').hidden, false);
});

test('each Remove button names the range of its row', async () => {
  const { window, $ } = loadPage({
    respond: () => jsonResponse(200, MATCHES),
    url: 'https://example.test/?range=CPS,VGC',
  });
  const button = () => $('extra-ranges').querySelector('button');
  assert.equal(button().getAttribute('aria-label'), 'Remove Game Color');
  const select = $('extra-ranges').querySelector('select');
  select.value = '';
  select.dispatchEvent(new window.Event('change', { bubbles: true }));
  assert.equal(button().getAttribute('aria-label'), 'Remove this range');
  select.value = 'VMC';
  select.dispatchEvent(new window.Event('change', { bubbles: true }));
  assert.equal(button().getAttribute('aria-label'), 'Remove Model Color');
});

test('a shared link with several ranges fills the extra selects and runs the search', async () => {
  const { $, requests } = loadPage({
    url: 'https://example.test/?range=CPS%2CVGC&color=%23ff0000',
    respond: () => jsonResponse(200, MATCHES),
  });
  await tick(10);
  assert.equal($('paint_range_id').value, 'CPS');
  assert.equal($('extra-ranges').querySelector('select').value, 'VGC');
  assert.equal(requests.length, 2);
});

test('a shared link to a range that only the API list has runs once that list arrives', async () => {
  const { $, requests } = loadPage({
    url: 'https://example.test/?range=NEW&color=%23ff0000',
    respond: () => jsonResponse(200, MATCHES),
    paintRanges: async () => { await tick(5); return jsonResponse(200, RANGES); },
  });
  await tick(30);
  assert.equal($('paint_range_id').value, 'NEW');
  assert.deepEqual(requests, [{ paint_range_id: 'NEW', color: '#ff0000', limit: 3 }]);
});

test('the vendored vanilla-picker matches the version in package.json', () => {
  const installed = fs.readFileSync(require.resolve('vanilla-picker/dist/vanilla-picker.min.js'), 'utf8');
  const vendored = fs.readFileSync(path.join(ROOT, 'assets/js/vanilla-picker.min.js'), 'utf8');
  assert.ok(installed === vendored, 'run npm run vendor:picker and commit the result');
});
