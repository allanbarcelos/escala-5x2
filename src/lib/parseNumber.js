// Dots grouping thousands, as in "2.500" or "1.000.000", with no decimal comma.
const THOUSANDS_ONLY = /^-?[1-9]\d{0,2}(\.\d{3})+$/;
// Currency sign, percent and spaces (also the non-breaking ones Excel uses) are decoration.
const DECORATION = /R\$|[\s\u00a0%]/gi;

// Accepts "1.874,36", "R$ 1.621,50", "1.621,5", "2.500" (pt-BR) and "1874.36". Anything with
// letters ("1e5", "quarenta") or a broken number ("1,2,3") gives null.
export function parseNumber(text) {
  if (typeof text === 'number') return Number.isFinite(text) ? text : null;
  const cleaned = String(text ?? '').replace(DECORATION, '');
  if (!cleaned || !/^-?[\d.,]+$/.test(cleaned) || !/\d/.test(cleaned)) return null;
  let normalized = cleaned;
  if (cleaned.includes(',')) {
    if (cleaned.indexOf(',') !== cleaned.lastIndexOf(',')) return null;
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (THOUSANDS_ONLY.test(cleaned)) {
    normalized = cleaned.replace(/\./g, '');
  }
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

// Same rules for a form field; what is not a number counts as 0.
export function parseInput(text) {
  return parseNumber(text) ?? 0;
}
