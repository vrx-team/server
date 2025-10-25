import { Router } from 'express';
import { VRChatSearchManager } from '../search.js';
import { VRChatAPI } from '../api.js';

export const vrchatSearchRouter = Router();

// Search all
vrchatSearchRouter.get('/', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const { q, n } = req.query;

    if (!q) {
      return res.status(400).json({
        success: false,
        error: 'Query parameter "q" is required',
      });
    }

    const api = new VRChatAPI(storage);
    const searchManager = new VRChatSearchManager(storage, api);

    const results = await searchManager.search(q as string, parseInt(n as string) || 20);

    res.json({
      success: true,
      data: results,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// Search users
vrchatSearchRouter.get('/users', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const { q, n } = req.query;

    if (!q) {
      return res.status(400).json({
        success: false,
        error: 'Query parameter "q" is required',
      });
    }

    const api = new VRChatAPI(storage);
    const searchManager = new VRChatSearchManager(storage, api);

    const results = await searchManager.searchUsers(q as string, parseInt(n as string) || 60);

    res.json({
      success: true,
      data: results,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// Search worlds
vrchatSearchRouter.get('/worlds', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const { q, n } = req.query;

    if (!q) {
      return res.status(400).json({
        success: false,
        error: 'Query parameter "q" is required',
      });
    }

    const api = new VRChatAPI(storage);
    const searchManager = new VRChatSearchManager(storage, api);

    const results = await searchManager.searchWorlds(q as string, parseInt(n as string) || 60);

    res.json({
      success: true,
      data: results,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});
