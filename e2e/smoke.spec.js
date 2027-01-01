// Smoke tests in a real browser, for what jsdom cannot check: the CSS, the
// Content-Security-Policy, the color picker and the layout on a phone.
import { test, expect } from '@playwright/test';

const API = /execute-api\.eu-west-1\.amazonaws\.com/;

const MATCHES = [
  { name: 'Guilliman Blue', paint_type: 'Glaze', paint_color: '#007ac3', difference: 4.01 },
  { name: 'Ahriman Blue', paint_type: 'Layer', paint_color: '#1f8c9c', difference: 9.2 },
];

const RANGES = {
  paint_ranges: [
    { id: 'CPS', brand: 'Citadel', name: 'Citadel Painting System' },
    { id: 'MPA', brand: 'Monument Hobbies', name: 'Pro Acryl' },
    { id: 'VGC', brand: 'Vallejo', name: 'Game Color' },
  ],
};

// Stubs the color API: GET /paint_ranges answers with RANGES, and every POST
// with MATCHES for each range. Returns the request bodies that the page sent.
async function stubApi(page) {
  const requests = [];
  await page.route(API, async route => {
    const request = route.request();
    if (request.method() !== 'POST') {
      await route.fulfill({ json: RANGES });
      return;
    }
    const body = request.postDataJSON();
    requests.push(body);
    await route.fulfill({ json: { results: body.paint_range_ids.map(id => ({ paint_range_id: id, matches: MATCHES })) } });
  });
  return requests;
}

// Collects console errors and uncaught exceptions. A CSP violation shows up
// as a console error.
function watchErrors(page) {
  const errors = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('pageerror', err => errors.push(err.message));
  return errors;
}

// The color that a theme variable such as --color-blue-600 gives, in the form
// Chromium reports it.
function themeColor(page, name) {
  return page.evaluate(variable => {
    const probe = document.createElement('div');
    probe.style.color = `var(${variable})`;
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, name);
}

// Moves the focus with the Tab key from the color field to the picker button
// and then through the result card, and returns the outline of each.
async function keyboardOutlines(page) {
  await page.goto('/?range=CPS&color=%230370b1');
  await expect(page.getByText('Guilliman Blue')).toBeVisible();
  // Some buttons animate their outline color; read the end value.
  await page.addStyleTag({ content: '* { transition: none !important; }' });
  const outlines = {};
  const read = () => page.evaluate(() => {
    const el = document.activeElement;
    const style = getComputedStyle(el);
    return { name: el.getAttribute('aria-label') || el.textContent.trim(), style: style.outlineStyle, color: style.outlineColor };
  });
  await page.getByLabel('Color (hex code)').focus();
  for (const expected of ['Use color picker', 'Open color picker', 'Use #0370b1', 'Clear', 'Find matches', 'Copy link', 'Copy hex code #007ac3', 'I own Guilliman Blue']) {
    await page.keyboard.press('Tab');
    const outline = await read();
    expect(outline.name).toBe(expected);
    outlines[expected] = outline;
  }
  return outlines;
}

test('a search shows the matches, without console errors or CSP violations', async ({ page }) => {
  const errors = watchErrors(page);
  const requests = await stubApi(page);
  await page.goto('/');
  await page.getByLabel('Find a match in').selectOption('CPS');
  await page.getByLabel('Color (hex code)').fill('0370b1');
  await page.getByRole('button', { name: 'Find matches' }).click();

  await expect(page.getByRole('heading', { name: 'Closest matches:' })).toBeVisible();
  await expect(page.getByText('Guilliman Blue')).toBeVisible();
  expect(requests).toEqual([{ paint_range_ids: ['CPS'], color: '#0370b1', limit: 3, skip_duplicates: true }]);
  expect(new URL(page.url()).searchParams.get('color')).toBe('#0370b1');
  expect(errors).toEqual([]);
});

test('the color picker sets the hex code', async ({ page }) => {
  await stubApi(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Use color picker' }).click();
  const popup = page.locator('.picker_wrapper.popup');
  await expect(popup).toBeVisible();
  await popup.locator('.picker_sl').click({ position: { x: 20, y: 20 } });
  await popup.getByRole('button', { name: 'Ok' }).click();
  await expect(page.getByLabel('Color (hex code)')).toHaveValue(/^#[0-9a-f]{6}$/);
});

test('buttons show a blue focus ring when reached with the keyboard', async ({ page }) => {
  await stubApi(page);
  await page.goto('/');
  const blue = await themeColor(page, '--color-blue-600');
  const outlines = await keyboardOutlines(page);
  for (const name of ['Use color picker', 'Open color picker', 'Copy hex code #007ac3', 'I own Guilliman Blue']) {
    expect(outlines[name], name).toMatchObject({ style: 'solid', color: blue });
  }
});

// The contrast ratio (WCAG 2) of the placeholder text of a field against the
// field's background. Colors go through a canvas, which turns oklch and
// transparency into plain RGB.
function placeholderContrast(page, selector) {
  return page.evaluate(sel => {
    const field = document.querySelector(sel);
    field.disabled = false;
    const rgb = color => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const context = canvas.getContext('2d');
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      return context.getImageData(0, 0, 1, 1).data;
    };
    const back = rgb(getComputedStyle(field).backgroundColor);
    const front = rgb(getComputedStyle(field, '::placeholder').color);
    const alpha = front[3] / 255;
    const mixed = [0, 1, 2].map(i => front[i] * alpha + back[i] * (1 - alpha));
    const luminance = ([r, g, b]) => {
      const channel = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    };
    const [light, dark] = [luminance(mixed), luminance(back)].sort((a, b) => b - a);
    return (light + 0.05) / (dark + 0.05);
  }, selector);
}

for (const colorScheme of ['light', 'dark']) {
  test(`placeholders have AA contrast in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await stubApi(page);
    await page.goto('/');
    await page.addStyleTag({ content: '* { transition: none !important; }' });
    for (const selector of ['#color', '#source_paint']) {
      expect(await placeholderContrast(page, selector), selector).toBeGreaterThanOrEqual(4.5);
    }
  });
}

test.describe('on a Pixel 10a in dark mode', () => {
  test.use({ viewport: { width: 412, height: 923 }, colorScheme: 'dark' });

  test('a comparison of three ranges fits the screen width', async ({ page }) => {
    const requests = await stubApi(page);
    await page.goto('/?range=CPS,VGC,MPA&color=%230370b1');
    await expect(page.getByText('Closest over all ranges:')).toBeVisible();
    expect(requests.map(r => r.paint_range_ids)).toEqual([['CPS', 'VGC', 'MPA']]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBe(0);
  });

  test('the color picker opens below its button and stays on the screen', async ({ page }) => {
    await stubApi(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Use color picker' }).click();
    const popup = await page.locator('.picker_wrapper.popup').boundingBox();
    const button = await page.getByRole('button', { name: 'Use color picker' }).boundingBox();
    expect(popup.y).toBeGreaterThan(button.y);
    expect(popup.x).toBeGreaterThanOrEqual(0);
    expect(popup.x + popup.width).toBeLessThanOrEqual(412);
  });

  test('invalid fields get a red border', async ({ page }) => {
    await stubApi(page);
    await page.goto('/');
    await page.addStyleTag({ content: '* { transition: none !important; }' });
    await page.getByRole('button', { name: 'Find matches' }).click();
    // The color that the theme variable gives, in the form Chromium reports it.
    const red = await page.evaluate(() => {
      const probe = document.createElement('div');
      probe.style.borderTop = '1px solid var(--color-red-500)';
      document.body.append(probe);
      return getComputedStyle(probe).borderTopColor;
    });
    for (const label of ['Find a match in', 'Color (hex code)']) {
      const field = page.getByLabel(label);
      await expect(field).toHaveAttribute('aria-invalid', 'true');
      await expect(field).toHaveCSS('border-top-color', red);
    }
  });

  test('the small controls of the form are at least 44px tall', async ({ page }) => {
    await stubApi(page);
    await page.goto('/');
    const controls = [
      page.getByText('Start from a paint name'),
      page.getByRole('button', { name: '+ Compare with another range' }),
      page.getByRole('button', { name: 'Use color picker' }),
      page.getByRole('button', { name: 'Open color picker' }),
    ];
    for (const control of controls) {
      const box = await control.boundingBox();
      expect(box.height, await control.textContent() || 'swatch').toBeGreaterThanOrEqual(44);
    }
    // The swatch is round, so it needs the width as well.
    const swatch = await page.getByRole('button', { name: 'Open color picker' }).boundingBox();
    expect(swatch.width).toBeGreaterThanOrEqual(44);
  });

  test('the focus ring is a lighter blue in dark mode', async ({ page }) => {
    await stubApi(page);
    await page.goto('/');
    const blue = await themeColor(page, '--color-blue-400');
    const outlines = await keyboardOutlines(page);
    expect(outlines['I own Guilliman Blue']).toMatchObject({ style: 'solid', color: blue });
  });
});

test('the range select and the hex field have the same height and line up', async ({ page }) => {
  await stubApi(page);
  await page.goto('/');
  const select = await page.getByLabel('Find a match in').boundingBox();
  const color = await page.getByLabel('Color (hex code)').boundingBox();
  expect(Math.round(color.height)).toBe(Math.round(select.height));
  expect(Math.round(color.y)).toBe(Math.round(select.y));
});

test('the color preview is a dashed circle until there is a color', async ({ page }) => {
  await stubApi(page);
  await page.goto('/');
  const preview = page.getByRole('button', { name: 'Open color picker' });
  await expect(preview).toHaveCSS('border-top-style', 'dashed');
  await page.getByLabel('Color (hex code)').fill('#a134eb');
  await expect(preview).toHaveCSS('border-top-style', 'solid');
  await expect(preview).toHaveCSS('background-color', 'rgb(161, 52, 235)');
  await page.getByLabel('Color (hex code)').fill('#a1');
  await expect(preview).toHaveCSS('border-top-style', 'dashed');
});

test.describe('on a 1280px desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('a comparison of three ranges shows the ranges side by side', async ({ page }) => {
    await stubApi(page);
    await page.goto('/?range=CPS,VGC,MPA&color=%230370b1');
    const sections = page.locator('#result section');
    await expect(sections).toHaveCount(3);
    const boxes = await Promise.all([0, 1, 2].map(i => sections.nth(i).boundingBox()));
    expect(new Set(boxes.map(b => Math.round(b.y))).size).toBe(1);
    expect(boxes[0].x).toBeLessThan(boxes[1].x);
    expect(boxes[1].x).toBeLessThan(boxes[2].x);
    // The page gets wider for three columns.
    expect((await page.locator('main').boundingBox()).width).toBeGreaterThan(1000);
  });

  test('a search in one range keeps one column and the normal width', async ({ page }) => {
    await stubApi(page);
    await page.goto('/?range=CPS&color=%230370b1');
    await expect(page.locator('#result [data-card]')).toHaveCount(2);
    expect((await page.locator('main').boundingBox()).width).toBeLessThan(900);
  });

  test('the difference chip has the color of its step', async ({ page }) => {
    await stubApi(page);
    await page.goto('/?range=CPS&color=%230370b1');
    // MATCHES has 4.01 (close) and 9.2 (noticeably different).
    await expect(page.locator('[data-difference]')).toHaveText(['4.01 · Close', '9.20 · Noticeably different'].map(t => new RegExp(t)));
    await expect(page.locator('[data-difference]').first()).toHaveAttribute('data-difference', 'yellow');
    await expect(page.locator('[data-difference]').nth(1)).toHaveAttribute('data-difference', 'orange');
  });
});
