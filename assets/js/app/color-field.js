// The hex code field, its preview swatch and the color picker.
// Picker is the global from vanilla-picker.min.js, a classic script that
// index.html loads before the modules.
import { isHex, normalizeHex } from './helpers.js';
import { validateInput } from './validation.js';

const EMPTY_PREVIEW_COLOR = '#cccccc';

const colorInput = document.getElementById('color');
const colorPickerButton = document.getElementById('color-picker-button');
const selectedColorPreview = document.getElementById('selected-color-preview');

let picker;

// Setting the value from code fires no input event, so this sends its own
// colorchange event for the code that watches the field.
export function setColor(hex, { fromPicker = false } = {}) {
  colorInput.value = hex;
  selectedColorPreview.style.backgroundColor = hex;
  if (!fromPicker) picker.setColor(hex, true);
  colorInput.dispatchEvent(new Event('colorchange'));
}

export function initColorField() {
  // On narrow screens the popup opens below the button, because to the right
  // it goes past the screen edge.
  const narrowScreen = window.matchMedia('(max-width: 639px)');
  picker = new window.Picker({
    parent: colorPickerButton,
    color: colorInput.value || '#0370b1',
    alpha: false,
    editor: false,
    popup: narrowScreen.matches ? 'bottom' : 'right',
  });
  narrowScreen.addEventListener('change', e => picker.setOptions({ popup: e.matches ? 'bottom' : 'right' }));
  selectedColorPreview.addEventListener('click', () => picker.show());

  picker.onDone = color => {
    setColor(color.hex.substring(0, 7), { fromPicker: true });
    validateInput(colorInput);
  };
  picker.onChange = color => {
    setColor(color.hex.substring(0, 7), { fromPicker: true });
  };

  // Update the preview while the user types.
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

  colorInput.addEventListener('blur', () => {
    // Accept "abc", "#abc" or "aabbcc" and turn it into "#aabbcc".
    const normalized = normalizeHex(colorInput.value);
    if (normalized !== colorInput.value && isHex(normalized)) setColor(normalized);
    validateInput(colorInput);
  });
}
