#!/usr/bin/env node
/**
 * Run the full analysis pipeline on test/followers_1.json and test/following.json
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  extractUsersWithStats,
  dedupeByUsernameWithStats,
  computeNotFollowingBack,
  computeYouDontFollowBack,
  computeMutuals,
  applySort,
} from '../src/lib/igData.js';
import {
  verifyUsernames,
  annotateUsersWithStatus,
  computeValidationSummary,
  filterUnavailableFollowing,
} from '../src/lib/verifyInactive.js';
import { buildExportDiagnostics, detectFollowerFileGaps } from '../src/lib/exportDiagnostics.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

async function main() {
  console.log('Loading test files...\n');

  const followersRaw = JSON.parse(fs.readFileSync(path.join(root, 'test/followers_1.json'), 'utf8'));
  const followingRaw = JSON.parse(fs.readFileSync(path.join(root, 'test/following.json'), 'utf8'));

  const followerStats = extractUsersWithStats(followersRaw);
  const followingStats = extractUsersWithStats(followingRaw);
  const { users: followers } = dedupeByUsernameWithStats(followerStats.users);
  let following = dedupeByUsernameWithStats(followingStats.users).users;

  const rawFollowersCount = followers.length;
  const rawFollowingCount = following.length;

  console.log('--- Raw extraction ---');
  console.log(`Followers: ${rawFollowersCount} (${followerStats.rawEntries} rows, ${followerStats.skipped} skipped)`);
  console.log(`Following: ${rawFollowingCount} (${followingStats.rawEntries} rows, ${followingStats.skipped} skipped)`);

  let verificationResults = {};
  if (!process.env.SKIP_VERIFY) {
    try {
      console.log('\nVerifying following accounts (calling backend)...');
      const usernames = following.map((u) => u.value);
      verificationResults = await verifyUsernames(usernames, (info) => {
        process.stdout.write(`\r  Pass ${info.pass}: ${info.current}/${info.total}`);
      });
      console.log('\n  Verification complete.');
    } catch (err) {
      console.log(`\n  Verification skipped: ${err.message}`);
    }
  } else {
    console.log('\nSkipping verification (SKIP_VERIFY=1).');
  }

  following = annotateUsersWithStatus(following, verificationResults);
  const validationSummary = computeValidationSummary(following, verificationResults);
  const adjustedFollowingCount = rawFollowingCount - validationSummary.unavailableCount;

  const followingForCompare = filterUnavailableFollowing(following, verificationResults);
  let notFollowingBack = computeNotFollowingBack(followers, followingForCompare);
  let youDontFollowBack = computeYouDontFollowBack(followers, following);
  const mutuals = computeMutuals(followers, following);
  notFollowingBack = applySort(notFollowingBack, '');
  youDontFollowBack = applySort(youDontFollowBack, '');

  const diagnostics = buildExportDiagnostics({
    followerPerFile: [
      {
        name: 'followers_1.json',
        rawEntries: followerStats.rawEntries,
        extracted: followerStats.users.length,
        skipped: followerStats.skipped,
      },
    ],
    followingPerFile: {
      name: 'following.json',
      rawEntries: followingStats.rawEntries,
      extracted: followingStats.users.length,
      skipped: followingStats.skipped,
    },
    followers,
    following,
    followingForCompare,
    notFollowingBack,
    youDontFollowBack,
    mutuals: computeMutuals(followers, followingForCompare),
    followerFileGaps: detectFollowerFileGaps(['followers_1.json']),
  });

  console.log('\n--- Results ---');
  console.log(`Total Followers:        ${rawFollowersCount}`);
  console.log(`Total Following:        ${adjustedFollowingCount} (raw: ${rawFollowingCount})`);
  console.log(`Mutuals:                ${mutuals.length}`);
  console.log(`Not Following Back:     ${notFollowingBack.length}`);
  console.log(`You Don't Follow Back:  ${youDontFollowBack.length}`);
  console.log(
    `Math check (following): ${diagnostics.mathCheck.mutualsPlusNotFollowingBack} / ${diagnostics.mathCheck.followingForCompareLength} ${diagnostics.mathCheck.followingMathOk ? 'OK' : 'MISMATCH'}`,
  );

  if (validationSummary.unavailableCount > 0 || validationSummary.unknownCount > 0) {
    console.log('\n--- Validation summary ---');
    console.log(`Unavailable: ${validationSummary.unavailableCount}`);
    console.log(`Unknown:    ${validationSummary.unknownCount}`);
  }

  console.log('\nDone.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
