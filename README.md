# Color Approximator

Find the closest matching paint color across popular ranges like Citadel, Vallejo, AK, and more.

🔗 **Live site**: https://guiomar.xyz/color-hobby-front/

## Features

- Pick one of 55 paint ranges from brands like Citadel, Vallejo, The Army Painter, AK Interactive, Scale75, Monument Hobbies and Reaper
- Enter a hex color code (`#0370b1`, `0370b1` or `#037`) or use the built-in color picker
- Displays the closest matching paint with a color swatch and copy-to-clipboard for the hex code
- Supports multiple closest-match results if the API returns an array
- Shows the API's error message, for example for an unknown range

The backend lives in the separate `color-hobby` repository.

## Development

The CSS is built with [Tailwind CSS](https://tailwindcss.com/) and purged to only include used classes.

After making changes to `index.html` or `assets/js/`, rebuild the stylesheet and commit the result:

```bash
npm install
npm run build:css   # or `npm run watch:css` while you work
```

`npm run check:css` rebuilds the stylesheet and fails if the committed file is out of date. `npm test` runs the unit tests.

To test locally, serve the project with any static file server (opening `index.html` directly won't work due to browser CORS restrictions on `fetch`):

```bash
npx serve .
```

## Deployment

This repository is configured as a GitHub Pages publishing source.
Changes pushed to the `main` branch are automatically deployed to https://guiomar.xyz/color-hobby-front/.

This can be changed in the repository settings.
