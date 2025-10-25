import { Router } from 'express';
import { VRChatGroupsManager } from '../groups.js';
import { VRChatAPI } from '../api.js';
import { VRChatCookieManager } from '../cookie-manager.js';

export const vrchatGroupsRouter = Router();

// Helper to get authenticated API
async function getAuthenticatedAPI(storage: any): Promise<VRChatAPI | null> {
  const accounts = await storage.get('accounts', { game: 'vrchat', is_active: 1 });
  const account = accounts && (accounts as any[]).length > 0 ? (accounts as any[])[0] : null;

  if (!account) return null;

  const cookieManager = new VRChatCookieManager(storage, account.id);
  await cookieManager.loadCookies();

  const api = new VRChatAPI(storage);
  api.setCookieManager(cookieManager);

  return api;
}

// Get user's groups
vrchatGroupsRouter.get('/user/:userId', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const groupsManager = new VRChatGroupsManager(storage);

    const groups = await groupsManager.getUserGroups(req.params.userId);

    res.json({
      success: true,
      data: groups,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// Get specific group
vrchatGroupsRouter.get('/:groupId', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const groupsManager = new VRChatGroupsManager(storage);

    const group = await groupsManager.getGroup(req.params.groupId);

    if (!group) {
      return res.status(404).json({
        success: false,
        error: 'Group not found',
      });
    }

    res.json({
      success: true,
      data: group,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// Get group members
vrchatGroupsRouter.get('/:groupId/members', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const groupsManager = new VRChatGroupsManager(storage);

    const members = await groupsManager.getGroupMembers(req.params.groupId);

    res.json({
      success: true,
      data: members,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});
