import { Router } from 'express';
import { VRChatAPI } from '../api.js';
import { VRChatCookieManager } from '../cookie-manager.js';

export const vrchatFriendsRouter = Router();

// Helper to get authenticated API instance
async function getAuthenticatedAPI(storage: any, accountId?: string): Promise<VRChatAPI | null> {
  let account;
  
  if (accountId) {
    account = await storage.getOne('accounts', { id: accountId, game: 'vrchat' });
  } else {
    const accounts = await storage.get('accounts', { game: 'vrchat', is_active: 1 });
    account = accounts && (accounts as any[]).length > 0 ? (accounts as any[])[0] : null;
  }

  if (!account) return null;

  const cookieManager = new VRChatCookieManager(storage, account.id);
  await cookieManager.loadCookies();

  const api = new VRChatAPI(storage);
  api.setCookieManager(cookieManager);

  return api;
}

// Get all friends
vrchatFriendsRouter.get('/', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const { accountId, offline } = req.query;

    const api = await getAuthenticatedAPI(storage, accountId as string);
    if (!api) {
      return res.status(401).json({
        success: false,
        error: 'Not logged in',
      });
    }

    const friends = await api.getFriends(offline === 'true');

    // Store friends in database
    for (const friend of friends) {
      const existing = await storage.getOne('users', { id: friend.id });
      
      if (existing) {
        await storage.update('users', { id: friend.id }, {
          username: friend.username,
          display_name: friend.displayName,
          bio: friend.bio,
          trust_level: friend.tags?.filter((t: string) => t.includes('trust')).join(','),
          tags: JSON.stringify(friend.tags),
          profile_pic_url: friend.currentAvatarThumbnailImageUrl,
          updated_at: new Date().toISOString(),
        });
      } else {
        await storage.insert('users', {
          id: friend.id,
          username: friend.username,
          display_name: friend.displayName,
          bio: friend.bio,
          trust_level: friend.tags?.filter((t: string) => t.includes('trust')).join(','),
          tags: JSON.stringify(friend.tags),
          profile_pic_url: friend.currentAvatarThumbnailImageUrl,
        });
      }

      // Update friend status
      const statusExists = await storage.getOne('friend_status', { user_id: friend.id });
      const statusData = {
        status: friend.status,
        status_description: friend.statusDescription,
        location: friend.location,
        world_id: friend.location?.split(':')[0],
        is_online: friend.location ? 1 : 0,
        last_seen: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      if (statusExists) {
        await storage.update('friend_status', { user_id: friend.id }, statusData);
      } else {
        await storage.insert('friend_status', {
          user_id: friend.id,
          ...statusData,
        });
      }
    }

    res.json({
      success: true,
      data: friends,
      count: friends.length,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// Get online friends only
vrchatFriendsRouter.get('/online', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const { accountId } = req.query;

    const api = await getAuthenticatedAPI(storage, accountId as string);
    if (!api) {
      return res.status(401).json({
        success: false,
        error: 'Not logged in',
      });
    }

    const friends = await api.getOnlineFriends();

    res.json({
      success: true,
      data: friends,
      count: friends.length,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// Get specific friend
vrchatFriendsRouter.get('/:userId', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const { userId } = req.params;
    const { accountId } = req.query;

    const api = await getAuthenticatedAPI(storage, accountId as string);
    if (!api) {
      return res.status(401).json({
        success: false,
        error: 'Not logged in',
      });
    }

    const user = await api.getUser(userId);

    res.json({
      success: true,
      data: user,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});
