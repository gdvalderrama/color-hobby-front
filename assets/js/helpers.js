// Pure helpers used by app.js. They have no DOM access so they can run
// in Node for the unit tests in test/.
(function (root) {
  const HEX_RE = /^#[0-9a-fA-F]{6}$/;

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

  function buildColorCard(color) {
    // Only a valid hex goes into the style attribute.
    const hex = isHex(color.paint_color) ? color.paint_color : '';
    const hexText = escapeHtml(color.paint_color);
    const copyButton = hex
      ? `<button type="button" data-copy="${hex}" aria-label="Copy hex code ${hex}"
            class="text-xs px-2 py-1 bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded-sm transition duration-150">Copy</button>`
      : '';
    return `
    <div class="flex items-center gap-4 bg-white border border-gray-200 rounded-lg p-4 shadow-xs">
      <div class="shrink-0 w-16 h-16 rounded-lg border border-gray-300 shadow-inner" style="background-color:${hex || 'transparent'}" aria-hidden="true"></div>
      <div class="flex-1 min-w-0">
        <p class="font-semibold text-gray-800">${escapeHtml(color.name)}</p>
        <p class="text-sm text-gray-600">Type: ${escapeHtml(color.paint_type)}</p>
        <p class="text-sm text-gray-600 flex items-center gap-2">
          Hex: <span class="font-mono font-medium">${hexText}</span>
          ${copyButton}
        </p>
        <p class="text-sm text-gray-600">Difference score: <span class="font-medium">${formatDifference(color.difference)}</span></p>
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
      <div class="space-y-3">${colors.map(buildColorCard).join('')}</div>
    </div>`;
  }

  const api = { isHex, normalizeHex, escapeHtml, formatDifference, buildColorCard, buildResults };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.ColorHelpers = api;
  }
})(this);
