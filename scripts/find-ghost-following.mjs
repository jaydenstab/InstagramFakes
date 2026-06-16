#!/usr/bin/env node
/**
 * Load following export, verify each username, list unavailable (ghost) accounts.
 * Usage: node scripts/find-ghost-following.mjs [path/to/following.json]
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  extractUsersWithStats,
  dedupeByUsernameWithStats,
} from '../src/lib/igData.js';
import {
  verifyUsernames,
  annotateUsersWithStatus,
  computeValidationSummary,
} from '../src/lib/verifyInactive.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const followingPath =
  process.argv[2] || path.join(root, 'Testing/following.json');

async function main() {
  if (!fs.existsSync(followingPath)) {
    console.error(`File not found: ${followingPath}`);
    process.exit(1);
  }

  const followingRaw = JSON.parse(fs.readFileSync(followingPath, 'utf8'));
  const followingStats = extractUsersWithStats(followingRaw);
  const { users: following } = dedupeByUsernameWithStats(followingStats.users);

  console.log(`Following export: ${followingPath}`);
  console.log(`Extracted: ${following.length} (${followingStats.rawEntries} rows)\n`);

  const usernames = following.map((u) => u.value);
  let verificationResults = {};

  try {
    console.log('Verifying accounts (requires npm run verify-server)...');
    verificationResults = await verifyUsernames(usernames, (info) => {
      process.stdout.write(`\r  Pass ${info.pass}: ${info.current}/${info.total}`);
    });
    console.log('\n');
  } catch (err) {
    console.error(`Verification failed: ${err.message}`);
    console.error('Start the verify server: npm run verify-server');
    process.exit(1);
  }

  const annotated = annotateUsersWithStatus(following, verificationResults);
  const summary = computeValidationSummary(following, verificationResults);

  const unavailable = annotated.filter((u) => u.status === 'unavailable');
  const unknown = annotated.filter((u) => u.status === 'unknown');

  console.log('--- Summary ---');
  console.log(`Unavailable: ${summary.unavailableCount}`);
  console.log(`Unknown:     ${summary.unknownCount}`);
  console.log(`Adjusted count (export - unavailable): ${following.length - summary.unavailableCount}`);

  if (unavailable.length > 0) {
    console.log('\n--- Unavailable (likely ghost follows) ---');
    for (const u of unavailable.sort((a, b) => a.value.localeCompare(b.value))) {
      const reason = verificationResults[u.value.toLowerCase()]?.reason || '';
      console.log(`  @${u.value}${reason ? ` (${reason})` : ''}`);
    }
  }

  if (unknown.length > 0) {
    console.log('\n--- Unknown (could not confirm) ---');
    for (const u of unknown.sort((a, b) => a.value.localeCompare(b.value))) {
      console.log(`  @${u.value}`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
