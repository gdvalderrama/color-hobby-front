// The result area below the form.
import { escapeHtml } from './helpers.js';

const resultDiv = document.getElementById('result');
const submitButton = document.querySelector('#color-form button[type="submit"]');

export function showResult(html) {
  resultDiv.innerHTML = html;
  const el = resultDiv.querySelector('div');
  if (el) {
    el.style.opacity = '0';
    requestAnimationFrame(() => { el.style.opacity = '1'; });
  }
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
  showResult(`<div class="bg-red-100 dark:bg-red-950 border-red-400 dark:border-red-800 text-red-700 dark:text-red-200 border px-4 py-3 rounded-sm transition-opacity duration-300" role="alert">
      <strong class="font-bold">${escapeHtml(title)}</strong>
      <span class="block sm:inline">${escapeHtml(message)}</span>
    </div>`);
}

// Shows the spinner and disables the submit button while a search runs.
export function setLoading(loading) {
  if (loading) {
    showResult(`<div class="flex items-center justify-center p-4 transition-opacity duration-300">
    <div class="animate-spin motion-reduce:animate-none rounded-full h-8 w-8 border-b-2 border-gray-900 dark:border-gray-100" aria-hidden="true"></div>
    <div class="ml-3 text-gray-700 dark:text-gray-200">Finding the closest color...</div>
  </div>`);
  }
  submitButton.disabled = loading;
  submitButton.classList.toggle('opacity-60', loading);
  submitButton.classList.toggle('cursor-not-allowed', loading);
  resultDiv.setAttribute('aria-busy', String(loading));
}

export function scrollToResult() {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  resultDiv.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
}

// Copy buttons in the results use event delegation instead of inline handlers.
export function initCopyButtons() {
  const copyLabelTimers = new WeakMap();
  resultDiv.addEventListener('click', event => {
    const btn = event.target.closest('button[data-copy]');
    if (!btn) return;
    const text = btn.dataset.copy;
    const done = label => {
      btn.textContent = label;
      // A second click starts the delay again, so the label does not go back early.
      clearTimeout(copyLabelTimers.get(btn));
      copyLabelTimers.set(btn, setTimeout(() => { btn.textContent = 'Copy'; }, 1500));
    };
    if (!navigator.clipboard) {
      done('Copy failed');
      return;
    }
    navigator.clipboard.writeText(text).then(() => done('Copied!'), () => done('Copy failed'));
  });
}
