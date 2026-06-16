// lib/igData.js
// Client-side utilities for Instagram JSON parsing and comparison.
// Optional verification uses a local backend.

const INVISIBLE_CHAR_REGEX = /[\u00AD\u034F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;

// Strip invisible joiners/controls that can make usernames look unique
const stripInvisibleChars = (value) => value.replace(INVISIBLE_CHAR_REGEX, '');

// Normalize a username-like string
const sanitizeUsername = (s) => {
  if (!s) return null;
  const cleaned = stripInvisibleChars(s.toString()).trim();
  return cleaned.replace(/^@/, '').normalize('NFKC');
};

// Extract username from Instagram URL variants
const extractUsernameFromHref = (href) => {
  if (!href) return null;
  try {
    const url = new URL(href);
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length === 0) return null;
    
    // Handle /_u/username format (common in following.json)
    if (parts[0] === '_u' && parts[1]) {
      return sanitizeUsername(parts[1]);
    }
    
    // Handle /username/ format (common in followers_1.json)
    return sanitizeUsername(parts[0]);
  } catch {
    // Regex fallback for malformed URLs
    const m = href.match(/instagram\.com\/(?:_u\/)?([^/?]+)/i);
    return m ? sanitizeUsername(m[1]) : null;
  }
};

// Normalize username for comparison (handles unicode, case, whitespace, @ prefix)
// Defined early so it can be used in extraction
const norm = (s) =>
  stripInvisibleChars((s ?? '').toString())
    .trim()
    .replace(/^@/, '')
    .normalize('NFKC')
    .toLowerCase();

/**
 * Extract users from Instagram JSON export format
 * @param {Object|Array} json - The JSON data from Instagram export
 * @returns {Array<{value: string, href: string, timestamp: number}>} Array of user objects
 * @throws {Error} If JSON structure is invalid or unrecognized
 */
/**
 * Resolve the raw entry array from an Instagram export JSON object.
 * @param {Object|Array} json
 * @returns {Array}
 */
function resolveEntryList(json) {
  if (!json) {
    throw new Error("JSON data is null or undefined. Please ensure the file is a valid Instagram export.");
  }

  if (Array.isArray(json)) {
    if (json.length === 0) {
      throw new Error("JSON array is empty. The file may not contain any user data.");
    }
    return json;
  }

  if (json.relationships_following && Array.isArray(json.relationships_following)) {
    if (json.relationships_following.length === 0) {
      throw new Error("relationships_following array is empty. The file may not contain any user data.");
    }
    return json.relationships_following;
  }

  const possibleKeys = ['relationships_followers', 'following', 'followers', 'list'];
  for (const key of possibleKeys) {
    if (json[key] && Array.isArray(json[key])) {
      if (json[key].length === 0) {
        throw new Error(`${key} array is empty. The file may not contain any user data.`);
      }
      return json[key];
    }
  }

  const keys = Object.keys(json);
  throw new Error(
    `Invalid Instagram export format. Expected either an array (followers_1.json format) ` +
    `or an object with 'relationships_following' key (following.json format). ` +
    `Found keys: ${keys.length > 0 ? keys.join(', ') : 'none'}`
  );
}

export function extractUsers(json) {
  return extractFromArray(resolveEntryList(json)).users;
}

/**
 * Extract users with per-row skip statistics for diagnostics.
 * @param {Object|Array} json
 * @returns {{ users: Array, rawEntries: number, skipped: number }}
 */
export function extractUsersWithStats(json) {
  const list = resolveEntryList(json);
  return extractFromArray(list, { trackSkipped: true });
}

/**
 * Extract users from an array of entry objects
 * @param {Array} list - Array of entry objects
 * @returns {Array<{value: string, href: string, timestamp: number}>}
 */
function extractFromArray(list, { trackSkipped = false } = {}) {
  if (!Array.isArray(list)) {
    throw new Error("Expected an array of user entries, but received a non-array value.");
  }

  let skipped = 0;
  const extracted = list
    .map((entry) => {
      if (!entry || typeof entry !== 'object') {
        if (trackSkipped) skipped += 1;
        return null;
      }

      // Get string_list_data[0] if available
      const stringData = Array.isArray(entry.string_list_data) && entry.string_list_data.length > 0
        ? entry.string_list_data[0]
        : null;

      // Extract username with priority:
      // 1. string_list_data[0].value (present in followers_1.json) - must be non-empty after sanitization
      // 2. entry.title (present in following.json) - must be non-empty string
      // 3. Extract from href (fallback)
      let username = null;

      // Check value field first, but only use it if it's non-empty after sanitization
      if (stringData?.value) {
        const sanitizedValue = sanitizeUsername(stringData.value);
        if (sanitizedValue && sanitizedValue.trim().length > 0) {
          username = sanitizedValue;
        }
      }

      // If value didn't work, try title (for following.json format)
      if (!username && entry?.title && entry.title.trim().length > 0) {
        username = sanitizeUsername(entry.title);
      }

      // If neither value nor title worked, extract from href (fallback)
      if (!username && (stringData?.href || entry?.href)) {
        username = extractUsernameFromHref(stringData?.href || entry?.href);
      }

      // Skip if we couldn't extract a username
      if (!username || username.trim().length === 0) {
        if (trackSkipped) skipped += 1;
        return null;
      }

      // Filter out invalid usernames (special cases like '_u' placeholder)
      const trimmedUsername = username.trim();
      if (trimmedUsername === '_u' || trimmedUsername === '_U' || trimmedUsername.length < 1) {
        if (trackSkipped) skipped += 1;
        return null;
      }

      // Build href - prefer existing, otherwise construct from username
      const href = stringData?.href || entry?.href || `https://www.instagram.com/${username}/`;
      
      // Extract timestamp (should be Unix timestamp)
      const timestamp = stringData?.timestamp ?? entry?.timestamp ?? 0;

      // Normalize username for consistent comparison
      const normalizedUsername = norm(username);

      return {
        value: normalizedUsername, // Normalized username for consistent comparison
        href: href,
        timestamp: timestamp
      };
    })
    .filter(Boolean); // Remove null entries

  if (extracted.length === 0 && list.length > 0) {
    throw new Error(
      "Could not extract any valid users from the JSON file. " +
      "Please ensure the file matches Instagram's export format with 'string_list_data' arrays."
    );
  }

  if (trackSkipped) {
    return { users: extracted, rawEntries: list.length, skipped };
  }
  return { users: extracted };
}

/**
 * Deduplicate users by normalized username (keeps first occurrence)
 * @param {Array<{value: string, href: string, timestamp: number}>} list - Array of user objects
 * @returns {Array<{value: string, href: string, timestamp: number}>} Deduplicated array
 */
export function dedupeByUsername(list) {
  if (!Array.isArray(list) || list.length === 0) return list;
  const seen = new Set();
  return list.filter((u) => {
    const key = norm(u?.value);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Deduplicate and return how many rows were removed.
 * @param {Array} list
 * @returns {{ users: Array, removed: number }}
 */
export function dedupeByUsernameWithStats(list) {
  if (!Array.isArray(list) || list.length === 0) {
    return { users: list || [], removed: 0 };
  }
  const seen = new Set();
  let removed = 0;
  const users = list.filter((u) => {
    const key = norm(u?.value);
    if (seen.has(key)) {
      removed += 1;
      return false;
    }
    seen.add(key);
    return true;
  });
  return { users, removed };
}

/**
 * Compute users not following back (users in following list who are NOT in followers list)
 * @param {Array} followers - Array of follower user objects
 * @param {Array} following - Array of following user objects
 * @returns {Array} Users not following back
 */
export function computeNotFollowingBack(followers = [], following = []) {
  // Use Set for O(1) lookup instead of O(n) array.some()
  const followerSet = new Set(followers.map(u => norm(u.value)));
  
  return following.filter(u => !followerSet.has(norm(u.value)));
}

/**
 * Compute users who follow you but you don't follow back (inverse list)
 * @param {Array} followers - Array of follower user objects
 * @param {Array} following - Array of following user objects
 * @returns {Array} Users you don't follow back
 */
export function computeYouDontFollowBack(followers = [], following = []) {
  const followingSet = new Set(following.map(u => norm(u.value)));
  
  return followers.filter(f => !followingSet.has(norm(f.value)));
}

/**
 * Compute mutual follows (accounts in both followers and following lists).
 * @param {Array} followers
 * @param {Array} following
 * @returns {Array}
 */
export function computeMutuals(followers = [], following = []) {
  const followingSet = new Set(following.map((u) => norm(u.value)));
  return followers.filter((f) => followingSet.has(norm(f.value)));
}

// Sorters map for cleaner sorting logic
const sorters = {
  asc: (a, b) => a.value.localeCompare(b.value),
  desc: (a, b) => b.value.localeCompare(a.value),
  earliest: (a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0),
  latest: (a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0),
};

/**
 * Apply sorting to user array
 * @param {Array} users - Array of user objects
 * @param {string} sortType - Sort type: 'asc', 'desc', 'earliest', 'latest', or empty string
 * @returns {Array} Sorted array
 */
export function applySort(users, sortType) {
  if (sortType && sorters[sortType]) {
    const sorted = [...users];
    sorted.sort(sorters[sortType]);
    return sorted;
  }
  return users;
}

