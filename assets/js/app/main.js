// Starts the page: connects the form to the other modules, fills it from the
// URL or the last search, and loads the range list from the API.
import { isHex, normalizeHex, buildResults, buildRangeResults, readRangeResults, keepOwned, MATCH_LIMIT, API_MATCH_LIMIT } from './helpers.js';
import { postJson, fetchPaintRanges } from './api.js';
import { validateInput, showFormWarning, initValidation } from './validation.js';
import { setColor, initColorField } from './color-field.js';
import { hasRange, rangeName, selectedRanges, setRanges, showRangeList, initRanges } from './ranges.js';
import { showResult, showError, setLoading, setStale, scrollToResult, initCopyButtons } from './results.js';
import { updateSourceRanges, initSourcePaint } from './source-paint.js';
import { saveState, loadState } from './state.js';
import { isOwned, onlyOwned, initOwnedButtons, initOwnedFilter } from './owned.js';

const form = document.getElementById('color-form');
const colorInput = document.getElementById('color');
const rangeSelect = document.getElementById('paint_range_id');

// The ranges and color of the results on the page, or null when it shows none.
let shownSearch = null;

function currentSearchKey() {
  return `${selectedRanges().join(',')}|${normalizeHex(colorInput.value)}`;
}

function updateStale() {
  setStale(shownSearch !== null && currentSearchKey() !== shownSearch);
}

async function search(event) {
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
  shownSearch = null;
  setLoading(true);

  const ranges = selectedRanges();
  const color = colorInput.value;
  // One request for all ranges, also for a single range, so there is only one
  // answer format. skip_duplicates drops a paint with the same name and color
  // as a closer match, such as the Air version of a Layer paint.
  // With "Only show paints I own" the search asks for as many matches as the
  // API sends and keeps the owned ones.
  const ownedOnly = onlyOwned();
  const limit = ownedOnly ? API_MATCH_LIMIT : MATCH_LIMIT;
  const answer = await postJson({ paint_range_ids: ranges, color, limit, skip_duplicates: true });
  setLoading(false);

  const read = answer.ok ? readRangeResults(answer.data, ranges) : null;
  const sections = read && ownedOnly ? keepOwned(read, isOwned) : read;
  if (!sections) {
    showError('Something went wrong.', answer.ok ? 'The server sent an unexpected answer.' : answer.message);
    return;
  }
  if (sections.every(section => !section.ok)) {
    showError('Something went wrong.', sections[0].message);
    return;
  }

  if (ranges.length === 1) {
    showResult(buildResults(sections[0].data, color, { rangeId: ranges[0], isOwned, emptyText: sections[0].emptyText }));
  } else {
    showResult(buildRangeResults(
      sections.map(section => ({ ...section, name: rangeName(section.id) })),
      color,
      isOwned,
    ));
  }
  shownSearch = currentSearchKey();
  scrollToResult();
  saveState(ranges, color);
}

// Fills the form from the URL and the last search. Returns true when the URL
// names a range that the current list does not have yet, so it is worth trying
// again once the list from the API arrives.
function restoreState() {
  const { fromUrl, saved } = loadState();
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

// Replaces the range options with the list from the API. The options in
// index.html stay as the fallback if the request fails.
async function loadPaintRanges() {
  try {
    showRangeList(await fetchPaintRanges());
    updateSourceRanges();
    return true;
  } catch (err) {
    console.warn('Could not load paint ranges, using the built-in list', err);
    return false;
  }
}

initValidation();
initColorField();
initRanges();
initCopyButtons();
initOwnedButtons();
// Turning the filter on or off runs the search again when there are results.
initOwnedFilter(() => { if (shownSearch !== null) form.requestSubmit(); });
initSourcePaint();
form.addEventListener('submit', search);
form.addEventListener('input', updateStale);
form.addEventListener('change', updateStale);
colorInput.addEventListener('colorchange', updateStale);

// Set once the user changes the form, so a late restore never overwrites their input.
let formTouched = false;
form.addEventListener('input', event => { if (event.isTrusted) formTouched = true; });
form.addEventListener('change', event => { if (event.isTrusted) formTouched = true; });

const linkNeedsApiRanges = restoreState();
loadPaintRanges().then(loaded => {
  if (loaded && linkNeedsApiRanges && !formTouched) restoreState();
});
