// Field errors and the warning above the submit button.
const rangeSelect = document.getElementById('paint_range_id');
const colorInput = document.getElementById('color');
const formWarning = document.getElementById('form-warning');

// Marks the field as valid or not and shows or hides its error text.
export function validateInput(inputElement) {
  const feedbackElement = document.getElementById(`${inputElement.id}-feedback`);
  const valid = inputElement.checkValidity();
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
export function showFormWarning(text) {
  formWarning.textContent = text;
  formWarning.classList.toggle('hidden', !text);
}

export function initValidation() {
  rangeSelect.addEventListener('blur', () => validateInput(rangeSelect));
  rangeSelect.addEventListener('change', () => validateInput(rangeSelect));
}
