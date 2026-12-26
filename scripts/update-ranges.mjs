// Writes the fallback paint range options in index.html from GET /paint_ranges.
// Usage: node scripts/update-ranges.mjs [--check]
// With --check it changes nothing and exits with 1 when index.html is out of date.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('..', import.meta.url);
const htmlPath = fileURLToPath(new URL('index.html', root));
const appJs = readFileSync(fileURLToPath(new URL('assets/js/app.js', root)), 'utf8');
const apiBase = appJs.match(/const API_BASE = '([^']+)'/)[1];

const START = '<!-- paint ranges: start -->';
const END = '<!-- paint ranges: end -->';
const INDENT = ' '.repeat(18);

const escape = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function renderRanges(ranges) {
  const groups = new Map();
  for (const { id, brand, name } of ranges) {
    const label = brand || 'Other';
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(`${INDENT}  <option value="${escape(id)}">${escape(name)}</option>`);
  }
  return [...groups].map(([label, options]) => [
    `${INDENT}<optgroup label="${escape(label)}">`, ...options, `${INDENT}</optgroup>`,
  ].join('\n')).join('\n\n');
}

const response = await fetch(`${apiBase}/paint_ranges`, { signal: AbortSignal.timeout(30000) });
if (!response.ok) throw new Error(`GET /paint_ranges answered ${response.status}`);
const { paint_ranges: ranges } = await response.json();
if (!Array.isArray(ranges) || ranges.length === 0) throw new Error('GET /paint_ranges returned no ranges');

const html = readFileSync(htmlPath, 'utf8');
const start = html.indexOf(START);
const end = html.indexOf(END);
if (start < 0 || end < start) throw new Error(`index.html needs the ${START} and ${END} markers`);
const updated = `${html.slice(0, start + START.length)}\n${renderRanges(ranges)}\n${INDENT}${html.slice(end)}`;

if (process.argv.includes('--check')) {
  if (updated !== html) {
    console.error(`The paint ranges in index.html do not match the API (${ranges.length} ranges). Run npm run update:ranges.`);
    process.exit(1);
  }
  console.log(`The paint ranges in index.html match the API (${ranges.length} ranges).`);
} else {
  writeFileSync(htmlPath, updated);
  console.log(`Wrote ${ranges.length} paint ranges to index.html.`);
}
