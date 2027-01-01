// The colors of the last searches, shown as swatch buttons under the color
// field. A click puts the color back in the field. The list stays in this
// browser (localStorage).
import { addRecentColor } from './helpers.js';
import { setColor } from './color-field.js';
import { validateInput } from './validation.js';

const STORAGE_KEY = 'color-approximator:recent';

const row = document.getElementById('recent-colors');
const list = document.getElementById('recent-colors-list');
const clearButton = document.getElementById('recent-colors-clear');
const colorInput = document.getElementById('color');

let colors = load();

function load() {
  try {
    return addRecentColor(JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'), null);
  } catch {
    return [];
  }
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(colors));
  } catch {
    // Storage can be blocked (private mode); the list then lasts until the page closes.
  }
}

function show() {
  row.classList.toggle('hidden', colors.length === 0);
  list.replaceChildren(...colors.map(hex => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.recent = hex;
    button.title = hex;
    button.setAttribute('aria-label', `Use ${hex}`);
    button.className = 'block w-11 h-11 rounded-full border border-gray-300 dark:border-gray-600 shadow-inner';
    button.style.backgroundColor = hex;
    item.append(button);
    return item;
  }));
}

// Call it after a search that gave results.
export function rememberColor(hex) {
  colors = addRecentColor(colors, hex);
  save();
  show();
}

export function initRecentColors() {
  show();
  list.addEventListener('click', event => {
    const button = event.target.closest('button[data-recent]');
    if (!button) return;
    setColor(button.dataset.recent);
    validateInput(colorInput);
  });
  clearButton.addEventListener('click', () => {
    colors = [];
    save();
    show();
    colorInput.focus();
  });
}
