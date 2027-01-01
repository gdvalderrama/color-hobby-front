// "Start from a paint you own": list the paints of a range and use the
// chosen paint's color.
import { isHex, normalizeHex, paintLabel, findPaintByName } from './helpers.js';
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

function setSourceStatus(text) {
  sourcePaintStatus.textContent = text;
}

function loadedText(count) {
  return `${count} paint${count === 1 ? '' : 's'} loaded.`;
}

// Copies the range list of the main select. Call it again when that list changes.
export function updateSourceRanges() {
  copyRanges(sourceRangeSelect);
}

export function initSourcePaint() {
  updateSourceRanges();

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
}
