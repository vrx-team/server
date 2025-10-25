import { Router } from 'express';
import { VRChatModerationManager } from '../moderation.js';

export const vrchatModerationRouter = Router();

// Get all player moderations
vrchatModerationRouter.get('/player', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const moderationManager = new VRChatModerationManager(storage);
    
    const moderations = await moderationManager.getAllModerations();
    
    res.json({
      success: true,
      data: moderations,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// Get moderations for specific user
vrchatModerationRouter.get('/player/:userId', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const moderationManager = new VRChatModerationManager(storage);
    
    const moderations = await moderationManager.getUserModerations(req.params.userId);
    
    res.json({
      success: true,
      data: moderations,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// Add player moderation
vrchatModerationRouter.post('/player', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const moderationManager = new VRChatModerationManager(storage);
    
    const { type, sourceUserId, targetUserId, sourceDisplayName, targetDisplayName } = req.body;

    if (!type || !sourceUserId || !targetUserId) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields',
      });
    }

    const id = await moderationManager.addModeration({
      type,
      sourceUserId,
      targetUserId,
      sourceDisplayName,
      targetDisplayName,
      created: new Date(),
    });

    res.status(201).json({
      success: true,
      id,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// Remove player moderation
vrchatModerationRouter.delete('/player', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const moderationManager = new VRChatModerationManager(storage);
    
    const { type, sourceUserId, targetUserId } = req.body;

    if (!type || !sourceUserId || !targetUserId) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields',
      });
    }

    await moderationManager.removeModeration(type, sourceUserId, targetUserId);

    res.json({
      success: true,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// Sync from VRChat file
vrchatModerationRouter.post('/player/sync', async (req, res) => {
  try {
    const storage = (req as any).storage;
    const moderationManager = new VRChatModerationManager(storage);
    
    const { currentUserId } = req.body;

    if (!currentUserId) {
      return res.status(400).json({
        success: false,
        error: 'currentUserId is required',
      });
    }

    await moderationManager.syncFromVRChatFile(currentUserId);

    res.json({
      success: true,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});
