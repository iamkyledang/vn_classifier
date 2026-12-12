/**
 * Download the browser libraries the site uses into web/vendor/ so it works without any CDN.
 *
 *   node scripts/vendor-libs.mjs          download everything, write web/vendor/manifest.json
 *   node scripts/vendor-libs.mjs --check  verify the committed files against manifest.json
 *
 * Versions are pinned here; change a version, re-run, and commit web/vendor/.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const VENDOR = join(ROOT, 'web', 'vendor');
const NPM = 'https://cdn.jsdelivr.net/npm';
const FONT = 'https://fonts.gstatic.com/s/inter/v20';

const LIBRARIES = [
  {
    name: 'pdf.js',
    version: '4.0.379',
    license: 'Apache-2.0',
    files: {
      'pdfjs/pdf.min.mjs': `${NPM}/pdfjs-dist@4.0.379/build/pdf.min.mjs`,
      'pdfjs/pdf.worker.min.mjs': `${NPM}/pdfjs-dist@4.0.379/build/pdf.worker.min.mjs`,
      'pdfjs/LICENSE': `${NPM}/pdfjs-dist@4.0.379/LICENSE`,
    },
  },
  {
    name: 'mammoth.js',
    version: '1.8.0',
    license: 'BSD-2-Clause',
    files: {
      'mammoth/mammoth.browser.min.js': `${NPM}/mammoth@1.8.0/mammoth.browser.min.js`,
      'mammoth/LICENSE': `${NPM}/mammoth@1.8.0/LICENSE`,
    },
  },
  {
    name: 'Chart.js',
    version: '4.4.4',
    license: 'MIT',
    files: {
      'chartjs/chart.umd.min.js': `${NPM}/chart.js@4.4.4/dist/chart.umd.min.js`,
      'chartjs/LICENSE.md': `${NPM}/chart.js@4.4.4/LICENSE.md`,
    },
  },
  {
    name: 'tesseract.js (+ core 5.1.1, best_int vie/eng language data)',
    version: '5.1.1',
    license: 'Apache-2.0',
    files: {
      'tesseract/tesseract.min.js': `${NPM}/tesseract.js@5.1.1/dist/tesseract.min.js`,
      'tesseract/worker.min.js': `${NPM}/tesseract.js@5.1.1/dist/worker.min.js`,
      'tesseract/core/tesseract-core-simd-lstm.wasm.js': `${NPM}/tesseract.js-core@5.1.1/tesseract-core-simd-lstm.wasm.js`,
      'tesseract/core/tesseract-core-lstm.wasm.js': `${NPM}/tesseract.js-core@5.1.1/tesseract-core-lstm.wasm.js`,
      'tesseract/lang/vie.traineddata.gz': `${NPM}/@tesseract.js-data/vie@1.0.0/4.0.0_best_int/vie.traineddata.gz`,
      'tesseract/lang/eng.traineddata.gz': `${NPM}/@tesseract.js-data/eng@1.0.0/4.0.0_best_int/eng.traineddata.gz`,
      'tesseract/LICENSE.md': `${NPM}/tesseract.js@5.1.1/LICENSE.md`,
    },
  },
  {
    name: 'Inter font (variable, latin + latin-ext + vietnamese)',
    version: '4 (Google Fonts v20)',
    license: 'OFL-1.1',
    files: {
      'inter/inter-latin.woff2': `${FONT}/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7.woff2`,
      'inter/inter-latin-ext.woff2': `${FONT}/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa25L7SUc.woff2`,
      'inter/inter-vietnamese.woff2': `${FONT}/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa2pL7SUc.woff2`,
      'inter/LICENSE.txt': 'https://raw.githubusercontent.com/rsms/inter/v4.0/LICENSE.txt',
    },
  },
];

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

async function download() {
  const manifest = { generatedBy: 'scripts/vendor-libs.mjs', libraries: [] };
  for (const lib of LIBRARIES) {
    const files = {};
    for (const [path, url] of Object.entries(lib.files)) {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      const buf = Buffer.from(await res.arrayBuffer());
      await mkdir(dirname(join(VENDOR, path)), { recursive: true });
      await writeFile(join(VENDOR, path), buf);
      files[path] = { url, bytes: buf.length, sha256: sha256(buf) };
      console.log(`${(buf.length / 1024).toFixed(0).padStart(6)} KiB  ${path}`);
    }
    manifest.libraries.push({ name: lib.name, version: lib.version, license: lib.license, files });
  }
  await writeFile(join(VENDOR, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
}

async function check() {
  const manifest = JSON.parse(await readFile(join(VENDOR, 'manifest.json'), 'utf8'));
  let bad = 0;
  for (const lib of manifest.libraries) {
    for (const [path, meta] of Object.entries(lib.files)) {
      const ok = sha256(await readFile(join(VENDOR, path))) === meta.sha256;
      if (!ok) {
        bad += 1;
        console.error(`MISMATCH ${path}`);
      }
    }
  }
  console.log(bad ? `${bad} vendored file(s) differ from manifest.json` : 'All vendored files match manifest.json');
  process.exitCode = bad ? 1 : 0;
}

await (process.argv.includes('--check') ? check() : download());
