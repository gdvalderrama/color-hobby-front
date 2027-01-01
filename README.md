# Color Approximator

Find the closest matching paint color across popular ranges like Citadel, Vallejo, AK, and more.

🔗 **Live site**: https://guiomar.xyz/color-hobby-front/

## Features

- Pick one of 62 paint ranges from brands like Citadel, Vallejo, The Army Painter, AK Interactive, Scale75, Monument Hobbies and Reaper. The list comes from the API (`GET /paint_ranges`), with the options in `index.html` as the fallback
- Enter a hex color code (`#0370b1`, `0370b1` or `#037`) or use the built-in color picker
- Or start from a paint name: pick its range and name, and the form uses its color
- Shows the three closest paints with a swatch next to your color, a copy button for the hex code, and the CIEDE2000 difference in words. A paint with the same name and color as a closer one (such as the Air version of a Layer paint) is left out
- Compare up to three paint ranges in one search
- Remembers the last search, and puts it in the URL so you can share a link to it
- Mark the paints you own with the star on a result card; later results show them as Owned. The list stays in the browser (`localStorage`)
- The colors of the last 6 searches show as swatches under the color field; a click uses the color again. The list stays in the browser (`localStorage`) and has a Clear button
- Search a whole brand: each brand with two or more ranges has an "All <brand> ranges" option. The search covers all its ranges (in requests of at most 10 ranges, the API limit) and shows the closest paints over all of them, each with its range
- Once you own a paint, "Only show paints I own" limits the results to your paints. The search then asks the API for the 10 closest paints of each range (its largest limit) and shows up to 3 owned ones
- Follows the system light or dark setting
- Shows the API's error message, for example for an unknown range

The backend lives in the separate `color-hobby` repository. A search sends one request with its `paint_range_ids`, `limit` and `skip_duplicates` fields, also for a single range. The paint lookup uses its `list_paints` field.

## Development

The CSS is built with [Tailwind CSS](https://tailwindcss.com/) v4 and only includes the classes the page uses. Tailwind scans only the paths listed with `@source` in `assets/css/tailwind.input.css`: `index.html` and the `assets/js/app/` folder. Add a line there when you add an HTML file or a JS file outside that folder.

After making changes to `index.html` or `assets/js/`, rebuild the stylesheet and commit the result:

```bash
npm install
npm run build:css   # or `npm run watch:css` while you work
```

The paint range options in `index.html` are the fallback for when `GET /paint_ranges` fails. `npm run update:ranges` writes them from the API, and `npm run check:ranges` fails when they no longer match. A weekly GitHub Actions run does that check.

`npm run check:css` rebuilds the stylesheet and fails if the committed file is out of date. `npm test` runs the unit tests and the checks on the files.

`npm run test:e2e` runs the page tests in Chromium with [Playwright](https://playwright.dev/), with the color API stubbed. Run `npx playwright install chromium` once before the first run.

The page code is in ES modules in `assets/js/app/`, with no build step. `main.js` starts the page; `helpers.js` holds the functions without DOM access that the unit tests check; `api.js`, `ranges.js`, `color-field.js`, `source-paint.js`, `results.js`, `owned.js`, `recent.js`, `validation.js` and `state.js` each hold one part of the page.

The color picker is [vanilla-picker](https://vanilla-picker.js.org/), copied to `assets/js/` because the page has no build step. After you update it in `package.json`, run `npm run vendor:picker` and commit the result. A test fails when the two copies differ.

To test locally, serve the project with any static file server:

```bash
npx serve .
```

The page has a Content-Security-Policy in a meta tag in `index.html`. If the API URL in `assets/js/app/api.js` changes, update `connect-src` in that policy too (a test checks that they match).

## Deployment

The `Pages` workflow (`.github/workflows/pages.yml`) deploys every push to `main` to https://guiomar.xyz/color-hobby-front/.
It runs `node scripts/build-site.mjs _site <sha>`, which copies `index.html` and `assets/` and adds `?v=<sha>` to every local script, stylesheet and module import.
GitHub Pages caches files for four hours, so without the version a browser can mix old and new modules after a deploy.
The Pages source in the repository settings must be "GitHub Actions".

This can be changed in the repository settings.
