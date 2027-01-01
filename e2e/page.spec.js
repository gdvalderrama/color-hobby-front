// The main flows of the page, in Chromium with the color API stubbed.
import { test, expect } from '@playwright/test';

const API = /execute-api\.eu-west-1\.amazonaws\.com/;
const STORAGE_KEY = 'color-approximator:last';

const MATCHES = [
  { name: 'Guilliman Blue', paint_type: 'Glaze', paint_color: '#007ac3', difference: 4.01 },
  { name: 'Ahriman Blue', paint_type: 'Layer', paint_color: '#1f8c9c', difference: 9.2 },
];

const RANGES = {
  paint_ranges: [
    { id: 'CPS', brand: 'Citadel', name: 'Citadel Painting System' },
    { id: 'NEW', brand: 'New Brand', name: 'New <b>Range</b>' },
  ],
};

const PAINTS = [{ name: 'Abaddon Black', paint_type: 'Base', paint_color: '#231f20' }];

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// The answer to a search with paint_range_ids: MATCHES for each range, or
// what perRange(id) gives for it, for example { status: 404, error: '...' }.
function searchAnswer(body, perRange = () => ({ matches: MATCHES })) {
  return { json: { results: body.paint_range_ids.map(id => ({ paint_range_id: id, ...perRange(id) })) } };
}

// Opens the page with the API stubbed and returns the POST bodies it sends.
// respond(body) gives { status, json, delay } for each POST. paintRanges()
// gives the answer to GET /paint_ranges; without it that request fails, so
// the page keeps the built-in list. saved goes into localStorage first.
async function loadPage(page, { url = '/', respond = body => searchAnswer(body), paintRanges, saved } = {}) {
  const requests = [];
  if (saved) {
    await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [STORAGE_KEY, JSON.stringify(saved)]);
  }
  await page.route(API, async route => {
    const request = route.request();
    if (request.method() === 'GET') {
      const answer = paintRanges ? await paintRanges() : { status: 503, json: {} };
      await route.fulfill(answer);
      return;
    }
    const body = request.postDataJSON();
    requests.push(body);
    const { status = 200, json, delay = 0 } = await respond(body);
    if (delay) await wait(delay);
    await route.fulfill({ status, json });
  });
  await page.goto(url);
  return requests;
}

async function search(page, range, color) {
  await page.locator('#paint_range_id').selectOption(range);
  await page.locator('#color').fill(color);
  await page.getByRole('button', { name: 'Find matches' }).click();
}

test('submitting an empty form shows the field errors and sends no request', async ({ page }) => {
  const requests = await loadPage(page);
  await page.getByRole('button', { name: 'Find matches' }).click();
  await expect(page.locator('#paint_range_id-feedback')).toBeVisible();
  await expect(page.locator('#color-feedback')).toBeVisible();
  await expect(page.locator('#form-warning')).toContainText('Check the form');
  await expect(page.locator('#result')).toBeEmpty();
  expect(requests).toEqual([]);
});

test('the form warning goes away once both fields are valid', async ({ page }) => {
  await loadPage(page);
  await page.getByRole('button', { name: 'Find matches' }).click();
  await page.locator('#paint_range_id').selectOption('CPS');
  await expect(page.locator('#form-warning')).toBeVisible();
  await page.locator('#color').fill('#0370b1');
  await expect(page.locator('#form-warning')).toBeHidden();
});

test('a valid search sends the limit, shows the matches and saves the state', async ({ page }) => {
  const requests = await loadPage(page);
  await search(page, 'CPS', '0370B1');
  await expect(page.locator('#result')).toContainText('Closest matches');
  await expect(page.locator('#result')).toContainText('Guilliman Blue');
  await expect(page.locator('#result')).toContainText('Best match');
  expect(requests).toEqual([{ paint_range_ids: ['CPS'], color: '#0370b1', limit: 3, skip_duplicates: true }]);
  expect(new URL(page.url()).searchParams.get('color')).toBe('#0370b1');
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)), STORAGE_KEY))
    .toEqual({ range: 'CPS', color: '#0370b1' });
});

test('the copy button keeps its label for the full delay after a second click', async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => {
    window.copied = [];
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async text => { window.copied.push(text); } },
    });
  });
  await loadPage(page);
  await search(page, 'CPS', '#0370b1');
  const button = page.locator('#result button[data-copy]').first();
  await button.click();
  await page.clock.runFor(1000);
  await button.click();
  await page.clock.runFor(700);
  expect(await page.evaluate(() => window.copied)).toEqual(['#007ac3', '#007ac3']);
  await expect(button).toHaveText('Copied!');
  await page.clock.runFor(900);
  await expect(button).toHaveText('Copy');
});

test('the error of a range is shown to the user', async ({ page }) => {
  await loadPage(page, { respond: body => searchAnswer(body, id => ({ status: 404, error: `Unknown paint range '${id}'` })) });
  await search(page, 'CPS', '#0370b1');
  await expect(page.locator('#result [role=alert]')).toContainText("Unknown paint range 'CPS'");
  await expect(page.getByRole('button', { name: 'Find matches' })).toBeEnabled();
});

test('the error of a failed request is shown to the user', async ({ page }) => {
  await loadPage(page, { respond: () => ({ status: 400, json: { error: 'Invalid color' } }) });
  await search(page, 'CPS', '#0370b1');
  await expect(page.locator('#result [role=alert]')).toContainText('Invalid color');
});

test('an answer without results shows an error', async ({ page }) => {
  await loadPage(page, { respond: () => ({ json: MATCHES }) });
  await search(page, 'CPS', '#0370b1');
  await expect(page.locator('#result [role=alert]')).toContainText('The server sent an unexpected answer.');
});

test('a shared link fills the form and runs the search', async ({ page }) => {
  const requests = await loadPage(page, { url: '/?range=VGC&color=%23ff0000', respond: body => searchAnswer(body, () => ({ matches: [MATCHES[0]] })) });
  await expect(page.locator('#result')).toContainText('Closest match:');
  await expect(page.locator('#paint_range_id')).toHaveValue('VGC');
  await expect(page.locator('#color')).toHaveValue('#ff0000');
  expect(requests.length).toBe(1);
});

test('choosing a paint you own fills in its color', async ({ page }) => {
  const requests = await loadPage(page, { respond: body => ({ json: body.list_paints ? PAINTS : MATCHES }) });
  await page.getByText('Start from a paint name').click();
  await page.locator('#source_range_id').selectOption('CPS');
  await expect(page.locator('#source_paint')).toBeEnabled();
  expect(requests[0]).toEqual({ paint_range_id: 'CPS', list_paints: true });
  await page.locator('#source_paint').fill('abaddon black (base)');
  await expect(page.locator('#color')).toHaveValue('#231f20');
});

test('paint lookup shows the API error message', async ({ page }) => {
  await loadPage(page, {
    respond: () => ({ status: 400, json: { error: 'Invalid paint_range_id: expected 2 to 5 uppercase letters or digits' } }),
  });
  await page.getByText('Start from a paint name').click();
  await page.locator('#source_range_id').selectOption('CPS');
  await expect(page.locator('#source-paint-status')).toContainText('Could not load the paints: Invalid paint_range_id');
  await expect(page.locator('#source_paint')).toBeDisabled();
});

test('the paint name hint matches the state of the field', async ({ page }) => {
  await loadPage(page, {
    respond: body => (body.paint_range_id === 'CPS'
      ? { json: PAINTS }
      : { status: 502, json: { error: 'Could not fetch paints from the paint provider' } }),
  });
  await page.getByText('Start from a paint name').click();
  const source = page.locator('#source_range_id');
  const input = page.locator('#source_paint');
  await source.selectOption('CPS');
  await expect(input).toHaveAttribute('placeholder', 'Start typing a paint name');
  await source.selectOption('VGC');
  await expect(page.locator('#source-paint-status')).toContainText('Could not load the paints');
  await expect(input).toBeDisabled();
  await expect(input).toHaveAttribute('placeholder', '');
  await source.selectOption('');
  await expect(input).toHaveAttribute('placeholder', 'Choose a range first');
});

test('picking ranges quickly never fills the paint list twice', async ({ page }) => {
  const requests = await loadPage(page, { respond: () => ({ json: PAINTS, delay: 300 }) });
  await page.getByText('Start from a paint name').click();
  for (const range of ['CPS', 'VGC', 'CPS']) await page.locator('#source_range_id').selectOption(range);
  await expect(page.locator('#source-paint-status')).toHaveText('1 paint loaded.');
  expect(requests.length).toBe(3);
  await page.locator('#source_paint').focus();
  await expect(page.getByRole('listbox', { name: 'Paints' }).getByRole('option')).toHaveCount(1);
});

test('the lookup status stops naming a paint once the name changes', async ({ page }) => {
  await loadPage(page, { respond: () => ({ json: PAINTS }) });
  await page.getByText('Start from a paint name').click();
  await page.locator('#source_range_id').selectOption('CPS');
  const input = page.locator('#source_paint');
  await input.fill('Abaddon Black');
  await expect(page.locator('#source-paint-status')).toContainText('Using Abaddon Black (Base)');
  await input.fill('Abaddon Bl');
  await expect(page.locator('#source-paint-status')).toHaveText('1 paint loaded.');
});

test('a link with only a color keeps the range from the last search', async ({ page }) => {
  const requests = await loadPage(page, { url: '/?color=%23ff0000', saved: { range: 'VGC', color: '#000000' } });
  await expect(page.locator('#paint_range_id')).toHaveValue('VGC');
  await expect(page.locator('#color')).toHaveValue('#ff0000');
  expect(requests, 'only a link with both values runs the search').toEqual([]);
});

test('without a link the last search is restored but not run', async ({ page }) => {
  const requests = await loadPage(page, { saved: { range: 'CPS', color: '#0370b1' } });
  await expect(page.locator('#paint_range_id')).toHaveValue('CPS');
  await expect(page.locator('#color')).toHaveValue('#0370b1');
  expect(requests).toEqual([]);
});

test('the range list from the API replaces the built-in options in both selects', async ({ page }) => {
  await loadPage(page, { url: '/?range=CPS&color=%23112233', paintRanges: () => ({ json: RANGES }) });
  for (const id of ['#paint_range_id', '#source_range_id']) {
    await expect(page.locator(`${id} optgroup`)).toHaveCount(2);
    expect(await page.locator(`${id} optgroup`).evaluateAll(groups => groups.map(g => g.label)))
      .toEqual(['Citadel', 'New Brand']);
    await expect(page.locator(`${id} option[value=""]`)).toHaveText('Choose a paint range...');
  }
  await expect(page.locator('#paint_range_id')).toHaveValue('CPS');
  await expect(page.locator('#paint_range_id option[value="NEW"]')).toHaveText('New <b>Range</b>');
  await expect(page.locator('b')).toHaveCount(0);
});

test('a range that the API list does not have is not swapped for another range', async ({ page }) => {
  await loadPage(page, { url: '/?range=VGC', paintRanges: () => ({ json: RANGES }) });
  await expect(page.locator('#paint_range_id optgroup')).toHaveCount(2);
  await expect(page.locator('#paint_range_id')).toHaveValue('');
});

test('a failed range request keeps the built-in options', async ({ page }) => {
  await loadPage(page);
  await page.waitForLoadState('networkidle');
  // 62 ranges and the placeholder, plus one "All <brand> ranges" option for
  // each of the 7 brands with two or more ranges. The paint lookup has none.
  await expect(page.locator('#paint_range_id option')).toHaveCount(70);
  await expect(page.locator('#source_range_id option')).toHaveCount(63);
});

test('a search in several ranges sends one request for all of them and shows a section for each', async ({ page }) => {
  const requests = await loadPage(page, {
    respond: body => searchAnswer(body, id => (id === 'VGC'
      ? { status: 502, error: 'Could not fetch paints from the paint provider' }
      : { matches: MATCHES })),
  });
  await page.locator('#paint_range_id').selectOption('CPS');
  await page.locator('#add-range').click();
  const extra = page.locator('#extra-ranges select');
  await expect(extra, 'the new select gets the focus').toBeFocused();
  await extra.selectOption('VGC');
  await page.locator('#color').fill('#0370b1');
  await page.getByRole('button', { name: 'Find matches' }).click();
  await expect(page.locator('#result section h2')).toHaveText(['Citadel Painting System', 'Game Color']);
  await expect(page.locator('#result')).toContainText('Could not fetch paints from the paint provider');
  expect(requests.map(r => r.paint_range_ids)).toEqual([['CPS', 'VGC']]);
  expect(new URL(page.url()).searchParams.get('range')).toBe('CPS,VGC');
});

test('the same range picked twice is searched once', async ({ page }) => {
  const requests = await loadPage(page);
  await page.locator('#paint_range_id').selectOption('CPS');
  await page.locator('#add-range').click();
  await page.locator('#extra-ranges select').selectOption('CPS');
  await page.locator('#color').fill('#0370b1');
  await page.getByRole('button', { name: 'Find matches' }).click();
  await expect(page.locator('#result')).toContainText('Closest matches:');
  expect(requests.map(r => r.paint_range_ids)).toEqual([['CPS']]);
});

test('at most two extra ranges can be added, and removing one shows the button again', async ({ page }) => {
  await loadPage(page);
  const add = page.locator('#add-range');
  await add.click();
  await expect(add).toBeVisible();
  const first = page.locator('#extra-ranges select').first();
  await expect(first, 'the extra select looks like the main one').toHaveClass('range-select');
  await expect(page.locator('#extra-ranges svg'), 'the extra select has the same arrow icon').toHaveCount(1);
  await add.click();
  await expect(add).toBeHidden();
  await expect(page.locator('#extra-ranges select')).toHaveCount(2);
  await page.locator('#extra-ranges button').first().click();
  await expect(page.locator('#extra-ranges select')).toHaveCount(1);
  await expect(add).toBeVisible();
});

test('each Remove button names the range of its row', async ({ page }) => {
  await loadPage(page, { url: '/?range=CPS,VGC' });
  const button = page.locator('#extra-ranges button');
  await expect(button).toHaveAttribute('aria-label', 'Remove Game Color');
  const select = page.locator('#extra-ranges select');
  await select.selectOption('');
  await expect(button).toHaveAttribute('aria-label', 'Remove this range');
  await select.selectOption('VMC');
  await expect(button).toHaveAttribute('aria-label', 'Remove Model Color');
});

test('a shared link with several ranges fills the extra selects and runs the search', async ({ page }) => {
  const requests = await loadPage(page, { url: '/?range=CPS%2CVGC&color=%23ff0000' });
  await expect(page.locator('#result section')).toHaveCount(2);
  await expect(page.locator('#paint_range_id')).toHaveValue('CPS');
  await expect(page.locator('#extra-ranges select')).toHaveValue('VGC');
  expect(requests.map(r => r.paint_range_ids)).toEqual([['CPS', 'VGC']]);
});

test('a shared link to a range that only the API list has runs once that list arrives', async ({ page }) => {
  const requests = await loadPage(page, {
    url: '/?range=NEW&color=%23ff0000',
    paintRanges: async () => { await wait(200); return { json: RANGES }; },
  });
  await expect(page.locator('#result')).toContainText('Closest matches:');
  await expect(page.locator('#paint_range_id')).toHaveValue('NEW');
  expect(requests).toEqual([{ paint_range_ids: ['NEW'], color: '#ff0000', limit: 3, skip_duplicates: true }]);
});

test('the star marks a paint as owned, and later searches show it', async ({ page }) => {
  await loadPage(page, { respond: body => searchAnswer(body, id => ({ matches: id === 'CPS' ? MATCHES : [MATCHES[0]] })) });
  await search(page, 'CPS', '#0370b1');
  const card = page.locator('[data-card]').filter({ hasText: 'Guilliman Blue' });
  const star = card.getByRole('button', { name: 'I own Guilliman Blue' });
  await expect(star).toHaveAttribute('aria-pressed', 'false');
  await expect(card.getByText('Owned', { exact: true })).toBeHidden();
  await star.click();
  await expect(star).toHaveAttribute('aria-pressed', 'true');
  await expect(star).toBeFocused();
  await expect(card.getByText('Owned', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('color-approximator:owned'))))
    .toEqual(['CPS|Guilliman Blue|Glaze']);

  // Owned is per range: the same paint name in another range is not marked.
  await page.reload();
  await search(page, 'VGC', '#0370b1');
  await expect(page.locator('#result')).toContainText('Guilliman Blue');
  await expect(page.getByRole('button', { name: 'I own Guilliman Blue' })).toHaveAttribute('aria-pressed', 'false');
  await search(page, 'CPS', '#0370b1');
  await expect(page.getByRole('button', { name: 'I own Guilliman Blue' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-card]').filter({ hasText: 'Guilliman Blue' }).getByText('Owned', { exact: true })).toBeVisible();

  // A second click removes the mark.
  await page.getByRole('button', { name: 'I own Guilliman Blue' }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('color-approximator:owned')))).toEqual([]);
});

test('a note says when the form no longer matches the results', async ({ page }) => {
  await loadPage(page);
  await search(page, 'CPS', '#0370b1');
  await expect(page.locator('#result')).toContainText('Guilliman Blue');
  const note = page.locator('#stale-note');
  await expect(note).toHaveCount(0);

  await page.locator('#color').fill('#ff0000');
  await expect(note).toContainText('Press Find matches');
  // Back to the searched values, in another spelling: the note goes away.
  await page.locator('#color').fill('0370B1');
  await expect(note).toHaveCount(0);

  await page.locator('#paint_range_id').selectOption('VGC');
  await expect(note).toBeVisible();
  await page.getByRole('button', { name: 'Find matches' }).click();
  await expect(page.locator('#result')).toContainText('Guilliman Blue');
  await expect(note).toHaveCount(0);
});

test('the stale note also shows for a color from the paint lookup and a removed range', async ({ page }) => {
  await loadPage(page, {
    url: '/?range=CPS,VGC&color=%230370b1',
    respond: body => (body.list_paints ? { json: PAINTS } : searchAnswer(body)),
  });
  await expect(page.locator('#result section')).toHaveCount(2);
  const note = page.locator('#stale-note');

  await page.locator('#extra-ranges button').click();
  await expect(note).toBeVisible();
  await page.getByRole('button', { name: 'Find matches' }).click();
  await expect(page.locator('#result')).toContainText('Closest matches');
  await expect(note).toHaveCount(0);

  await page.getByText('Start from a paint name').click();
  await page.locator('#source_range_id').selectOption('CPS');
  await page.locator('#source_paint').fill('Abaddon Black (Base)');
  await expect(page.locator('#color')).toHaveValue('#231f20');
  await expect(note).toBeVisible();
});

test('an error leaves no stale note behind', async ({ page }) => {
  await loadPage(page, { respond: () => ({ status: 500, json: { error: 'Broken' } }) });
  await search(page, 'CPS', '#0370b1');
  await expect(page.locator('#result [role=alert]')).toContainText('Broken');
  await page.locator('#color').fill('#ff0000');
  await expect(page.locator('#stale-note')).toHaveCount(0);
});

test('in a comparison only the closest paint over all ranges is the best match', async ({ page }) => {
  const closer = [{ ...MATCHES[0], name: 'Kantor Blue', difference: 1.2 }, MATCHES[1]];
  await loadPage(page, {
    url: '/?range=CPS,VGC&color=%230370b1',
    respond: body => searchAnswer(body, id => ({ matches: id === 'VGC' ? closer : MATCHES })),
  });
  const sections = page.locator('#result section');
  await expect(sections).toHaveCount(2);
  await expect(sections.nth(0).locator('[data-card]').first()).toContainText('Best in this range');
  await expect(sections.nth(0)).not.toContainText('Best match');
  await expect(sections.nth(1).locator('[data-card]').first()).toContainText('Best match');
  await expect(page.locator('#result')).toContainText('Closest over all ranges: Kantor Blue from Game Color');
});

test('Copy link copies the address of the search', async ({ page }) => {
  await page.addInitScript(() => {
    window.copied = [];
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async text => { window.copied.push(text); } },
    });
  });
  await loadPage(page);
  await search(page, 'CPS', '#0370b1');
  const button = page.locator('#result button[data-copy-link]');
  await expect(button).toHaveText('Copy link');
  await button.click();
  await expect(button).toHaveText('Copied!');
  const [copied] = await page.evaluate(() => window.copied);
  const url = new URL(copied);
  expect(url.searchParams.get('range')).toBe('CPS');
  expect(url.searchParams.get('color')).toBe('#0370b1');
});

test('results show in a background tab, without waiting for an animation frame', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, 'hidden', { get: () => true });
    window.requestAnimationFrame = () => 0;
  });
  await loadPage(page);
  await search(page, 'CPS', '#0370b1');
  await expect(page.locator('#result [data-card]').first()).toBeVisible();
  expect(await page.locator('#result > div').evaluate(el => getComputedStyle(el).opacity)).toBe('1');
});

test.describe('on a Pixel 10a', () => {
  test.use({ viewport: { width: 412, height: 923 } });

  test('after a search the results start at the top of the screen', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // Six matches, so the page is long enough to scroll the results to the top.
    const six = [...MATCHES, ...MATCHES, ...MATCHES].map((m, i) => ({ ...m, name: `${m.name} ${i}` }));
    await loadPage(page, { respond: body => searchAnswer(body, () => ({ matches: six })) });
    await search(page, 'CPS', '#0370b1');
    await expect(page.locator('#result [data-card]').first()).toBeVisible();
    // The results move to 16px from the top (scroll-mt-4), so the whole
    // first card is on the screen.
    await expect.poll(() => page.locator('#result').evaluate(el => Math.round(el.getBoundingClientRect().top))).toBe(16);
    const card = await page.locator('#result [data-card]').first().evaluate(el => el.getBoundingClientRect().toJSON());
    expect(card.top).toBeGreaterThanOrEqual(0);
    expect(card.bottom).toBeLessThanOrEqual(923);
  });
});

test('Only show paints I own asks for ten matches and keeps the owned ones', async ({ page }) => {
  const ten = Array.from({ length: 10 }, (_, i) => ({ name: `Paint ${i}`, paint_type: 'Base', paint_color: '#123456', difference: i + 1 }));
  const requests = await loadPage(page, {
    respond: body => searchAnswer(body, () => ({ matches: ten.slice(0, body.limit) })),
  });
  const filter = page.getByLabel('Only show paints I own');
  // No owned paints yet, so there is nothing to filter.
  await expect(filter).toBeHidden();
  await search(page, 'CPS', '#0370b1');
  await page.getByRole('button', { name: 'I own Paint 1' }).click();
  await expect(filter).toBeVisible();

  // Paint 7 is not in the first three, but it is in the ten closest.
  await page.evaluate(() => localStorage.setItem('color-approximator:owned', JSON.stringify(['CPS|Paint 1|Base', 'CPS|Paint 7|Base'])));
  await page.reload();
  await page.getByLabel('Only show paints I own').check();
  await search(page, 'CPS', '#0370b1');
  await expect(page.locator('#result [data-card]')).toHaveCount(2);
  await expect(page.locator('#result [data-card]')).toContainText(['Paint 1', 'Paint 7']);
  expect(requests.at(-1).limit).toBe(10);

  // The choice stays after a reload, and turning it off searches again with the normal limit.
  await page.reload();
  await expect(page.getByLabel('Only show paints I own')).toBeChecked();
  await search(page, 'CPS', '#0370b1');
  await page.getByLabel('Only show paints I own').uncheck();
  await expect(page.locator('#result [data-card]')).toHaveCount(3);
  expect(requests.at(-1).limit).toBe(3);
});

test('a range without owned paints says so when the filter is on', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('color-approximator:owned', JSON.stringify(['CPS|Somebody Else|Base']));
    localStorage.setItem('color-approximator:owned-only', 'true');
  });
  await loadPage(page);
  await search(page, 'CPS', '#0370b1');
  await expect(page.locator('#result')).toContainText('None of the 10 closest paints in this range is marked as owned.');
});

test('the paint list shows a swatch for each paint and works with the keyboard', async ({ page }) => {
  const paints = [
    { name: 'Abaddon Black', paint_type: 'Base', paint_color: '#231f20' },
    { name: 'Mephiston Red', paint_type: 'Base', paint_color: '#9a1115' },
    { name: 'Evil Sunz Scarlet', paint_type: 'Layer', paint_color: '#c01411' },
  ];
  const requests = await loadPage(page, { respond: body => ({ json: body.list_paints ? paints : MATCHES }) });
  await page.getByText('Start from a paint name').click();
  await page.locator('#source_range_id').selectOption('CPS');
  const input = page.getByRole('combobox', { name: 'Paint name' });
  await expect(input).toBeEnabled();
  await input.focus();
  await expect(page.getByRole('listbox', { name: 'Paints' }).getByRole('option')).toHaveCount(3);
  await expect(page.getByRole('listbox', { name: 'Paints' }).getByRole('option').nth(1).locator('span').first()).toHaveCSS('background-color', 'rgb(154, 17, 21)');

  await input.fill('e');
  // Names that start with the text come first.
  await expect(page.getByRole('listbox', { name: 'Paints' }).getByRole('option'))
    .toHaveText(['Evil Sunz Scarlet (Layer)', 'Abaddon Black (Base)', 'Mephiston Red (Base)']);
  await input.press('ArrowUp');
  await expect(input).toHaveAttribute('aria-activedescendant', 'source_paint_option_2');
  await input.press('Enter');
  await expect(input).toHaveValue('Mephiston Red (Base)');
  await expect(page.locator('#color')).toHaveValue('#9a1115');
  await expect(page.getByRole('listbox', { name: 'Paints' })).toBeHidden();
  // Enter picked the paint and did not submit the form.
  expect(requests.filter(r => !r.list_paints)).toHaveLength(0);

  await input.fill('aba');
  await page.getByRole('option', { name: 'Abaddon Black (Base)' }).click();
  await expect(page.locator('#color')).toHaveValue('#231f20');
  await input.press('Escape');
  await expect(page.getByRole('listbox', { name: 'Paints' })).toBeHidden();
});

test('a whole brand is searched in all its ranges, in batches of ten', async ({ page }) => {
  // Vallejo has 17 ranges in the built-in list, so the search needs two requests.
  const requests = await loadPage(page, {
    respond: body => searchAnswer(body, id => ({
      matches: [{ name: `Paint of ${id}`, paint_type: 'Base', paint_color: '#123456', difference: id === 'VMA' ? 1.5 : 6 }],
    })),
  });
  const option = page.locator('#paint_range_id option[value="@Vallejo"]');
  await expect(option).toHaveText('All Vallejo ranges (17)');
  await search(page, '@Vallejo', '#0370b1');
  await expect(page.locator('#result section')).toHaveCount(1);
  expect(requests.map(r => r.paint_range_ids.length)).toEqual([10, 7]);
  expect(new Set(requests.flatMap(r => r.paint_range_ids)).size).toBe(17);
  const section = page.locator('#result section');
  await expect(section.locator('h2')).toHaveText('All Vallejo ranges');
  // The closest three over all ranges, each card naming its range.
  await expect(section.locator('[data-card]')).toHaveCount(3);
  await expect(section.locator('[data-card]').first()).toContainText('Paint of VMA');
  await expect(section.locator('[data-card]').first()).toContainText('Model Air');
  await expect(page.locator('#result')).toContainText('Closest over all ranges: Paint of VMA from Model Air');
  // The link keeps the brand.
  expect(new URL(page.url()).searchParams.get('range')).toBe('@Vallejo');
});

test('a shared link to a brand fills the select and runs the search', async ({ page }) => {
  const requests = await loadPage(page, { url: '/?range=@AK%20Interactive,CPS&color=%230370b1' });
  await expect(page.locator('#paint_range_id')).toHaveValue('@AK Interactive');
  await expect(page.locator('#result section')).toHaveCount(2);
  expect(requests).toHaveLength(1);
  expect(requests[0].paint_range_ids).toEqual(['AKI', 'AKT', 'AKA', 'AKR', 'ABT', 'AKW', 'CPS']);
});

test('the star on a brand card marks the paint in its own range', async ({ page }) => {
  await loadPage(page, { respond: body => searchAnswer(body, id => ({ matches: id === 'WTP' ? [MATCHES[0]] : [] })) });
  await search(page, '@Citadel', '#0370b1');
  await page.getByRole('button', { name: 'I own Guilliman Blue' }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('color-approximator:owned'))))
    .toEqual(['WTP|Guilliman Blue|Glaze']);
});

test('recent colors show after a search and fill the color field', async ({ page }) => {
  await loadPage(page);
  const row = page.getByRole('list', { name: 'Recent colors' });
  await expect(row).toBeHidden();
  await search(page, 'CPS', '#0370b1');
  await expect(page.locator('#result [data-card]').first()).toBeVisible();
  await search(page, 'CPS', '#a134eb');
  await expect(row.getByRole('button')).toHaveCount(2);
  // The newest color comes first.
  await expect(row.getByRole('button').first()).toHaveAccessibleName('Use #a134eb');

  await page.reload();
  await expect(row.getByRole('button')).toHaveCount(2);
  await row.getByRole('button', { name: 'Use #0370b1' }).click();
  await expect(page.locator('#color')).toHaveValue('#0370b1');
  await expect(page.getByRole('button', { name: 'Open color picker' })).toHaveCSS('background-color', 'rgb(3, 112, 177)');

  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(row).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('color-approximator:recent'))).toBe('[]');
});

test('a failed search does not add its color to the recent colors', async ({ page }) => {
  await loadPage(page, { respond: () => ({ status: 500, json: { error: 'Broken' } }) });
  await search(page, 'CPS', '#0370b1');
  await expect(page.locator('#result [role=alert]')).toContainText('Broken');
  await expect(page.getByRole('list', { name: 'Recent colors' })).toBeHidden();
});
