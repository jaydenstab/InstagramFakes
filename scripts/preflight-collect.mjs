#!/usr/bin/env node
/**
 * Verify Playwright Chromium is installed before starting dev:live.
 */
import { chromium } from 'playwright';
import { execSync } from 'child_process';

const LOG = '[preflight-collect]';

async function main() {
  try {
    const browser = await chromium.launch({ headless: true });
    await browser.close();
    console.log(`${LOG} Chromium OK`);
    process.exit(0);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`${LOG} Playwright Chromium is not installed or failed to launch.`);
    console.error(`${LOG} ${msg}`);
    console.error(`${LOG} Run: npx playwright install chromium`);
    try {
      console.log(`${LOG} Attempting install…`);
      execSync('npx playwright install chromium', { stdio: 'inherit' });
      const browser = await chromium.launch({ headless: true });
      await browser.close();
      console.log(`${LOG} Chromium OK after install`);
      process.exit(0);
    } catch (installErr) {
      console.error(`${LOG} Install failed:`, installErr instanceof Error ? installErr.message : installErr);
      process.exit(1);
    }
  }
}

main();
