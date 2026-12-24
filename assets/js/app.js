const API_BASE = 'https://cepd8d48ok.execute-api.eu-west-1.amazonaws.com';
const API_URL = `${API_BASE}/get_closest_color`;
const PAINT_RANGES_URL = `${API_BASE}/paint_ranges`;

const colorInput = document.getElementById('color');
const colorPickerButton = document.getElementById('color-picker-button');
const selectedColorPreview = document.getElementById('selected-color-preview');
const form = document.getElementById('color-form');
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

picker.onDone = function (color) {
  const hex = color.hex.substring(0, 7);
  colorInput.value = hex;
  selectedColorPreview.style.backgroundColor = hex;
  picker.setColor(hex, true);
  validateInput(colorInput);
};

picker.onChange = function (color) {
  const hex = color.hex.substring(0, 7);
  colorInput.value = hex;
  selectedColorPreview.style.backgroundColor = hex;
};

// Live update color preview when typing in hex code
colorInput.addEventListener('input', () => {
  const value = colorInput.value;
  if (/^#[0-9a-fA-F]{6}$/.test(value)) {
    selectedColorPreview.style.backgroundColor = value;
    picker.setColor(value, true);
    colorInput.classList.remove('border-red-500');
    document.getElementById('color-feedback').classList.add('hidden');
  } else {
    selectedColorPreview.style.backgroundColor = '#cccccc';
  }
});

// Basic form validation
function validateInput(inputElement) {
  const feedbackElement = document.getElementById(`${inputElement.id}-feedback`);
  if (!inputElement.checkValidity()) {
    inputElement.classList.add('border-red-500');
    if (feedbackElement) {
      feedbackElement.classList.remove('hidden');
      feedbackElement.style.opacity = '1';
    }
    return false;
  } else {
    inputElement.classList.remove('border-red-500');
    if (feedbackElement) {
      feedbackElement.style.opacity = '0';
      setTimeout(() => feedbackElement.classList.add('hidden'), 300);
    }
    return true;
  }
}

// Replace the paint range options with the list from the API, grouped by brand.
// The options in index.html stay as the fallback if the request fails.
async function loadPaintRanges() {
  try {
    const response = await fetch(PAINT_RANGES_URL);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { paint_ranges: ranges } = await response.json();
    if (!Array.isArray(ranges) || ranges.length === 0) throw new Error('No paint ranges');

    const selected = rangeSelect.value;
    const placeholder = rangeSelect.querySelector('option[value=""]');
    const groups = new Map();
    for (const range of ranges) {
      if (!groups.has(range.brand)) {
        const group = document.createElement('optgroup');
        group.label = range.brand;
        groups.set(range.brand, group);
      }
      const option = document.createElement('option');
      option.value = range.id;
      option.textContent = range.name;
      groups.get(range.brand).appendChild(option);
    }
    rangeSelect.replaceChildren(...(placeholder ? [placeholder] : []), ...groups.values());
    if (ranges.some(range => range.id === selected)) rangeSelect.value = selected;
  } catch (err) {
    console.warn('Could not load paint ranges, using the built-in list', err);
  }
}

loadPaintRanges();

colorInput.addEventListener('blur', () => validateInput(colorInput));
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

function safeText(str) {
  const d = document.createElement('div');
  d.textContent = String(str ?? '');
  return d.innerHTML;
}

function copyToClipboard(text, btn) {
  navigator.clipboard.writeText(text).then(() => {
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
  });
}

function buildColorCard(color) {
  const diff = typeof color.difference === 'number' ? color.difference.toFixed(2) : safeText(color.difference);
  return `
    <div class="flex items-center gap-4 bg-white border border-gray-200 rounded-lg p-4 shadow-sm">
      <div class="flex-shrink-0 w-16 h-16 rounded-lg border border-gray-300 shadow-inner" style="background-color:${safeText(color.paint_color)}"></div>
      <div class="flex-1 min-w-0">
        <p class="font-semibold text-gray-800">${safeText(color.name)}</p>
        <p class="text-sm text-gray-500">Type: ${safeText(color.paint_type)}</p>
        <p class="text-sm text-gray-500 flex items-center gap-2">
          Hex: <span class="font-mono font-medium">${safeText(color.paint_color)}</span>
          <button onclick="copyToClipboard('${safeText(color.paint_color)}', this)"
            class="text-xs px-2 py-0.5 bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded transition duration-150">Copy</button>
        </p>
        <p class="text-sm text-gray-500">Difference score: <span class="font-medium">${diff}</span></p>
      </div>
    </div>`;
}

form.addEventListener('submit', async event => {
  event.preventDefault();

  const isRangeValid = validateInput(rangeSelect);
  const isColorValid = validateInput(colorInput);

  if (!isRangeValid || !isColorValid) {
    showResult(`<div class="bg-yellow-100 border border-yellow-400 text-yellow-700 px-4 py-3 rounded transition-opacity duration-300" role="alert">
      <strong class="font-bold">Heads up!</strong>
      <span class="block sm:inline">Please correct the errors in the form.</span>
    </div>`);
    return;
  }

  showResult(`<div class="flex items-center justify-center p-4 transition-opacity duration-300">
    <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900"></div>
    <div class="ml-3 text-gray-700">Finding the closest color...</div>
  </div>`);

  const payload = Object.fromEntries(new FormData(form));

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json();
    const colors = Array.isArray(data) ? data : [data];
    const cards = colors.map(c => buildColorCard(c)).join('');
    showResult(`<div class="transition-opacity duration-300">
      <h2 class="text-gray-700 font-semibold mb-3">Closest match${colors.length > 1 ? 'es' : ''}:</h2>
      <div class="space-y-3">${cards}</div>
    </div>`);
  } catch (err) {
    console.error(err);
    showResult(`<div class="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded transition-opacity duration-300" role="alert">
      <strong class="font-bold">Fail!</strong>
      <span class="block sm:inline">There was an error, please try again :(</span>
    </div>`);
  }
});
