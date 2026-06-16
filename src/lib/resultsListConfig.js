import {
  UserMinus,
  UserPlus,
  Users,
  UserX,
  Sparkles,
} from 'lucide-react';

export const FOLLOW_BACK_LIST_CONFIG = {
  notFollowingBack: {
    label: 'Not Following Back',
    shortLabel: 'Not back',
    icon: UserMinus,
    countKey: 'total',
    dataKey: 'notFollowingBack',
    exportSlug: 'not-following-back',
  },
  youDontFollowBack: {
    label: "You Don't Follow Back",
    shortLabel: 'You skip',
    icon: UserPlus,
    countKey: 'youDontFollowBackTotal',
    dataKey: 'youDontFollowBack',
    exportSlug: 'you-dont-follow-back',
  },
  mutuals: {
    label: 'Mutuals',
    shortLabel: 'Mutuals',
    icon: Users,
    countKey: 'mutualsTotal',
    dataKey: 'mutuals',
    exportSlug: 'mutuals',
  },
};

export const COMPARE_LIST_CONFIG = {
  unfollowedYou: {
    label: 'Unfollowed you',
    shortLabel: 'Unfollowed',
    icon: UserMinus,
    countKey: 'unfollowedYouTotal',
    dataKey: 'unfollowedYou',
    exportSlug: 'unfollowed-you',
  },
  newFollowers: {
    label: 'New followers',
    shortLabel: 'New fans',
    icon: Sparkles,
    countKey: 'newFollowersTotal',
    dataKey: 'newFollowers',
    exportSlug: 'new-followers',
  },
  youUnfollowed: {
    label: 'You unfollowed',
    shortLabel: 'You left',
    icon: UserX,
    countKey: 'youUnfollowedTotal',
    dataKey: 'youUnfollowed',
    exportSlug: 'you-unfollowed',
  },
  youNewlyFollowed: {
    label: 'You newly followed',
    shortLabel: 'You added',
    icon: UserPlus,
    countKey: 'youNewlyFollowedTotal',
    dataKey: 'youNewlyFollowed',
    exportSlug: 'you-newly-followed',
  },
};

export const UNFOLLOW_SINCE_LIST_CONFIG = {
  unfollowedSinceLastCheck: {
    label: 'Unfollowed since last check',
    shortLabel: 'Unfollowed',
    icon: UserMinus,
    countKey: 'unfollowedYouTotal',
    dataKey: 'unfollowedYou',
    exportSlug: 'unfollowed-since-last-check',
  },
};

/**
 * @param {'export'|'live'|'compare'} mode
 * @returns {Record<string, object>}
 */
export function getListConfigForMode(mode) {
  if (mode === 'compare') return COMPARE_LIST_CONFIG;
  return FOLLOW_BACK_LIST_CONFIG;
}

/**
 * @param {'export'|'live'|'compare'} mode
 * @returns {string[]}
 */
export function getTabKeysForMode(mode) {
  return Object.keys(getListConfigForMode(mode));
}

/**
 * @param {string} listType
 * @param {'export'|'live'|'compare'} mode
 */
export function getListConfigEntry(listType, mode) {
  const config = getListConfigForMode(mode);
  return config[listType] || FOLLOW_BACK_LIST_CONFIG.notFollowingBack;
}

export function getEmptyListMessage(listType, data, isReconciling, mode = 'export') {
  if (isReconciling) {
    return {
      icon: 'updating',
      title: 'Updating lists…',
      subtitle: 'Aligning with Instagram — counts may change.',
    };
  }

  if (mode === 'compare') {
    const compareMessages = {
      unfollowedYou: {
        icon: 'success',
        title: 'No one unfollowed you',
        subtitle: 'Everyone in your older export still follows you in the newer export.',
      },
      newFollowers: {
        icon: 'success',
        title: 'No new followers',
        subtitle: 'No accounts started following you between exports.',
      },
      youUnfollowed: {
        icon: 'success',
        title: "You didn't unfollow anyone",
        subtitle: 'Your following list only grew or stayed the same.',
      },
      youNewlyFollowed: {
        icon: 'success',
        title: "You didn't follow anyone new",
        subtitle: 'No new accounts in your following list between exports.',
      },
    };
    return compareMessages[listType] || compareMessages.unfollowedYou;
  }

  if (listType === 'notFollowingBack') {
    const unavailable = data.validationSummary?.unavailableCount > 0;
    return {
      icon: 'success',
      title: 'Everyone you follow follows you back',
      subtitle: unavailable
        ? 'Some following accounts were excluded as unavailable during verification.'
        : 'No accounts in your following list are missing from your followers.',
    };
  }
  if (listType === 'youDontFollowBack') {
    return {
      icon: 'success',
      title: 'You follow everyone who follows you',
      subtitle: 'Every follower appears in your following list.',
    };
  }
  return {
    icon: 'success',
    title: 'No mutual follows found',
    subtitle: 'No accounts follow each other in both directions.',
  };
}
