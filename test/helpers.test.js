import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isHex, normalizeHex, escapeHtml, formatDifference, describeDifference,
  buildColorCard, buildResults, buildRangeResults, findBestOverall, ownedKey, readRangeResults, paintLabel, findPaintByName, parseState,
} from '../assets/js/app/helpers.js';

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

test('buildColorCard accepts 3-digit hex codes from the API', () => {
  const html = buildColorCard({ name: 'Red', paint_color: '#F00', difference: 1 });
  assert.match(html, /background-color:#ff0000/);
  assert.match(html, /data-copy="#ff0000"/);
});

test('buildResults marks only the first card as the best match', () => {
  const one = { name: 'A', paint_color: '#000000', difference: 1 };
  assert.equal(buildResults([one, one, one]).match(/Best match/g).length, 1);
  assert.doesNotMatch(buildResults(one), /Best match/);
});

test('describeDifference gives a plain reading of the score', () => {
  assert.equal(describeDifference(0.5), 'Looks the same');
  assert.equal(describeDifference(1.5), 'Very close');
  assert.equal(describeDifference(4), 'Close');
  assert.equal(describeDifference(7), 'Noticeably different');
  assert.equal(describeDifference(20), 'Clearly different');
  assert.equal(describeDifference('x'), '');
});

test('findPaintByName ignores case and spaces', () => {
  const paints = [{ name: 'Guilliman Blue' }, { name: 'Abaddon Black' }];
  assert.equal(findPaintByName(paints, ' guilliman blue ').name, 'Guilliman Blue');
  assert.equal(findPaintByName(paints, 'Guilliman'), null);
  assert.equal(findPaintByName(null, 'x'), null);
});

test('paintLabel adds the type so paints with the same name stay apart', () => {
  const paints = [
    { name: 'Abaddon Black', paint_type: 'Base', paint_color: '#231f20' },
    { name: 'Abaddon Black', paint_type: 'Air', paint_color: '#000000' },
  ];
  assert.equal(paintLabel(paints[1]), 'Abaddon Black (Air)');
  assert.equal(paintLabel({ name: 'Plain' }), 'Plain');
  assert.equal(findPaintByName(paints, 'abaddon black (air)').paint_color, '#000000');
  assert.equal(findPaintByName(paints, 'Abaddon Black').paint_type, 'Base');
});

test('parseState reads URL parameters and saved objects and drops bad values', () => {
  assert.deepEqual(parseState(new URLSearchParams('range=cps&color=%230370B1')),
    { ranges: ['CPS'], color: '#0370b1' });
  assert.deepEqual(parseState({ range: 'VGC', color: 'abc' }), { ranges: ['VGC'], color: '#aabbcc' });
  assert.deepEqual(parseState({ range: '<script>', color: 'blue' }), { ranges: [], color: '' });
  assert.deepEqual(parseState(null), { ranges: [], color: '' });
});

test('parseState reads several ranges, drops repeats and keeps at most three', () => {
  assert.deepEqual(parseState(new URLSearchParams('range=CPS,vgc,CPS,<b>,APW,MPA')).ranges,
    ['CPS', 'VGC', 'APW']);
});

test('buildRangeResults shows one section per range, with errors in their own section', () => {
  const html = buildRangeResults([
    { name: 'Citadel <Painting> System', ok: true, data: [{ name: 'A', paint_color: '#000000', difference: 1 }] },
    { name: 'Game Color', ok: false, message: 'Could not fetch paints' },
    { name: 'Pro Acryl', ok: true, data: [] },
  ], '#0370b1');
  assert.equal(html.match(/<section>/g).length, 3);
  assert.match(html, /Citadel &lt;Painting&gt; System/);
  assert.match(html, /role="alert">Could not fetch paints/);
  assert.match(html, /No matching paint found/);
  assert.equal(html.match(/Your color:/g).length, 1);
});

test('findBestOverall picks the lowest difference over the ranges that answered', () => {
  const sections = [
    { name: 'Citadel', ok: true, data: [{ name: 'A', difference: 3.2 }, { name: 'B', difference: 5 }] },
    { name: 'Game Color', ok: false, message: 'Down' },
    { name: 'Pro Acryl', ok: true, data: [{ name: 'C', difference: 1.4 }, { name: 'D', difference: 'n/a' }] },
  ];
  const best = findBestOverall(sections);
  assert.equal(best.paint.name, 'C');
  assert.equal(best.range, 'Pro Acryl');
  assert.equal(findBestOverall([{ name: 'X', ok: true, data: [] }]), null);
});

test('buildRangeResults names the closest paint over all ranges, escaped', () => {
  const html = buildRangeResults([
    { name: 'Citadel', ok: true, data: [{ name: 'A', paint_color: '#000000', difference: 3.2 }] },
    { name: 'Pro <Acryl>', ok: true, data: [{ name: 'C <b>', paint_color: '#111111', difference: 1.4 }] },
  ]);
  assert.match(html, /Closest over all ranges: <strong[^>]*>C &lt;b&gt;<\/strong>\s*from Pro &lt;Acryl&gt; \(1\.40, very close\)/);
  assert.doesNotMatch(buildRangeResults([{ name: 'X', ok: true, data: [] }]), /Closest over all ranges/);
});

test('buildColorCard leaves out the type line when the API sends no type', () => {
  assert.doesNotMatch(buildColorCard({ name: 'A', paint_color: '#000000', paint_type: null }), /Type:/);
  assert.match(buildColorCard({ name: 'A', paint_color: '#000000', paint_type: 'Base' }), /Type: <\/span>Base/);
});

test('buildResults explains the difference score in visible text', () => {
  assert.match(buildResults({ name: 'A', paint_color: '#000000', difference: 1 }), /CIEDE2000/);
  assert.doesNotMatch(buildResults({ name: 'A', paint_color: '#000000', difference: 1 }), /<abbr/);
});

test('buildResults shows the searched color next to each paint', () => {
  const html = buildResults([{ name: 'A', paint_color: '#000000', difference: 1 }], '#0370B1');
  assert.match(html, /Your color:/);
  assert.match(html, /#0370b1/);
  assert.match(html, /style="background-color:#0370b1"><\/div>\s*<div class="flex-1" style="background-color:#000000"/);
  assert.match(html, /your color on the left/);
});

test('buildResults leaves out the searched color when it is not a valid hex', () => {
  const html = buildResults({ name: 'A', paint_color: '#000000', difference: 1 }, '" onload="x');
  assert.doesNotMatch(html, /Your color/);
  assert.doesNotMatch(html, /onload/);
});

test('ownedKey joins the range, the name and the type', () => {
  assert.equal(ownedKey('CPS', { name: ' Abaddon Black ', paint_type: 'Base' }), 'CPS|Abaddon Black|Base');
  assert.equal(ownedKey('VGC', { name: 'Black' }), 'VGC|Black|');
});

test('a card has a star button and an Owned badge only when it knows the range', () => {
  const paint = { name: 'Abaddon "Black"', paint_type: 'Base', paint_color: '#231f20', difference: 1 };
  assert.doesNotMatch(buildColorCard(paint), /data-own=/);
  const notOwned = buildColorCard(paint, 0, '', { rangeId: 'CPS', isOwned: () => false });
  assert.match(notOwned, /data-own="CPS\|Abaddon &quot;Black&quot;\|Base" aria-pressed="false" aria-label="I own Abaddon &quot;Black&quot;"/);
  assert.match(notOwned, /class="hidden [^"]*">Owned</);
  const owned = buildColorCard(paint, 0, '', { rangeId: 'CPS', isOwned: key => key === 'CPS|Abaddon "Black"|Base' });
  assert.match(owned, /aria-pressed="true"/);
  assert.match(owned, /data-owned-badge class="text-xs/);
});

test('buildRangeResults asks about owned paints with the range of each section', () => {
  const asked = [];
  buildRangeResults([
    { id: 'CPS', name: 'Citadel', ok: true, data: [{ name: 'A', paint_color: '#000000', difference: 1 }] },
    { id: 'VGC', name: 'Game Color', ok: true, data: [{ name: 'A', paint_color: '#000000', difference: 2 }] },
  ], '', key => { asked.push(key); return false; });
  assert.deepEqual(asked, ['CPS|A|', 'VGC|A|']);
});

test('readRangeResults gives one section per range, in the order of the search', () => {
  const answer = { results: [
    { paint_range_id: 'XYZ', status: 404, error: "Unknown paint range 'XYZ'" },
    { paint_range_id: 'cps', matches: [{ name: 'A' }] },
  ] };
  assert.deepEqual(readRangeResults(answer, ['CPS', 'XYZ', 'VGC']), [
    { id: 'CPS', ok: true, data: [{ name: 'A' }] },
    { id: 'XYZ', ok: false, message: "Unknown paint range 'XYZ'" },
    { id: 'VGC', ok: false, message: 'The server sent no result for this range.' },
  ]);
});

test('readRangeResults returns null for an answer without results', () => {
  assert.equal(readRangeResults([{ name: 'A' }], ['CPS']), null);
  assert.equal(readRangeResults(null, ['CPS']), null);
});

test('buildRangeResults marks the closest paint over all ranges as the best match', () => {
  const html = buildRangeResults([
    { id: 'CPS', name: 'Citadel', ok: true, data: [
      { name: 'A', paint_color: '#000000', difference: 3.2 },
      { name: 'B', paint_color: '#000000', difference: 5 },
    ] },
    { id: 'MPA', name: 'Pro Acryl', ok: true, data: [
      { name: 'C', paint_color: '#111111', difference: 1.4 },
      { name: 'D', paint_color: '#111111', difference: 2 },
    ] },
  ]);
  const [citadel, proAcryl] = html.split('<section>').slice(1);
  assert.equal(proAcryl.match(/Best match/g).length, 1);
  assert.doesNotMatch(proAcryl, /Best in this range/);
  assert.doesNotMatch(citadel, /Best match/);
  assert.equal(citadel.match(/Best in this range/g).length, 1);
  // Only the overall best card has the blue border.
  assert.equal(html.match(/border-blue-300/g).length, 1);
});

test('buildRangeResults marks no overall best when no paint has a numeric difference', () => {
  const html = buildRangeResults([
    { id: 'CPS', name: 'Citadel', ok: true, data: [{ name: 'A', paint_color: '#000000', difference: 'n/a' }] },
  ]);
  assert.doesNotMatch(html, /Best match/);
  assert.match(html, /Best in this range/);
});

test('differenceTone follows the steps of describeDifference', async () => {
  const { differenceTone } = await import('../assets/js/app/helpers.js');
  assert.deepEqual([0.5, 1.9, 2, 4.99, 5, 9.99, 10, 40].map(differenceTone),
    ['green', 'green', 'yellow', 'yellow', 'orange', 'orange', 'red', 'red']);
  assert.equal(differenceTone('n/a'), '');
});

test('a card shows the difference as a chip with its reading', () => {
  const html = buildColorCard({ name: 'A', paint_color: '#000000', difference: 4.12 });
  assert.match(html, /data-difference="yellow"/);
  assert.match(html, /<span class="sr-only">Difference: <\/span>4\.12 · Close/);
});

test('a comparison sets the number of columns for the wide layout', () => {
  const section = id => ({ id, name: id, ok: true, data: [{ name: 'P', paint_color: '#111111', difference: 1 }] });
  assert.match(buildRangeResults([section('A'), section('B')]), /data-columns="2"[\s\S]*lg:grid-cols-2/);
  assert.match(buildRangeResults([section('A'), section('B'), section('C')]), /data-columns="3"[\s\S]*lg:grid-cols-3/);
});

test('keepOwned keeps the owned paints of each range, at most three', async () => {
  const { keepOwned, ownedKey } = await import('../assets/js/app/helpers.js');
  const paints = n => Array.from({ length: n }, (_, i) => ({ name: `P${i}`, paint_type: 'Base', paint_color: '#111111', difference: i }));
  const owned = new Set(['A|P1|Base', 'A|P4|Base', 'A|P5|Base', 'A|P9|Base']);
  const sections = [
    { id: 'A', ok: true, data: paints(10) },
    { id: 'B', ok: true, data: paints(10) },
    { id: 'C', ok: false, message: 'Broken' },
  ];
  const [a, b, c] = keepOwned(sections, key => owned.has(key));
  assert.deepEqual(a.data.map(p => p.name), ['P1', 'P4', 'P5']);
  assert.equal(a.emptyText, undefined);
  assert.deepEqual(b.data, []);
  assert.match(b.emptyText, /None of the 10 closest paints in this range is marked as owned/);
  assert.equal(c, sections[2]);
  assert.equal(ownedKey('A', paints(2)[1]), 'A|P1|Base');
});

test('filterPaints puts names that start with the text first', async () => {
  const { filterPaints } = await import('../assets/js/app/helpers.js');
  const paints = ['Mephiston Red', 'Evil Sunz Scarlet', 'Red Gore', 'Wild Rider Red', 'Khorne Red'].map(name => ({ name, paint_type: 'Layer' }));
  assert.deepEqual(filterPaints(paints, 'red').map(p => p.name), ['Red Gore', 'Mephiston Red', 'Wild Rider Red', 'Khorne Red']);
  assert.deepEqual(filterPaints(paints, '  SCAR ').map(p => p.name), ['Evil Sunz Scarlet']);
  assert.deepEqual(filterPaints(paints, '(layer)').length, 5);
  assert.deepEqual(filterPaints(paints, '', 2).map(p => p.name), ['Mephiston Red', 'Evil Sunz Scarlet']);
  assert.deepEqual(filterPaints(null, 'x'), []);
});

test('mergeBrandSection keeps the closest paints of all ranges, without repeats', async () => {
  const { mergeBrandSection } = await import('../assets/js/app/helpers.js');
  const paint = (name, difference, color = '#111111') => ({ name, paint_type: 'Base', paint_color: color, difference });
  const merged = mergeBrandSection('@B', 'All B ranges', [
    { id: 'R1', name: 'Range 1', ok: true, data: [paint('A', 5), paint('Same', 3)] },
    { id: 'R2', name: 'Range 2', ok: true, data: [paint('same', 4), paint('C', 1)] },
    { id: 'R3', ok: false, message: 'Broken' },
  ], 3);
  assert.equal(merged.ok, true);
  assert.deepEqual(merged.data.map(p => [p.name, p.range_id, p.range_name]),
    [['C', 'R2', 'Range 2'], ['Same', 'R1', 'Range 1'], ['A', 'R1', 'Range 1']]);
  const failed = mergeBrandSection('@B', 'All B ranges', [{ id: 'R1', ok: false, message: 'Broken' }]);
  assert.deepEqual(failed, { id: '@B', name: 'All B ranges', ok: false, message: 'Broken' });
});

test('parseState accepts a brand and keeps its case', async () => {
  const { parseState } = await import('../assets/js/app/helpers.js');
  const state = parseState(new URLSearchParams('range=@AK Interactive,cps,@<script>&color=%230370b1'));
  assert.deepEqual(state.ranges, ['@AK Interactive', 'CPS']);
});

test('chunk splits a list into parts of the given size', async () => {
  const { chunk } = await import('../assets/js/app/helpers.js');
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(chunk([], 10), []);
});

test('addRecentColor puts the new color first, without repeats, at most six', async () => {
  const { addRecentColor } = await import('../assets/js/app/helpers.js');
  assert.deepEqual(addRecentColor(['#111111', '#222222'], '#222222'), ['#222222', '#111111']);
  assert.deepEqual(addRecentColor(['#111111'], 'ABC'), ['#aabbcc', '#111111']);
  assert.deepEqual(addRecentColor(['#111111', 'nope', 42, '#111111'], null), ['#111111']);
  const many = Array.from({ length: 6 }, (_, i) => `#00000${i}`);
  assert.deepEqual(addRecentColor(many, '#ffffff'), ['#ffffff', ...many.slice(0, 5)]);
  assert.deepEqual(addRecentColor('not a list', '#123456'), ['#123456']);
});
