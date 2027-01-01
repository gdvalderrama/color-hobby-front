// The paints the user owns, marked with the star button on a result card.
// The list stays in this browser (localStorage); each entry is a key from
// ownedKey(): the range id, the paint name and the paint type.
const STORAGE_KEY = 'color-approximator:owned';
const FILTER_KEY = 'color-approximator:owned-only';

const resultDiv = document.getElementById('result');
const filterRow = document.getElementById('owned-only-row');
const filterBox = document.getElementById('owned-only');

let owned = loadOwned();

function loadOwned() {
  try {
    const list = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return new Set(Array.isArray(list) ? list.filter(key => typeof key === 'string') : []);
  } catch {
    return new Set();
  }
}

function saveOwned() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...owned]));
  } catch {
    // Storage can be blocked (private mode); the marks then last until the page closes.
  }
}

export function isOwned(key) {
  return owned.has(key);
}

// True when the search shows only the paints the user owns.
export function onlyOwned() {
  return owned.size > 0 && filterBox.checked;
}

// The checkbox shows only when the user owns at least one paint.
function showFilter() {
  filterRow.classList.toggle('hidden', owned.size === 0);
}

// onToggle runs after the user turns the filter on or off.
export function initOwnedFilter(onToggle) {
  try {
    filterBox.checked = localStorage.getItem(FILTER_KEY) === 'true';
  } catch {
    // Storage can be blocked; the filter then starts off.
  }
  showFilter();
  filterBox.addEventListener('change', () => {
    try {
      localStorage.setItem(FILTER_KEY, String(filterBox.checked));
    } catch {
      // The choice then lasts until the page closes.
    }
    onToggle();
  });
}

// Shows the new state on the card without drawing the results again, so the
// focus stays on the button.
function showOwned(button, value) {
  button.setAttribute('aria-pressed', String(value));
  button.textContent = value ? '★' : '☆';
  button.closest('[data-card]').querySelector('[data-owned-badge]')?.classList.toggle('hidden', !value);
}

export function initOwnedButtons() {
  resultDiv.addEventListener('click', event => {
    const button = event.target.closest('button[data-own]');
    if (!button) return;
    const key = button.dataset.own;
    const value = !owned.has(key);
    if (value) owned.add(key);
    else owned.delete(key);
    saveOwned();
    showOwned(button, value);
    showFilter();
  });
}
