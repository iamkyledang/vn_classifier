/**
 * Render the editable figure sources (docs/figures/design/project/*.dc.html, a Claude Design canvas)
 * to the PNGs used by the README and docs:  node scripts/export-figures.mjs
 *
 * The .dc.html files are plain HTML: open them in a browser to preview, edit them in any editor
 * (or on the Claude Design canvas), then re-run this script.
 */
import { chromium } from '@playwright/test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'docs', 'figures', 'design', 'project');
const OUT = join(ROOT, 'docs', 'figures');
const FIGURES = [
  ['Main.dc.html', 'architecture.png'],
  ['Pipeline.dc.html', 'pipeline.png'],
];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1600, height: 1600 } });
// The canvas runtime (support.js) only exists on claude.ai; the figures are static without it.
await page.route('**/support.js', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }));
for (const [src, out] of FIGURES) {
  await page.goto(pathToFileURL(join(SRC, src)).href);
  await page.evaluate(() => document.fonts.ready);
  await page.locator('x-dc > div').first().screenshot({ path: join(OUT, out) });
  console.log(`docs/figures/${out}`);
}
await browser.close();
