// The paint range selects: the main one, up to two extra ones for a
// comparison, and the copies of the range list in the other selects.
import { MAX_RANGES, brandToken, brandOf, isBrandToken } from './helpers.js';

const rangeSelect = document.getElementById('paint_range_id');
const extraRanges = document.getElementById('extra-ranges');
const addRangeButton = document.getElementById('add-range');

export function hasRange(select, id) {
  return [...select.options].some(o => o.value === id && !o.disabled);
}

export function rangeName(id) {
  if (isBrandToken(id)) return `All ${brandOf(id)} ranges`;
  const option = [...rangeSelect.options].find(o => o.value === id);
  return option ? option.textContent : id;
}

// The range ids of a brand token, or [id] for a range.
export function rangesOf(id) {
  if (!isBrandToken(id)) return [id];
  const group = [...rangeSelect.querySelectorAll('optgroup')].find(g => g.label === brandOf(id));
  return group ? [...group.querySelectorAll('option')].map(o => o.value).filter(v => v && !isBrandToken(v)) : [];
}

// Puts "All <brand> ranges (n)" first in each brand group that has two or
// more ranges. "Other" is not a brand.
function addBrandOptions(select) {
  for (const group of select.querySelectorAll('optgroup')) {
    group.querySelector(`option[value^="${brandToken('')}"]`)?.remove();
    const count = group.querySelectorAll('option').length;
    if (group.label === 'Other' || count < 2) continue;
    const option = document.createElement('option');
    option.value = brandToken(group.label);
    option.textContent = `All ${group.label} ranges (${count})`;
    group.prepend(option);
  }
}

function extraSelects() {
  return [...extraRanges.querySelectorAll('select')];
}

// The ranges of the main and extra selects, without repeats.
export function selectedRanges() {
  const ids = [rangeSelect, ...extraSelects()].map(s => s.value).filter(Boolean);
  return [...new Set(ids)];
}

// Gives another select the same ranges as the main select. With brands
// false it leaves out the whole-brand options.
export function copyRanges(target, { brands = true } = {}) {
  const selected = target.value;
  const placeholder = target.querySelector('option[value=""]');
  const groups = [...rangeSelect.querySelectorAll('optgroup')].map(g => g.cloneNode(true));
  if (!brands) groups.forEach(g => g.querySelector(`option[value^="${brandToken('')}"]`)?.remove());
  target.replaceChildren(...(placeholder ? [placeholder] : []), ...groups);
  if (hasRange(target, selected)) target.value = selected;
}

function updateAddRangeButton() {
  addRangeButton.hidden = extraSelects().length >= MAX_RANGES - 1;
}

// Each Remove button names its range, so a screen reader can tell the rows apart.
function updateRemoveLabels() {
  for (const row of extraRanges.children) {
    const { value } = row.querySelector('select');
    row.querySelector('button').setAttribute('aria-label', value ? `Remove ${rangeName(value)}` : 'Remove this range');
  }
}

function addExtraRange(value = '') {
  const row = document.createElement('div');
  row.className = 'flex gap-2';
  // Same class as the main select, plus a copy of its arrow icon, so the text
  // in both lines up.
  const wrapper = document.createElement('div');
  wrapper.className = 'relative flex-1 min-w-0';
  const select = document.createElement('select');
  select.setAttribute('aria-label', 'Also find a match in');
  select.className = 'range-select';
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
    // Removing a row changes the search like picking a range does.
    extraRanges.dispatchEvent(new Event('change', { bubbles: true }));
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

// Puts the first range in the main select and the others in extra selects.
export function setRanges(ranges) {
  rangeSelect.value = ranges[0];
  extraRanges.replaceChildren();
  for (const id of ranges.slice(1, MAX_RANGES)) addExtraRange(id);
  updateAddRangeButton();
}

// Replaces the options of the main and extra selects with a list from the
// API, grouped by brand.
export function showRangeList(ranges) {
  const selected = rangeSelect.value;
  const placeholder = rangeSelect.querySelector('option[value=""]');
  const groups = new Map();
  for (const range of ranges) {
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
  addBrandOptions(rangeSelect);
  // Without this the select falls back to the first range of the new list,
  // because the placeholder is disabled.
  if (hasRange(rangeSelect, selected)) rangeSelect.value = selected;
  else if (placeholder) rangeSelect.value = '';
  extraSelects().forEach(copyRanges);
  // The names can differ from the built-in list.
  updateRemoveLabels();
}

export function initRanges() {
  addBrandOptions(rangeSelect);
  extraRanges.addEventListener('change', updateRemoveLabels);
  addRangeButton.addEventListener('click', () => addExtraRange().focus());
}
