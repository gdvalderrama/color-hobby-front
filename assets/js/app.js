const API_BASE = 'https://cepd8d48ok.execute-api.eu-west-1.amazonaws.com';
const API_URL = `${API_BASE}/get_closest_color`;
const PAINT_RANGES_URL = `${API_BASE}/paint_ranges`;
const REQUEST_TIMEOUT_MS = 15000;
const EMPTY_PREVIEW_COLOR = '#cccccc';
const MATCH_LIMIT = 3;
const STORAGE_KEY = 'color-approximator:last';

const {
  isHex, normalizeHex, escapeHtml, buildResults, buildRangeResults, paintLabel, findPaintByName,
  parseState, MAX_RANGES,
} = window.ColorHelpers;

const colorInput = document.getElementById('color');
const colorPickerButton = document.getElementById('color-picker-button');
const selectedColorPreview = document.getElementById('selected-color-preview');
const form = document.getElementById('color-form');
const submitButton = form.querySelector('button[type="submit"]');
const resultDiv = document.getElementById('result');
const rangeSelect = document.getElementById('paint_range_id');
const sourceRangeSelect = document.getElementById('source_range_id');
const sourcePaintInput = document.getElementById('source_paint');
const sourcePaintList = document.getElementById('source_paint_list');
const sourcePaintStatus = document.getElementById('source-paint-status');
const extraRanges = document.getElementById('extra-ranges');
const addRangeButton = document.getElementById('add-range');
const formWarning = document.getElementById('form-warning');

// Initialize Vanilla Picker. On narrow screens the popup opens below the
// button, because to the right it goes past the screen edge.
const narrowScreen = window.matchMedia('(max-width: 639px)');
const picker = new Picker({
  parent: colorPickerButton,
  color: colorInput.value || '#0370b1',
  alpha: false,
  editor: false,
  popup: narrowScreen.matches ? 'bottom' : 'right',
});
narrowScreen.addEventListener('change', e => picker.setOptions({ popup: e.matches ? 'bottom' : 'right' }));

selectedColorPreview.addEventListener('click', () => picker.show());

function setColor(hex, { fromPicker = false } = {}) {
  colorInput.value = hex;
  selectedColorPreview.style.backgroundColor = hex;
  if (!fromPicker) picker.setColor(hex, true);
}

picker.onDone = function (color) {
  setColor(color.hex.substring(0, 7), { fromPicker: true });
  validateInput(colorInput);
};

picker.onChange = function (color) {
  setColor(color.hex.substring(0, 7), { fromPicker: true });
};

// Live update color preview when typing in hex code
colorInput.addEventListener('input', () => {
  const value = normalizeHex(colorInput.value);
  if (isHex(value)) {
    selectedColorPreview.style.backgroundColor = value;
    picker.setColor(value, true);
    // Clear an old error once the typed value is complete and valid.
    if (isHex(colorInput.value)) validateInput(colorInput);
  } else {
    selectedColorPreview.style.backgroundColor = EMPTY_PREVIEW_COLOR;
  }
});

// Basic form validation
function validateInput(inputElement) {
  const feedbackElement = document.getElementById(`${inputElement.id}-feedback`);
  const valid = inputElement.checkValidity();
  inputElement.classList.toggle('border-red-500', !valid);
  inputElement.setAttribute('aria-invalid', String(!valid));
  if (feedbackElement) {
    if (!valid) {
      feedbackElement.classList.remove('hidden');
      feedbackElement.style.opacity = '1';
    } else {
      feedbackElement.style.opacity = '0';
      // Hide after the fade, unless the field became invalid again meanwhile.
      setTimeout(() => {
        if (inputElement.checkValidity()) feedbackElement.classList.add('hidden');
      }, 300);
    }
  }
  if (rangeSelect.checkValidity() && colorInput.checkValidity()) showFormWarning('');
  return valid;
}

// The warning above the submit button. An empty text hides it.
function showFormWarning(text) {
  formWarning.textContent = text;
  formWarning.classList.toggle('hidden', !text);
}

colorInput.addEventListener('blur', () => {
  // Accept "abc", "#abc" or "aabbcc" and turn it into "#aabbcc".
  const normalized = normalizeHex(colorInput.value);
  if (normalized !== colorInput.value && isHex(normalized)) setColor(normalized);
  validateInput(colorInput);
});
rangeSelect.addEventListener('blur', () => validateInput(rangeSelect));
rangeSelect.addEventListener('change', () => validateInput(rangeSelect));

function showResult(html) {
  resultDiv.innerHTML = html;
  const el = resultDiv.querySelector('div');
  if (el) {
    el.style.opacity = '0';
    requestAnimationFrame(() => { el.style.opacity = '1'; });
  }
}

function showError(title, message) {
  showResult(`<div class="bg-red-100 dark:bg-red-950 border-red-400 dark:border-red-800 text-red-700 dark:text-red-200 border px-4 py-3 rounded-sm transition-opacity duration-300" role="alert">
      <strong class="font-bold">${escapeHtml(title)}</strong>
      <span class="block sm:inline">${escapeHtml(message)}</span>
    </div>`);
}

// Copy buttons in the results use event delegation instead of inline handlers.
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

// Sends a POST to the API with a timeout. Returns { ok, data } or { ok: false, status, message }.
async function postJson(body) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) {
      return { ok: false, status: response.status, message: await readErrorMessage(response) };
    }
    return { ok: true, data: await response.json() };
  } catch (err) {
    console.error(err);
    const message = err.name === 'AbortError'
      ? 'The request took too long. Please try again.'
      : 'Could not reach the server. Check your connection and try again.';
    return { ok: false, status: 0, message };
  } finally {
    clearTimeout(timeout);
  }
}

async function readErrorMessage(response) {
  try {
    const body = await response.json();
    if (body && typeof body.error === 'string') return body.error;
  } catch {
    // The body is not JSON; fall back to the status code.
  }
  return `The server answered with status ${response.status}.`;
}

function setLoading(loading) {
  submitButton.disabled = loading;
  submitButton.classList.toggle('opacity-60', loading);
  submitButton.classList.toggle('cursor-not-allowed', loading);
  resultDiv.setAttribute('aria-busy', String(loading));
}

form.addEventListener('submit', async event => {
  event.preventDefault();

  const normalized = normalizeHex(colorInput.value);
  if (isHex(normalized)) setColor(normalized);

  const isRangeValid = validateInput(rangeSelect);
  const isColorValid = validateInput(colorInput);

  if (!isRangeValid || !isColorValid) {
    showFormWarning('Check the form: choose a paint range and enter a valid hex color.');
    (isRangeValid ? colorInput : rangeSelect).focus();
    return;
  }

  showFormWarning('');
  showResult(`<div class="flex items-center justify-center p-4 transition-opacity duration-300">
    <div class="animate-spin motion-reduce:animate-none rounded-full h-8 w-8 border-b-2 border-gray-900 dark:border-gray-100" aria-hidden="true"></div>
    <div class="ml-3 text-gray-700 dark:text-gray-200">Finding the closest color...</div>
  </div>`);
  setLoading(true);

  const ranges = selectedRanges();
  const color = colorInput.value;
  // The API takes one range per request, so a comparison sends one request per range.
  const results = await Promise.all(
    ranges.map(range => postJson({ paint_range_id: range, color, limit: MATCH_LIMIT })),
  );
  setLoading(false);

  const failed = results.find(r => !r.ok);
  if (results.every(r => !r.ok)) {
    showError('Something went wrong.', failed.message);
    return;
  }

  if (ranges.length === 1) {
    showResult(buildResults(results[0].data, color));
  } else {
    showResult(buildRangeResults(
      ranges.map((range, i) => ({ name: rangeName(range), ...results[i] })),
      color,
    ));
  }
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  resultDiv.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
  saveState(ranges, color);
});

// Remember the last search and put it in the URL so it can be shared.
function saveState(ranges, color) {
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

function loadSavedState() {
  try {
    return parseState(JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'));
  } catch {
    return parseState(null);
  }
}

function hasRange(select, id) {
  return [...select.options].some(o => o.value === id && !o.disabled);
}

// Fills the form from the URL and the last search. Returns true when the URL
// names a range that the current list does not have yet, so it is worth trying
// again once the list from the API arrives.
function restoreState() {
  const fromUrl = parseState(new URLSearchParams(window.location.search));
  const saved = loadSavedState();
  const known = ids => ids.filter(id => hasRange(rangeSelect, id));
  // A value in the URL wins; a value it leaves out comes from the last search.
  const urlRanges = known(fromUrl.ranges);
  const ranges = urlRanges.length ? urlRanges : known(saved.ranges);
  const color = fromUrl.color || saved.color;
  if (ranges.length) setRanges(ranges);
  if (color) setColor(color);
  const urlComplete = fromUrl.ranges.length > 0 && urlRanges.length === fromUrl.ranges.length;
  // A shared link with both values shows the result straight away.
  if (urlComplete && fromUrl.color) form.requestSubmit();
  return fromUrl.ranges.length > 0 && !urlComplete;
}

// Set once the user changes the form, so a late restore never overwrites their input.
let formTouched = false;
form.addEventListener('input', event => { if (event.isTrusted) formTouched = true; });
form.addEventListener('change', event => { if (event.isTrusted) formTouched = true; });

// "Compare with another range": extra selects below the main one.
function extraSelects() {
  return [...extraRanges.querySelectorAll('select')];
}

function selectedRanges() {
  const ids = [rangeSelect, ...extraSelects()].map(s => s.value).filter(Boolean);
  return [...new Set(ids)];
}

function rangeName(id) {
  const option = [...rangeSelect.options].find(o => o.value === id);
  return option ? option.textContent : id;
}

function updateAddRangeButton() {
  addRangeButton.hidden = extraSelects().length >= MAX_RANGES - 1;
}

function addExtraRange(value = '') {
  const row = document.createElement('div');
  row.className = 'flex gap-2';
  // Same look as the main select: no native arrow, with a copy of its arrow icon,
  // so the text in both lines up.
  const wrapper = document.createElement('div');
  wrapper.className = 'relative flex-1 min-w-0';
  const select = document.createElement('select');
  select.setAttribute('aria-label', 'Also find a match in');
  select.className = 'block appearance-none w-full pr-8 bg-gray-200 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200 py-3 px-4 rounded-sm leading-tight focus:outline-hidden focus:bg-white dark:focus:bg-gray-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500';
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = 'Choose a paint range...';
  select.appendChild(placeholder);
  copyRanges(select);
  if (value && hasRange(select, value)) select.value = value;
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.textContent = 'Remove';
  remove.className = 'shrink-0 px-3 bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 text-sm rounded-sm';
  remove.addEventListener('click', () => {
    row.remove();
    updateAddRangeButton();
    // Keep the keyboard focus in the same part of the form.
    (addRangeButton.hidden ? rangeSelect : addRangeButton).focus();
  });
  wrapper.append(select, rangeSelect.nextElementSibling.cloneNode(true));
  row.append(wrapper, remove);
  extraRanges.appendChild(row);
  updateAddRangeButton();
  updateRemoveLabels();
  return select;
}

// Each Remove button names its range, so a screen reader can tell the rows apart.
function updateRemoveLabels() {
  for (const row of extraRanges.children) {
    const { value } = row.querySelector('select');
    row.querySelector('button').setAttribute('aria-label', value ? `Remove ${rangeName(value)}` : 'Remove this range');
  }
}

extraRanges.addEventListener('change', updateRemoveLabels);

function setRanges(ranges) {
  rangeSelect.value = ranges[0];
  extraRanges.replaceChildren();
  for (const id of ranges.slice(1, MAX_RANGES)) addExtraRange(id);
  updateAddRangeButton();
}

addRangeButton.addEventListener('click', () => addExtraRange().focus());

// "Start from a paint you own": list the paints of a range and use the chosen paint's color.
let sourcePaints = [];
let sourceRequestId = 0;

function setSourceStatus(text) {
  sourcePaintStatus.textContent = text;
}

function loadedText(count) {
  return `${count} paint${count === 1 ? '' : 's'} loaded.`;
}

// The source select and the extra selects offer the same ranges as the main select.
function copyRanges(target) {
  const selected = target.value;
  const placeholder = target.querySelector('option[value=""]');
  const groups = [...rangeSelect.querySelectorAll('optgroup')].map(g => g.cloneNode(true));
  target.replaceChildren(...(placeholder ? [placeholder] : []), ...groups);
  if (hasRange(target, selected)) target.value = selected;
}

copyRanges(sourceRangeSelect);

sourceRangeSelect.addEventListener('change', async () => {
  const range = sourceRangeSelect.value;
  const requestId = ++sourceRequestId;
  sourcePaints = [];
  sourcePaintList.replaceChildren();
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
  for (const paint of sourcePaints) {
    const option = document.createElement('option');
    option.value = paintLabel(paint);
    sourcePaintList.appendChild(option);
  }
  sourcePaintInput.disabled = false;
  sourcePaintInput.placeholder = 'Start typing a paint name';
  setSourceStatus(loadedText(sourcePaints.length));
});

sourcePaintInput.addEventListener('input', () => {
  const paint = findPaintByName(sourcePaints, sourcePaintInput.value);
  const hex = paint && normalizeHex(paint.paint_color);
  if (paint && isHex(hex)) {
    setColor(hex);
    validateInput(colorInput);
    setSourceStatus(`Using ${paintLabel(paint)} (${hex}).`);
  } else {
    setSourceStatus(loadedText(sourcePaints.length));
  }
});

// Replace the paint range options with the list from the API, grouped by brand.
// The options in index.html stay as the fallback if the request fails.
async function loadPaintRanges() {
  try {
    const response = await fetch(PAINT_RANGES_URL);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { paint_ranges: ranges } = await response.json();
    if (!Array.isArray(ranges)) throw new Error('No paint ranges');
    const valid = ranges.filter(r => typeof r?.id === 'string' && r.id && typeof r.name === 'string');
    if (valid.length === 0) throw new Error('No paint ranges');

    const selected = rangeSelect.value;
    const placeholder = rangeSelect.querySelector('option[value=""]');
    const groups = new Map();
    for (const range of valid) {
      const brand = typeof range.brand === 'string' && range.brand ? range.brand : 'Other';
      if (!groups.has(brand)) {
        const group = document.createElement('optgroup');
        group.label = brand;
        groups.set(brand, group);
      }
      const option = document.createElement('option');
      option.value = range.id;
      option.textContent = range.name;
      groups.get(brand).appendChild(option);
    }
    rangeSelect.replaceChildren(...(placeholder ? [placeholder] : []), ...groups.values());
    // Without this the select falls back to the first range of the new list,
    // because the placeholder is disabled.
    if (hasRange(rangeSelect, selected)) rangeSelect.value = selected;
    else if (placeholder) rangeSelect.value = '';
    copyRanges(sourceRangeSelect);
    extraSelects().forEach(copyRanges);
    // The names can differ from the built-in list.
    updateRemoveLabels();
    return true;
  } catch (err) {
    console.warn('Could not load paint ranges, using the built-in list', err);
    return false;
  }
}

const linkNeedsApiRanges = restoreState();
loadPaintRanges().then(loaded => {
  if (loaded && linkNeedsApiRanges && !formTouched) restoreState();
});
