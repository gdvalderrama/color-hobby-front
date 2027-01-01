// "Start from a paint name": list the paints of a range and use the
// chosen paint's color. The paint field is a combobox (the ARIA pattern
// with a list that the arrow keys move through), so that each paint can
// show its color; a datalist shows text only.
import { isHex, normalizeHex, paintLabel, findPaintByName, filterPaints } from './helpers.js';
import { postJson } from './api.js';
import { copyRanges } from './ranges.js';
import { setColor } from './color-field.js';
import { validateInput } from './validation.js';

const sourceRangeSelect = document.getElementById('source_range_id');
const sourcePaintInput = document.getElementById('source_paint');
const sourcePaintList = document.getElementById('source_paint_list');
const sourcePaintStatus = document.getElementById('source-paint-status');
const colorInput = document.getElementById('color');

let sourcePaints = [];
let sourceRequestId = 0;
// The paints in the open list, and the index of the highlighted one or -1.
let shownPaints = [];
let activeIndex = -1;

function setSourceStatus(text) {
  sourcePaintStatus.textContent = text;
}

function loadedText(count) {
  return `${count} paint${count === 1 ? '' : 's'} loaded.`;
}

function closeList() {
  sourcePaintList.classList.add('hidden');
  sourcePaintInput.setAttribute('aria-expanded', 'false');
  sourcePaintInput.removeAttribute('aria-activedescendant');
  activeIndex = -1;
}

function setActive(index) {
  const options = sourcePaintList.children;
  if (activeIndex >= 0 && options[activeIndex]) options[activeIndex].setAttribute('aria-selected', 'false');
  activeIndex = index;
  const option = options[index];
  if (!option) {
    sourcePaintInput.removeAttribute('aria-activedescendant');
    return;
  }
  option.setAttribute('aria-selected', 'true');
  sourcePaintInput.setAttribute('aria-activedescendant', option.id);
  option.scrollIntoView({ block: 'nearest' });
}

// Fills the list with the paints that match the text in the field.
function openList() {
  shownPaints = filterPaints(sourcePaints, sourcePaintInput.value);
  const items = shownPaints.map((paint, i) => {
    const item = document.createElement('li');
    item.id = `source_paint_option_${i}`;
    item.setAttribute('role', 'option');
    item.setAttribute('aria-selected', 'false');
    item.dataset.index = String(i);
    item.className = 'flex items-center gap-3 px-3 py-2 min-h-11 cursor-pointer text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 aria-selected:bg-blue-100 dark:aria-selected:bg-blue-900';
    const swatch = document.createElement('span');
    swatch.setAttribute('aria-hidden', 'true');
    swatch.className = 'shrink-0 w-6 h-6 rounded-sm border border-gray-300 dark:border-gray-600';
    const hex = normalizeHex(paint.paint_color);
    if (isHex(hex)) swatch.style.backgroundColor = hex;
    const label = document.createElement('span');
    label.textContent = paintLabel(paint);
    item.append(swatch, label);
    return item;
  });
  sourcePaintList.replaceChildren(...items);
  activeIndex = -1;
  sourcePaintInput.removeAttribute('aria-activedescendant');
  const open = items.length > 0;
  sourcePaintList.classList.toggle('hidden', !open);
  sourcePaintInput.setAttribute('aria-expanded', String(open));
}

// Uses the color of a paint, or only updates the status when there is none.
function usePaint(paint) {
  const hex = paint && normalizeHex(paint.paint_color);
  if (paint && isHex(hex)) {
    setColor(hex);
    validateInput(colorInput);
    setSourceStatus(`Using ${paintLabel(paint)} (${hex}).`);
  } else {
    setSourceStatus(loadedText(sourcePaints.length));
  }
}

function choose(index) {
  const paint = shownPaints[index];
  if (!paint) return;
  sourcePaintInput.value = paintLabel(paint);
  closeList();
  usePaint(paint);
}

// Copies the range list of the main select. Call it again when that list changes.
export function updateSourceRanges() {
  // The paint list is per range, so no whole-brand options here.
  copyRanges(sourceRangeSelect, { brands: false });
}

export function initSourcePaint() {
  updateSourceRanges();

  sourceRangeSelect.addEventListener('change', async () => {
    const range = sourceRangeSelect.value;
    const requestId = ++sourceRequestId;
    sourcePaints = [];
    sourcePaintList.replaceChildren();
    closeList();
    sourcePaintInput.value = '';
    sourcePaintInput.disabled = true;
    // The status line below the field says why it is disabled once a range is picked.
    sourcePaintInput.placeholder = range ? '' : 'Choose a range first';
    if (!range) {
      setSourceStatus('');
      return;
    }
    setSourceStatus('Loading paints...');
    const result = await postJson({ paint_range_id: range, list_paints: true });
    // Ignore the answer if the user picked a range again meanwhile, even the same one,
    // so two answers never fill the list twice.
    if (requestId !== sourceRequestId) return;
    if (!result.ok || !Array.isArray(result.data)) {
      setSourceStatus(`Could not load the paints: ${result.message || 'unexpected answer.'}`);
      return;
    }
    sourcePaints = result.data;
    sourcePaintInput.disabled = false;
    sourcePaintInput.placeholder = 'Start typing a paint name';
    setSourceStatus(loadedText(sourcePaints.length));
  });

  // A typed name that matches a paint exactly also uses its color.
  sourcePaintInput.addEventListener('input', () => {
    openList();
    usePaint(findPaintByName(sourcePaints, sourcePaintInput.value));
  });
  sourcePaintInput.addEventListener('focus', () => { if (sourcePaints.length) openList(); });
  sourcePaintInput.addEventListener('blur', closeList);

  sourcePaintInput.addEventListener('keydown', event => {
    const open = sourcePaintInput.getAttribute('aria-expanded') === 'true';
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) openList();
      const count = shownPaints.length;
      if (!count) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive(activeIndex < 0 ? (step > 0 ? 0 : count - 1) : (activeIndex + step + count) % count);
    } else if (event.key === 'Enter' && open && activeIndex >= 0) {
      // Pick the paint, and do not submit the form.
      event.preventDefault();
      choose(activeIndex);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      closeList();
    }
  });

  // mousedown keeps the focus in the field, so blur does not close the list first.
  sourcePaintList.addEventListener('mousedown', event => event.preventDefault());
  sourcePaintList.addEventListener('click', event => {
    const item = event.target.closest('[role="option"]');
    if (item) choose(Number(item.dataset.index));
  });
}
