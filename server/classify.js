/**
 * Classify an Instagram profile response. Pure function for testability.
 * Unavailable: HTTP 404, explicit removed/disabled copy, or “sorry, this page”.
 * Active: title, og:title, canonical URL, or embedded profile JSON signals.
 * Ambiguous: unknown with retryable: true for fetch-layer retries.
 * @param {number} statusCode - HTTP status code
 * @param {string} html - Response HTML body
 * @param {string} username - Username being checked
 * @param {{ finalUrl?: string }} [meta] - Optional final URL after redirects (for login detection)
 * @returns {{ status: 'active'|'unavailable'|'unknown', reason?: string, retryable?: boolean }}
 */
export function classifyProfileResponse(statusCode, html, username, meta = {}) {
  const userLower = username.toLowerCase();
  const htmlLower = html.toLowerCase();

  if (statusCode === 404) {
    return { status: 'unavailable', reason: '404' };
  }

  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  let title = titleMatch ? titleMatch[1].trim() : '';
  title = title
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

  const finalUrl = meta.finalUrl || '';
  const looksLikeLoginRedirect =
    /instagram\.com\/accounts\/login/i.test(finalUrl) ||
    htmlLower.includes('/accounts/login') ||
    (htmlLower.includes('accounts/login') && htmlLower.includes('next='));

  const isLoginPage =
    (title.toLowerCase().includes('login') && title.toLowerCase().includes('instagram')) ||
    looksLikeLoginRedirect;
  if (isLoginPage) {
    return { status: 'unknown', reason: 'login_wall', retryable: true };
  }

  const hasProfileUnavailableText =
    html.includes("Profile isn't available") ||
    html.includes('The link may be broken') ||
    htmlLower.includes('the profile may have been removed') ||
    htmlLower.includes('user not found') ||
    htmlLower.includes('page not found') ||
    htmlLower.includes('this account has been disabled') ||
    htmlLower.includes('account has been deactivated') ||
    (htmlLower.includes('sorry') && htmlLower.includes("couldn't find"));

  // Narrow "no longer available" to avoid false positives
  const hasNoLongerAvailable =
    htmlLower.includes('no longer available') &&
    (htmlLower.includes('instagram') || htmlLower.includes('profile') || htmlLower.includes('account'));

  if (hasProfileUnavailableText || hasNoLongerAvailable) {
    return { status: 'unavailable', reason: 'profile_unavailable_text' };
  }

  if (htmlLower.includes('sorry, this page')) {
    return { status: 'unavailable', reason: 'generic_error' };
  }

  // Active: og:title with (@username)
  const ogMatch = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i);
  if (ogMatch) {
    const og = ogMatch[1].toLowerCase();
    if (og.includes(`(@${userLower})`) || og.includes(`@${userLower}`)) {
      return { status: 'active', reason: 'og_title' };
    }
  }

  // Active: canonical link to this profile
  const canonMatch = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i);
  if (canonMatch) {
    try {
      const u = new URL(canonMatch[1]);
      const path = u.pathname.replace(/\/$/, '').split('/').filter(Boolean);
      const slug = path[path.length - 1]?.toLowerCase();
      if (slug === userLower || (path[0] === '_u' && path[1]?.toLowerCase() === userLower)) {
        return { status: 'active', reason: 'canonical' };
      }
    } catch {
      /* ignore */
    }
  }

  // Active: embedded JSON (GraphQL / sharedData style)
  const hasProfileMarker =
    html.includes('"edge_followed_by"') ||
    html.includes('"edge_follow"') ||
    html.includes('ProfilePage') ||
    html.includes('"is_private"');
  if (hasProfileMarker && jsonUsernameMatches(html, userLower)) {
    return { status: 'active', reason: 'embedded_json' };
  }

  const hasUsernameInTitle = title.toLowerCase().includes(userLower);
  const isGenericTitle = title === 'Instagram' || title.toLowerCase() === 'instagram';
  // SPA shell with no profile signals — common for deactivated/deleted accounts still in exports.
  if (isGenericTitle && !hasUsernameInTitle) {
    return { status: 'unavailable', reason: 'empty_profile_shell' };
  }

  if (hasUsernameInTitle) {
    return { status: 'active', reason: 'title' };
  }

  return { status: 'unknown', reason: 'no_confident_signal', retryable: true };
}

/** True if HTML contains a JSON "username":"..." value matching userLower (case-insensitive). */
function jsonUsernameMatches(html, userLower) {
  const re = /"username"\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const val = m[1].replace(/\\"/g, '"').toLowerCase();
    if (val === userLower) return true;
  }
  return false;
}
