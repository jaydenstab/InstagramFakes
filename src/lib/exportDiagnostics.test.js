import { describe, it, expect } from 'vitest';
import { detectFollowerFileGaps, explainInstagramDelta, buildExportDiagnostics } from './exportDiagnostics.js';
import { sortFollowerFiles, resolveFromFileList } from './resolveExportFiles.js';

describe('exportDiagnostics', () => {
  it('detectFollowerFileGaps finds gap at 2', () => {
    const gaps = detectFollowerFileGaps(['followers_1.json', 'followers_3.json']);
    expect(gaps.missing).toEqual([2]);
  });

  it('explainInstagramDelta returns null when instagram count omitted', () => {
    expect(explainInstagramDelta(100, null, 'followers')).toBeNull();
  });

  it('buildExportDiagnostics includes per-file and instagram compare', () => {
    const diag = buildExportDiagnostics({
      followerPerFile: [{ name: 'followers_1.json', rawEntries: 10, extracted: 10, skipped: 0 }],
      followingPerFile: { name: 'following.json', rawEntries: 8, extracted: 8, skipped: 0 },
      followers: [{ value: 'a' }],
      following: [{ value: 'a' }],
      followingForCompare: [{ value: 'a' }],
      notFollowingBack: [],
      youDontFollowBack: [],
      mutuals: [{ value: 'a' }],
      instagramFollowersCount: 1,
      instagramFollowingCount: 1,
    });
    expect(diag.perFile.followers).toHaveLength(1);
    expect(diag.instagramCompare.followers.delta).toBe(0);
  });

  it('lists likely excluded following when verification matches instagram delta', () => {
    const diag = buildExportDiagnostics({
      followers: [],
      following: [{ value: 'a' }, { value: 'b' }, { value: 'ghost' }],
      followingForCompare: [{ value: 'a' }, { value: 'b' }],
      notFollowingBack: [],
      youDontFollowBack: [],
      mutuals: [],
      instagramFollowingCount: 2,
      followingValidationSummary: {
        unavailableCount: 1,
        unavailableDetails: [{ username: 'ghost', reason: 'empty_profile_shell' }],
        unknownCount: 0,
        unknownDetails: [],
      },
    });
    expect(diag.instagramCompare.following.likelyExcluded).toHaveLength(1);
    expect(diag.instagramCompare.following.likelyExcluded[0].username).toBe('ghost');
    expect(diag.instagramCompare.following.explanation).toContain('Verification identified');
  });
});

describe('resolveExportFiles', () => {
  it('sortFollowerFiles orders by index', () => {
    const files = [
      new File(['[]'], 'followers_3.json'),
      new File(['[]'], 'followers_1.json'),
    ];
    const sorted = sortFollowerFiles(files);
    expect(sorted[0].name).toBe('followers_1.json');
  });

  it('resolveFromFileList finds followers and following', () => {
    const files = [
      new File(['[]'], 'followers_1.json'),
      new File(['{}'], 'following.json'),
    ];
    const resolved = resolveFromFileList(files);
    expect(resolved.followersFiles).toHaveLength(1);
    expect(resolved.followingFile?.name).toBe('following.json');
  });

  it('resolveFromFileList matches nested paths', () => {
    const f1 = new File(['[]'], 'followers_1.json');
    Object.defineProperty(f1, 'webkitRelativePath', {
      value: 'connections/followers_and_following/followers_1.json',
    });
    const f2 = new File(['{}'], 'following.json');
    Object.defineProperty(f2, 'webkitRelativePath', {
      value: 'connections/followers_and_following/following.json',
    });
    const resolved = resolveFromFileList([f1, f2]);
    expect(resolved.followersFiles).toHaveLength(1);
    expect(resolved.followingFile).toBeTruthy();
  });
});
