/**
 * Text extraction for uploaded files (FR-03). The readers are self-hosted in web/vendor/
 * (see scripts/vendor-libs.mjs) and load lazily the first time they are needed.
 *
 *   .txt / .md   → File.text()
 *   .pdf         → pdf.js (text layer)
 *   .docx        → mammoth.js
 *   image/*      → tesseract.js OCR (Vietnamese + English)
 */
import { APP } from '../config.js';

const vendor = (path) => new URL(`../../vendor/${path}`, import.meta.url).href;

const LIB = {
  pdf: vendor('pdfjs/pdf.min.mjs'),
  pdfWorker: vendor('pdfjs/pdf.worker.min.mjs'),
  mammoth: vendor('mammoth/mammoth.browser.min.js'),
  tesseract: vendor('tesseract/tesseract.min.js'),
  tesseractWorker: vendor('tesseract/worker.min.js'),
  tesseractCore: vendor('tesseract/core'),
  tesseractLang: vendor('tesseract/lang'),
};

const scripts = new Map();
function loadScript(src, globalName) {
  if (!scripts.has(src)) {
    scripts.set(
      src,
      new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = src;
        s.async = true;
        s.onload = () => resolve(window[globalName]);
        s.onerror = () => reject(new Error(`Could not load ${src}.`));
        document.head.append(s);
      }),
    );
  }
  return scripts.get(src);
}

export const ACCEPT = '.txt,.md,.pdf,.docx,image/png,image/jpeg,image/webp';

export function kindOf(file) {
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf') || file.type === 'application/pdf') return 'pdf';
  if (name.endsWith('.docx')) return 'docx';
  if (file.type.startsWith('image/')) return 'image';
  if (name.endsWith('.txt') || name.endsWith('.md') || file.type.startsWith('text/')) return 'text';
  return null;
}

/**
 * @param {File} file
 * @param {(msg: string, progress?: number) => void} onProgress
 * @returns {Promise<{text: string, method: string, pages?: number}>}
 */
export async function extractText(file, onProgress = () => {}) {
  if (file.size > APP.maxUploadBytes) throw new Error('File is larger than the 15 MB limit.');
  const kind = kindOf(file);
  if (!kind) throw new Error('Unsupported file type. Use PDF, DOCX, TXT or an image.');

  if (kind === 'text') return { text: await file.text(), method: 'Plain text' };

  if (kind === 'pdf') {
    onProgress('Loading PDF reader…');
    const pdfjs = await import(LIB.pdf);
    pdfjs.GlobalWorkerOptions.workerSrc = LIB.pdfWorker;
    const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    const pages = [];
    for (let p = 1; p <= pdf.numPages; p += 1) {
      onProgress(`Reading page ${p} of ${pdf.numPages}…`, p / pdf.numPages);
      const content = await (await pdf.getPage(p)).getTextContent();
      pages.push(content.items.map((it) => it.str + (it.hasEOL ? '\n' : ' ')).join(''));
    }
    const text = pages
      .join('\n\n')
      .replace(/[ \t]+\n/g, '\n')
      .trim();
    if (!text) throw new Error('This PDF has no text layer. Export the page as an image to use OCR.');
    return { text, method: 'PDF text layer', pages: pdf.numPages };
  }

  if (kind === 'docx') {
    onProgress('Loading DOCX reader…');
    const mammoth = await loadScript(LIB.mammoth, 'mammoth');
    const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return { text: value.trim(), method: 'DOCX (mammoth.js)' };
  }

  onProgress('Loading OCR engine (first time can take ~10 s)…');
  const Tesseract = await loadScript(LIB.tesseract, 'Tesseract');
  const result = await Tesseract.recognize(file, 'vie+eng', {
    workerPath: LIB.tesseractWorker,
    corePath: LIB.tesseractCore,
    langPath: LIB.tesseractLang,
    logger: (m) => {
      if (m.status) onProgress(`OCR: ${m.status}…`, m.progress);
    },
  });
  return { text: result.data.text.trim(), method: 'OCR (tesseract.js, vie+eng)' };
}
