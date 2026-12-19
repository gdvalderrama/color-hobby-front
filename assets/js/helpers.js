// Pure helpers used by app.js. They have no DOM access so they can run
// in Node for the unit tests in test/.
(function (root) {
  const HEX_RE = /^#[0-9a-fA-F]{6}$/;
  const RANGE_ID_RE = /^[A-Z0-9]{2,5}$/;

  function isHex(value) {
    return HEX_RE.test(String(value ?? ''));
  }

  // Accepts "#abc", "abc", "aabbcc" or "#aabbcc" and returns "#aabbcc".
  // Returns the trimmed input unchanged when it is not a hex color.
  function normalizeHex(value) {
    let v = String(value ?? '').trim();
    if (/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(v)) v = `#${v}`;
    if (/^#[0-9a-fA-F]{3}$/.test(v)) {
      v = `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
    }
    return isHex(v) ? v.toLowerCase() : v;
  }

  // Escapes text for use in HTML element content and quoted attributes.
  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDifference(value) {
    return typeof value === 'number' ? value.toFixed(2) : escapeHtml(value);
  }

  // Plain-language reading of a CIEDE2000 difference (the backend's metric).
  function describeDifference(value) {
    if (typeof value !== 'number') return '';
    if (value < 1) return 'Looks the same';
    if (value < 2) return 'Very close';
    if (value < 5) return 'Close';
    if (value < 10) return 'Noticeably different';
    return 'Clearly different';
  }

  // rank is the position in a list of several matches, or -1 for a single match.
  function buildColorCard(color, rank = -1) {
    // The API can return 3-digit hex codes. Only a valid hex goes into attributes.
    const normalized = normalizeHex(color.paint_color);
    const hex = isHex(normalized) ? normalized : '';
    const hexText = escapeHtml(hex || color.paint_color);
    const copyButton = hex
      ? `<button type="button" data-copy="${hex}" aria-label="Copy hex code ${hex}"
            class="text-xs px-2 py-1 bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded-sm transition duration-150">Copy</button>`
      : '';
    const badge = rank === 0
      ? '<span class="text-xs font-semibold uppercase tracking-wide text-blue-700">Best match</span>'
      : '';
    const hint = describeDifference(color.difference);
    const type = String(color.paint_type ?? '').trim();
    const typeLine = type ? `<p class="text-sm text-gray-600">Type: ${escapeHtml(type)}</p>` : '';
    return `
    <div class="flex items-center gap-4 bg-white border ${rank === 0 ? 'border-blue-300' : 'border-gray-200'} rounded-lg p-4 shadow-xs">
      <div class="shrink-0 w-16 h-16 rounded-lg border border-gray-300 shadow-inner" style="background-color:${hex || 'transparent'}" aria-hidden="true"></div>
      <div class="flex-1 min-w-0">
        ${badge}
        <p class="font-semibold text-gray-800 wrap-break-word">${escapeHtml(color.name)}</p>
        ${typeLine}
        <p class="text-sm text-gray-600 flex items-center gap-2">
          Hex: <span class="font-mono font-medium">${hexText}</span>
          ${copyButton}
        </p>
        <p class="text-sm text-gray-600">
          Difference:
          <span class="font-medium">${formatDifference(color.difference)}</span>${hint ? ` (${hint})` : ''}
        </p>
      </div>
    </div>`;
  }

  function buildResults(data) {
    const colors = (Array.isArray(data) ? data : [data]).filter(c => c && typeof c === 'object');
    if (colors.length === 0) {
      return `<div class="bg-gray-100 border border-gray-300 text-gray-700 px-4 py-3 rounded-sm">
      No matching paint found in this range.
    </div>`;
    }
    return `<div class="transition-opacity duration-300">
      <h2 class="text-gray-700 font-semibold mb-3">Closest match${colors.length > 1 ? 'es' : ''}:</h2>
      <div class="space-y-3">${colors.map((c, i) => buildColorCard(c, colors.length > 1 ? i : -1)).join('')}</div>
      <p class="text-xs text-gray-600 mt-3">The difference is the CIEDE2000 color difference. Lower is closer; under 2 is hard to tell apart by eye.</p>
    </div>`;
  }

  // The text shown for a paint in the name list. A range can have the same
  // name more than once (for example a Base and an Air version), so add the type.
  function paintLabel(paint) {
    const name = String(paint?.name ?? '').trim();
    const type = String(paint?.paint_type ?? '').trim();
    return type ? `${name} (${type})` : name;
  }

  // Finds a paint by its label or its plain name, ignoring case and surrounding spaces.
  function findPaintByName(paints, text) {
    const wanted = String(text ?? '').trim().toLowerCase();
    if (!wanted || !Array.isArray(paints)) return null;
    const same = value => value.toLowerCase() === wanted;
    return paints.find(p => same(paintLabel(p)))
      || paints.find(p => same(String(p?.name ?? '').trim()))
      || null;
  }

  // Reads the range and color from URL parameters (for shared links) or a
  // saved object (from localStorage). Invalid values are dropped.
  function parseState(source) {
    const get = key => (typeof source?.get === 'function' ? source.get(key) : source?.[key]);
    const range = String(get('range') ?? '').trim().toUpperCase();
    const color = normalizeHex(get('color'));
    return {
      range: RANGE_ID_RE.test(range) ? range : '',
      color: isHex(color) ? color : '',
    };
  }

  const api = {
    isHex, normalizeHex, escapeHtml, formatDifference, describeDifference,
    buildColorCard, buildResults, paintLabel, findPaintByName, parseState,
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.ColorHelpers = api;
  }
})(this);
