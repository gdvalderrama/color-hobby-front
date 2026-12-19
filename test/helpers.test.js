const test = require('node:test');
const assert = require('node:assert/strict');
const {
  isHex, normalizeHex, escapeHtml, formatDifference, buildColorCard, buildResults,
} = require('../assets/js/helpers.js');

test('isHex accepts only #RRGGBB', () => {
  assert.equal(isHex('#0370b1'), true);
  assert.equal(isHex('#0370B1'), true);
  assert.equal(isHex('0370b1'), false);
  assert.equal(isHex('#037'), false);
  assert.equal(isHex(undefined), false);
});

test('normalizeHex adds the # and expands shorthand', () => {
  assert.equal(normalizeHex('0370B1'), '#0370b1');
  assert.equal(normalizeHex(' #abc '), '#aabbcc');
  assert.equal(normalizeHex('abc'), '#aabbcc');
  assert.equal(normalizeHex('#0370b1'), '#0370b1');
  assert.equal(normalizeHex('blue'), 'blue');
  assert.equal(normalizeHex(''), '');
});

test('escapeHtml escapes quotes as well as tags', () => {
  assert.equal(escapeHtml(`<a href="x" title='y'>&</a>`),
    '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;');
  assert.equal(escapeHtml(null), '');
});

test('formatDifference rounds numbers and escapes other values', () => {
  assert.equal(formatDifference(4.012327), '4.01');
  assert.equal(formatDifference('<b>'), '&lt;b&gt;');
});

test('buildColorCard shows the paint data', () => {
  const html = buildColorCard({
    name: 'Guilliman Blue', paint_type: 'Glaze', paint_color: '#007ac3', difference: 4.0123,
  });
  assert.match(html, /Guilliman Blue/);
  assert.match(html, /background-color:#007ac3/);
  assert.match(html, /data-copy="#007ac3"/);
  assert.match(html, /4\.01/);
});

test('buildColorCard does not put an invalid color into attributes', () => {
  const html = buildColorCard({ name: 'x', paint_color: '" onmouseover="alert(1)' });
  assert.doesNotMatch(html, /onmouseover="/);
  assert.doesNotMatch(html, /data-copy=/);
  assert.match(html, /background-color:transparent/);
});

test('buildResults handles one result, many results and no results', () => {
  const one = { name: 'A', paint_color: '#000000', difference: 1 };
  assert.match(buildResults(one), /Closest match:/);
  assert.match(buildResults([one, one]), /Closest matches:/);
  assert.match(buildResults([]), /No matching paint found/);
  assert.match(buildResults(null), /No matching paint found/);
});
