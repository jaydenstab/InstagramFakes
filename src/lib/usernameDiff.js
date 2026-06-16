import { normUsername } from './usernameNorm.js';

/**
 * @param {Set<string>} setA
 * @param {Set<string>} setB
 * @param {Array<{ value: string }>} sourceList
 */
export function diffUsernameSets(setA, setB, sourceList) {
  return sourceList.filter((u) => {
    const key = normUsername(u.value);
    return key && setA.has(key) && !setB.has(key);
  });
}

/**
 * @param {Array<{ value: string }>} list
 * @returns {Set<string>}
 */
export function usernameSetFromUsers(list) {
  return new Set((list || []).map((u) => normUsername(u.value)).filter(Boolean));
}

/**
 * Diff previous follower snapshot (username strings) vs current follower list.
 * @param {string[]} prevUsernames
 * @param {Array<{ value: string, href?: string, timestamp?: number }>} currentFollowers
 */
export function diffFollowerSnapshot(prevUsernames, currentFollowers) {
  const prevKeys = (prevUsernames || []).map(normUsername).filter(Boolean);
  const prevSet = new Set(prevKeys);
  const currentSet = usernameSetFromUsers(currentFollowers);

  const unfollowedYou = prevKeys
    .filter((key) => !currentSet.has(key))
    .map((key) => ({
      value: key,
      href: `https://www.instagram.com/${key}/`,
      timestamp: 0,
    }));

  const newFollowers = currentFollowers.filter((u) => {
    const key = normUsername(u.value);
    return key && !prevSet.has(key);
  });

  return {
    unfollowedYou,
    newFollowers,
    prevCount: prevSet.size,
    newCount: currentSet.size,
  };
}
