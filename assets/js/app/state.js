// The last search, kept in localStorage and in the URL so it can be shared.
import { parseState } from './helpers.js';

const STORAGE_KEY = 'color-approximator:last';

export function saveState(ranges, color) {
  const range = ranges.join(',');
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ range, color }));
  } catch {
    // Storage can be blocked (private mode); the URL still works.
  }
  const url = new URL(window.location.href);
  url.searchParams.set('range', range);
  url.searchParams.set('color', color);
  history.replaceState(null, '', url);
}

// Returns { ranges, color } from the URL and from the last search.
export function loadState() {
  let saved;
  try {
    saved = parseState(JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'));
  } catch {
    saved = parseState(null);
  }
  return { fromUrl: parseState(new URLSearchParams(window.location.search)), saved };
}
