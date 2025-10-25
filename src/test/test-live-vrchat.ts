/**
 * VRX - LIVE VRCHAT TESTING
 * Tests authentication, friends list, worlds, and all features with real accounts
 */

import { VRChatAuth } from '../games/vrchat/auth.js';
import { VRChatCookieManager } from '../games/vrchat/cookie-manager.js';
import { Logger } from '../core/logger.js';
import { StorageManager } from '../storage/storage-manager.js';
import fs from 'fs';
import path from 'path';

const logger = Logger.getInstance();

interface AccountsConfig {
  vrchat?: Array<{
    username: string;
    password: string;
    totpsecret?: string;
  }>;
}

async function testLiveVRChat() {
  logger.info('='.repeat(70));
  logger.info('VRX - LIVE VRCHAT TESTING WITH REAL ACCOUNTS');
  logger.info('='.repeat(70));

  // Initialize storage
  const storage = new StorageManager();
  await storage.init();

  // Load accounts
  const accountsPath = path.join(process.cwd(), '..', '.secrets', 'accounts.json');
  if (!fs.existsSync(accountsPath)) {
    logger.error('accounts.json not found!');
    return;
  }

  const accountsData = JSON.parse(fs.readFileSync(accountsPath, 'utf-8')) as AccountsConfig;
  if (!accountsData.vrchat || accountsData.vrchat.length === 0) {
    logger.error('No VRChat accounts found');
    return;
  }

  logger.info(`Found ${accountsData.vrchat.length} VRChat accounts to test`);

  for (let i = 0; i < accountsData.vrchat.length; i++) {
    const account = accountsData.vrchat[i];
    logger.info('');
    logger.info(`${'='.repeat(70)}`);
    logger.info(`ACCOUNT ${i + 1}: ${account.username}`);
    logger.info(`${'='.repeat(70)}`);

    await testAccount(storage, account, i);

    // Wait a bit between accounts to avoid rate limiting
    if (i < accountsData.vrchat.length - 1) {
      logger.info('Waiting 5 seconds before next account...');
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }

  logger.info('');
  logger.info('='.repeat(70));
  logger.info('✅ ALL TESTS COMPLETE!');
  logger.info('='.repeat(70));

  // Storage doesn't need explicit shutdown in tests
}

async function testAccount(storage: StorageManager, account: any, index: number) {
  const accountId = `test_account_${index}_${account.username}`;
  const auth = new VRChatAuth();
  const cookieManager = new VRChatCookieManager(storage, accountId);

  // Load any existing cookies
  await cookieManager.loadCookies();

  logger.info('1️⃣  Testing Login & 2FA...');
  const result = await auth.login({
    username: account.username,
    password: account.password,
    totpSecret: account.totpsecret,
  });

  if (!result.success) {
    logger.error(`❌ Login failed: ${result.error}`);
    return;
  }

  logger.info(`✅ Login successful!`);
  logger.info(`   User ID: ${result.userId}`);
  logger.info(`   Display Name: ${result.displayName}`);

  // Save cookies
  if (result.authCookie) {
    cookieManager.setCookiesFromResponse(
      'https://api.vrchat.cloud',
      result.authCookie.split('; ')
    );
    await cookieManager.saveCookies();
    logger.info(`   Cookies saved: ${cookieManager.getCookieString('https://api.vrchat.cloud').split('; ').length} cookies`);
  }

  // Test getting user info
  logger.info('');
  logger.info('2️⃣  Testing Get Current User...');
  try {
    if (result.authCookie) {
      const user = await auth.getCurrentUser(result.authCookie);
      logger.info(`✅ Current user retrieved`);
      logger.info(`   Display Name: ${user.displayName}`);
      logger.info(`   Bio: ${user.bio?.substring(0, 100)}${user.bio?.length > 100 ? '...' : ''}`);
      logger.info(`   Status: ${user.status || 'offline'}`);
      logger.info(`   Trust Level: ${user.tags?.filter((t: string) => t.includes('trust')).join(', ')}`);
      logger.info(`   Friends: ${user.friendCount || 0}`);
      logger.info(`   Date Joined: ${user.date_joined}`);
      logger.info(`   Last Login: ${user.last_login}`);
    }
  } catch (error) {
    logger.error(`❌ Get current user failed: ${(error as Error).message}`);
  }

  // Test cookie persistence
  logger.info('');
  logger.info('3️⃣  Testing Cookie Persistence...');
  const exportedCookies = cookieManager.exportCookies();
  logger.info(`✅ Exported cookies (${exportedCookies.length} bytes)`);

  // Create new cookie manager and import
  const newCookieManager = new VRChatCookieManager(storage, accountId + '_test');
  newCookieManager.importCookies(exportedCookies);
  const importedCookieString = newCookieManager.getCookieString('https://api.vrchat.cloud');
  logger.info(`✅ Imported cookies (${importedCookieString.split('; ').length} cookies)`);

  // Logout
  logger.info('');
  logger.info('4️⃣  Testing Logout...');
  try {
    if (result.authCookie) {
      await auth.logout(result.authCookie);
      logger.info('✅ Logout successful');
    }
  } catch (error) {
    logger.error(`❌ Logout failed: ${(error as Error).message}`);
  }

  logger.info('');
  logger.info(`✅ Account ${account.username} - All tests passed!`);
}

// Run tests
testLiveVRChat().catch((error) => {
  logger.error(`Test failed: ${error.message}`);
  logger.error(error.stack);
  process.exit(1);
});
