import { Router } from 'express';
import { VRChatAuth } from '../auth.js';
import { VRChatCookieManager } from '../cookie-manager.js';

export const vrchatAuthRouter = Router();

// Login endpoint
vrchatAuthRouter.post('/login', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const { username, password, totpSecret } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        error: 'Username and password are required',
      });
    }

    const auth = new VRChatAuth();
    const result = await auth.login({
      username,
      password,
      totpSecret,
    });

    if (!result.success) {
      return res.status(401).json(result);
    }

    // Save cookies
    const accountId = result.userId || username;
    const cookieManager = new VRChatCookieManager(storage, accountId);
    
    if (result.authCookie) {
      cookieManager.setCookiesFromResponse(
        'https://api.vrchat.cloud',
        result.authCookie.split('; ')
      );
      await cookieManager.saveCookies();
    }

    // Save account to database
    const existingAccount = await storage.getOne('accounts', {
      username,
      game: 'vrchat',
    });

    if (existingAccount) {
      await storage.update(
        'accounts',
        { username, game: 'vrchat' },
        {
          display_name: result.displayName,
          auth_token: result.twoFactorAuth || '',
          last_login: new Date().toISOString(),
          is_active: 1,
        }
      );
    } else {
      await storage.insert('accounts', {
        id: accountId,
        game: 'vrchat',
        username,
        display_name: result.displayName,
        auth_token: result.twoFactorAuth || '',
        is_active: 1,
        last_login: new Date().toISOString(),
      });
    }

    res.json({
      success: true,
      userId: result.userId,
      displayName: result.displayName,
      accountId,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// Logout endpoint
vrchatAuthRouter.post('/logout', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const { accountId } = req.body;

    if (!accountId) {
      return res.status(400).json({
        success: false,
        error: 'Account ID is required',
      });
    }

    // Clear cookies
    const cookieManager = new VRChatCookieManager(storage, accountId);
    await cookieManager.loadCookies();
    
    const auth = new VRChatAuth();
    const cookieString = cookieManager.getCookieString('https://api.vrchat.cloud');
    
    if (cookieString) {
      await auth.logout(cookieString);
    }

    await cookieManager.clearCookies();

    // Mark account as inactive
    await storage.update(
      'accounts',
      { id: accountId },
      { is_active: 0 }
    );

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// Get current user (check if logged in)
vrchatAuthRouter.get('/current', async (req, res) => {
  try {
    const storage = (req as any).storage;
    
    // Get active VRChat accounts
    const accounts = await storage.get('accounts', {
      game: 'vrchat',
      is_active: 1,
    });

    if (!accounts || (accounts as any[]).length === 0) {
      return res.json({
        success: true,
        loggedIn: false,
      });
    }

    const account = (accounts as any[])[0];
    
    // Try to get current user from VRChat API
    const cookieManager = new VRChatCookieManager(storage, account.id);
    await cookieManager.loadCookies();
    
    const auth = new VRChatAuth();
    const cookieString = cookieManager.getCookieString('https://api.vrchat.cloud');
    
    if (!cookieString) {
      return res.json({
        success: true,
        loggedIn: false,
      });
    }

    try {
      const user = await auth.getCurrentUser(cookieString);
      
      res.json({
        success: true,
        loggedIn: true,
        user: {
          id: user.id,
          username: user.username,
          displayName: user.displayName,
          bio: user.bio,
          status: user.status,
          statusDescription: user.statusDescription,
          tags: user.tags,
          friendCount: user.friendCount,
        },
        accountId: account.id,
      });
    } catch (error) {
      // Cookie expired or invalid
      res.json({
        success: true,
        loggedIn: false,
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});
