// The result area below the form.
import { escapeHtml } from './helpers.js';

const resultDiv = document.getElementById('result');
const submitButton = document.querySelector('#color-form button[type="submit"]');

function reduceMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// A short fade in. A background tab runs no animation frames, so there the
// results show at once; they would stay invisible until the tab is shown.
export function showResult(html) {
  resultDiv.innerHTML = html;
  const el = resultDiv.querySelector('div');
  if (!el || document.hidden || reduceMotion()) return;
  el.style.opacity = '0';
  requestAnimationFrame(() => { el.style.opacity = '1'; });
}

// A note above the results when the form no longer matches the search that
// gave them, for example after the user picks another color.
export function setStale(stale) {
  const results = resultDiv.firstElementChild;
  const note = document.getElementById('stale-note');
  if (!stale || !results) {
    note?.remove();
    return;
  }
  if (note) return;
  results.insertAdjacentHTML('afterbegin', `<p id="stale-note" class="mb-4 bg-blue-50 dark:bg-blue-950 border border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-200 px-4 py-3 rounded-sm">
    These results are for your last search. Press Find matches to search with the new values.
  </p>`);
}

export function showError(title, message) {
  showResult(`<div class="bg-red-100 dark:bg-red-950 border-red-400 dark:border-red-800 text-red-700 dark:text-red-200 border px-4 py-3 rounded-sm transition-opacity duration-150" role="alert">
      <strong class="font-bold">${escapeHtml(title)}</strong>
      <span class="block sm:inline">${escapeHtml(message)}</span>
    </div>`);
}

// Shows the spinner and disables the submit button while a search runs.
export function setLoading(loading) {
  if (loading) {
    showResult(`<div class="flex items-center justify-center p-4 transition-opacity duration-150">
    <div class="animate-spin motion-reduce:animate-none rounded-full h-8 w-8 border-b-2 border-gray-900 dark:border-gray-100" aria-hidden="true"></div>
    <div class="ml-3 text-gray-700 dark:text-gray-200">Finding the closest color...</div>
  </div>`);
  }
  submitButton.disabled = loading;
  submitButton.classList.toggle('opacity-60', loading);
  submitButton.classList.toggle('cursor-not-allowed', loading);
  resultDiv.setAttribute('aria-busy', String(loading));
}

// Brings the top of the results to the top of the screen, so a phone shows
// the first match and not only the start of the results.
export function scrollToResult() {
  resultDiv.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
}

// Copy buttons in the results use event delegation instead of inline handlers.
// data-copy holds the text to copy; data-copy-link copies the page address,
// which saveState keeps at the last search.
export function initCopyButtons() {
  const copyLabelTimers = new WeakMap();
  resultDiv.addEventListener('click', event => {
    const btn = event.target.closest('button[data-copy], button[data-copy-link]');
    if (!btn) return;
    const isLink = btn.hasAttribute('data-copy-link');
    const text = isLink ? window.location.href : btn.dataset.copy;
    const label = isLink ? 'Copy link' : 'Copy';
    const done = message => {
      btn.textContent = message;
      // A second click starts the delay again, so the label does not go back early.
      clearTimeout(copyLabelTimers.get(btn));
      copyLabelTimers.set(btn, setTimeout(() => { btn.textContent = label; }, 1500));
    };
    if (!navigator.clipboard) {
      done('Copy failed');
      return;
    }
    navigator.clipboard.writeText(text).then(() => done('Copied!'), () => done('Copy failed'));
  });
}
