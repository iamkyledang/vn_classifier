/**
 * Vietnamese text preprocessing — JavaScript port of vn_classifier/core.py.
 *
 * Every function here must give exactly the same output as its Python
 * counterpart; tests/js/parity.test.mjs checks this on 300+ real sentences.
 * Works in browsers, Web Workers and Node.js (no DOM access).
 */

/** Whitespace characters (identical to WHITESPACE in core.py). */
export const WHITESPACE = new Set(
  ' \t\n\r\v\f\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006' +
    '\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff',
);

const LETTER = /^\p{L}$/u;

/** Unicode NFC + lowercase (diacritics stay precomposed). */
export function normalize(text) {
  return String(text ?? '')
    .normalize('NFC')
    .toLowerCase()
    .normalize('NFC');
}

/**
 * Split text into chunks of syllables. A syllable is a maximal run of
 * Unicode letters; any non-letter, non-whitespace character closes a chunk.
 * @returns {string[][]}
 */
export function tokenize(text) {
  const chunks = [];
  let cur = [];
  let buf = '';
  for (const ch of normalize(text)) {
    if (LETTER.test(ch)) {
      buf += ch;
      continue;
    }
    if (buf) {
      cur.push(buf);
      buf = '';
    }
    if (!WHITESPACE.has(ch) && cur.length) {
      chunks.push(cur);
      cur = [];
    }
  }
  if (buf) cur.push(buf);
  if (cur.length) chunks.push(cur);
  return chunks;
}

/** Greedy left-to-right merge of known collocations, one layer at a time. */
export function segment(chunks, phraseLayers) {
  let out = chunks;
  for (const layer of phraseLayers) {
    const known = layer instanceof Set ? layer : new Set(layer);
    if (!known.size) continue;
    out = out.map((ch) => {
      const merged = [];
      let i = 0;
      while (i < ch.length) {
        if (i + 1 < ch.length && known.has(`${ch[i]} ${ch[i + 1]}`)) {
          merged.push(`${ch[i]}_${ch[i + 1]}`);
          i += 2;
        } else {
          merged.push(ch[i]);
          i += 1;
        }
      }
      return merged;
    });
  }
  return out;
}

/** @returns {{kept: string[][], removed: string[]}} */
export function removeStopwords(chunks, stopwords) {
  const kept = [];
  const removed = [];
  for (const ch of chunks) {
    const keep = [];
    for (const tok of ch) (stopwords.has(tok) ? removed : keep).push(tok);
    if (keep.length) kept.push(keep);
  }
  return { kept, removed };
}

/** Bag of tokens; with ngram = 2 also adjacent token pairs ("a b"). */
export function extractFeatures(chunks, ngram = 1) {
  const feats = [];
  for (const ch of chunks) for (const tok of ch) feats.push(tok);
  if (ngram >= 2) {
    for (const ch of chunks) {
      for (let i = 0; i + 1 < ch.length; i += 1) feats.push(`${ch[i]} ${ch[i + 1]}`);
    }
  }
  return feats;
}

/**
 * Full pipeline.
 * @returns {{tokens: string[], removed: string[], features: string[]}}
 */
export function preprocess(text, phraseLayers, stopwords, useStopwords = true, ngram = 1) {
  let chunks = segment(tokenize(text), phraseLayers);
  let removed = [];
  if (useStopwords) ({ kept: chunks, removed } = removeStopwords(chunks, stopwords));
  return {
    tokens: chunks.flat(),
    removed,
    features: extractFeatures(chunks, ngram),
  };
}
