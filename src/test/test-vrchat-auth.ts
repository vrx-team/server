import { VRChatAuth } from '../games/vrchat/auth.js';
import { Logger } from '../core/logger.js';
import fs from 'fs';
import path from 'path';

const logger = Logger.getInstance();

interface AccountsConfig {
  vrchat?: Array<{
    username: string;
    password: string;
    totpsecret?: string;
  }>;
  chilloutvr?: Array<{
    email: string;
    password: string;
  }>;
}

async function testVRChatAuth() {
  logger.info('=== VRChat Authentication Test ===');

  // Load accounts from .secrets/accounts.json
  const accountsPath = path.join(process.cwd(), '..', '.secrets', 'accounts.json');
  
  if (!fs.existsSync(accountsPath)) {
    logger.error('accounts.json not found!');
    return;
  }

  const accountsData = JSON.parse(fs.readFileSync(accountsPath, 'utf-8')) as AccountsConfig;
  
  if (!accountsData.vrchat || accountsData.vrchat.length === 0) {
    logger.error('No VRChat accounts found in accounts.json');
    return;
  }

  const auth = new VRChatAuth();

  // Test first account
  const account = accountsData.vrchat[0];
  logger.info(`Testing login for: ${account.username}`);

  const result = await auth.login({
    username: account.username,
    password: account.password,
    totpSecret: account.totpsecret,
  });

  if (result.success) {
    logger.info('✅ Login successful!');
    logger.info(`User ID: ${result.userId}`);
    logger.info(`Display Name: ${result.displayName}`);
    
    // Test getting current user
    if (result.authCookie) {
      logger.info('Testing getCurrentUser...');
      try {
        const user = await auth.getCurrentUser(result.authCookie);
        logger.info(`✅ Current user: ${user.displayName}`);
        logger.info(`Bio: ${user.bio || '(none)'}`);
        logger.info(`Status: ${user.status}`);
        logger.info(`Trust Level: ${user.tags?.join(', ') || 'none'}`);
        
        // Test logout
        logger.info('Testing logout...');
        await auth.logout(result.authCookie);
        logger.info('✅ Logout successful!');
      } catch (error) {
        logger.error(`❌ Error: ${(error as Error).message}`);
      }
    }
  } else {
    logger.error(`❌ Login failed: ${result.error}`);
    if (result.requiresTwoFactor) {
      logger.error('2FA is required but credentials incomplete');
    }
  }

  // Test second account if available
  if (accountsData.vrchat.length > 1) {
    logger.info('\n=== Testing Second Account ===');
    const account2 = accountsData.vrchat[1];
    logger.info(`Testing login for: ${account2.username}`);

    const result2 = await auth.login({
      username: account2.username,
      password: account2.password,
      totpSecret: account2.totpsecret,
    });

    if (result2.success) {
      logger.info('✅ Login successful!');
      logger.info(`User ID: ${result2.userId}`);
      logger.info(`Display Name: ${result2.displayName}`);
    } else {
      logger.error(`❌ Login failed: ${result2.error}`);
    }
  }
}

// Run the test
testVRChatAuth().catch((error) => {
  logger.error(`Test failed: ${error.message}`);
  process.exit(1);
});
