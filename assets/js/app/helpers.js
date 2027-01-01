// Pure helpers for the other modules. They have no DOM access, so the unit
// tests in test/ run them in Node.


const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const RANGE_ID_RE = /^[A-Z0-9]{2,5}$/;
// A whole brand in a range select, the URL and the saved search: "@" and the
// brand name, for example "@AK Interactive".
const BRAND_PREFIX = '@';
const BRAND_RE = /^@[\p{L}\p{N} .&'-]{1,40}$/u;
// How many ranges one request to the API can name.
export const API_RANGE_LIMIT = 10;

export function isBrandToken(value) {
  return BRAND_RE.test(String(value ?? ''));
}

export function brandToken(brand) {
  return `${BRAND_PREFIX}${brand}`;
}

export function brandOf(token) {
  return isBrandToken(token) ? token.slice(BRAND_PREFIX.length) : '';
}

// Splits a list into parts of at most size items.
export function chunk(list, size) {
  const parts = [];
  for (let i = 0; i < list.length; i += size) parts.push(list.slice(i, i + size));
  return parts;
}
// How many paint ranges one search can compare.
export const MAX_RANGES = 3;
// How many matches a range shows, and how many the API can send (its limit).
export const MATCH_LIMIT = 3;
export const API_MATCH_LIMIT = 10;

export function isHex(value) {
  return HEX_RE.test(String(value ?? ''));
}

// Accepts "#abc", "abc", "aabbcc" or "#aabbcc" and returns "#aabbcc".
// Returns the trimmed input unchanged when it is not a hex color.
export function normalizeHex(value) {
  let v = String(value ?? '').trim();
  if (/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(v)) v = `#${v}`;
  if (/^#[0-9a-fA-F]{3}$/.test(v)) {
    v = `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  }
  return isHex(v) ? v.toLowerCase() : v;
}

// Escapes text for use in HTML element content and quoted attributes.
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatDifference(value) {
  return typeof value === 'number' ? value.toFixed(2) : escapeHtml(value);
}

// The steps of a CIEDE2000 difference (the backend's metric): the upper
// limit, the plain-language reading and the color of the chip on a card.
const DIFFERENCE_LEVELS = [
  { below: 1, text: 'Looks the same', tone: 'green' },
  { below: 2, text: 'Very close', tone: 'green' },
  { below: 5, text: 'Close', tone: 'yellow' },
  { below: 10, text: 'Noticeably different', tone: 'orange' },
  { below: Infinity, text: 'Clearly different', tone: 'red' },
];

function differenceLevel(value) {
  if (typeof value !== 'number') return null;
  return DIFFERENCE_LEVELS.find(level => value < level.below);
}

// Plain-language reading of a CIEDE2000 difference.
export function describeDifference(value) {
  return differenceLevel(value)?.text ?? '';
}

// green, yellow, orange or red for a numeric difference, else ''.
export function differenceTone(value) {
  return differenceLevel(value)?.tone ?? '';
}

// Full class names, so that Tailwind finds them in this file.
const TONE_CLASSES = {
  green: 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200',
  yellow: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-200',
  orange: 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200',
  red: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200',
  '': 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200',
};

// The difference as a colored chip, for example "4.12 · Close".
function buildDifferenceChip(value) {
  const tone = differenceTone(value);
  const hint = describeDifference(value);
  return `<span data-difference="${tone}" class="inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]}">
        <span class="sr-only">Difference: </span>${formatDifference(value)}${hint ? ` · ${hint}` : ''}</span>`;
}

// The key that the list of owned paints stores for a paint of a range.
export function ownedKey(rangeId, paint) {
  const name = String(paint?.name ?? '').trim();
  const type = String(paint?.paint_type ?? '').trim();
  return `${rangeId}|${name}|${type}`;
}

// The star button that marks a paint as owned. Only the pressed state changes
// when it is clicked, so the look comes from aria-pressed.
function buildOwnButton(key, name, owned) {
  return `<button type="button" data-own="${escapeHtml(key)}" aria-pressed="${owned}" aria-label="I own ${escapeHtml(name)}"
        title="Mark as a paint you own"
        class="shrink-0 self-start -mt-2 -mr-2 p-2 text-2xl leading-none text-gray-500 dark:text-gray-400 hover:text-amber-600 dark:hover:text-amber-400 aria-pressed:text-amber-600 dark:aria-pressed:text-amber-400">${owned ? '★' : '☆'}</button>`;
}

// rank is the position in a list of several matches, or -1 for a single match.
// inputHex is the color the user searched for; when valid, the swatch shows it
// on the left half so the two colors can be compared side by side.
// ownership is { rangeId, isOwned(key) }; without a rangeId the card has no
// star button.
// best is 'overall' for the closest paint of the search (a blue border and a
// "Best match" badge), 'range' for the closest paint of one range in a
// comparison (a "Best in this range" badge), or '' for none. By default the
// first of several matches is the closest overall.
export function buildColorCard(color, rank = -1, inputHex = '', ownership = {}, best = rank === 0 ? 'overall' : '') {
  // A paint of a brand section carries its own range (see mergeBrandSection).
  const rangeId = color.range_id || ownership.rangeId || '';
  const { isOwned = () => false } = ownership;
  const key = rangeId ? ownedKey(rangeId, color) : '';
  const owned = key ? isOwned(key) : false;
  const yours = isHex(inputHex) ? inputHex.toLowerCase() : '';
  // The API can return 3-digit hex codes. Only a valid hex goes into attributes.
  const normalized = normalizeHex(color.paint_color);
  const hex = isHex(normalized) ? normalized : '';
  const hexText = escapeHtml(hex || color.paint_color);
  const copyButton = hex
    ? `<button type="button" data-copy="${hex}" aria-label="Copy hex code ${hex}"
          class="text-xs px-2 py-1 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 border border-gray-300 dark:border-gray-600 rounded-sm transition duration-150">Copy</button>`
    : '';
  const bestText = { overall: 'Best match', range: 'Best in this range' }[best];
  const bestBadge = bestText
    ? `<span class="text-xs font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">${bestText}</span>`
    : '';
  const ownedBadge = key
    ? `<span data-owned-badge class="${owned ? '' : 'hidden '}text-xs font-semibold uppercase tracking-wide text-green-700 dark:text-green-300">Owned</span>`
    : '';
  const badges = bestBadge || ownedBadge ? `<p class="flex flex-wrap gap-x-2">${bestBadge}${ownedBadge}</p>` : '';
  const type = String(color.paint_type ?? '').trim();
  const typeTag = type
    ? `<span class="text-xs px-1.5 py-0.5 rounded-sm bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200"><span class="sr-only">Type: </span>${escapeHtml(type)}</span>`
    : '';
  return `
  <div data-card class="flex items-center gap-3 sm:gap-4 bg-white dark:bg-gray-900 border ${best === 'overall' ? 'border-blue-300 dark:border-blue-500' : 'border-gray-200 dark:border-gray-600'} rounded-lg p-3 shadow-xs">
    <div data-swatch class="shrink-0 flex w-18 h-18 sm:w-20 sm:h-20 overflow-hidden rounded-lg border border-gray-300 dark:border-gray-600 shadow-inner" aria-hidden="true">
      ${yours ? `<div class="w-1/2" style="background-color:${yours}"></div>` : ''}
      <div class="flex-1" style="background-color:${hex || 'transparent'}"></div>
    </div>
    <div class="flex-1 min-w-0 space-y-1">
      ${badges}
      <p class="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span class="font-semibold text-gray-800 dark:text-gray-100 wrap-break-word">${escapeHtml(color.name)}</span>
        ${typeTag}
      </p>
      ${color.range_name ? `<p class="text-xs text-gray-600 dark:text-gray-300">${escapeHtml(color.range_name)}</p>` : ''}
      <p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-gray-600 dark:text-gray-300">
        <span class="sr-only">Hex: </span><span class="font-mono font-medium">${hexText}</span>
        ${copyButton}
        ${buildDifferenceChip(color.difference)}
      </p>
    </div>
    ${key ? buildOwnButton(key, String(color.name ?? ''), owned) : ''}
  </div>`;
}

// A line with the searched color, shown above the matches.
function buildInputColor(inputHex) {
  if (!isHex(inputHex)) return '';
  const hex = inputHex.toLowerCase();
  return `<p class="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200 mb-3">
    Your color:
    <span class="inline-block w-6 h-6 rounded-sm border border-gray-300 dark:border-gray-600" style="background-color:${hex}" aria-hidden="true"></span>
    <span class="font-mono font-medium">${hex}</span>
    <button type="button" data-copy-link
      class="ml-auto min-h-9 text-xs px-3 py-1 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 border border-gray-300 dark:border-gray-600 rounded-sm transition duration-150">Copy link</button>
  </p>`;
}

function toColorList(data) {
  return (Array.isArray(data) ? data : [data]).filter(c => c && typeof c === 'object');
}

// bestPaint is the closest paint over all ranges of a comparison. Without it
// (a search in one range) the first of several cards is the best match.
function buildCards(colors, inputHex, ownership, bestPaint) {
  const cards = colors.map((c, i) => {
    const rank = colors.length > 1 ? i : -1;
    if (bestPaint === undefined) return buildColorCard(c, rank, inputHex, ownership);
    const best = c === bestPaint ? 'overall' : (i === 0 ? 'range' : '');
    return buildColorCard(c, rank, inputHex, ownership, best);
  });
  return `<div class="space-y-3">${cards.join('')}</div>`;
}

function buildNotice(text) {
  return `<div class="bg-gray-100 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 px-4 py-3 rounded-sm">${escapeHtml(text)}</div>`;
}

function buildFootnote(inputHex, withStars) {
  return `<p class="text-xs text-gray-600 dark:text-gray-300 mt-3">${isHex(inputHex) ? 'Each swatch shows your color on the left and the paint on the right. ' : ''}The number is the CIEDE2000 color difference. Lower is closer; under 2 is hard to tell apart by eye.${withStars ? ' Use the star to mark the paints you own; later results show them as Owned. The list stays in this browser.' : ''}</p>`;
}

// ownership is { rangeId, isOwned(key) }, as for buildColorCard.
export function buildResults(data, inputHex = '', ownership = {}) {
  const colors = toColorList(data);
  if (colors.length === 0) return buildNotice(ownership.emptyText || 'No matching paint found in this range.');
  return `<div class="transition-opacity duration-150">
    ${buildInputColor(inputHex)}
    <h2 class="text-gray-700 dark:text-gray-200 font-semibold mb-3">Closest match${colors.length > 1 ? 'es' : ''}:</h2>
    ${buildCards(colors, inputHex, ownership)}
    ${buildFootnote(inputHex, Boolean(ownership.rangeId))}
  </div>`;
}

// The paint with the lowest difference over all ranges that answered, as
// { paint, range }, or null when no paint has a numeric difference.
export function findBestOverall(sections) {
  let best = null;
  for (const section of sections) {
    if (!section.ok) continue;
    for (const paint of toColorList(section.data)) {
      if (typeof paint.difference !== 'number') continue;
      if (!best || paint.difference < best.paint.difference) best = { paint, range: paint.range_name || section.name };
    }
  }
  return best;
}

function buildBestOverall(best) {
  if (!best) return '';
  const hint = describeDifference(best.paint.difference);
  return `<p class="text-sm text-gray-700 dark:text-gray-200 mb-4">
    Closest over all ranges: <strong class="font-semibold">${escapeHtml(best.paint.name)}</strong>
    from ${escapeHtml(best.range)} (${formatDifference(best.paint.difference)}${hint ? `, ${hint.toLowerCase()}` : ''}).
  </p>`;
}

// Results for a search in several ranges. Each section is
// { id, name, ok, data } or { id, name, ok: false, message } for a failed
// request. isOwned(key) says if a paint is in the list of owned paints.
export function buildRangeResults(sections, inputHex = '', isOwned = () => false) {
  const best = findBestOverall(sections);
  const parts = sections.map(section => {
    const heading = `<h2 class="text-gray-700 dark:text-gray-200 font-semibold mb-3">${escapeHtml(section.name)}</h2>`;
    if (!section.ok) {
      return `<section>${heading}<div class="bg-red-100 dark:bg-red-950 border border-red-400 dark:border-red-800 text-red-700 dark:text-red-200 px-4 py-3 rounded-sm" role="alert">${escapeHtml(section.message || 'Something went wrong.')}</div></section>`;
    }
    const colors = toColorList(section.data);
    const body = colors.length ? buildCards(colors, inputHex, { rangeId: section.id, isOwned }, best?.paint ?? null) : buildNotice(section.emptyText || 'No matching paint found in this range.');
    return `<section>${heading}${body}</section>`;
  });
  // Two or three ranges sit side by side on a wide screen. index.html widens
  // the page for three columns (see data-columns there).
  const columns = Math.min(sections.length, 3);
  const grid = { 1: '', 2: 'lg:grid-cols-2', 3: 'lg:grid-cols-3' }[columns];
  return `<div class="transition-opacity duration-150" data-columns="${columns}">
    ${buildInputColor(inputHex)}
    ${buildBestOverall(best)}
    <div class="grid gap-6 ${grid}">${parts.join('')}</div>
    ${buildFootnote(inputHex, sections.some(section => section.id))}
  </div>`;
}

// How many colors the recent colors row keeps: six and the Clear button fit
// on one line of a 412px phone screen.
export const RECENT_LIMIT = 6;

// The list of recent colors with hex first: valid, lower case, no repeats,
// at most limit colors. Invalid entries of the old list are dropped.
export function addRecentColor(list, hex, limit = RECENT_LIMIT) {
  const clean = (Array.isArray(list) ? list : []).map(normalizeHex).filter(isHex);
  const value = normalizeHex(hex);
  const next = isHex(value) ? [value, ...clean.filter(c => c !== value)] : clean;
  return [...new Set(next)].slice(0, limit);
}

// Keeps the paints of each section that isOwned(key) accepts, at most limit
// of them. A section with none gets emptyText for its notice.
export function keepOwned(sections, isOwned, limit = MATCH_LIMIT) {
  return sections.map(section => {
    if (!section.ok) return section;
    const data = toColorList(section.data).filter(paint => isOwned(ownedKey(paint.range_id || section.id, paint))).slice(0, limit);
    return data.length ? { ...section, data } : { ...section, data, emptyText: `None of the ${API_MATCH_LIMIT} closest paints in this range is marked as owned.` };
  });
}

// One section for a whole brand, from the sections of its ranges. Each paint
// gets range_id and range_name, the closest come first, a paint with the same
// name and color as a closer one is dropped (as skip_duplicates does within
// one request), and limit paints stay. parts are { id, name, ok, data } or
// { id, ok: false, message }.
export function mergeBrandSection(token, name, parts, limit = Infinity) {
  const answered = parts.filter(part => part.ok);
  if (answered.length === 0) {
    return { id: token, name, ok: false, message: parts[0]?.message || 'Something went wrong.' };
  }
  const paints = answered.flatMap(part => toColorList(part.data).map(paint => ({ ...paint, range_id: part.id, range_name: part.name })));
  const value = paint => (typeof paint.difference === 'number' ? paint.difference : Infinity);
  paints.sort((a, b) => value(a) - value(b));
  const seen = new Set();
  const data = [];
  for (const paint of paints) {
    const key = `${String(paint.name ?? '').trim().toLowerCase()}|${normalizeHex(paint.paint_color)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    data.push(paint);
  }
  return { id: token, name, ok: true, data: data.slice(0, limit) };
}

// Reads the answer to a search with paint_range_ids:
// { results: [{ paint_range_id, matches } or { paint_range_id, status, error }] }.
// Returns one section per range in ranges, in that order, as
// { id, ok: true, data } or { id, ok: false, message }, or null when the
// answer does not have that shape.
export function readRangeResults(answer, ranges) {
  const results = answer?.results;
  if (!Array.isArray(results)) return null;
  const byId = new Map();
  for (const result of results) {
    if (typeof result?.paint_range_id === 'string') byId.set(result.paint_range_id.toUpperCase(), result);
  }
  return ranges.map(id => {
    const result = byId.get(id.toUpperCase());
    if (Array.isArray(result?.matches)) return { id, ok: true, data: result.matches };
    const message = typeof result?.error === 'string' ? result.error : 'The server sent no result for this range.';
    return { id, ok: false, message };
  });
}

// The text shown for a paint in the name list. A range can have the same
// name more than once (for example a Base and an Air version), so add the type.
export function paintLabel(paint) {
  const name = String(paint?.name ?? '').trim();
  const type = String(paint?.paint_type ?? '').trim();
  return type ? `${name} (${type})` : name;
}

// The paints whose label contains text (any case), the ones that start with
// it first, at most max of them. Empty text gives the first max paints.
export function filterPaints(paints, text, max = 50) {
  const list = Array.isArray(paints) ? paints : [];
  const wanted = String(text ?? '').trim().toLowerCase();
  if (!wanted) return list.slice(0, max);
  const starts = [];
  const contains = [];
  for (const paint of list) {
    const label = paintLabel(paint).toLowerCase();
    if (label.startsWith(wanted)) starts.push(paint);
    else if (label.includes(wanted)) contains.push(paint);
  }
  return [...starts, ...contains].slice(0, max);
}

// Finds a paint by its label or its plain name, ignoring case and surrounding spaces.
export function findPaintByName(paints, text) {
  const wanted = String(text ?? '').trim().toLowerCase();
  if (!wanted || !Array.isArray(paints)) return null;
  const same = value => value.toLowerCase() === wanted;
  return paints.find(p => same(paintLabel(p)))
    || paints.find(p => same(String(p?.name ?? '').trim()))
    || null;
}

// Reads the ranges and color from URL parameters (for shared links) or a
// saved object (from localStorage). range holds one range ID or several
// separated by commas. Invalid values and repeats are dropped.
export function parseState(source) {
  const get = key => (typeof source?.get === 'function' ? source.get(key) : source?.[key]);
  const ranges = [];
  for (const part of String(get('range') ?? '').split(',')) {
    const trimmed = part.trim();
    // A brand keeps its case; a range id is upper case.
    const id = isBrandToken(trimmed) ? trimmed : trimmed.toUpperCase();
    const valid = RANGE_ID_RE.test(id) || isBrandToken(id);
    if (valid && !ranges.includes(id) && ranges.length < MAX_RANGES) ranges.push(id);
  }
  const color = normalizeHex(get('color'));
  return { ranges, color: isHex(color) ? color : '' };
}
