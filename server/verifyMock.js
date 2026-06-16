// server/verifyMock.js — fixture responses for CI (VERIFY_MOCK=1)
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {Record<string, { status: string, reason?: string }> | null} */
let fixtureMap = null;

function loadFixtures() {
  if (fixtureMap) return fixtureMap;
  fixtureMap = {};
  const goldenPath = path.resolve(__dirname, '../test/golden/ghost-following.json');
  try {
    const raw = JSON.parse(fs.readFileSync(goldenPath, 'utf8'));
    for (const username of raw.unavailableUsernames || []) {
      fixtureMap[username.toLowerCase()] = { status: 'unavailable', reason: 'empty_profile_shell' };
    }
  } catch {
    /* no golden file */
  }
  return fixtureMap;
}

/**
 * @param {string} username
 * @returns {{ status: string, reason?: string }}
 */
export function mockProfileStatus(username) {
  const key = username.toLowerCase();
  const fixtures = loadFixtures();
  if (fixtures[key]) return fixtures[key];
  return { status: 'active', reason: 'mock_active' };
}
