// Copies the files that GitHub Pages serves into an output folder and adds
// ?v=<version> to every local script, stylesheet and module import.
// GitHub Pages sends max-age=14400 and lets us change no headers, so without
// the version a browser can mix old and new modules for up to four hours.
// The files in git stay unchanged; only the copy gets the version.
//
// Usage: node scripts/build-site.mjs <out-dir> <version>
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// index.html: local src/href values that end in .js or .css.
export function stampHtml(html, version) {
  return html.replace(/(\s(?:src|href)=")((?!https?:|\/\/)[^"?#]+\.(?:js|css))"/g,
    (_, attr, url) => `${attr}${url}?v=${version}"`);
}

// Modules: relative specifiers in import and export ... from statements.
// Every module must get the same version, or the browser loads it twice.
export function stampModule(code, version) {
  return code.replace(/(\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.{1,2}\/[^'"?#]+\.js)\2/g,
    (_, lead, quote, url) => `${lead}${quote}${url}?v=${version}${quote}`);
}

export function buildSite(outDir, version) {
  if (!/^[\w.-]+$/.test(version)) throw new Error(`Bad version: ${version}`);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  cpSync(join(root, 'assets'), join(outDir, 'assets'), {
    recursive: true,
    filter: (src) => !src.endsWith('tailwind.input.css'),
  });
  writeFileSync(join(outDir, 'index.html'),
    stampHtml(readFileSync(join(root, 'index.html'), 'utf8'), version));
  const appDir = join(outDir, 'assets/js/app');
  for (const name of readdirSync(appDir).filter((n) => n.endsWith('.js'))) {
    const file = join(appDir, name);
    writeFileSync(file, stampModule(readFileSync(file, 'utf8'), version));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [outDir, version] = process.argv.slice(2);
  if (!outDir || !version) {
    console.error('Usage: node scripts/build-site.mjs <out-dir> <version>');
    process.exit(1);
  }
  buildSite(outDir, version);
  console.log(`Built ${outDir} with version ${version}`);
}
