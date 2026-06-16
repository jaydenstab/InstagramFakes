const INVISIBLE_CHAR_REGEX = /[\u00AD\u034F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;

/**
 * Normalize username for comparison (unicode, case, whitespace, @ prefix).
 * @param {unknown} s
 * @returns {string}
 */
export function normUsername(s) {
  return stripInvisibleChars((s ?? '').toString())
    .trim()
    .replace(/^@/, '')
    .normalize('NFKC')
    .toLowerCase();
}

/**
 * @param {unknown} value
 * @returns {string|null}
 */
export function sanitizeUsername(value) {
  if (!value) return null;
  const cleaned = stripInvisibleChars(value.toString()).trim();
  const normalized = cleaned.replace(/^@/, '').normalize('NFKC');
  return normalized || null;
}

function stripInvisibleChars(value) {
  return value.replace(INVISIBLE_CHAR_REGEX, '');
}

export { INVISIBLE_CHAR_REGEX };
