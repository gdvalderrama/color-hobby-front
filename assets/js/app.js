const API_URL = 'https://cepd8d48ok.execute-api.eu-west-1.amazonaws.com/get_closest_color';
const REQUEST_TIMEOUT_MS = 15000;
const EMPTY_PREVIEW_COLOR = '#cccccc';

const { isHex, normalizeHex, escapeHtml, buildResults } = window.ColorHelpers;

const colorInput = document.getElementById('color');
const colorPickerButton = document.getElementById('color-picker-button');
const selectedColorPreview = document.getElementById('selected-color-preview');
const form = document.getElementById('color-form');
const submitButton = form.querySelector('button[type="submit"]');
const resultDiv = document.getElementById('result');
const rangeSelect = document.getElementById('paint_range_id');

// Initialize Vanilla Picker
const picker = new Picker({
  parent: colorPickerButton,
  color: colorInput.value || '#0370b1',
  alpha: false,
  editor: false,
});

selectedColorPreview.addEventListener('click', () => picker.show());

function setColor(hex) {
  colorInput.value = hex;
  selectedColorPreview.style.backgroundColor = hex;
}

picker.onDone = function (color) {
  setColor(color.hex.substring(0, 7));
  validateInput(colorInput);
};

picker.onChange = function (color) {
  setColor(color.hex.substring(0, 7));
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
  return valid;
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

function showAlert(kind, title, message) {
  const styles = {
    warning: 'bg-yellow-100 border-yellow-400 text-yellow-800',
    error: 'bg-red-100 border-red-400 text-red-700',
  };
  showResult(`<div class="${styles[kind]} border px-4 py-3 rounded-sm transition-opacity duration-300" role="alert">
      <strong class="font-bold">${escapeHtml(title)}</strong>
      <span class="block sm:inline">${escapeHtml(message)}</span>
    </div>`);
}

// Copy buttons in the results use event delegation instead of inline handlers.
resultDiv.addEventListener('click', event => {
  const btn = event.target.closest('button[data-copy]');
  if (!btn) return;
  const text = btn.dataset.copy;
  const done = label => {
    btn.textContent = label;
    setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
  };
  if (!navigator.clipboard) {
    done('Copy failed');
    return;
  }
  navigator.clipboard.writeText(text).then(() => done('Copied!'), () => done('Copy failed'));
});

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
    showAlert('warning', 'Check the form.', 'Choose a paint range and enter a valid hex color.');
    (isRangeValid ? colorInput : rangeSelect).focus();
    return;
  }

  showResult(`<div class="flex items-center justify-center p-4 transition-opacity duration-300">
    <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900" aria-hidden="true"></div>
    <div class="ml-3 text-gray-700">Finding the closest color...</div>
  </div>`);
  setLoading(true);

  const payload = Object.fromEntries(new FormData(form));
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!response.ok) {
      showAlert('error', 'Something went wrong.', await readErrorMessage(response));
      return;
    }

    showResult(buildResults(await response.json()));
    resultDiv.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (err) {
    console.error(err);
    const message = err.name === 'AbortError'
      ? 'The request took too long. Please try again.'
      : 'Could not reach the server. Check your connection and try again.';
    showAlert('error', 'Something went wrong.', message);
  } finally {
    clearTimeout(timeout);
    setLoading(false);
  }
});
