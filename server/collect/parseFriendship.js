/**
 * Parse Instagram GraphQL friendship payloads into canonical user rows.
 */

const INVISIBLE_CHAR_REGEX = /[\u00AD\u034F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;

export function normalizeUsername(value) {
  if (!value) return null;
  const cleaned = value
    .toString()
    .replace(INVISIBLE_CHAR_REGEX, '')
    .trim()
    .replace(/^@/, '')
    .normalize('NFKC')
    .toLowerCase();
  return cleaned || null;
}

function userFromNode(node, timestamp = 0) {
  const username = normalizeUsername(node?.username || node?.value);
  if (!username) return null;
  return {
    value: username,
    href: `https://www.instagram.com/${username}/`,
    timestamp: node?.timestamp ?? timestamp,
  };
}

/**
 * Extract users from a GraphQL JSON body (multiple Instagram shapes).
 * @param {object|string} body
 * @param {number} [fallbackTs]
 * @returns {Array<{value:string,href:string,timestamp:number}>}
 */
export function parseFriendshipResponse(body, fallbackTs = Math.floor(Date.now() / 1000)) {
  const data = typeof body === 'string' ? safeJsonParse(body) : body;
  if (!data) return [];

  const found = [];

  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }

    if (node.username && (node.pk || node.id || node.__typename === 'User')) {
      const u = userFromNode(node, fallbackTs);
      if (u) found.push(u);
    }

    if (node.user?.username) {
      const u = userFromNode(node.user, fallbackTs);
      if (u) found.push(u);
    }

    for (const value of Object.values(node)) {
      if (value && typeof value === 'object') walk(value);
    }
  }

  walk(data);
  return dedupeUsers(found);
}

export function dedupeUsers(list) {
  const seen = new Set();
  const out = [];
  for (const u of list) {
    const key = normalizeUsername(u.value);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ ...u, value: key });
  }
  return out;
}

function safeJsonParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Parse usernames scraped from dialog anchor hrefs.
 * @param {string[]} hrefs
 */
export function parseUsernamesFromHrefs(hrefs) {
  const users = [];
  for (const href of hrefs) {
    const m = href.match(/instagram\.com\/(?:_u\/)?([^/?#]+)/i);
    if (!m) continue;
    const u = userFromNode({ username: m[1] });
    if (u) users.push(u);
  }
  return dedupeUsers(users);
}
