#!/usr/bin/env node
/**
 * Integration script: analyze test/ export fixtures against verify server (use VERIFY_MOCK=1 in CI).
 * Asserts adjusted following count matches Instagram count 392.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { extractUsersWithStats, dedupeByUsernameWithStats } from '../src/lib/igData.js';
import { reconcileAnalysisResults, computeAnalysisResults } from '../src/lib/analysisPipeline.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const fixtureDir = path.join(root, 'test');

const INSTAGRAM_FOLLOWING = 392;

async function main() {
  const followersRaw = JSON.parse(fs.readFileSync(path.join(fixtureDir, 'followers_1.json'), 'utf8'));
  const followingRaw = JSON.parse(fs.readFileSync(path.join(fixtureDir, 'following.json'), 'utf8'));

  const { users: followers } = dedupeByUsernameWithStats(extractUsersWithStats(followersRaw).users);
  const { users: following } = dedupeByUsernameWithStats(extractUsersWithStats(followingRaw).users);

  console.log(`Testing export: ${followers.length} followers, ${following.length} following (raw)`);

  const baseData = computeAnalysisResults({
    followers,
    following,
    sort: '',
    verifyProfiles: false,
    sourceMeta: { mode: 'export', followerFileCount: 1 },
    ingestDiagnostics: {},
    instagramFollowingCount: INSTAGRAM_FOLLOWING,
    reconcileStatus: 'running',
  });

  const reconciled = await reconcileAnalysisResults({
    baseData,
    followers,
    following,
    sort: '',
    verifyFollowers: false,
    instagramFollowersCount: null,
    instagramFollowingCount: INSTAGRAM_FOLLOWING,
    sourceMeta: { mode: 'export', followerFileCount: 1 },
    ingestDiagnostics: {},
  });

  const adjusted = reconciled.adjustedFollowingCount ?? reconciled.rawFollowingCount;
  console.log(`Adjusted following: ${adjusted} (target: ${INSTAGRAM_FOLLOWING})`);
  console.log(`Unavailable ghosts: ${reconciled.validationSummary?.unavailableCount ?? 0}`);
  console.log(`Reconcile status: ${reconciled.reconcileStatus}`);

  if (adjusted !== INSTAGRAM_FOLLOWING) {
    console.error(`FAIL: expected adjusted following ${INSTAGRAM_FOLLOWING}, got ${adjusted}`);
    process.exit(1);
  }

  const golden = JSON.parse(fs.readFileSync(path.join(root, 'test/golden/ghost-following.json'), 'utf8'));
  const ghosts = golden.unavailableUsernames.map((u) => u.toLowerCase()).sort();
  const found = (reconciled.unavailableAccounts || [])
    .map(({ username }) => username.toLowerCase())
    .sort();

  for (const g of ghosts) {
    if (!found.includes(g)) {
      console.error(`FAIL: missing ghost username @${g}`);
      process.exit(1);
    }
  }

  console.log('PASS: analyze-testing integration');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
